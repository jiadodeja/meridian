import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Refreshes the Supabase session on every request so it never expires
 * mid-session. Also enforces route protection:
 *
 * - Unauthenticated users hitting any protected route are redirected to /login.
 * - Authenticated users hitting /register or /login are redirected to /dashboard.
 * - Root path / redirects to /dashboard (authenticated) or /login (unauthenticated).
 */
export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: object }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh session — do not remove this call.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  const redirect = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    return NextResponse.redirect(url);
  };

  // Root path — send to the right place immediately.
  if (pathname === "/") {
    return redirect(user ? "/dashboard" : "/login");
  }

  // Redirect unauthenticated users away from all protected routes.
  // Public paths: login, register, and auth API routes.
  const publicPaths = ["/login", "/register", "/api/auth/"];
  const isPublic = publicPaths.some((p) => pathname.startsWith(p));
  if (!user && !isPublic) {
    return redirect("/login");
  }

  // Redirect authenticated users away from auth pages.
  if (user && (pathname === "/register" || pathname === "/login")) {
    return redirect("/dashboard");
  }

  // Prevent bfcache from showing protected pages after logout.
  if (user) {
    supabaseResponse.headers.set("Cache-Control", "no-store");
  }

  return supabaseResponse;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
