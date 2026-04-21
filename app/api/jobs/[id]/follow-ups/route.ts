import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

// ---------------------------------------------------------------------------
// Validation schemas
// ---------------------------------------------------------------------------
const createFollowUpSchema = z.object({
  title: z.string().min(1, "Title is required").max(200),
  dueDate: z.string().min(1, "Due date is required"),
  notes: z.string().nullable().optional(),
});

const updateFollowUpSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1).max(200).optional(),
  dueDate: z.string().optional(),
  notes: z.string().nullable().optional(),
  completed: z.boolean().optional(), // true = mark done, false = mark undone
});

// ---------------------------------------------------------------------------
// Helper — verify the user owns this job
// ---------------------------------------------------------------------------
async function verifyJobOwnership(jobId: string, userId: string) {
  return prisma.job.findFirst({ where: { id: jobId, userId } });
}

// ---------------------------------------------------------------------------
// GET /api/jobs/[id]/follow-ups — list all follow-ups for a job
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

    const followUps = await prisma.followUp.findMany({
      where: { jobId },
      orderBy: { dueDate: "asc" },
    });

    return NextResponse.json({ followUps });
  }
);

// ---------------------------------------------------------------------------
// POST /api/jobs/[id]/follow-ups — create a new follow-up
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

    const parsed = createFollowUpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", fields: parsed.error.flatten().fieldErrors },
        { status: 422 }
      );
    }

    const followUp = await prisma.followUp.create({
      data: {
        jobId,
        title: parsed.data.title,
        dueDate: new Date(parsed.data.dueDate),
        notes: parsed.data.notes ?? null,
      },
    });

    return NextResponse.json({ followUp }, { status: 201 });
  }
);

// ---------------------------------------------------------------------------
// PATCH /api/jobs/[id]/follow-ups — update an existing follow-up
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

    const parsed = updateFollowUpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", fields: parsed.error.flatten().fieldErrors },
        { status: 422 }
      );
    }

    // Verify the follow-up belongs to this job
    const existing = await prisma.followUp.findFirst({
      where: { id: parsed.data.id, jobId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Follow-up not found" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (parsed.data.title !== undefined) data.title = parsed.data.title;
    if (parsed.data.dueDate !== undefined) data.dueDate = new Date(parsed.data.dueDate);
    if (parsed.data.notes !== undefined) data.notes = parsed.data.notes;

    // Toggle completion status
    if (parsed.data.completed !== undefined) {
      data.completedAt = parsed.data.completed ? new Date() : null;
    }

    const followUp = await prisma.followUp.update({
      where: { id: parsed.data.id },
      data,
    });

    return NextResponse.json({ followUp });
  }
);

// ---------------------------------------------------------------------------
// DELETE /api/jobs/[id]/follow-ups — delete a follow-up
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

    const { id: followUpId } = await request.json();

    const existing = await prisma.followUp.findFirst({
      where: { id: followUpId, jobId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Follow-up not found" }, { status: 404 });
    }

    await prisma.followUp.delete({ where: { id: followUpId } });

    return NextResponse.json({ success: true });
  }
);
