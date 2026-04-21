import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

// ---------------------------------------------------------------------------
// GET /api/jobs/[id]/previous-stage
// Returns the stage the job was in before it moved to Archived/Rejected.
// Falls back to "Interested" if no history is found.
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

    // Verify ownership
    const job = await prisma.job.findFirst({
      where: { id, userId: user.id },
      select: { id: true, stage: true },
    });

    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    // Find the most recent history entry where the job moved INTO
    // Archived or Rejected. The "fromStage" of that entry is where
    // we want to restore to.
    const lastOutcomeEntry = await prisma.jobStageHistory.findFirst({
      where: {
        jobId: id,
        toStage: { in: ["Archived", "Rejected"] },
      },
      orderBy: { changedAt: "desc" },
      select: { fromStage: true },
    });

    const previousStage = lastOutcomeEntry?.fromStage ?? "Interested";

    return NextResponse.json({ previousStage });
  }
);
