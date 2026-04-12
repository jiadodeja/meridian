/**
 * Unit tests for /api/jobs/[id]/interviews (GET, POST, PATCH, DELETE)
 */

import { NextRequest } from "next/server";
import { GET, POST, PATCH, DELETE } from "@/app/api/jobs/[id]/interviews/route";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const USER_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const JOB_ID = "eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee";
const INT_ID = "ffffffff-ffff-4fff-ffff-ffffffffffff";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const mockGetUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: () => mockGetUser() } })
  ),
}));

const mockJobFindFirst = jest.fn();
const mockInterviewFindMany = jest.fn();
const mockInterviewFindFirst = jest.fn();
const mockInterviewCreate = jest.fn();
const mockInterviewUpdate = jest.fn();
const mockInterviewDelete = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    job: { findFirst: (...args: unknown[]) => mockJobFindFirst(...args) },
    interview: {
      findMany: (...args: unknown[]) => mockInterviewFindMany(...args),
      findFirst: (...args: unknown[]) => mockInterviewFindFirst(...args),
      create: (...args: unknown[]) => mockInterviewCreate(...args),
      update: (...args: unknown[]) => mockInterviewUpdate(...args),
      delete: (...args: unknown[]) => mockInterviewDelete(...args),
    },
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function auth() {
  mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
}

function unauth() {
  mockGetUser.mockResolvedValue({ data: { user: null } });
}

function makeParams() {
  return { params: Promise.resolve({ id: JOB_ID }) };
}

function makeRequest(method: string, body?: unknown): NextRequest {
  return new NextRequest(`http://localhost/api/jobs/${JOB_ID}/interviews`, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

const baseJob = { id: JOB_ID, userId: USER_ID };
const baseInterview = {
  id: INT_ID,
  jobId: JOB_ID,
  roundType: "Phone Screen",
  date: new Date("2026-04-01T10:00:00Z"),
  notes: null,
};

// ---------------------------------------------------------------------------
// GET /api/jobs/[id]/interviews
// ---------------------------------------------------------------------------
describe("GET /api/jobs/[id]/interviews", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await GET(makeRequest("GET"), makeParams());
    expect(res.status).toBe(401);
  });

  it("returns 404 when job not owned", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await GET(makeRequest("GET"), makeParams());
    expect(res.status).toBe(404);
  });

  it("returns all interviews for the job", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockInterviewFindMany.mockResolvedValue([baseInterview]);
    const res = await GET(makeRequest("GET"), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.interviews).toHaveLength(1);
    expect(json.interviews[0].roundType).toBe("Phone Screen");
  });
});

// ---------------------------------------------------------------------------
// POST /api/jobs/[id]/interviews
// ---------------------------------------------------------------------------
describe("POST /api/jobs/[id]/interviews", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await POST(
      makeRequest("POST", { roundType: "Technical", date: "2026-04-10T09:00:00Z" }),
      makeParams()
    );
    expect(res.status).toBe(401);
  });

  it("returns 404 when job not owned", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await POST(
      makeRequest("POST", { roundType: "Technical", date: "2026-04-10T09:00:00Z" }),
      makeParams()
    );
    expect(res.status).toBe(404);
  });

  it("returns 422 when roundType is missing", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    const res = await POST(makeRequest("POST", { date: "2026-04-10T09:00:00Z" }), makeParams());
    expect(res.status).toBe(422);
  });

  it("returns 422 when date is missing", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    const res = await POST(makeRequest("POST", { roundType: "Technical" }), makeParams());
    expect(res.status).toBe(422);
  });

  it("creates an interview and returns 201", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockInterviewCreate.mockResolvedValue(baseInterview);
    const res = await POST(
      makeRequest("POST", {
        roundType: "Phone Screen",
        date: "2026-04-01T10:00:00Z",
        notes: "Good call",
      }),
      makeParams()
    );
    const json = await res.json();
    expect(res.status).toBe(201);
    expect(json.interview.roundType).toBe("Phone Screen");
  });

  it("converts date string to Date object", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockInterviewCreate.mockResolvedValue(baseInterview);
    await POST(
      makeRequest("POST", { roundType: "Technical", date: "2026-04-10T09:00:00Z" }),
      makeParams()
    );
    expect(mockInterviewCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ date: expect.any(Date) }),
      })
    );
  });
});

// ---------------------------------------------------------------------------
// PATCH /api/jobs/[id]/interviews
// ---------------------------------------------------------------------------
describe("PATCH /api/jobs/[id]/interviews", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await PATCH(makeRequest("PATCH", { id: INT_ID }), makeParams());
    expect(res.status).toBe(401);
  });

  it("returns 422 when id is missing", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    const res = await PATCH(makeRequest("PATCH", { roundType: "Final" }), makeParams());
    expect(res.status).toBe(422);
  });

  it("returns 404 when interview not found for this job", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockInterviewFindFirst.mockResolvedValue(null);
    const res = await PATCH(makeRequest("PATCH", { id: INT_ID, roundType: "Final" }), makeParams());
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("Interview not found");
  });

  it("updates interview fields and returns the updated record", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockInterviewFindFirst.mockResolvedValue(baseInterview);
    mockInterviewUpdate.mockResolvedValue({ ...baseInterview, roundType: "Final" });
    const res = await PATCH(makeRequest("PATCH", { id: INT_ID, roundType: "Final" }), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.interview.roundType).toBe("Final");
  });
});

// ---------------------------------------------------------------------------
// DELETE /api/jobs/[id]/interviews
// ---------------------------------------------------------------------------
describe("DELETE /api/jobs/[id]/interviews", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await DELETE(makeRequest("DELETE", { id: INT_ID }), makeParams());
    expect(res.status).toBe(401);
  });

  it("returns 404 when job not owned", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await DELETE(makeRequest("DELETE", { id: INT_ID }), makeParams());
    expect(res.status).toBe(404);
  });

  it("returns 404 when interview not found for this job", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockInterviewFindFirst.mockResolvedValue(null);
    const res = await DELETE(makeRequest("DELETE", { id: INT_ID }), makeParams());
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("Interview not found");
  });

  it("deletes the interview and returns success", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockInterviewFindFirst.mockResolvedValue(baseInterview);
    mockInterviewDelete.mockResolvedValue(baseInterview);
    const res = await DELETE(makeRequest("DELETE", { id: INT_ID }), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(mockInterviewDelete).toHaveBeenCalledWith({ where: { id: INT_ID } });
  });
});
