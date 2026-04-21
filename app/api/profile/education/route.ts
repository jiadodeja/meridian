import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

const createEducationSchema = z.object({
  institution: z.string().min(1, "Institution is required").max(200),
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
    return NextResponse.json({ education: [] });
  }

  const education = await prisma.education.findMany({
    where: { profileId: profile.id },
    select: educationSelect,
    orderBy: { startDate: { sort: "desc", nulls: "last" } },
  });

  return NextResponse.json({ education });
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

  const parsed = createEducationSchema.safeParse(body);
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

  const education = await prisma.education.create({
    data: {
      ...rest,
      profileId: profile.id,
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
    },
    select: educationSelect,
  });

  return NextResponse.json({ education }, { status: 201 });
});
