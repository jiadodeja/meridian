import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";
import { logger } from "@/lib/logger";

// ---------------------------------------------------------------------------
// Validation schema
// ---------------------------------------------------------------------------
const createJobSchema = z.object({
  title: z.string().min(1, "Job title is required").max(200),
  company: z.string().min(1, "Company name is required").max(200),
  location: z.string().max(200).optional(),
  stage: z.enum(["Interested", "Applied", "Interview", "Offer", "Rejected", "Archived"]).optional(),
  priority: z.boolean().optional(),
  deadline: z.string().optional(),
});

const updateJobSchema = createJobSchema.partial().extend({
  id: z.string().uuid(),
});

// ---------------------------------------------------------------------------
// GET /api/jobs  — return current user's jobs
// ---------------------------------------------------------------------------
export const GET = withHandler(async () => {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const jobs = await prisma.job.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      company: true,
      location: true,
      stage: true,
      priority: true,
      deadline: true,
      appliedAt: true,
      updatedAt: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ jobs });
});

// ---------------------------------------------------------------------------
// POST /api/jobs  — create a new job
// ---------------------------------------------------------------------------
export const POST = withHandler(async (request: NextRequest) => {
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

  const parsed = createJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", fields: parsed.error.flatten().fieldErrors },
      { status: 422 }
    );
  }

  const initialStage = parsed.data.stage ?? "Interested";

  let job;
  try {
    job = await prisma.job.create({
      data: {
        userId: user.id,
        title: parsed.data.title,
        company: parsed.data.company,
        location: parsed.data.location ?? null,
        stage: initialStage,
        priority: parsed.data.priority ?? false,
        deadline: parsed.data.deadline ? new Date(parsed.data.deadline) : null,
        stageChangedAt: new Date(),
        outcomeAt: initialStage === "Archived" || initialStage === "Rejected" ? new Date() : null,
      },
      select: {
        id: true,
        title: true,
        company: true,
        location: true,
        stage: true,
        priority: true,
        deadline: true,
        appliedAt: true,
        updatedAt: true,
        createdAt: true,
      },
    });
    await prisma.jobStageHistory.create({
      data: { jobId: job.id, fromStage: null, toStage: initialStage },
    });
  } catch (err) {
    logger.error("failed to create job", { err, userId: user.id });
    return NextResponse.json({ error: "Failed to create job." }, { status: 500 });
  }

  return NextResponse.json({ job }, { status: 201 });
});

// ---------------------------------------------------------------------------
// PATCH /api/jobs  — update a job
// ---------------------------------------------------------------------------
export const PATCH = withHandler(async (request: NextRequest) => {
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

  const { id, ...updates } = parsed.data;

  // Verify ownership
  const existing = await prisma.job.findFirst({
    where: { id, userId: user.id },
  });

  if (!existing) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  // Track stage change
  const data: Record<string, unknown> = { ...updates };
  if (updates.stage && updates.stage !== existing.stage) {
    data.stageChangedAt = new Date();

    // Set outcomeAt when moving to a final stage, clear it when restoring
    if (updates.stage === "Archived" || updates.stage === "Rejected") {
      data.outcomeAt = new Date();
    } else if (existing.stage === "Archived" || existing.stage === "Rejected") {
      data.outcomeAt = null;
    }

    await prisma.jobStageHistory.create({
      data: { jobId: id, fromStage: existing.stage, toStage: updates.stage },
    });
  }

  if (updates.deadline) {
    data.deadline = new Date(updates.deadline);
  }

  const job = await prisma.job.update({
    where: { id },
    data,
    select: {
      id: true,
      title: true,
      company: true,
      location: true,
      stage: true,
      priority: true,
      deadline: true,
      appliedAt: true,
      updatedAt: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ job });
});
