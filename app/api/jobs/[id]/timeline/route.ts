import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export type TimelineEventKind = "stage" | "interview" | "followup";

export interface TimelineEvent {
  id: string;
  kind: TimelineEventKind;
  label: string;
  description: string | null;
  date: string; // ISO string — used for display and sorting
  meta: string | null; // secondary line, e.g. "from Applied" or "Due Apr 2 · Done"
  stageName?: string; // only present when kind === "stage"
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function fmtDate(d: Date): string {
  return d.toLocaleDateString(undefined, { dateStyle: "medium" });
}

function fmtDateTime(d: Date): string {
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

// ---------------------------------------------------------------------------
// GET /api/jobs/[id]/timeline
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

    // Verify ownership
    const job = await prisma.job.findFirst({
      where: { id: jobId, userId: user.id },
      select: { id: true, appliedAt: true },
    });
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    // Fetch all three sources in parallel
    const [stageHistory, interviews, followUps] = await Promise.all([
      prisma.jobStageHistory.findMany({ where: { jobId }, orderBy: { changedAt: "desc" } }),
      prisma.interview.findMany({ where: { jobId }, orderBy: { date: "desc" } }),
      prisma.followUp.findMany({ where: { jobId }, orderBy: { dueDate: "desc" } }),
    ]);

    const events: TimelineEvent[] = [];

    // Stage history events
    for (const s of stageHistory) {
      events.push({
        id: `stage-${s.id}`,
        kind: "stage",
        label: s.toStage,
        description: null,
        date: s.changedAt.toISOString(),
        meta: s.fromStage ? `from ${s.fromStage}` : "Initial stage",
        stageName: s.toStage,
      });
    }

    // Applied-at event — derived from jobs.applied_at when set
    if (job.appliedAt) {
      events.push({
        id: `applied-${job.id}`,
        kind: "stage",
        label: "Applied",
        description: null,
        date: job.appliedAt.toISOString(),
        meta: "Application submitted",
        stageName: "Applied",
      });
    }

    // Interview events
    for (const i of interviews) {
      events.push({
        id: `interview-${i.id}`,
        kind: "interview",
        label: i.roundType,
        description: i.notes,
        date: i.date.toISOString(),
        meta: fmtDateTime(i.date),
      });
    }

    // Follow-up events
    for (const f of followUps) {
      const status = f.completedAt
        ? `Done ${fmtDate(f.completedAt)}`
        : new Date(f.dueDate) < new Date()
          ? "Overdue"
          : null;
      events.push({
        id: `followup-${f.id}`,
        kind: "followup",
        label: f.title,
        description: f.notes,
        date: f.dueDate.toISOString(),
        meta: `Due ${fmtDate(f.dueDate)}${status ? ` · ${status}` : ""}`,
      });
    }

    // Sort newest first
    events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return NextResponse.json({ events });
  }
);
