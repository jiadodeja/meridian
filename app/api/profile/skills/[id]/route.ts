import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

const updateSkillSchema = z.object({
  name: z.string().min(1, "Name is required").max(100).optional(),
  category: z.string().max(100).nullable().optional(),
  proficiency: z.string().max(50).nullable().optional(),
  sortOrder: z.number().int().optional(),
});

const skillSelect = {
  id: true,
  name: true,
  category: true,
  proficiency: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
} as const;

async function getOwnedSkill(id: string, userId: string) {
  return prisma.skill.findFirst({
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

    const owned = await getOwnedSkill(id, user.id);
    if (!owned) {
      return NextResponse.json({ error: "Skill not found" }, { status: 404 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = updateSkillSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", fields: parsed.error.flatten().fieldErrors },
        { status: 422 }
      );
    }

    const skill = await prisma.skill.update({
      where: { id },
      data: parsed.data,
      select: skillSelect,
    });

    return NextResponse.json({ skill });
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

    const owned = await getOwnedSkill(id, user.id);
    if (!owned) {
      return NextResponse.json({ error: "Skill not found" }, { status: 404 });
    }

    await prisma.skill.delete({ where: { id } });

    return NextResponse.json({ success: true });
  }
);
