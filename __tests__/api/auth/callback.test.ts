/**
 * Unit tests for GET /api/auth/callback
 *
 * Strategy: mock Supabase so tests run without a real database.
 * Tests cover: happy path, missing code, expired/invalid code.
 */

import { NextRequest } from "next/server";
import { GET } from "@/app/api/auth/callback/route";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const mockExchangeCodeForSession = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({
      auth: {
        exchangeCodeForSession: (...args: unknown[]) => mockExchangeCodeForSession(...args),
      },
    })
  ),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makeRequest(code?: string): NextRequest {
  const url = code
    ? `http://localhost/api/auth/callback?code=${code}`
    : `http://localhost/api/auth/callback`;
  return new NextRequest(url, { method: "GET" });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("GET /api/auth/callback", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("exchanges code for session and redirects to reset-password (happy path)", async () => {
    mockExchangeCodeForSession.mockResolvedValue({ error: null });

    const res = await GET(makeRequest("valid-code-123"));

    expect(mockExchangeCodeForSession).toHaveBeenCalledWith("valid-code-123");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/reset-password");
  });

  it("redirects to login with missing_code error when no code is present", async () => {
    const res = await GET(makeRequest());

    expect(mockExchangeCodeForSession).not.toHaveBeenCalled();
    expect(res.status).toBe(307);

    expect(res.headers.get("location")).toContain("/login?error=missing_code");
  });

  it("redirects to login with expired_link error when code is invalid or expired", async () => {
    mockExchangeCodeForSession.mockResolvedValue({
      error: { message: "Token has expired or is invalid" },
    });

    const res = await GET(makeRequest("expired-code-123"));

    expect(res.status).toBe(307);

    expect(res.headers.get("location")).toContain("/login?error=expired_link");
  });
});
