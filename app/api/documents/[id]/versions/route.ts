import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";
import { logger } from "@/lib/logger";

// ---------------------------------------------------------------------------
// GET /api/documents/[id]/versions
// Returns all versions for a document owned by the authenticated user,
// ordered newest-first. Each version includes its metadata and linked jobs.
// ---------------------------------------------------------------------------
export const GET = withHandler(
  async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id: documentId } = await params;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const document = await prisma.document.findUnique({
      where: { id: documentId },
      select: { userId: true },
    });

    if (!document) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (document.userId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const versions = await prisma.documentVersion.findMany({
      where: { documentId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        label: true,
        status: true,
        content: true,
        storagePath: true,
        isAiGenerated: true,
        createdAt: true,
        updatedAt: true,
        jobDocumentLinks: {
          select: {
            job: {
              select: {
                id: true,
                title: true,
                company: true,
              },
            },
          },
        },
      },
    });

    return NextResponse.json({ versions });
  }
);

// ---------------------------------------------------------------------------
// POST /api/documents/[id]/versions
// Appends a new version to an existing document.
// Body: { content: string, label?: string, jobId?: string }
//   - label defaults to "v{n+1}" based on existing version count
//   - if jobId is provided, the new version is linked to that job
// ---------------------------------------------------------------------------
export const POST = withHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id: documentId } = await params;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Ownership check + get current version count in one query
    const document = await prisma.document.findUnique({
      where: { id: documentId },
      select: {
        userId: true,
        _count: { select: { versions: true } },
      },
    });

    if (!document) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (document.userId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Parse body
    const body = await req.json();
    const { content, label, jobId } = body as {
      content: string;
      label?: string;
      jobId?: string;
    };

    if (!content?.trim()) {
      return NextResponse.json({ error: "content is required" }, { status: 400 });
    }

    if (content.length > 100_000) {
      return NextResponse.json({ error: "Content exceeds maximum allowed size." }, { status: 400 });
    }

    // Auto-label: "v{n+1}" if not provided
    const nextVersionNumber = document._count.versions + 1;
    const resolvedLabel = label?.trim() || `v${nextVersionNumber}`;

    try {
      const version = await prisma.$transaction(async (tx) => {
        const newVersion = await tx.documentVersion.create({
          data: {
            documentId,
            label: resolvedLabel,
            status: "Draft",
            content: content.trim(),
            isAiGenerated: true,
          },
          select: {
            id: true,
            label: true,
            status: true,
            content: true,
            isAiGenerated: true,
            createdAt: true,
          },
        });

        // Optionally link to a job
        if (jobId) {
          // Verify the job belongs to this user before linking
          const job = await tx.job.findFirst({
            where: { id: jobId, userId: user.id },
            select: { id: true },
          });
          if (job) {
            await tx.jobDocumentLink.create({
              data: { jobId, documentVersionId: newVersion.id },
            });
          }
        }

        return newVersion;
      });

      return NextResponse.json({ version }, { status: 201 });
    } catch (err) {
      logger.error("new version creation failed", { err, documentId, userId: user.id });
      return NextResponse.json(
        { error: "Failed to save version. Please try again." },
        { status: 500 }
      );
    }
  }
);
