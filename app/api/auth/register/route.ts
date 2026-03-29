import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

// ---------------------------------------------------------------------------
// Validation schema
// ---------------------------------------------------------------------------
const registerSchema = z.object({
  firstName: z.string().min(1, "First name is required").max(50),
  lastName: z.string().min(1, "Last name is required").max(50),
  email: z.string().email("Invalid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(72, "Password must be at most 72 characters"),
});

export type RegisterInput = z.infer<typeof registerSchema>;

// UUID v4 pattern
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// ---------------------------------------------------------------------------
// POST /api/auth/register
// ---------------------------------------------------------------------------
export async function POST(request: NextRequest) {
  // 1. Parse and validate request body.
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed",
        fields: parsed.error.flatten().fieldErrors,
      },
      { status: 422 }
    );
  }

  const { firstName, lastName, email, password } = parsed.data;

  // 2. Create the user in Supabase Auth.
  const supabase = await createSupabaseServerClient();
  const { data: authData, error: authError } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { first_name: firstName, last_name: lastName },
    },
  });

  if (authError) {
    const message = authError.message.toLowerCase().includes("already registered")
      ? "An account with this email already exists."
      : authError.message;
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (!authData.user) {
    return NextResponse.json({ error: "Registration failed. Please try again." }, { status: 500 });
  }

  const userId = authData.user.id;
  const hasSession = !!authData.session;
  const isValidUuid = UUID_REGEX.test(userId);

  console.log(
    "[register] userId:",
    userId,
    "| hasSession:",
    hasSession,
    "| isValidUuid:",
    isValidUuid
  );

  if (!isValidUuid) {
    console.log("[register] Skipping DB write — not a valid UUID.");
    return NextResponse.json(
      { message: "Account created successfully.", requiresEmailConfirmation: true },
      { status: 201 }
    );
  }

  // 3. Write User row first, then Profile separately, so we can pinpoint errors.
  try {
    console.log("[register] Writing User row — id:", userId, "email:", email);
    await prisma.user.create({
      data: { id: userId, email },
    });
    console.log("[register] User row created OK");
  } catch (dbError) {
    console.error("[register] User create failed:", dbError);
    await supabase.auth.admin.deleteUser(userId);
    return NextResponse.json(
      { error: "Failed to create account. Please try again." },
      { status: 500 }
    );
  }

  try {
    console.log("[register] Writing Profile row — userId:", userId);
    await prisma.profile.create({
      data: { userId, firstName, lastName },
    });
    console.log("[register] Profile row created OK");
  } catch (dbError) {
    console.error("[register] Profile create failed:", dbError);
    // User row exists but profile failed — still a partial account, log but don't block
    return NextResponse.json(
      { error: "Failed to create account. Please try again." },
      { status: 500 }
    );
  }

  // 4. Auto sign-in to set the session cookie.
  if (!hasSession) {
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (signInError) {
      console.error("[register] Auto sign-in failed:", signInError.message);
    }
  }

  return NextResponse.json(
    { message: "Account created successfully.", requiresEmailConfirmation: false },
    { status: 201 }
  );
}
