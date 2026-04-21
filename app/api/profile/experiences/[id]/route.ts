import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

const updateExperienceSchema = z.object({
  type: z.enum(["employment", "project"]).optional(),
  title: z.string().min(1, "Title is required").max(200).optional(),
  organization: z.string().max(200).nullable().optional(),
  location: z.string().max(200).nullable().optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  current: z.boolean().optional(),
  description: z.string().max(2000).nullable().optional(),
  bullets: z.array(z.string().max(500)).max(20).optional(),
  sortOrder: z.number().int().optional(),
});

const experienceSelect = {
  id: true,
  type: true,
  title: true,
  organization: true,
  location: true,
  startDate: true,
  endDate: true,
  current: true,
  description: true,
  bullets: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
} as const;

async function getOwnedExperience(id: string, userId: string) {
  return prisma.experience.findFirst({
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

    const owned = await getOwnedExperience(id, user.id);
    if (!owned) {
      return NextResponse.json({ error: "Experience not found" }, { status: 404 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = updateExperienceSchema.safeParse(body);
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

    const experience = await prisma.experience.update({
      where: { id },
      data,
      select: experienceSelect,
    });

    return NextResponse.json({ experience });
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

    const owned = await getOwnedExperience(id, user.id);
    if (!owned) {
      return NextResponse.json({ error: "Experience not found" }, { status: 404 });
    }

    await prisma.experience.delete({ where: { id } });

    return NextResponse.json({ success: true });
  }
);
