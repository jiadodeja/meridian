import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";
import { logger } from "@/lib/logger";

// ---------------------------------------------------------------------------
// GET /api/jobs/[id]/documents
// Returns all document versions linked to this job, with content included.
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

    const job = await prisma.job.findFirst({
      where: { id: jobId, userId: user.id },
      select: { id: true },
    });

    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    const links = await prisma.jobDocumentLink.findMany({
      where: { jobId },
      orderBy: { createdAt: "desc" },
      select: {
        documentVersion: {
          select: {
            id: true,
            label: true,
            status: true,
            content: true,
            isAiGenerated: true,
            createdAt: true,
            document: {
              select: { id: true, name: true, type: true },
            },
          },
        },
      },
    });

    const documents = links.map((link) => ({
      documentId: link.documentVersion.document.id,
      name: link.documentVersion.document.name,
      type: link.documentVersion.document.type,
      versionId: link.documentVersion.id,
      label: link.documentVersion.label,
      status: link.documentVersion.status,
      content: link.documentVersion.content,
      isAiGenerated: link.documentVersion.isAiGenerated,
      createdAt: link.documentVersion.createdAt,
    }));

    return NextResponse.json({ documents });
  }
);

// ---------------------------------------------------------------------------
// POST /api/jobs/[id]/documents
// Save a draft as a Document record linked to this job.
// Body: { name: string, type: string, content: string }
// ---------------------------------------------------------------------------
export const POST = withHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;

    // 1. Auth check
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 2. Ownership check
    const job = await prisma.job.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });

    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    // 3. Parse body
    const body = await req.json();
    const { name, type, content } = body as {
      name: string;
      type: string;
      content: string;
    };

    if (!name?.trim() || !type?.trim() || !content?.trim()) {
      return NextResponse.json({ error: "name, type, and content are required" }, { status: 400 });
    }

    if (content.length > 100_000) {
      return NextResponse.json({ error: "Content exceeds maximum allowed size." }, { status: 400 });
    }

    // 4. Create Document + DocumentVersion + JobDocumentLink in one transaction
    try {
      const result = await prisma.$transaction(async (tx) => {
        const document = await tx.document.create({
          data: {
            userId: user.id,
            name: name.trim(),
            type: type.trim(),
          },
        });

        const version = await tx.documentVersion.create({
          data: {
            documentId: document.id,
            label: "v1",
            status: "Draft",
            content: content.trim(),
            isAiGenerated: true,
          },
        });

        await tx.jobDocumentLink.create({
          data: {
            jobId: id,
            documentVersionId: version.id,
          },
        });

        return { document, version };
      });

      return NextResponse.json(
        { document: result.document, version: result.version },
        { status: 201 }
      );
    } catch (err) {
      logger.error("document save failed", { err, jobId: id, userId: user.id });
      return NextResponse.json(
        { error: "Failed to save document. Please try again." },
        { status: 500 }
      );
    }
  }
);
