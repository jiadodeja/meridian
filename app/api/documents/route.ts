import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

// ---------------------------------------------------------------------------
// GET /api/documents
// Returns all documents for the authenticated user with their versions and
// linked jobs.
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
