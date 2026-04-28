import { NextRequest, NextResponse } from "next/server";
import { generateText } from "ai";
import { google } from "@ai-sdk/google";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { RESEARCH_PROMPT } from "@/lib/prompts/research";
import { withHandler } from "@/lib/api";
import { logger } from "@/lib/logger";

const MAX_CONTEXT_LENGTH = 1000;

// ---------------------------------------------------------------------------
// POST /api/jobs/[id]/ai/research
// Body: { context: string } — user's research questions / focus
// ---------------------------------------------------------------------------
export const POST = withHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const job = await prisma.job.findFirst({
      where: { id, userId: user.id },
      select: { company: true, title: true, description: true },
    });

    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const raw = (body as Record<string, unknown>).context;
    const context = typeof raw === "string" ? raw.trim() : "";

    if (!context) {
      return NextResponse.json({ error: "context is required." }, { status: 400 });
    }

    if (context.length > MAX_CONTEXT_LENGTH) {
      return NextResponse.json(
        { error: `context must be ${MAX_CONTEXT_LENGTH} characters or fewer.` },
        { status: 400 }
      );
    }

    const filledPrompt = RESEARCH_PROMPT.replace(/\{\{company\}\}/g, job.company)
      .replace(/\{\{job_title\}\}/g, job.title)
      .replace(/\{\{job_description\}\}/g, job.description ?? "(none provided)")
      .replace(/\{\{user_context\}\}/g, context);

    try {
      const { text } = await generateText({
        model: google(process.env.GEMINI_MODEL ?? "gemini-1.5-flash"),
        prompt: filledPrompt,
        maxTokens: 1500,
      });

      return NextResponse.json({ draft: text });
    } catch (err) {
      logger.error("company research generation failed", { err, jobId: id, userId: user.id });
      return NextResponse.json(
        { error: "Research generation failed. Please try again." },
        { status: 500 }
      );
    }
  }
);
