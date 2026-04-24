import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

// ---------------------------------------------------------------------------
// Validation schema
// ---------------------------------------------------------------------------
const updateJobSchema = z.object({
  title: z.string().min(1, "Job title is required").max(200).optional(),
  company: z.string().min(1, "Company name is required").max(200).optional(),
  location: z.string().max(200).nullable().optional(),
  stage: z.enum(["Interested", "Applied", "Interview", "Offer", "Rejected", "Archived"]).optional(),
  priority: z.boolean().optional(),
  deadline: z.string().nullable().optional(),
  appliedAt: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  compensation: z.string().max(200).nullable().optional(),
  notes: z.string().nullable().optional(),
  recruiterNotes: z.string().nullable().optional(),
  source: z
    .enum(["LinkedIn", "Indeed", "Referral", "Company Website", "Other"])
    .nullable()
    .optional(),
  isRemote: z.boolean().optional(),
  experienceLevel: z.enum(["Entry", "Mid", "Senior", "Lead"]).nullable().optional(),
  outcome: z.enum(["Accepted", "Rejected", "No Response", "Archived"]).nullable().optional(),
  outcomeNotes: z.string().nullable().optional(),
  outcomeAt: z.string().nullable().optional(),
  companyResearchNotes: z.string().nullable().optional(),
  interviewPrepNotes: z.string().nullable().optional(),
});

// ---------------------------------------------------------------------------
// Shared select — all fields returned for the detail view
// ---------------------------------------------------------------------------
const jobDetailSelect = {
  id: true,
  title: true,
  company: true,
  location: true,
  stage: true,
  priority: true,
  deadline: true,
  appliedAt: true,
  description: true,
  compensation: true,
  notes: true,
  recruiterNotes: true,
  source: true,
  isRemote: true,
  experienceLevel: true,
  stageChangedAt: true,
  outcomeAt: true,
  outcome: true,
  outcomeNotes: true,
  companyResearchNotes: true,
  interviewPrepNotes: true,
  createdAt: true,
  updatedAt: true,
} as const;

// ---------------------------------------------------------------------------
// GET /api/jobs/[id]  — fetch a single job
// ---------------------------------------------------------------------------
export const GET = withHandler(
  async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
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
      select: jobDetailSelect,
    });

    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    return NextResponse.json({ job });
  }
);

// ---------------------------------------------------------------------------
// DELETE /api/jobs/[id]  — delete a job
// ---------------------------------------------------------------------------
export const DELETE = withHandler(
  async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Verify ownership
    const existing = await prisma.job.findFirst({
      where: { id, userId: user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    await prisma.job.delete({ where: { id } });

    return NextResponse.json({ success: true });
  }
);

// ---------------------------------------------------------------------------
// PATCH /api/jobs/[id]  — update a job
// ---------------------------------------------------------------------------
export const PATCH = withHandler(
  async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = updateJobSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", fields: parsed.error.flatten().fieldErrors },
        { status: 422 }
      );
    }

    // Verify ownership
    const existing = await prisma.job.findFirst({
      where: { id, userId: user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    const { deadline, appliedAt, stage, outcome, outcomeAt: outcomeAtStr, ...rest } = parsed.data;

    const data: Record<string, unknown> = { ...rest };

    // Convert date strings to Date objects
    // Outcome-driven pipeline stage automation
    // Maps: Accepted→Offer, Rejected→Rejected, No Response→Archived, Archived→Archived
    const outcomeToStage: Record<string, string> = {
      Accepted: "Offer",
      Rejected: "Rejected",
      "No Response": "Archived",
      Archived: "Archived",
    };

    if (outcome !== undefined) {
      data.outcome = outcome;

      // Auto-set outcomeAt if an outcome is being set (and no custom date provided)
      if (outcome && outcomeAtStr === undefined) {
        data.outcomeAt = new Date();
      }

      // Auto-update stage based on outcome
      if (outcome && outcomeToStage[outcome]) {
        const newStage = outcomeToStage[outcome];
        if (newStage !== existing.stage) {
          data.stage = newStage;
          data.stageChangedAt = new Date();
          data.outcomeAt = outcomeAtStr ? new Date(outcomeAtStr) : new Date();

          await prisma.jobStageHistory.create({
            data: { jobId: id, fromStage: existing.stage, toStage: newStage },
          });
        }
      }

      // If outcome is cleared (null), clear the outcome timestamp too
      if (outcome === null) {
        data.outcomeAt = null;
      }
    }

    // Handle custom outcomeAt date (when user picks a specific date)
    if (outcomeAtStr !== undefined && outcome === undefined) {
      data.outcomeAt = outcomeAtStr ? new Date(outcomeAtStr) : null;
    }

    /*
  // Track stage change timestamp + outcome
  if (stage !== undefined) {
    data.stage = stage;
    if (stage !== existing.stage) {
      data.stageChangedAt = new Date();

      // Set outcomeAt when moving to a final stage, clear it when restoring
      if (stage === "Archived" || stage === "Rejected") {
        data.outcomeAt = new Date();
      } else if (existing.stage === "Archived" || existing.stage === "Rejected") {
        data.outcomeAt = null;
      }

      await prisma.jobStageHistory.create({
        data: { jobId: id, fromStage: existing.stage, toStage: stage },
      });
    }
  }
*/
    // Convert date strings to Date objects (deadline + appliedAt)
    if (deadline !== undefined) {
      data.deadline = deadline ? new Date(deadline) : null;
    }
    if (appliedAt !== undefined) {
      data.appliedAt = appliedAt ? new Date(appliedAt) : null;
    }

    // Track manual stage changes (e.g. StageSelector, Restore)
    // This only runs when "stage" is sent directly (NOT via outcome logic above)
    if (stage !== undefined && data.stage === undefined) {
      data.stage = stage;
      if (stage !== existing.stage) {
        data.stageChangedAt = new Date();

        if (stage === "Archived" || stage === "Rejected") {
          data.outcomeAt = new Date();
        } else if (existing.stage === "Archived" || existing.stage === "Rejected") {
          // Restoring — clear outcome data so user can set a new one
          data.outcomeAt = null;
          data.outcome = null;
          data.outcomeNotes = null;
        }

        await prisma.jobStageHistory.create({
          data: { jobId: id, fromStage: existing.stage, toStage: stage },
        });
      }
    }

    const job = await prisma.job.update({
      where: { id },
      data,
      select: jobDetailSelect,
    });

    return NextResponse.json({ job });
  }
);
