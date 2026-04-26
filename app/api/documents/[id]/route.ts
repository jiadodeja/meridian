import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

type DocumentStatus = "Draft" | "Active" | "Archived";
const ALLOWED_STATUSES = ["Draft", "Active", "Archived"];

// ---------------------------------------------------------------------------
// DELETE /api/documents/[id]
// Permanently deletes a document and all its versions.
// ---------------------------------------------------------------------------
export const DELETE = withHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const existing = await prisma.document.findUnique({
      where: { id },
      select: { userId: true },
    });

    if (!existing) return NextResponse.json({ error: "Document not found." }, { status: 404 });
    if (existing.userId !== user.id)
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });

    await prisma.document.delete({ where: { id } });

    return NextResponse.json({ success: true });
  }
);

// ---------------------------------------------------------------------------
// PATCH /api/documents/[id]
// Renames a document. Body: { name: string }
// Status: { document: { id, name, status, updatedAt } }
// ---------------------------------------------------------------------------
export const PATCH = withHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const name = (body.name as string | undefined)?.trim();
    const status = (body.status as string | undefined)?.trim();

    if (!name && !status) {
      return NextResponse.json({ error: "name or status is required." }, { status: 400 });
    }

    if (status && !ALLOWED_STATUSES.includes(status)) {
      return NextResponse.json(
        { error: `status must be one of: ${ALLOWED_STATUSES.join(", ")}.` },
        { status: 400 }
      );
    }

    const existing = await prisma.document.findUnique({
      where: { id },
      select: { userId: true },
    });

    if (!existing) return NextResponse.json({ error: "Document not found." }, { status: 404 });
    if (existing.userId !== user.id)
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });

    const updated = await prisma.document.update({
      where: { id },
      data: {
        ...(name ? { name } : {}),
        ...(status ? { status: status as DocumentStatus } : {}),
      },
      select: { id: true, name: true, status: true, updatedAt: true },
    });

    return NextResponse.json({ document: updated });
  }
);
