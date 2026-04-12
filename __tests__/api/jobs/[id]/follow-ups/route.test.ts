/**
 * Unit tests for /api/jobs/[id]/follow-ups (GET, POST, PATCH, DELETE)
 */

import { NextRequest } from "next/server";
import { GET, POST, PATCH, DELETE } from "@/app/api/jobs/[id]/follow-ups/route";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const USER_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const JOB_ID = "11111111-1111-4111-1111-111111111111";
const FU_ID = "22222222-2222-4222-2222-222222222222";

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
const mockFollowUpFindMany = jest.fn();
const mockFollowUpFindFirst = jest.fn();
const mockFollowUpCreate = jest.fn();
const mockFollowUpUpdate = jest.fn();
const mockFollowUpDelete = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    job: { findFirst: (...args: unknown[]) => mockJobFindFirst(...args) },
    followUp: {
      findMany: (...args: unknown[]) => mockFollowUpFindMany(...args),
      findFirst: (...args: unknown[]) => mockFollowUpFindFirst(...args),
      create: (...args: unknown[]) => mockFollowUpCreate(...args),
      update: (...args: unknown[]) => mockFollowUpUpdate(...args),
      delete: (...args: unknown[]) => mockFollowUpDelete(...args),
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
  return new NextRequest(`http://localhost/api/jobs/${JOB_ID}/follow-ups`, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

const baseJob = { id: JOB_ID, userId: USER_ID };
const baseFollowUp = {
  id: FU_ID,
  jobId: JOB_ID,
  title: "Send thank you email",
  dueDate: new Date("2026-04-15"),
  notes: null,
  completedAt: null,
};

// ---------------------------------------------------------------------------
// GET /api/jobs/[id]/follow-ups
// ---------------------------------------------------------------------------
describe("GET /api/jobs/[id]/follow-ups", () => {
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

  it("returns all follow-ups for the job", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockFollowUpFindMany.mockResolvedValue([baseFollowUp]);
    const res = await GET(makeRequest("GET"), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.followUps).toHaveLength(1);
    expect(json.followUps[0].title).toBe("Send thank you email");
  });
});

// ---------------------------------------------------------------------------
// POST /api/jobs/[id]/follow-ups
// ---------------------------------------------------------------------------
describe("POST /api/jobs/[id]/follow-ups", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await POST(
      makeRequest("POST", { title: "Check in", dueDate: "2026-04-20" }),
      makeParams()
    );
    expect(res.status).toBe(401);
  });

  it("returns 404 when job not owned", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await POST(
      makeRequest("POST", { title: "Check in", dueDate: "2026-04-20" }),
      makeParams()
    );
    expect(res.status).toBe(404);
  });

  it("returns 422 when title is missing", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    const res = await POST(makeRequest("POST", { dueDate: "2026-04-20" }), makeParams());
    expect(res.status).toBe(422);
  });

  it("returns 422 when dueDate is missing", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    const res = await POST(makeRequest("POST", { title: "Check in" }), makeParams());
    expect(res.status).toBe(422);
  });

  it("creates a follow-up and returns 201", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockFollowUpCreate.mockResolvedValue(baseFollowUp);
    const res = await POST(
      makeRequest("POST", { title: "Send thank you email", dueDate: "2026-04-15" }),
      makeParams()
    );
    const json = await res.json();
    expect(res.status).toBe(201);
    expect(json.followUp.title).toBe("Send thank you email");
  });

  it("converts dueDate string to Date object", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockFollowUpCreate.mockResolvedValue(baseFollowUp);
    await POST(makeRequest("POST", { title: "Check in", dueDate: "2026-04-15" }), makeParams());
    expect(mockFollowUpCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ dueDate: expect.any(Date) }),
      })
    );
  });
});

// ---------------------------------------------------------------------------
// PATCH /api/jobs/[id]/follow-ups
// ---------------------------------------------------------------------------
describe("PATCH /api/jobs/[id]/follow-ups", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await PATCH(makeRequest("PATCH", { id: FU_ID }), makeParams());
    expect(res.status).toBe(401);
  });

  it("returns 422 when id is not a valid UUID", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    const res = await PATCH(makeRequest("PATCH", { id: "not-a-uuid" }), makeParams());
    expect(res.status).toBe(422);
  });

  it("returns 404 when follow-up not found for this job", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockFollowUpFindFirst.mockResolvedValue(null);
    const res = await PATCH(makeRequest("PATCH", { id: FU_ID, title: "Updated" }), makeParams());
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("Follow-up not found");
  });

  it("updates the follow-up title", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockFollowUpFindFirst.mockResolvedValue(baseFollowUp);
    mockFollowUpUpdate.mockResolvedValue({ ...baseFollowUp, title: "Updated title" });
    const res = await PATCH(
      makeRequest("PATCH", { id: FU_ID, title: "Updated title" }),
      makeParams()
    );
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.followUp.title).toBe("Updated title");
  });

  it("marks follow-up as completed by setting completedAt", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockFollowUpFindFirst.mockResolvedValue(baseFollowUp);
    mockFollowUpUpdate.mockResolvedValue({ ...baseFollowUp, completedAt: new Date() });
    await PATCH(makeRequest("PATCH", { id: FU_ID, completed: true }), makeParams());
    expect(mockFollowUpUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ completedAt: expect.any(Date) }),
      })
    );
  });

  it("unmarks completion by setting completedAt to null", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockFollowUpFindFirst.mockResolvedValue({ ...baseFollowUp, completedAt: new Date() });
    mockFollowUpUpdate.mockResolvedValue({ ...baseFollowUp, completedAt: null });
    await PATCH(makeRequest("PATCH", { id: FU_ID, completed: false }), makeParams());
    expect(mockFollowUpUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ completedAt: null }),
      })
    );
  });
});

// ---------------------------------------------------------------------------
// DELETE /api/jobs/[id]/follow-ups
// ---------------------------------------------------------------------------
describe("DELETE /api/jobs/[id]/follow-ups", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await DELETE(makeRequest("DELETE", { id: FU_ID }), makeParams());
    expect(res.status).toBe(401);
  });

  it("returns 404 when job not owned", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await DELETE(makeRequest("DELETE", { id: FU_ID }), makeParams());
    expect(res.status).toBe(404);
  });

  it("returns 404 when follow-up not found for this job", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockFollowUpFindFirst.mockResolvedValue(null);
    const res = await DELETE(makeRequest("DELETE", { id: FU_ID }), makeParams());
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("Follow-up not found");
  });

  it("deletes the follow-up and returns success", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockFollowUpFindFirst.mockResolvedValue(baseFollowUp);
    mockFollowUpDelete.mockResolvedValue(baseFollowUp);
    const res = await DELETE(makeRequest("DELETE", { id: FU_ID }), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(mockFollowUpDelete).toHaveBeenCalledWith({ where: { id: FU_ID } });
  });
});
