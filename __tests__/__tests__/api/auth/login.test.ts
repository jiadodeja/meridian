/**
 * Unit tests for POST /api/auth/login
 */

import { NextRequest } from "next/server";
import { POST } from "@/app/api/auth/login/route";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const mockSignIn = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({
      auth: {
        signInWithPassword: (...args: unknown[]) => mockSignIn(...args),
      },
    })
  ),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makeRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const validBody = {
  email: "jane@example.com",
  password: "securepassword123",
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("POST /api/auth/login", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Happy path
  it("returns 200 when credentials are valid", async () => {
    mockSignIn.mockResolvedValue({ error: null });

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.message).toBe("Signed in successfully.");
    expect(mockSignIn).toHaveBeenCalledTimes(1);
  });

  // Wrong credentials
  it("returns 401 when Supabase rejects credentials", async () => {
    mockSignIn.mockResolvedValue({
      error: { message: "Invalid login credentials" },
    });

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(401);
    // Must use generic message — never leak whether email exists
    expect(json.error).toBe("Invalid email or password.");
  });

  // Validation — missing email
  it("returns 422 when email is missing", async () => {
    const res = await POST(makeRequest({ password: "securepassword123" }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.email).toBeDefined();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  // Validation — invalid email format
  it("returns 422 when email format is invalid", async () => {
    const res = await POST(makeRequest({ ...validBody, email: "not-an-email" }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.email).toBeDefined();
  });

  // Validation — missing password
  it("returns 422 when password is missing", async () => {
    const res = await POST(makeRequest({ email: "jane@example.com" }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.password).toBeDefined();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  // Malformed body
  it("returns 400 when body is not valid JSON", async () => {
    const req = new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not json {{{",
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toBe("Invalid JSON body");
  });
});
