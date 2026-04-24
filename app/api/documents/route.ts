import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createClient } from "@supabase/supabase-js";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";
import { logger } from "@/lib/logger";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};

const ALLOWED_EXTENSIONS = [".pdf", ".docx"];

const ALLOWED_DOC_TYPES = ["resume", "cover_letter"];

// ---------------------------------------------------------------------------
// GET /api/documents
// Returns all documents for the authenticated user. Each document includes:
//   - its latest version (for preview and linked-job display)
//   - a total version count (for the version history badge)
// ---------------------------------------------------------------------------
export const GET = withHandler(async () => {
  // 1. Auth check
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // 2. Fetch documents
  const documents = await prisma.document.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      type: true,
      status: true,
      tags: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: { versions: true },
      },
      versions: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          label: true,
          status: true,
          content: true,
          isAiGenerated: true,
          createdAt: true,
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
      },
    },
  });

  return NextResponse.json({ documents });
});

// ---------------------------------------------------------------------------
// POST /api/documents
// Accepts a multipart/form-data upload and creates a Document + DocumentVersion.
//
// Form fields:
//   file        — required; the uploaded file (PDF or DOCX, max 5 MB)
//   name        — required; display name for the document
//   type        — required; "resume" | "cover_letter"
//   tags        — optional; comma-separated tag strings
//
// The file is stored in Supabase Storage under:
//   documents/{userId}/{documentId}/{originalFilename}
//
// The first DocumentVersion is created with storagePath set and
// isAiGenerated: false.
// ---------------------------------------------------------------------------
export const POST = withHandler(async (req: NextRequest) => {
  // 1. Auth check
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // 2. Parse multipart form
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data." }, { status: 400 });
  }

  const file = formData.get("file");
  const name = (formData.get("name") as string | null)?.trim();
  const type = (formData.get("type") as string | null)?.trim();
  const tagsRaw = (formData.get("tags") as string | null)?.trim();

  // 3. Validate required fields
  if (!name) {
    return NextResponse.json({ error: "name is required." }, { status: 400 });
  }

  if (!type || !ALLOWED_DOC_TYPES.includes(type)) {
    return NextResponse.json(
      { error: `type must be one of: ${ALLOWED_DOC_TYPES.join(", ")}.` },
      { status: 400 }
    );
  }

  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "file is required." }, { status: 400 });
  }

  // 4. Validate file constraints
  const fileName = file.name ?? "";
  const fileExt = fileName.slice(fileName.lastIndexOf(".")).toLowerCase();

  if (!ALLOWED_EXTENSIONS.includes(fileExt)) {
    return NextResponse.json(
      { error: `Only ${ALLOWED_EXTENSIONS.join(", ")} files are supported.` },
      { status: 400 }
    );
  }

  if (!ALLOWED_MIME_TYPES[file.type]) {
    return NextResponse.json(
      { error: `Unsupported file type. Please upload a PDF or DOCX file.` },
      { status: 400 }
    );
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json({ error: "File exceeds the 5 MB size limit." }, { status: 400 });
  }

  if (file.size === 0) {
    return NextResponse.json({ error: "File is empty." }, { status: 400 });
  }

  // 5. Parse tags
  const tags = tagsRaw
    ? tagsRaw
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  // 6. Create Document record first (we need its ID for the storage path)
  let document: { id: string };
  try {
    document = await prisma.document.create({
      data: {
        userId: user.id,
        name,
        type,
        status: "Draft",
        tags,
      },
      select: { id: true },
    });
  } catch (err) {
    logger.error("document creation failed", { err, userId: user.id });
    return NextResponse.json(
      { error: "Failed to create document record. Please try again." },
      { status: 500 }
    );
  }

  // 7. Upload file to Supabase Storage using service-role key (bypasses RLS)
  const storageClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const storagePath = `${user.id}/${document.id}/${fileName}`;
  const fileBytes = await file.arrayBuffer();

  const { error: uploadError } = await storageClient.storage
    .from("documents")
    .upload(storagePath, fileBytes, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    // Roll back the document record on storage failure (best-effort)
    try {
      await prisma.document.delete({ where: { id: document.id } });
    } catch {
      /* ignore cleanup errors */
    }
    logger.error("storage upload failed", { err: uploadError, userId: user.id });
    return NextResponse.json(
      { error: "Failed to upload file. Please try again." },
      { status: 500 }
    );
  }

  // 8. Create the first DocumentVersion with the storage path
  let version: { id: string; label: string; storagePath: string | null; createdAt: Date };
  try {
    version = await prisma.documentVersion.create({
      data: {
        documentId: document.id,
        label: "v1",
        status: "Draft",
        storagePath,
        isAiGenerated: false,
      },
      select: {
        id: true,
        label: true,
        storagePath: true,
        createdAt: true,
      },
    });
  } catch (err) {
    // Best-effort cleanup: remove storage object and document record
    try {
      await storageClient.storage.from("documents").remove([storagePath]);
    } catch {
      /* ignore cleanup errors */
    }
    try {
      await prisma.document.delete({ where: { id: document.id } });
    } catch {
      /* ignore cleanup errors */
    }
    logger.error("version creation failed", { err, documentId: document.id });
    return NextResponse.json(
      { error: "Failed to save document version. Please try again." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      document: {
        id: document.id,
        name,
        type,
        status: "Draft",
        tags,
        version,
      },
    },
    { status: 201 }
  );
});
