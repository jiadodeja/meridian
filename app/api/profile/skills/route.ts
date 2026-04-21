import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

const createSkillSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  category: z.string().max(100).nullable().optional(),
  proficiency: z.string().max(50).nullable().optional(),
  sortOrder: z.number().int().default(0),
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

export const GET = withHandler(async () => {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const profile = await prisma.profile.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });

  if (!profile) {
    return NextResponse.json({ skills: [] });
  }

  const skills = await prisma.skill.findMany({
    where: { profileId: profile.id },
    select: skillSelect,
    orderBy: { sortOrder: "asc" },
  });

  return NextResponse.json({ skills });
});

export const POST = withHandler(async (request: NextRequest) => {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createSkillSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", fields: parsed.error.flatten().fieldErrors },
      { status: 422 }
    );
  }

  const profile = await prisma.profile.upsert({
    where: { userId: user.id },
    update: {},
    create: { userId: user.id },
    select: { id: true },
  });

  const skill = await prisma.skill.create({
    data: {
      ...parsed.data,
      profileId: profile.id,
    },
    select: skillSelect,
  });

  return NextResponse.json({ skill }, { status: 201 });
});
