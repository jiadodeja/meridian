import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

const createExperienceSchema = z.object({
  type: z.enum(["employment", "project"]).default("employment"),
  title: z.string().min(1, "Title is required").max(200),
  organization: z.string().max(200).nullable().optional(),
  location: z.string().max(200).nullable().optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  current: z.boolean().default(false),
  description: z.string().max(2000).nullable().optional(),
  bullets: z.array(z.string().max(500)).max(20).default([]),
  sortOrder: z.number().int().default(0),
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
    return NextResponse.json({ experiences: [] });
  }

  const experiences = await prisma.experience.findMany({
    where: { profileId: profile.id },
    select: experienceSelect,
    orderBy: { sortOrder: "asc" },
  });

  return NextResponse.json({ experiences });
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

  const parsed = createExperienceSchema.safeParse(body);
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

  const { startDate, endDate, ...rest } = parsed.data;

  const experience = await prisma.experience.create({
    data: {
      ...rest,
      profileId: profile.id,
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
    },
    select: experienceSelect,
  });

  return NextResponse.json({ experience }, { status: 201 });
});
