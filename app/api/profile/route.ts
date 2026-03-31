import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

// ---------------------------------------------------------------------------
// Validation schema
// ---------------------------------------------------------------------------
const profileSchema = z.object({
  firstName: z.string().min(1, "First name is required").max(50).optional(),
  lastName: z.string().min(1, "Last name is required").max(50).optional(),
  headline: z.string().max(120, "Headline must be 120 characters or fewer").optional(),
  phone: z.string().max(30).optional(),
  location: z.string().max(200).optional(),
  linkedIn: z.string().max(300).optional(),
  website: z.string().max(300).optional(),
  summary: z.string().max(2000).optional(),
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
};

// ---------------------------------------------------------------------------
// GET /api/profile  return the current user's profile fields
// ---------------------------------------------------------------------------
export async function GET() {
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

  // Also return the user's email from the User table (for display on profile/settings)
  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { email: true },
  });

  return NextResponse.json({
    profile: profile ?? null,
    email: dbUser?.email ?? user.email ?? null,
  });
}

// ---------------------------------------------------------------------------
// PATCH /api/profile  upsert the current user's profile fields
// ---------------------------------------------------------------------------
export async function PATCH(request: NextRequest) {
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
}
