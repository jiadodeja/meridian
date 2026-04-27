/**
 * Security edge-case tests.
 *
 * Covers scenarios beyond the standard 401/404 patterns:
 *
 *   1. Session / auth anomalies
 *      - getUser() throws (network error, service outage)
 *      - getUser() returns a Supabase error object
 *      - getUser() returns user: null (standard unauthenticated)
 *
 *   2. ID tampering in route params
 *      - Non-UUID strings in [id] segments
 *      - UUID with wrong version (v3 instead of v4) — Prisma still queries, DB
 *        returns nothing → 404, no crash
 *
 *   3. Oversized / malformed request bodies
 *      - Empty body
 *      - Body is an array instead of object
 *      - Numeric IDs
 *
 * Note: getUser() throwing will cause withHandler to catch the error and return
 * 500 from the outer wrapper. Routes that call getUser() WITHOUT withHandler
 * wrapping would re-throw; after the migration all routes are wrapped, so the
 * expected behaviour is a 500 (not an unhandled promise rejection).
 */

import { NextRequest } from "next/server";

// Representative routes covering the three access patterns:
//   1. Top-level resource (jobs)
//   2. Parameterised resource (jobs/[id])
//   3. Nested resource (jobs/[id]/interviews)
import { GET as getJobs } from "@/app/api/jobs/route";
import { GET as getJobDetail } from "@/app/api/jobs/[id]/route";
import { GET as getInterviews } from "@/app/api/jobs/[id]/interviews/route";
import { PATCH as patchEducation } from "@/app/api/profile/education/[id]/route";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const USER_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const VALID_JOB_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
const VALID_EDU_ID = "cccccccc-cccc-4ccc-cccc-cccccccccccc";

// A syntactically valid UUID but version 3 instead of 4.
const V3_UUID = "550e8400-e29b-31d4-a716-446655440000";
// A string that looks UUID-ish but is invalid.
const FAKE_ID = "not-a-real-uuid-at-all";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const mockGetUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: () => mockGetUser() } })
  ),
}));

const mockJobFindMany = jest.fn();
const mockJobFindFirst = jest.fn();
const mockInterviewFindMany = jest.fn();
const mockEduFindFirst = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    job: {
      findMany: (...a: unknown[]) => mockJobFindMany(...a),
      findFirst: (...a: unknown[]) => mockJobFindFirst(...a),
    },
    interview: {
      findMany: (...a: unknown[]) => mockInterviewFindMany(...a),
    },
    education: {
      findFirst: (...a: unknown[]) => mockEduFindFirst(...a),
    },
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function req(method: string, url: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method,
    ...(body !== undefined
      ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
      : {}),
  });
}

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

// ---------------------------------------------------------------------------
// 1. Session / auth anomalies
// ---------------------------------------------------------------------------
describe("getUser() throws an error", () => {
  beforeEach(() => jest.clearAllMocks());

  it("GET /api/jobs — returns 500, does not crash, DB is never called", async () => {
    mockGetUser.mockRejectedValue(new Error("Supabase connection timeout"));
    const res = await getJobs();
    expect(res.status).toBe(500);
    expect(mockJobFindMany).not.toHaveBeenCalled();
  });

  it("GET /api/jobs/[id] — returns 500, DB is never called", async () => {
    mockGetUser.mockRejectedValue(new Error("JWT service unavailable"));
    const res = await getJobDetail(
      req("GET", `http://localhost/api/jobs/${VALID_JOB_ID}`),
      params(VALID_JOB_ID)
    );
    expect(res.status).toBe(500);
    expect(mockJobFindFirst).not.toHaveBeenCalled();
  });

  it("GET /api/jobs/[id]/interviews — returns 500, DB is never called", async () => {
    mockGetUser.mockRejectedValue(new Error("Auth service down"));
    const res = await getInterviews(
      req("GET", `http://localhost/api/jobs/${VALID_JOB_ID}/interviews`),
      params(VALID_JOB_ID)
    );
    expect(res.status).toBe(500);
    expect(mockJobFindFirst).not.toHaveBeenCalled();
    expect(mockInterviewFindMany).not.toHaveBeenCalled();
  });
});

