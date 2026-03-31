/**
 * Unit tests for POST /api/auth/forgot-password
 *
 * Strategy: mock Supabase so tests run without a real database.
 * Tests cover: happy path, validation errors, malformed body.
 * Note: we always return success regardless of whether the email exists
 * to avoid leaking account information — tests verify this behavior.
 */

import { NextRequest } from "next/server";
import { POST } from "@/app/api/auth/forgot-password/route";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const mockResetPasswordForEmail = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({
      auth: {
        resetPasswordForEmail: (...args: unknown[]) => mockResetPasswordForEmail(...args),
      },
    })
  ),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makeRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/auth/forgot-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("POST /api/auth/forgot-password", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 200 for a valid email (happy path)", async () => {
    mockResetPasswordForEmail.mockResolvedValue({ error: null });

    const res = await POST(makeRequest({ email: "user@example.com" }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.message).toBeDefined();
    expect(mockResetPasswordForEmail).toHaveBeenCalledWith(
      "user@example.com",
      expect.objectContaining({ redirectTo: expect.stringContaining("/api/auth/callback") })
    );
  });

  it("returns 200 even when email does not exist — never leaks account info", async () => {
    mockResetPasswordForEmail.mockResolvedValue({
      error: { message: "User not found" },
    });

    const res = await POST(makeRequest({ email: "nonexistent@example.com" }));

    expect(res.status).toBe(200);
  });

  it("returns 422 for invalid email format", async () => {
    const res = await POST(makeRequest({ email: "not-an-email" }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.email).toBeDefined();
  });

  it("returns 422 when email is missing", async () => {
    const res = await POST(makeRequest({}));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.email).toBeDefined();
  });

  it("returns 400 for malformed JSON body", async () => {
    const req = new NextRequest("http://localhost/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not-valid-json",
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});
