/**
 * Unit tests for /api/jobs/[id] (GET, DELETE, PATCH)
 */

import { NextRequest } from "next/server";
import { GET, DELETE, PATCH } from "@/app/api/jobs/[id]/route";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const USER_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const JOB_ID = "cccccccc-cccc-4ccc-cccc-cccccccccccc";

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
const mockJobUpdate = jest.fn();
const mockJobDelete = jest.fn();
const mockStageHistoryCreate = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    job: {
      findFirst: (...args: unknown[]) => mockJobFindFirst(...args),
      update: (...args: unknown[]) => mockJobUpdate(...args),
      delete: (...args: unknown[]) => mockJobDelete(...args),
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

function makeParams() {
  return { params: Promise.resolve({ id: JOB_ID }) };
}

function makeRequest(method: string, body?: unknown): NextRequest {
  return new NextRequest(`http://localhost/api/jobs/${JOB_ID}`, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

const baseJob = {
  id: JOB_ID,
  title: "Software Engineer",
  company: "Acme Corp",
  location: "Remote",
  stage: "Applied",
  priority: false,
  deadline: null,
  appliedAt: null,
  description: null,
  compensation: null,
  notes: null,
  recruiterNotes: null,
  source: null,
  isRemote: false,
  experienceLevel: null,
  stageChangedAt: new Date().toISOString(),
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

// ---------------------------------------------------------------------------
// GET /api/jobs/[id]
// ---------------------------------------------------------------------------
describe("GET /api/jobs/[id]", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await GET(makeRequest("GET"), makeParams());
    expect(res.status).toBe(401);
  });

  it("returns 404 when job not found or not owned", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await GET(makeRequest("GET"), makeParams());
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("Job not found");
  });

  it("returns the job detail on success", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    const res = await GET(makeRequest("GET"), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.job.id).toBe(JOB_ID);
    expect(json.job.title).toBe("Software Engineer");
  });

  it("scopes ownership check to authenticated user", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    await GET(makeRequest("GET"), makeParams());
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_ID } })
    );
  });
});

// ---------------------------------------------------------------------------
// DELETE /api/jobs/[id]
// ---------------------------------------------------------------------------
describe("DELETE /api/jobs/[id]", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await DELETE(makeRequest("DELETE"), makeParams());
    expect(res.status).toBe(401);
  });

  it("returns 404 when job not found or not owned", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await DELETE(makeRequest("DELETE"), makeParams());
    expect(res.status).toBe(404);
  });

  it("deletes the job and returns success", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockJobDelete.mockResolvedValue(baseJob);
    const res = await DELETE(makeRequest("DELETE"), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
  });

  it("calls delete with the correct job id", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockJobDelete.mockResolvedValue(baseJob);
    await DELETE(makeRequest("DELETE"), makeParams());
    expect(mockJobDelete).toHaveBeenCalledWith({ where: { id: JOB_ID } });
  });
});

