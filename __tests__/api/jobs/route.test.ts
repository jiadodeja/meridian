/**
 * Unit tests for /api/jobs (GET, POST, PATCH)
 */

import { NextRequest } from "next/server";
import { GET, POST, PATCH } from "@/app/api/jobs/route";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const USER_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const JOB_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";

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
const mockJobCreate = jest.fn();
const mockJobUpdate = jest.fn();
const mockStageHistoryCreate = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    job: {
      findMany: (...args: unknown[]) => mockJobFindMany(...args),
      findFirst: (...args: unknown[]) => mockJobFindFirst(...args),
      create: (...args: unknown[]) => mockJobCreate(...args),
      update: (...args: unknown[]) => mockJobUpdate(...args),
    },
    jobStageHistory: {
      create: (...args: unknown[]) => mockStageHistoryCreate(...args),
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

function makeRequest(method: string, body?: unknown): NextRequest {
  return new NextRequest("http://localhost/api/jobs", {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

const baseJob = {
  id: JOB_ID,
  title: "Software Engineer",
  company: "Acme Corp",
  location: "New York, NY",
  stage: "Interested",
  priority: false,
  deadline: null,
  appliedAt: null,
  updatedAt: new Date().toISOString(),
  createdAt: new Date().toISOString(),
};

// ---------------------------------------------------------------------------
// GET /api/jobs
// ---------------------------------------------------------------------------
describe("GET /api/jobs", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await GET();
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe("Unauthorized");
  });

  it("returns jobs array for authenticated user", async () => {
    auth();
    mockJobFindMany.mockResolvedValue([baseJob]);
    const res = await GET();
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.jobs).toHaveLength(1);
    expect(json.jobs[0].id).toBe(JOB_ID);
  });

  it("scopes query to current user", async () => {
    auth();
    mockJobFindMany.mockResolvedValue([]);
    await GET();
    expect(mockJobFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER_ID } })
    );
  });

  it("returns empty array when user has no jobs", async () => {
    auth();
    mockJobFindMany.mockResolvedValue([]);
    const res = await GET();
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.jobs).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// POST /api/jobs
// ---------------------------------------------------------------------------
describe("POST /api/jobs", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await POST(makeRequest("POST", { title: "SWE", company: "Acme" }));
    expect(res.status).toBe(401);
  });

  it("returns 422 when title is missing", async () => {
    auth();
    const res = await POST(makeRequest("POST", { company: "Acme" }));
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe("Validation failed");
  });

  it("returns 422 when company is missing", async () => {
    auth();
    const res = await POST(makeRequest("POST", { title: "SWE" }));
    expect(res.status).toBe(422);
  });

  it("returns 400 on malformed JSON", async () => {
    auth();
    const req = new NextRequest("http://localhost/api/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{ bad json",
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Invalid JSON body");
  });

  it("creates a job with default stage Interested when stage omitted", async () => {
    auth();
    mockJobCreate.mockResolvedValue({ ...baseJob, stage: "Interested" });
    const res = await POST(makeRequest("POST", { title: "SWE", company: "Acme" }));
    const json = await res.json();
    expect(res.status).toBe(201);
    expect(json.job.stage).toBe("Interested");
  });

  it("creates a job with the specified stage", async () => {
    auth();
    mockJobCreate.mockResolvedValue({ ...baseJob, stage: "Applied" });
    const res = await POST(
      makeRequest("POST", { title: "SWE", company: "Acme", stage: "Applied" })
    );
    const json = await res.json();
    expect(res.status).toBe(201);
    expect(json.job.stage).toBe("Applied");
  });

  it("seeds an initial stage history row on creation", async () => {
    auth();
    mockJobCreate.mockResolvedValue(baseJob);
    mockStageHistoryCreate.mockResolvedValue({});
    await POST(makeRequest("POST", { title: "SWE", company: "Acme" }));
    // Stage history is written as a separate call after job.create
    expect(mockStageHistoryCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          jobId: JOB_ID,
          fromStage: null,
          toStage: "Interested",
        }),
      })
    );
  });

  it("returns 422 for invalid stage value", async () => {
    auth();
    const res = await POST(
      makeRequest("POST", { title: "SWE", company: "Acme", stage: "NotAStage" })
    );
    expect(res.status).toBe(422);
  });
});

// ---------------------------------------------------------------------------
// PATCH /api/jobs
// ---------------------------------------------------------------------------
describe("PATCH /api/jobs", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await PATCH(makeRequest("PATCH", { id: JOB_ID, title: "New Title" }));
    expect(res.status).toBe(401);
  });

  it("returns 422 when id is missing", async () => {
    auth();
    const res = await PATCH(makeRequest("PATCH", { title: "New Title" }));
    expect(res.status).toBe(422);
  });

  it("returns 404 when job does not belong to user", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await PATCH(makeRequest("PATCH", { id: JOB_ID, title: "New Title" }));
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("Job not found");
  });

  it("updates a job successfully", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ ...baseJob, stage: "Interested" });
    const updated = { ...baseJob, title: "Staff Engineer" };
    mockJobUpdate.mockResolvedValue(updated);
    const res = await PATCH(makeRequest("PATCH", { id: JOB_ID, title: "Staff Engineer" }));
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.job.title).toBe("Staff Engineer");
  });

  it("records a stage history row when stage changes", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ ...baseJob, stage: "Interested" });
    mockJobUpdate.mockResolvedValue({ ...baseJob, stage: "Applied" });
    mockStageHistoryCreate.mockResolvedValue({});
    await PATCH(makeRequest("PATCH", { id: JOB_ID, stage: "Applied" }));
    expect(mockStageHistoryCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ fromStage: "Interested", toStage: "Applied" }),
      })
    );
  });

  it("does NOT record a stage history row when stage is unchanged", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ ...baseJob, stage: "Interested" });
    mockJobUpdate.mockResolvedValue(baseJob);
    await PATCH(makeRequest("PATCH", { id: JOB_ID, stage: "Interested" }));
    expect(mockStageHistoryCreate).not.toHaveBeenCalled();
  });

  it("converts deadline string to Date when provided", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ ...baseJob, stage: "Interested" });
    mockJobUpdate.mockResolvedValue(baseJob);
    await PATCH(makeRequest("PATCH", { id: JOB_ID, deadline: "2026-12-31" }));
    expect(mockJobUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ deadline: expect.any(Date) }),
      })
    );
  });
});
