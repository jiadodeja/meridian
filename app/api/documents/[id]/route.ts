import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

// ---------------------------------------------------------------------------
// PATCH /api/documents/[id]
// Renames a document. Body: { name: string }
// ---------------------------------------------------------------------------
export const PATCH = withHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const name = (body.name as string | undefined)?.trim();

    if (!name) {
      return NextResponse.json({ error: "name is required." }, { status: 400 });
    }

    const existing = await prisma.document.findUnique({
      where: { id },
      select: { userId: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    if (existing.userId !== user.id) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const updated = await prisma.document.update({
      where: { id },
      data: { name },
      select: { id: true, name: true, updatedAt: true },
    });

    return NextResponse.json({ document: updated });
  }
);
