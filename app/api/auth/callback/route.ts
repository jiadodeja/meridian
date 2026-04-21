import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { withHandler } from "@/lib/api";

// ---------------------------------------------------------------------------
// GET /api/auth/callback
// Supabase redirects here after the user clicks the password reset email link.
// Exchanges the one-time code for a session, then sends the user to the
// reset-password page with an active session in their cookies.
// ---------------------------------------------------------------------------
export const GET = withHandler(async (request: NextRequest) => {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=missing_code", request.url));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(new URL("/login?error=expired_link", request.url));
  }

  return NextResponse.redirect(new URL("/reset-password", request.url));
});
