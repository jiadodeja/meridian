/**
 * Unit tests for GET /api/jobs/[id]/timeline
 */

import { NextRequest } from "next/server";
import { GET } from "@/app/api/jobs/[id]/timeline/route";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const USER_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const JOB_ID = "dddddddd-dddd-4ddd-dddd-dddddddddddd";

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
const mockStageHistoryFindMany = jest.fn();
const mockInterviewFindMany = jest.fn();
const mockFollowUpFindMany = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    job: { findFirst: (...args: unknown[]) => mockJobFindFirst(...args) },
    jobStageHistory: { findMany: (...args: unknown[]) => mockStageHistoryFindMany(...args) },
    interview: { findMany: (...args: unknown[]) => mockInterviewFindMany(...args) },
    followUp: { findMany: (...args: unknown[]) => mockFollowUpFindMany(...args) },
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

function makeRequest(): NextRequest {
  return new NextRequest(`http://localhost/api/jobs/${JOB_ID}/timeline`, { method: "GET" });
}

function makeParams() {
  return { params: Promise.resolve({ id: JOB_ID }) };
}

const baseJob = { id: JOB_ID, userId: USER_ID };

// Fixed timestamps for deterministic sort assertions
const t1 = new Date("2026-01-01T10:00:00Z"); // oldest
const t2 = new Date("2026-02-15T12:00:00Z");
const t3 = new Date("2026-03-20T09:00:00Z"); // newest

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("GET /api/jobs/[id]/timeline", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Default: empty arrays for all sources
    mockStageHistoryFindMany.mockResolvedValue([]);
    mockInterviewFindMany.mockResolvedValue([]);
    mockFollowUpFindMany.mockResolvedValue([]);
  });

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await GET(makeRequest(), makeParams());
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe("Unauthorized");
  });

  it("returns 404 when job not found or not owned", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await GET(makeRequest(), makeParams());
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("Job not found");
  });

  it("returns empty events array when no activity exists", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.events).toEqual([]);
  });

  it("maps stage history rows to stage events", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockStageHistoryFindMany.mockResolvedValue([
      { id: "sh-1", fromStage: null, toStage: "Interested", changedAt: t1 },
    ]);

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();
    const event = json.events[0];

    expect(event.kind).toBe("stage");
    expect(event.stageName).toBe("Interested");
    expect(event.meta).toBe("initial stage");
    expect(event.id).toBe("stage-sh-1");
  });

  it("sets meta to 'from <stage>' when fromStage is present", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockStageHistoryFindMany.mockResolvedValue([
      { id: "sh-2", fromStage: "Applied", toStage: "Interview", changedAt: t2 },
    ]);

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();
    expect(json.events[0].meta).toBe("from Applied");
  });

  it("maps interview rows to interview events", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockInterviewFindMany.mockResolvedValue([
      { id: "int-1", roundType: "Phone Screen", date: t2, notes: "Went well" },
    ]);

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();
    const event = json.events[0];

    expect(event.kind).toBe("interview");
    expect(event.label).toBe("Phone Screen");
    expect(event.description).toBe("Went well");
    expect(event.id).toBe("interview-int-1");
  });

  it("maps follow-up rows to followup events", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockFollowUpFindMany.mockResolvedValue([
      { id: "fu-1", title: "Send thank you", dueDate: t3, notes: null, completedAt: null },
    ]);

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();
    const event = json.events[0];

    expect(event.kind).toBe("followup");
    expect(event.label).toBe("Send thank you");
    expect(event.id).toBe("followup-fu-1");
  });

  it("includes 'Done' in follow-up meta when completedAt is set", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockFollowUpFindMany.mockResolvedValue([
      { id: "fu-2", title: "Follow up", dueDate: t1, notes: null, completedAt: t2 },
    ]);

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();
    expect(json.events[0].meta).toMatch(/Done/);
  });

  it("includes 'Overdue' in follow-up meta when past due and not completed", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    const pastDate = new Date("2020-01-01"); // definitely in the past
    mockFollowUpFindMany.mockResolvedValue([
      { id: "fu-3", title: "Old follow up", dueDate: pastDate, notes: null, completedAt: null },
    ]);

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();
    expect(json.events[0].meta).toMatch(/Overdue/);
  });

  it("sorts all events newest-first across all sources", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);

    mockStageHistoryFindMany.mockResolvedValue([
      { id: "sh-1", fromStage: null, toStage: "Interested", changedAt: t1 },
    ]);
    mockInterviewFindMany.mockResolvedValue([
      { id: "int-1", roundType: "Technical", date: t3, notes: null },
    ]);
    mockFollowUpFindMany.mockResolvedValue([
      { id: "fu-1", title: "Check in", dueDate: t2, notes: null, completedAt: null },
    ]);

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();
    const dates = json.events.map((e: { date: string }) => new Date(e.date).getTime());

    expect(dates[0]).toBeGreaterThan(dates[1]);
    expect(dates[1]).toBeGreaterThan(dates[2]);
  });

  it("fetches all sources in parallel (all three mocks called)", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);

    await GET(makeRequest(), makeParams());

    expect(mockStageHistoryFindMany).toHaveBeenCalledTimes(1);
    expect(mockInterviewFindMany).toHaveBeenCalledTimes(1);
    expect(mockFollowUpFindMany).toHaveBeenCalledTimes(1);
  });

  it("scopes stage history query to the correct job", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);

    await GET(makeRequest(), makeParams());

    expect(mockStageHistoryFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { jobId: JOB_ID } })
    );
  });
});
