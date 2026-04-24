import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createClient } from "@supabase/supabase-js";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";
import { logger } from "@/lib/logger";

// Signed URLs expire after 60 seconds — enough for the browser to start the download.
const SIGNED_URL_EXPIRES_IN = 60;

// ---------------------------------------------------------------------------
// GET /api/documents/[id]/versions/[versionId]/download
//
// Returns download instructions for a specific document version.
//
// Response shape (one of):
//
//   File-backed version (storagePath set):
//     { type: "url", url: "<signed Supabase Storage URL>", filename: "<original filename>" }
//
//   Text-based version (content set):
//     { type: "text", content: "<text content>", filename: "<document name>.txt" }
//
// Error responses: 401, 403, 404
// ---------------------------------------------------------------------------
export const GET = withHandler(
  async (_req: NextRequest, { params }: { params: Promise<{ id: string; versionId: string }> }) => {
    const { id: documentId, versionId } = await params;

    // 1. Auth check
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 2. Load version + parent document ownership in one query
    const version = await prisma.documentVersion.findUnique({
      where: { id: versionId },
      select: {
        id: true,
        content: true,
        storagePath: true,
        document: {
          select: {
            id: true,
            userId: true,
            name: true,
          },
        },
      },
    });

    if (!version) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    // 3a. The URL param [id] must match the version's parent document
    if (version.document.id !== documentId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    // 3b. Ownership check
    if (version.document.userId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // 4a. File-backed version — generate a short-lived signed URL
    if (version.storagePath) {
      const storageClient = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      );

      const { data, error } = await storageClient.storage
        .from("documents")
        .createSignedUrl(version.storagePath, SIGNED_URL_EXPIRES_IN, {
          download: true,
        });

      if (error || !data?.signedUrl) {
        logger.error("failed to create signed URL", {
          err: error,
          versionId,
          userId: user.id,
        });
        return NextResponse.json(
          { error: "Failed to generate download link. Please try again." },
          { status: 500 }
        );
      }

      // Derive filename from the storage path (last segment)
      const filename = version.storagePath.split("/").pop() ?? "document";

      return NextResponse.json({ type: "url", url: data.signedUrl, filename });
    }

    // 4b. Text-based version — return content for client-side export as .txt
    if (version.content) {
      const filename = `${version.document.name}.txt`;
      return NextResponse.json({ type: "text", content: version.content, filename });
    }

    // 4c. Version has neither storagePath nor content
    return NextResponse.json(
      { error: "This version has no downloadable content." },
      { status: 404 }
    );
  }
);
