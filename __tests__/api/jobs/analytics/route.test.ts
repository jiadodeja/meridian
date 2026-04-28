import { GET } from "@/app/api/jobs/analytics/route";
import { buildDashboardAnalytics, type AnalyticsJob } from "@/lib/dashboard-analytics";

const USER_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";

const mockGetUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: () => mockGetUser() } })
  ),
}));

const mockJobFindMany = jest.fn();
jest.mock("@/lib/prisma", () => ({
  prisma: {
    job: {
      findMany: (...args: unknown[]) => mockJobFindMany(...args),
    },
  },
}));

function auth() {
  mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
}

function unauth() {
  mockGetUser.mockResolvedValue({ data: { user: null } });
}

describe("GET /api/jobs/analytics", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();

    const res = await GET();

    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe("Unauthorized");
  });

  it("scopes analytics query to the current user", async () => {
    auth();
    mockJobFindMany.mockResolvedValue([]);

    await GET();

    expect(mockJobFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER_ID } })
    );
  });

  it("returns stage conversion and time-in-stage analytics", async () => {
    auth();
    mockJobFindMany.mockResolvedValue([
      {
        id: "job-1",
        stage: "Interview",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        stageHistory: [
          { toStage: "Interested", changedAt: new Date("2026-01-01T00:00:00.000Z") },
          { toStage: "Applied", changedAt: new Date("2026-01-02T00:00:00.000Z") },
          { toStage: "Interview", changedAt: new Date("2026-01-04T00:00:00.000Z") },
        ],
      },
    ]);

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.analytics.stageConversion).toHaveLength(3);
    expect(json.analytics.timeInStage).toHaveLength(3);
  });
});

function job(
  id: string,
  stage: string,
  stageHistory: AnalyticsJob["stageHistory"],
  createdAt = "2026-01-01T00:00:00.000Z"
): AnalyticsJob {
  return { id, stage, createdAt, stageHistory };
}

describe("buildDashboardAnalytics", () => {
  it("calculates stage conversion from unique jobs without exceeding the source stage", () => {
    const analytics = buildDashboardAnalytics(
      [
        job("1", "Offer", [
          { toStage: "Interested", changedAt: "2026-01-01T00:00:00.000Z" },
          { toStage: "Applied", changedAt: "2026-01-02T00:00:00.000Z" },
          { toStage: "Interview", changedAt: "2026-01-03T00:00:00.000Z" },
          { toStage: "Offer", changedAt: "2026-01-04T00:00:00.000Z" },
        ]),
        job("2", "Interview", [
          { toStage: "Interested", changedAt: "2026-01-01T00:00:00.000Z" },
          { toStage: "Applied", changedAt: "2026-01-02T00:00:00.000Z" },
          { toStage: "Interview", changedAt: "2026-01-06T00:00:00.000Z" },
        ]),
        job("3", "Applied", [
          { toStage: "Interested", changedAt: "2026-01-01T00:00:00.000Z" },
          { toStage: "Applied", changedAt: "2026-01-05T00:00:00.000Z" },
        ]),
        job("4", "Interested", [{ toStage: "Interested", changedAt: "2026-01-01T00:00:00.000Z" }]),
        job("5", "Applied", [{ toStage: "Applied", changedAt: "2026-01-01T00:00:00.000Z" }]),
        job("6", "Applied", [{ toStage: "Applied", changedAt: "2026-01-01T00:00:00.000Z" }]),
      ],
      "2026-01-10T00:00:00.000Z"
    );

    expect(analytics.stageConversion).toEqual([
      { fromStage: "Interested", toStage: "Applied", fromCount: 4, toCount: 3, rate: 75 },
      { fromStage: "Applied", toStage: "Interview", fromCount: 5, toCount: 2, rate: 40 },
      { fromStage: "Interview", toStage: "Offer", fromCount: 2, toCount: 1, rate: 50 },
    ]);
  });

  it("calculates average days in stage from stage intervals", () => {
    const analytics = buildDashboardAnalytics(
      [
        job("1", "Offer", [
          { toStage: "Interested", changedAt: "2026-01-01T00:00:00.000Z" },
          { toStage: "Applied", changedAt: "2026-01-02T00:00:00.000Z" },
          { toStage: "Interview", changedAt: "2026-01-05T00:00:00.000Z" },
          { toStage: "Offer", changedAt: "2026-01-07T00:00:00.000Z" },
        ]),
        job("2", "Applied", [
          { toStage: "Interested", changedAt: "2026-01-01T00:00:00.000Z" },
          { toStage: "Applied", changedAt: "2026-01-06T00:00:00.000Z" },
        ]),
      ],
      "2026-01-10T00:00:00.000Z"
    );

    expect(analytics.timeInStage).toEqual([
      { stage: "Applied", averageDays: 4, sampleSize: 2 },
      { stage: "Interview", averageDays: 2, sampleSize: 1 },
      { stage: "Offer", averageDays: 3, sampleSize: 1 },
    ]);
  });

  it("falls back to the current job stage when no history exists", () => {
    const analytics = buildDashboardAnalytics(
      [job("1", "Applied", [], "2026-01-01T00:00:00.000Z")],
      "2026-01-04T00:00:00.000Z"
    );

    expect(analytics.stageConversion[1]).toEqual({
      fromStage: "Applied",
      toStage: "Interview",
      fromCount: 1,
      toCount: 0,
      rate: 0,
    });
    expect(analytics.timeInStage[0]).toEqual({
      stage: "Applied",
      averageDays: 3,
      sampleSize: 1,
    });
  });
});
