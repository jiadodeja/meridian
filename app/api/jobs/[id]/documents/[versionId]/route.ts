import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

// DELETE /api/jobs/[id]/documents/[versionId]
// Removes the link between a document version and this job.
// Does NOT delete the document or the version itself.
export const DELETE = withHandler(
  async (_req: NextRequest, { params }: { params: Promise<{ id: string; versionId: string }> }) => {
    const { id: jobId, versionId } = await params;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const job = await prisma.job.findFirst({
      where: { id: jobId, userId: user.id },
      select: { id: true },
    });
    if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });

    // deleteMany — no error if link doesn't exist
    await prisma.jobDocumentLink.deleteMany({
      where: { jobId, documentVersionId: versionId },
    });

    return NextResponse.json({ ok: true });
  }
);
