import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

// ---------------------------------------------------------------------------
// POST /api/documents/[id]/duplicate
// Duplicates a document — copies metadata and latest version content.
// ---------------------------------------------------------------------------
export const POST = withHandler(
  async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Fetch the source document + its latest version
    const source = await prisma.document.findUnique({
      where: { id },
      select: {
        userId: true,
        name: true,
        type: true,
        status: true,
        tags: true,
        versions: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            content: true,
            storagePath: true,
          },
        },
      },
    });

    if (!source) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    if (source.userId !== user.id) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const latestVersion = source.versions[0];

    // Create new document + first version in one transaction
    const newDoc = await prisma.$transaction(async (tx) => {
      const doc = await tx.document.create({
        data: {
          userId: user.id,
          name: `Copy of ${source.name}`,
          type: source.type,
          status: source.status,
          tags: source.tags,
        },
        select: {
          id: true,
          name: true,
          type: true,
          status: true,
          tags: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (latestVersion) {
        await tx.documentVersion.create({
          data: {
            documentId: doc.id,
            label: "v1",
            status: "Draft",
            // Copy text content if available (AI-generated docs)
            content: latestVersion.content ?? null,
            // Reference same storage path if it was a file upload
            storagePath: latestVersion.storagePath ?? null,
            isAiGenerated: false,
          },
        });
      }

      return doc;
    });

    return NextResponse.json({ document: newDoc }, { status: 201 });
  }
);
