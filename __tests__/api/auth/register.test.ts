/**
 * Unit tests for POST /api/auth/register
 *
 * Strategy: mock Supabase and Prisma so tests run without a real database.
 * Each test covers a distinct behavior: happy path, validation errors,
 * duplicate email, DB failure, and malformed body.
 */

import { NextRequest } from "next/server";
import { POST } from "@/app/api/auth/register/route";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

// Mock Prisma singleton
const mockUserCreate = jest.fn();
const mockProfileCreate = jest.fn();
jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      create: (...args: unknown[]) => mockUserCreate(...args),
    },
    profile: {
      create: (...args: unknown[]) => mockProfileCreate(...args),
    },
  },
}));

// Mock Supabase server client
const mockSignUp = jest.fn();
const mockSignIn = jest.fn();
const mockDeleteUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({
      auth: {
        signUp: (...args: unknown[]) => mockSignUp(...args),
        signInWithPassword: (...args: unknown[]) => mockSignIn(...args),
        admin: {
          deleteUser: (...args: unknown[]) => mockDeleteUser(...args),
        },
      },
    })
  ),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makeRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// Real UUID v4 values — required because the route validates UUID format
// before writing to the database.
const VALID_UUID_1 = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const VALID_UUID_2 = "6ba7b810-9dad-41d1-80b4-00c04fd430c8";

const validBody = {
  firstName: "Jane",
  lastName: "Smith",
  email: "jane@example.com",
  password: "securepassword123",
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("POST /api/auth/register", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Happy path
  it("returns 201 and creates user when input is valid", async () => {
    mockSignUp.mockResolvedValue({
      data: { user: { id: VALID_UUID_1 }, session: { access_token: "token" } },
      error: null,
    });
    mockUserCreate.mockResolvedValue({ id: VALID_UUID_1 });
    mockProfileCreate.mockResolvedValue({ id: VALID_UUID_1 });

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.message).toBe("Account created successfully.");
    expect(mockSignUp).toHaveBeenCalledTimes(1);
    expect(mockUserCreate).toHaveBeenCalledTimes(1);
  });

  // Validation — missing required fields
  it("returns 422 when required fields are missing", async () => {
    const res = await POST(makeRequest({ email: "jane@example.com" }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.error).toBe("Validation failed");
    expect(json.fields).toBeDefined();
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  // Validation — invalid email
  it("returns 422 when email is invalid", async () => {
    const res = await POST(makeRequest({ ...validBody, email: "not-an-email" }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.email).toBeDefined();
  });

  // Validation — password too short
  it("returns 422 when password is too short", async () => {
    const res = await POST(makeRequest({ ...validBody, password: "short" }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.password).toBeDefined();
  });

  // Supabase error — email already in use
  it("returns 400 when Supabase reports email already in use", async () => {
    mockSignUp.mockResolvedValue({
      data: { user: null },
      error: { message: "User already registered" },
    });

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(400);
    // Route normalises the Supabase message to a user-friendly string
    expect(json.error).toBe("An account with this email already exists.");
    expect(mockUserCreate).not.toHaveBeenCalled();
  });

  // DB failure — rolls back Supabase user
  it("returns 500 and deletes Supabase user when DB write fails", async () => {
    mockSignUp.mockResolvedValue({
      data: { user: { id: VALID_UUID_2 }, session: { access_token: "token" } },
      error: null,
    });
    mockUserCreate.mockRejectedValue(new Error("DB connection error"));
    mockDeleteUser.mockResolvedValue({});

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.error).toBe("Failed to create account. Please try again.");
    expect(mockDeleteUser).toHaveBeenCalledWith(VALID_UUID_2);
  });

  // Malformed body
  it("returns 400 when body is not valid JSON", async () => {
    const req = new NextRequest("http://localhost/api/auth/register", {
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
