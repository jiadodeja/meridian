/**
 * Unit tests for POST /api/auth/reset-password
 *
 * Strategy: mock Supabase so tests run without a real database.
 * Tests cover: happy path, validation errors, expired token, malformed body.
 */

import { NextRequest } from "next/server";
import { POST } from "@/app/api/auth/reset-password/route";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const mockUpdateUser = jest.fn();
const mockSignOut = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({
      auth: {
        updateUser: (...args: unknown[]) => mockUpdateUser(...args),
        signOut: (...args: unknown[]) => mockSignOut(...args),
      },
    })
  ),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makeRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/auth/reset-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("POST /api/auth/reset-password", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 200 on successful password update (happy path)", async () => {
    mockUpdateUser.mockResolvedValue({ data: { user: { id: "test-user-id" } }, error: null });
    mockSignOut.mockResolvedValue({});

    const res = await POST(makeRequest({ password: "newpassword123" }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.message).toBeDefined();
    expect(mockUpdateUser).toHaveBeenCalledWith({ password: "newpassword123" });
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it("returns 422 when password is too short", async () => {
    const res = await POST(makeRequest({ password: "short" }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.password).toBeDefined();
  });

  it("returns 422 when password is missing", async () => {
    const res = await POST(makeRequest({}));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.password).toBeDefined();
  });

  it("returns 400 when reset token is expired or invalid", async () => {
    mockUpdateUser.mockResolvedValue({
      data: { user: null },
      error: { message: "Token has expired or is invalid" },
    });
    const res = await POST(makeRequest({ password: "newpassword123" }));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toBeDefined();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it("returns 400 for malformed JSON body", async () => {
    const req = new NextRequest("http://localhost/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not-valid-json",
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});
