import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api";

// ---------------------------------------------------------------------------
// Validation schema
// ---------------------------------------------------------------------------
const profileSchema = z.object({
  firstName: z.string().min(1, "First name is required").max(50).optional(),
  lastName: z.string().min(1, "Last name is required").max(50).optional(),
  headline: z.string().max(120, "Headline must be 120 characters or fewer").optional(),
  phone: z.string().max(30, "Phone must be 30 characters or fewer").optional(),
  location: z.string().max(200, "Location must be 200 characters or fewer").optional(),
  linkedIn: z.string().max(300, "LinkedIn URL must be 300 characters or fewer").optional(),
  website: z.string().max(300, "Website must be 300 characters or fewer").optional(),
  summary: z.string().max(2000, "Summary must be 2000 characters or fewer").optional(),
  targetRoles: z.array(z.string().max(100)).max(20).optional(),
  targetLocations: z.array(z.string().max(100)).max(20).optional(),
  workMode: z.string().max(100, "Work mode must be 100 characters or fewer").optional(),
  salaryNote: z.string().max(300, "Salary note must be 300 characters or fewer").optional(),
});

// ---------------------------------------------------------------------------
// All profile fields returned by both GET and PATCH
// ---------------------------------------------------------------------------
const profileSelect = {
  firstName: true,
  lastName: true,
  headline: true,
  phone: true,
  location: true,
  linkedIn: true,
  website: true,
  summary: true,
  targetRoles: true,
  targetLocations: true,
  workMode: true,
  salaryNote: true,
};

// ---------------------------------------------------------------------------
// GET /api/profile  return the current user's profile fields
// ---------------------------------------------------------------------------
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
    select: profileSelect,
  });

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { email: true },
  });

  return NextResponse.json({
    profile: profile ?? null,
    email: dbUser?.email ?? user.email ?? null,
  });
});

// ---------------------------------------------------------------------------
// PATCH /api/profile  upsert the current user's profile fields
// ---------------------------------------------------------------------------
export const PATCH = withHandler(async (request: NextRequest) => {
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

  const parsed = profileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", fields: parsed.error.flatten().fieldErrors },
      { status: 422 }
    );
  }

  const profile = await prisma.profile.upsert({
    where: { userId: user.id },
    update: parsed.data,
    create: { userId: user.id, ...parsed.data },
    select: profileSelect,
  });

  return NextResponse.json({ profile });
});
