/**
 * Unit tests for POST /api/jobs/[id]/documents
 */

import { NextRequest } from "next/server";
import { POST } from "@/app/api/jobs/[id]/documents/route";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const USER_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const JOB_ID = "job-abc-123";

const mockGetUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: () => mockGetUser() } })
  ),
}));

const mockJobFindFirst = jest.fn();
const mockTransaction = jest.fn();
jest.mock("@/lib/prisma", () => ({
  prisma: {
    job: { findFirst: (...args: unknown[]) => mockJobFindFirst(...args) },
    $transaction: (fn: (tx: unknown) => unknown) => mockTransaction(fn),
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function authenticatedUser() {
  mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
}

function unauthenticatedUser() {
  mockGetUser.mockResolvedValue({ data: { user: null } });
}

function makeRequest(body: unknown): NextRequest {
  return new NextRequest(`http://localhost/api/jobs/${JOB_ID}/documents`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeParams() {
  return { params: Promise.resolve({ id: JOB_ID }) };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("POST /api/jobs/[id]/documents", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await POST(
      makeRequest({ name: "Resume", type: "resume", content: "text" }),
      makeParams()
    );
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockJobFindFirst).not.toHaveBeenCalled();
  });

  it("returns 404 when job does not belong to user", async () => {
    authenticatedUser();
    mockJobFindFirst.mockResolvedValue(null);

    const res = await POST(
      makeRequest({ name: "Resume", type: "resume", content: "text" }),
      makeParams()
    );
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json.error).toBe("Job not found");
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("returns 400 when name is missing", async () => {
    authenticatedUser();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });

    const res = await POST(makeRequest({ type: "resume", content: "text" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/required/i);
  });

  it("returns 400 when type is missing", async () => {
    authenticatedUser();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });

    const res = await POST(makeRequest({ name: "Resume", content: "text" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/required/i);
  });

  it("returns 400 when content is missing", async () => {
    authenticatedUser();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });

    const res = await POST(makeRequest({ name: "Resume", type: "resume" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/required/i);
  });

  it("returns 400 when content exceeds 100,000 characters", async () => {
    authenticatedUser();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });

    const res = await POST(
      makeRequest({ name: "Resume", type: "resume", content: "x".repeat(100_001) }),
      makeParams()
    );
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/exceeds/i);
  });

  it("returns 201 and calls transaction on valid input", async () => {
    authenticatedUser();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });

    const mockDoc = { id: "doc-1", name: "Resume", type: "resume" };
    const mockVersion = { id: "ver-1", label: "v1", status: "Draft" };
    mockTransaction.mockImplementation(async (fn: (tx: unknown) => unknown) => {
      const tx = {
        document: { create: jest.fn().mockResolvedValue(mockDoc) },
        documentVersion: { create: jest.fn().mockResolvedValue(mockVersion) },
        jobDocumentLink: { create: jest.fn().mockResolvedValue({}) },
      };
      return fn(tx);
    });

    const res = await POST(
      makeRequest({ name: "Resume", type: "resume", content: "Resume content here" }),
      makeParams()
    );
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.document).toEqual(mockDoc);
    expect(json.version).toEqual(mockVersion);
  });

  it("scopes job ownership check to authenticated user", async () => {
    authenticatedUser();
    mockJobFindFirst.mockResolvedValue(null);

    await POST(makeRequest({ name: "Resume", type: "resume", content: "text" }), makeParams());

    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_ID } })
    );
  });

  it("returns 500 when transaction throws", async () => {
    authenticatedUser();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockTransaction.mockRejectedValue(new Error("DB error"));

    const res = await POST(
      makeRequest({ name: "Resume", type: "resume", content: "text" }),
      makeParams()
    );
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.error).toMatch(/failed to save/i);
  });
});
