import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

// ---------------------------------------------------------------------------
// Validation schemas
// ---------------------------------------------------------------------------
const createInterviewSchema = z.object({
  roundType: z.string().min(1, "Round type is required").max(100),
  date: z.string().min(1, "Date is required"), // ISO string from frontend
  notes: z.string().nullable().optional(),
});

const updateInterviewSchema = z.object({
  id: z.string().uuid(),
  roundType: z.string().min(1).max(100).optional(),
  date: z.string().optional(),
  notes: z.string().nullable().optional(),
});

// ---------------------------------------------------------------------------
// Helper — verify the user owns this job
// ---------------------------------------------------------------------------
async function verifyJobOwnership(jobId: string, userId: string) {
  return prisma.job.findFirst({ where: { id: jobId, userId } });
}

// ---------------------------------------------------------------------------
// GET /api/jobs/[id]/interviews — list all interviews for a job
// ---------------------------------------------------------------------------
export const GET = withHandler(
  async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id: jobId } = await params;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const job = await verifyJobOwnership(jobId, user.id);
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    const interviews = await prisma.interview.findMany({
      where: { jobId },
      orderBy: { date: "asc" },
    });

    return NextResponse.json({ interviews });
  }
);

// ---------------------------------------------------------------------------
// POST /api/jobs/[id]/interviews — create a new interview
// ---------------------------------------------------------------------------
export const POST = withHandler(
  async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id: jobId } = await params;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const job = await verifyJobOwnership(jobId, user.id);
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = createInterviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", fields: parsed.error.flatten().fieldErrors },
        { status: 422 }
      );
    }

    const interview = await prisma.interview.create({
      data: {
        jobId,
        roundType: parsed.data.roundType,
        date: new Date(parsed.data.date),
        notes: parsed.data.notes ?? null,
      },
    });

    return NextResponse.json({ interview }, { status: 201 });
  }
);

// ---------------------------------------------------------------------------
// PATCH /api/jobs/[id]/interviews — update an existing interview
// ---------------------------------------------------------------------------
export const PATCH = withHandler(
  async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id: jobId } = await params;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const job = await verifyJobOwnership(jobId, user.id);
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = updateInterviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", fields: parsed.error.flatten().fieldErrors },
        { status: 422 }
      );
    }

    // Verify the interview belongs to this job
    const existing = await prisma.interview.findFirst({
      where: { id: parsed.data.id, jobId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (parsed.data.roundType !== undefined) data.roundType = parsed.data.roundType;
    if (parsed.data.date !== undefined) data.date = new Date(parsed.data.date);
    if (parsed.data.notes !== undefined) data.notes = parsed.data.notes;

    const interview = await prisma.interview.update({
      where: { id: parsed.data.id },
      data,
    });

    return NextResponse.json({ interview });
  }
);

// ---------------------------------------------------------------------------
// DELETE /api/jobs/[id]/interviews — delete an interview
// ---------------------------------------------------------------------------
export const DELETE = withHandler(
  async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id: jobId } = await params;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const job = await verifyJobOwnership(jobId, user.id);
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    const { id: interviewId } = await request.json();

    const existing = await prisma.interview.findFirst({
      where: { id: interviewId, jobId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }

    await prisma.interview.delete({ where: { id: interviewId } });

    return NextResponse.json({ success: true });
  }
);