// ---------------------------------------------------------------------------
// PATCH /api/jobs/[id]
// ---------------------------------------------------------------------------
describe("PATCH /api/jobs/[id]", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await PATCH(makeRequest("PATCH", { title: "New Title" }), makeParams());
    expect(res.status).toBe(401);
  });

  it("returns 400 on malformed JSON", async () => {
    auth();
    const req = new NextRequest(`http://localhost/api/jobs/${JOB_ID}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: "not json",
    });
    const res = await PATCH(req, makeParams());
    expect(res.status).toBe(400);
  });

  it("returns 422 on validation failure (title too long)", async () => {
    auth();
    const res = await PATCH(makeRequest("PATCH", { title: "x".repeat(201) }), makeParams());
    expect(res.status).toBe(422);
  });

  it("returns 404 when job not found or not owned", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await PATCH(makeRequest("PATCH", { notes: "Updated notes" }), makeParams());
    expect(res.status).toBe(404);
  });

  it("updates notes successfully", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockJobUpdate.mockResolvedValue({ ...baseJob, notes: "Great role" });
    const res = await PATCH(makeRequest("PATCH", { notes: "Great role" }), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.job.notes).toBe("Great role");
  });

  it("updates interview prep notes successfully", async () => {
    const interviewPrepNotes = JSON.stringify({
      companyResearch: "Read the annual report",
      likelyQuestions: "Explain a recent project",
      interviewerQuestions: "How is success measured?",
      keyStories: "Payment migration story",
      logistics: "Join five minutes early",
    });

    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockJobUpdate.mockResolvedValue({ ...baseJob, interviewPrepNotes });
    const res = await PATCH(makeRequest("PATCH", { interviewPrepNotes }), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.job.interviewPrepNotes).toBe(interviewPrepNotes);
  });

  it("records a stage history row when stage changes", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ ...baseJob, stage: "Applied" });
    mockJobUpdate.mockResolvedValue({ ...baseJob, stage: "Interview" });
    mockStageHistoryCreate.mockResolvedValue({});
    await PATCH(makeRequest("PATCH", { stage: "Interview" }), makeParams());
    expect(mockStageHistoryCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          jobId: JOB_ID,
          fromStage: "Applied",
          toStage: "Interview",
        }),
      })
    );
  });

  it("does NOT record stage history when stage is unchanged", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ ...baseJob, stage: "Applied" });
    mockJobUpdate.mockResolvedValue(baseJob);
    await PATCH(makeRequest("PATCH", { stage: "Applied" }), makeParams());
    expect(mockStageHistoryCreate).not.toHaveBeenCalled();
  });

  it("converts appliedAt string to Date when provided", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockJobUpdate.mockResolvedValue(baseJob);
    await PATCH(makeRequest("PATCH", { appliedAt: "2026-03-15" }), makeParams());
    expect(mockJobUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ appliedAt: expect.any(Date) }),
      })
    );
  });

  it("sets appliedAt to null when null is passed", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockJobUpdate.mockResolvedValue(baseJob);
    await PATCH(makeRequest("PATCH", { appliedAt: null }), makeParams());
    expect(mockJobUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ appliedAt: null }),
      })
    );
  });

  it("sets outcomeAt when moving to Archived", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ ...baseJob, stage: "Interview" });
    mockJobUpdate.mockResolvedValue({ ...baseJob, stage: "Archived", outcomeAt: new Date() });
    mockStageHistoryCreate.mockResolvedValue({});
    await PATCH(makeRequest("PATCH", { stage: "Archived" }), makeParams());
    expect(mockJobUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          stage: "Archived",
          outcomeAt: expect.any(Date),
        }),
      })
    );
  });

  it("sets outcomeAt when moving to Rejected", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ ...baseJob, stage: "Interview" });
    mockJobUpdate.mockResolvedValue({ ...baseJob, stage: "Rejected", outcomeAt: new Date() });
    mockStageHistoryCreate.mockResolvedValue({});
    await PATCH(makeRequest("PATCH", { stage: "Rejected" }), makeParams());
    expect(mockJobUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          stage: "Rejected",
          outcomeAt: expect.any(Date),
        }),
      })
    );
  });

  it("clears outcomeAt when restoring from Archived", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ ...baseJob, stage: "Archived" });
    mockJobUpdate.mockResolvedValue({ ...baseJob, stage: "Applied", outcomeAt: null });
    mockStageHistoryCreate.mockResolvedValue({});
    await PATCH(makeRequest("PATCH", { stage: "Applied" }), makeParams());
    expect(mockJobUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ outcomeAt: null }),
      })
    );
  });

  it("clears outcomeAt when restoring from Rejected", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ ...baseJob, stage: "Rejected" });
    mockJobUpdate.mockResolvedValue({ ...baseJob, stage: "Interested", outcomeAt: null });
    mockStageHistoryCreate.mockResolvedValue({});
    await PATCH(makeRequest("PATCH", { stage: "Interested" }), makeParams());
    expect(mockJobUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ outcomeAt: null }),
      })
    );
  });

  it("does NOT touch outcomeAt when moving between active stages", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ ...baseJob, stage: "Applied" });
    mockJobUpdate.mockResolvedValue({ ...baseJob, stage: "Interview" });
    mockStageHistoryCreate.mockResolvedValue({});
    await PATCH(makeRequest("PATCH", { stage: "Interview" }), makeParams());
    const callData = mockJobUpdate.mock.calls[0][0].data;
    expect(callData).not.toHaveProperty("outcomeAt");
  });

  it("writes a stage history row when archiving", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ ...baseJob, stage: "Offer" });
    mockJobUpdate.mockResolvedValue({ ...baseJob, stage: "Archived" });
    mockStageHistoryCreate.mockResolvedValue({});
    await PATCH(makeRequest("PATCH", { stage: "Archived" }), makeParams());
    expect(mockStageHistoryCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          jobId: JOB_ID,
          fromStage: "Offer",
          toStage: "Archived",
        }),
      })
    );
  });

  it("writes a stage history row when restoring from Archived", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ ...baseJob, stage: "Archived" });
    mockJobUpdate.mockResolvedValue({ ...baseJob, stage: "Applied" });
    mockStageHistoryCreate.mockResolvedValue({});
    await PATCH(makeRequest("PATCH", { stage: "Applied" }), makeParams());
    expect(mockStageHistoryCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          jobId: JOB_ID,
          fromStage: "Archived",
          toStage: "Applied",
        }),
      })
    );
  });
});
