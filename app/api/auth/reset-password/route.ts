import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { withHandler } from "@/lib/api";

// ---------------------------------------------------------------------------
// Validation schema
// ---------------------------------------------------------------------------
const resetPasswordSchema = z.object({
  password: z.string().min(8, "Password must be at least 8 characters"),
});

// ---------------------------------------------------------------------------
// POST /api/auth/reset-password
// ---------------------------------------------------------------------------
export const POST = withHandler(async (request: NextRequest) => {
  // 1. Parse request body
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  // 2. Validate
  const parsed = resetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed",
        fields: parsed.error.flatten().fieldErrors,
      },
      { status: 422 }
    );
  }

  const { password } = parsed.data;

  // 3. Update password — session was established via /api/auth/callback
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.updateUser({ password });

  if (!data.user && error) {
    return NextResponse.json(
      { error: "Failed to update password. Your reset link may have expired." },
      { status: 400 }
    );
  }

  await supabase.auth.signOut();
  return NextResponse.json({ message: "Password updated successfully." }, { status: 200 });
});
