/**
 * Unit tests for GET /api/jobs/[id]/previous-stage
 *
 * Returns the stage the job was in immediately before moving to
 * Archived or Rejected, so the restore flow knows where to send it back.
 */

import { NextRequest } from "next/server";
import { GET } from "@/app/api/jobs/[id]/previous-stage/route";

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
const mockStageHistoryFindFirst = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    job: {
      findFirst: (...args: unknown[]) => mockJobFindFirst(...args),
    },
    jobStageHistory: {
      findFirst: (...args: unknown[]) => mockStageHistoryFindFirst(...args),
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

function makeRequest(): NextRequest {
  return new NextRequest(`http://localhost/api/jobs/${JOB_ID}/previous-stage`, {
    method: "GET",
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("GET /api/jobs/[id]/previous-stage", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await GET(makeRequest(), makeParams());
    expect(res.status).toBe(401);
  });

  it("returns 404 when job is not found or not owned by user", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await GET(makeRequest(), makeParams());
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("Job not found");
  });

  it("scopes the job ownership check to the authenticated user", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID, stage: "Archived" });
    mockStageHistoryFindFirst.mockResolvedValue({ fromStage: "Interview" });
    await GET(makeRequest(), makeParams());
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_ID } })
    );
  });

  it("returns the fromStage of the most recent Archived/Rejected history entry", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID, stage: "Archived" });
    mockStageHistoryFindFirst.mockResolvedValue({ fromStage: "Interview" });
    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.previousStage).toBe("Interview");
  });

  it("returns 'Interested' as fallback when no Archived/Rejected history exists", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID, stage: "Archived" });
    mockStageHistoryFindFirst.mockResolvedValue(null);
    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.previousStage).toBe("Interested");
  });

  it("queries history filtered to Archived and Rejected toStage values only", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID, stage: "Rejected" });
    mockStageHistoryFindFirst.mockResolvedValue({ fromStage: "Offer" });
    await GET(makeRequest(), makeParams());
    expect(mockStageHistoryFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          jobId: JOB_ID,
          toStage: { in: ["Archived", "Rejected"] },
        }),
      })
    );
  });

  it("picks the most recent history entry (orders by changedAt desc)", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID, stage: "Archived" });
    mockStageHistoryFindFirst.mockResolvedValue({ fromStage: "Offer" });
    await GET(makeRequest(), makeParams());
    expect(mockStageHistoryFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: { changedAt: "desc" },
      })
    );
  });

  it("handles a job previously rejected from Applied stage", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID, stage: "Rejected" });
    mockStageHistoryFindFirst.mockResolvedValue({ fromStage: "Applied" });
    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();
    expect(json.previousStage).toBe("Applied");
  });

  it("handles a job previously archived from Offer stage", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID, stage: "Archived" });
    mockStageHistoryFindFirst.mockResolvedValue({ fromStage: "Offer" });
    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();
    expect(json.previousStage).toBe("Offer");
  });
});