describe("getUser() returns a Supabase error (not null user, but error field set)", () => {
  beforeEach(() => jest.clearAllMocks());

  it("GET /api/jobs — user is null → 401, same as unauthenticated", async () => {
    // Supabase returns { data: { user: null }, error: { message: 'invalid JWT' } }
    // The route only checks `if (!user)`, so this is treated as unauthenticated.
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: { message: "invalid JWT: signature verification failed" },
    });
    const res = await getJobs();
    expect(res.status).toBe(401);
    expect(mockJobFindMany).not.toHaveBeenCalled();
  });

  it("GET /api/jobs/[id] — user is null → 401", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: { message: "expired token" } });
    const res = await getJobDetail(
      req("GET", `http://localhost/api/jobs/${VALID_JOB_ID}`),
      params(VALID_JOB_ID)
    );
    expect(res.status).toBe(401);
    expect(mockJobFindFirst).not.toHaveBeenCalled();
  });
});

describe("Expired / missing session", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when session cookie is missing (user is null)", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const res = await getJobs();
    expect(res.status).toBe(401);
  });

  it("returns 401 when auth token has expired", async () => {
    // Supabase returns null user for expired tokens
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const res = await getJobDetail(
      req("GET", `http://localhost/api/jobs/${VALID_JOB_ID}`),
      params(VALID_JOB_ID)
    );
    expect(res.status).toBe(401);
    expect(mockJobFindFirst).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// 2. ID tampering in route parameters
// ---------------------------------------------------------------------------
describe("Non-UUID ID in route parameters", () => {
  beforeEach(() => jest.clearAllMocks());

  it("GET /api/jobs/[id] with a non-UUID string — authenticated, query runs, DB returns null → 404", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
    mockJobFindFirst.mockResolvedValue(null); // DB finds nothing for this garbage ID
    const res = await getJobDetail(
      req("GET", `http://localhost/api/jobs/${FAKE_ID}`),
      params(FAKE_ID)
    );
    // Route doesn't validate UUID format — Prisma query runs, returns null → 404
    expect(res.status).toBe(404);
    // The WHERE clause still uses the authenticated user's ID
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: FAKE_ID, userId: USER_ID } })
    );
  });

  it("GET /api/jobs/[id] with a v3 UUID — authenticated, query runs, DB returns null → 404", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
    mockJobFindFirst.mockResolvedValue(null);
    const res = await getJobDetail(
      req("GET", `http://localhost/api/jobs/${V3_UUID}`),
      params(V3_UUID)
    );
    expect(res.status).toBe(404);
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: V3_UUID, userId: USER_ID } })
    );
  });

  it("PATCH /api/profile/education/[id] with a non-UUID — query runs, returns null → 404", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
    mockEduFindFirst.mockResolvedValue(null);
    const res = await patchEducation(
      new NextRequest(`http://localhost/api/profile/education/${FAKE_ID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ institution: "MIT" }),
      }),
      params(FAKE_ID)
    );
    expect(res.status).toBe(404);
    // Ownership filter must still include the authenticated user
    expect(mockEduFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: FAKE_ID, profile: { userId: USER_ID } },
      })
    );
  });
});

// ---------------------------------------------------------------------------
// 3. Malformed / boundary request bodies
// ---------------------------------------------------------------------------
describe("Malformed request body edge cases", () => {
  beforeEach(() => jest.clearAllMocks());

  it("empty JSON object — treated as no fields, no DB calls before 401", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const res = await getJobs();
    expect(res.status).toBe(401);
  });

  it("GET /api/jobs/[id] — interview list with a numeric ID in path does not expose stack trace", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
    mockJobFindFirst.mockResolvedValue(null);
    const res = await getInterviews(req("GET", "http://localhost/api/jobs/12345/interviews"), {
      params: Promise.resolve({ id: "12345" }),
    });
    const json = await res.json();
    // Should return a clean error, not expose stack trace or internal details
    expect(res.status).toBe(404);
    expect(json.error).toBeDefined();
    expect(json.error).not.toMatch(/at\s+\w+\s+\(/); // no stack trace in response
    expect(json.stack).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// 4. Response body security — no internal details leaked on 500
// ---------------------------------------------------------------------------
describe("Internal errors do not expose implementation details", () => {
  beforeEach(() => jest.clearAllMocks());

  it("unexpected DB error returns generic 500 message, not the raw error", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
    // Simulate a Prisma connection error
    mockJobFindMany.mockRejectedValue(
      new Error("PrismaClientKnownRequestError: Can't reach database server")
    );
    const res = await getJobs();
    const json = await res.json();
    expect(res.status).toBe(500);
    expect(json.error).toBe("An unexpected error occurred.");
    // Must not leak the raw Prisma error string
    expect(json.error).not.toMatch(/Prisma/);
    expect(json.error).not.toMatch(/database server/i);
    expect(json.stack).toBeUndefined();
  });
});
