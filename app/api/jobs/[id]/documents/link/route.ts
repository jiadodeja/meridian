import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

// POST /api/jobs/[id]/documents/link
// Links an existing library document version to this job.
// Body: { documentVersionId: string }
export const POST = withHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id: jobId } = await params;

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

    const body = await req.json();
    const { documentVersionId } = body as { documentVersionId?: string };
    if (!documentVersionId) {
      return NextResponse.json({ error: "documentVersionId is required." }, { status: 400 });
    }

    // Verify version belongs to this user
    const version = await prisma.documentVersion.findFirst({
      where: { id: documentVersionId, document: { userId: user.id } },
      select: { id: true },
    });
    if (!version) {
      return NextResponse.json({ error: "Document version not found." }, { status: 404 });
    }

    // upsert — no error if already linked
    await prisma.jobDocumentLink.upsert({
      where: { jobId_documentVersionId: { jobId, documentVersionId } },
      create: { jobId, documentVersionId },
      update: {},
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  }
);
