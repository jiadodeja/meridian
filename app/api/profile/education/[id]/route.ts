import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

const updateEducationSchema = z.object({
  institution: z.string().min(1, "Institution is required").max(200).optional(),
  degree: z.string().max(200).nullable().optional(),
  field: z.string().max(200).nullable().optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  gpa: z.string().max(10).nullable().optional(),
  honors: z.string().max(200).nullable().optional(),
});

const educationSelect = {
  id: true,
  institution: true,
  degree: true,
  field: true,
  startDate: true,
  endDate: true,
  gpa: true,
  honors: true,
  createdAt: true,
  updatedAt: true,
} as const;

async function getOwnedEducation(id: string, userId: string) {
  return prisma.education.findFirst({
    where: { id, profile: { userId } },
    select: { id: true },
  });
}

export const PATCH = withHandler(
  async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const owned = await getOwnedEducation(id, user.id);
    if (!owned) {
      return NextResponse.json({ error: "Education not found" }, { status: 404 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = updateEducationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", fields: parsed.error.flatten().fieldErrors },
        { status: 422 }
      );
    }

    const { startDate, endDate, ...rest } = parsed.data;
    const data: Record<string, unknown> = { ...rest };

    if (startDate !== undefined) data.startDate = startDate ? new Date(startDate) : null;
    if (endDate !== undefined) data.endDate = endDate ? new Date(endDate) : null;

    const education = await prisma.education.update({
      where: { id },
      data,
      select: educationSelect,
    });

    return NextResponse.json({ education });
  }
);

export const DELETE = withHandler(
  async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const owned = await getOwnedEducation(id, user.id);
    if (!owned) {
      return NextResponse.json({ error: "Education not found" }, { status: 404 });
    }

    await prisma.education.delete({ where: { id } });

    return NextResponse.json({ success: true });
  }
);
