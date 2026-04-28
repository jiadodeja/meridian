import { NextRequest, NextResponse } from "next/server";
import { generateText } from "ai";
import { google } from "@ai-sdk/google";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { COVER_LETTER_PROMPT } from "@/lib/prompts/cover-letter";
import { withHandler } from "@/lib/api";
import { logger } from "@/lib/logger";

// ---------------------------------------------------------------------------
// Helpers — format profile data into plain text for prompt placeholders
// ---------------------------------------------------------------------------

function formatDate(date: Date | null, current?: boolean): string {
  if (!date && current) return "Present";
  if (!date) return "";
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

function formatExperiences(
  entries: {
    title: string;
    organization: string | null;
    location: string | null;
    startDate: Date | null;
    endDate: Date | null;
    current: boolean;
    description: string | null;
    bullets: string[];
  }[]
): string {
  if (entries.length === 0) return "(none)";
  return entries
    .map((e) => {
      const dateRange = `${formatDate(e.startDate)} - ${e.current ? "Present" : formatDate(e.endDate)}`;
      const bullets =
        e.bullets.length > 0
          ? e.bullets.map((b) => `  - ${b}`).join("\n")
          : "  (no bullets provided)";
      return [
        `Title: ${e.title}`,
        `Organization: ${e.organization ?? ""}`,
        `Location: ${e.location ?? ""}`,
        `Dates: ${dateRange}`,
        `Description: ${e.description ?? ""}`,
        `Bullets:\n${bullets}`,
      ].join("\n");
    })
    .join("\n\n");
}

function formatEducation(
  entries: {
    institution: string;
    degree: string | null;
    field: string | null;
    startDate: Date | null;
    endDate: Date | null;
    gpa: string | null;
    honors: string | null;
  }[]
): string {
  if (entries.length === 0) return "(none)";
  return entries
    .map((e) => {
      const dateRange = `${formatDate(e.startDate)} - ${formatDate(e.endDate)}`;
      return [
        `Institution: ${e.institution}`,
        `Degree: ${[e.degree, e.field ? "in " + e.field : ""].filter(Boolean).join(" ")}`,
        `Dates: ${dateRange}`,
        e.gpa ? `GPA: ${e.gpa}` : null,
        e.honors ? `Honors: ${e.honors}` : null,
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");
}

function formatSkills(
  entries: {
    name: string;
    category: string | null;
    proficiency: string | null;
  }[]
): string {
  if (entries.length === 0) return "(none)";
  return entries
    .map((s) => {
      const parts = [s.name];
      if (s.category) parts.push(`category: ${s.category}`);
      if (s.proficiency) parts.push(`proficiency: ${s.proficiency}`);
      return parts.join(" | ");
    })
    .join("\n");
}

// ---------------------------------------------------------------------------
// POST /api/jobs/[id]/ai/cover-letter
// ---------------------------------------------------------------------------
export const POST = withHandler(
  async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;

    // 1. Auth check
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 2. Ownership check
    const job = await prisma.job.findFirst({
      where: { id, userId: user.id },
      select: {
        title: true,
        company: true,
        description: true,
      },
    });

    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    // 3. Fetch full profile + email in parallel
    const [profile, dbUser] = await Promise.all([
      prisma.profile.findUnique({
        where: { userId: user.id },
        select: {
          firstName: true,
          lastName: true,
          headline: true,
          location: true,
          phone: true,
          linkedIn: true,
          website: true,
          summary: true,
          experiences: {
            orderBy: { sortOrder: "asc" },
            select: {
              type: true,
              title: true,
              organization: true,
              location: true,
              startDate: true,
              endDate: true,
              current: true,
              description: true,
              bullets: true,
            },
          },
          education: {
            orderBy: { startDate: { sort: "desc", nulls: "last" } },
            select: {
              institution: true,
              degree: true,
              field: true,
              startDate: true,
              endDate: true,
              gpa: true,
              honors: true,
            },
          },
          skills: {
            orderBy: { sortOrder: "asc" },
            select: {
              name: true,
              category: true,
              proficiency: true,
            },
          },
        },
      }),
      prisma.user.findUnique({
        where: { id: user.id },
        select: { email: true },
      }),
    ]);

    // 4. Split experiences into employment and projects
    const employmentEntries = profile?.experiences.filter((e) => e.type === "employment") ?? [];
    const projectEntries = profile?.experiences.filter((e) => e.type === "project") ?? [];

    // 5. Replace all {{placeholders}} with real data
    const fullName = [profile?.firstName, profile?.lastName].filter(Boolean).join(" ") || "";

    const filledPrompt = COVER_LETTER_PROMPT.replace(/\{\{candidate_name\}\}/g, fullName)
      .replace(/\{\{candidate_headline\}\}/g, profile?.headline ?? "")
      .replace(/\{\{candidate_location\}\}/g, profile?.location ?? "")
      .replace(/\{\{candidate_email\}\}/g, dbUser?.email ?? "")
      .replace(/\{\{candidate_phone\}\}/g, profile?.phone ?? "")
      .replace(/\{\{candidate_linkedin\}\}/g, profile?.linkedIn ?? "")
      .replace(/\{\{candidate_website\}\}/g, profile?.website ?? "")
      .replace(/\{\{candidate_summary\}\}/g, profile?.summary ?? "")
      .replace(/\{\{experiences\}\}/g, formatExperiences(employmentEntries))
      .replace(/\{\{projects\}\}/g, formatExperiences(projectEntries))
      .replace(/\{\{education\}\}/g, formatEducation(profile?.education ?? []))
      .replace(/\{\{skills\}\}/g, formatSkills(profile?.skills ?? []))
      .replace(/\{\{job_title\}\}/g, job.title)
      .replace(/\{\{job_company\}\}/g, job.company)
      .replace(/\{\{job_description\}\}/g, job.description ?? "");

    // 6. Call Google Generative AI
    try {
      const { text } = await generateText({
        model: google(process.env.GEMINI_MODEL ?? "gemini-1.5-flash"),
        prompt: filledPrompt,
        maxTokens: 2000,
      });

      return NextResponse.json({ draft: text });
    } catch (err) {
      logger.error("cover letter generation failed", { err, jobId: id, userId: user.id });
      return NextResponse.json(
        { error: "Cover letter generation failed. Please try again." },
        { status: 500 }
      );
    }
  }
);
