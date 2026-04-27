/**
 * Security tests — job ownership and cross-user isolation.
 *
 * These tests verify that every route enforces ownership using the authenticated
 * user's ID in the database WHERE clause. They go beyond the basic 401/404 tests
 * in route-level test files by explicitly asserting:
 *
 *   1. The WHERE clause contains `userId: <authenticated user's ID>`.
 *   2. User B authenticated, trying to reach User A's resource → 404 and the
 *      query used USER_B_ID (not USER_A_ID or no filter).
 *   3. The nested resource chain (job → interview/follow-up) is enforced at
 *      every level.
 *
 * Nomenclature: USER_A owns the data; USER_B is the attacker.
 */

import { NextRequest } from "next/server";
import {
  GET as getJobDetail,
  DELETE as deleteJob,
  PATCH as patchJob,
} from "@/app/api/jobs/[id]/route";
import { GET as getTimeline } from "@/app/api/jobs/[id]/timeline/route";
import { GET as getPreviousStage } from "@/app/api/jobs/[id]/previous-stage/route";
import {
  GET as getInterviews,
  POST as postInterview,
  PATCH as patchInterview,
  DELETE as deleteInterview,
} from "@/app/api/jobs/[id]/interviews/route";
import {
  GET as getFollowUps,
  POST as postFollowUp,
  PATCH as patchFollowUp,
  DELETE as deleteFollowUp,
} from "@/app/api/jobs/[id]/follow-ups/route";
import { POST as postAiResume } from "@/app/api/jobs/[id]/ai/resume/route";
import { POST as postAiCoverLetter } from "@/app/api/jobs/[id]/ai/cover-letter/route";
import { POST as postAiRewrite } from "@/app/api/jobs/[id]/ai/rewrite/route";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const USER_A_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa"; // resource owner
const USER_B_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb"; // attacker
const JOB_ID = "cccccccc-cccc-4ccc-cccc-cccccccccccc"; // belongs to User A
const INT_ID = "dddddddd-dddd-4ddd-dddd-dddddddddddd";
const FU_ID = "eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee";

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
const mockJobFindMany = jest.fn();
const mockJobUpdate = jest.fn();
const mockJobDelete = jest.fn();
const mockStageHistoryFindFirst = jest.fn();
const mockStageHistoryFindMany = jest.fn();
const mockInterviewFindMany = jest.fn();
const mockInterviewFindFirst = jest.fn();
const mockFollowUpFindMany = jest.fn();
const mockFollowUpFindFirst = jest.fn();
const mockProfileFindUnique = jest.fn();
const mockUserFindUnique = jest.fn();
const mockGenerateText = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    job: {
      findFirst: (...a: unknown[]) => mockJobFindFirst(...a),
      findMany: (...a: unknown[]) => mockJobFindMany(...a),
      update: (...a: unknown[]) => mockJobUpdate(...a),
      delete: (...a: unknown[]) => mockJobDelete(...a),
    },
    jobStageHistory: {
      findFirst: (...a: unknown[]) => mockStageHistoryFindFirst(...a),
      findMany: (...a: unknown[]) => mockStageHistoryFindMany(...a),
      create: jest.fn(),
    },
    interview: {
      findMany: (...a: unknown[]) => mockInterviewFindMany(...a),
      findFirst: (...a: unknown[]) => mockInterviewFindFirst(...a),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    followUp: {
      findMany: (...a: unknown[]) => mockFollowUpFindMany(...a),
      findFirst: (...a: unknown[]) => mockFollowUpFindFirst(...a),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    profile: { findUnique: (...a: unknown[]) => mockProfileFindUnique(...a) },
    user: { findUnique: (...a: unknown[]) => mockUserFindUnique(...a) },
  },
}));

jest.mock("ai", () => ({ generateText: (...a: unknown[]) => mockGenerateText(...a) }));
jest.mock("@ai-sdk/google", () => ({ google: jest.fn(() => "mock-model") }));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function asUserA() {
  mockGetUser.mockResolvedValue({ data: { user: { id: USER_A_ID } } });
}
function asUserB() {
  mockGetUser.mockResolvedValue({ data: { user: { id: USER_B_ID } } });
}

function params(id = JOB_ID) {
  return { params: Promise.resolve({ id }) };
}

function req(method: string, url: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

// Verify WHERE clause contains the attacker's ID, not the owner's ID.
function expectOwnershipFilterFor(mock: jest.Mock, id: string, userId: string) {
  expect(mock).toHaveBeenCalledWith(
    expect.objectContaining({ where: expect.objectContaining({ id, userId }) })
  );
  expect(mock).not.toHaveBeenCalledWith(
    expect.objectContaining({ where: expect.objectContaining({ id, userId: USER_A_ID }) })
  );
}

// ---------------------------------------------------------------------------
// /api/jobs/[id] — job detail, delete, patch
// ---------------------------------------------------------------------------
describe("GET /api/jobs/[id] — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("scopes query to the authenticated user", async () => {
    asUserA();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    await getJobDetail(req("GET", `http://localhost/api/jobs/${JOB_ID}`), params());
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_A_ID } })
    );
  });

  it("User B cannot read User A's job — WHERE uses User B's ID", async () => {
    asUserB();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await getJobDetail(req("GET", `http://localhost/api/jobs/${JOB_ID}`), params());
    expect(res.status).toBe(404);
    expectOwnershipFilterFor(mockJobFindFirst, JOB_ID, USER_B_ID);
  });
});

describe("DELETE /api/jobs/[id] — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("scopes ownership check to the authenticated user", async () => {
    asUserA();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockJobDelete.mockResolvedValue({});
    await deleteJob(req("DELETE", `http://localhost/api/jobs/${JOB_ID}`), params());
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_A_ID } })
    );
  });

  it("User B cannot delete User A's job — WHERE uses User B's ID", async () => {
    asUserB();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await deleteJob(req("DELETE", `http://localhost/api/jobs/${JOB_ID}`), params());
    expect(res.status).toBe(404);
    expectOwnershipFilterFor(mockJobFindFirst, JOB_ID, USER_B_ID);
    expect(mockJobDelete).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/jobs/[id] — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("scopes ownership check to the authenticated user", async () => {
    asUserA();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID, stage: "Applied" });
    mockJobUpdate.mockResolvedValue({ id: JOB_ID });
    await patchJob(req("PATCH", `http://localhost/api/jobs/${JOB_ID}`, { notes: "x" }), params());
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_A_ID } })
    );
  });

  it("User B cannot update User A's job — WHERE uses User B's ID", async () => {
    asUserB();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await patchJob(
      req("PATCH", `http://localhost/api/jobs/${JOB_ID}`, { notes: "x" }),
      params()
    );
    expect(res.status).toBe(404);
    expectOwnershipFilterFor(mockJobFindFirst, JOB_ID, USER_B_ID);
    expect(mockJobUpdate).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// /api/jobs/[id]/timeline
// ---------------------------------------------------------------------------
describe("GET /api/jobs/[id]/timeline — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("scopes job ownership check to the authenticated user", async () => {
    asUserA();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID, appliedAt: null });
    mockStageHistoryFindMany.mockResolvedValue([]);
    mockInterviewFindMany.mockResolvedValue([]);
    mockFollowUpFindMany.mockResolvedValue([]);
    await getTimeline(req("GET", `http://localhost/api/jobs/${JOB_ID}/timeline`), params());
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_A_ID } })
    );
  });

  it("User B cannot read User A's timeline — WHERE uses User B's ID", async () => {
    asUserB();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await getTimeline(
      req("GET", `http://localhost/api/jobs/${JOB_ID}/timeline`),
      params()
    );
    expect(res.status).toBe(404);
    expectOwnershipFilterFor(mockJobFindFirst, JOB_ID, USER_B_ID);
  });
});

// ---------------------------------------------------------------------------
// /api/jobs/[id]/previous-stage
// ---------------------------------------------------------------------------
describe("GET /api/jobs/[id]/previous-stage — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("scopes ownership check to the authenticated user", async () => {
    asUserA();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID, stage: "Archived" });
    mockStageHistoryFindFirst.mockResolvedValue(null);
    await getPreviousStage(
      req("GET", `http://localhost/api/jobs/${JOB_ID}/previous-stage`),
      params()
    );
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_A_ID } })
    );
  });

  it("User B cannot read User A's previous stage — WHERE uses User B's ID", async () => {
    asUserB();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await getPreviousStage(
      req("GET", `http://localhost/api/jobs/${JOB_ID}/previous-stage`),
      params()
    );
    expect(res.status).toBe(404);
    expectOwnershipFilterFor(mockJobFindFirst, JOB_ID, USER_B_ID);
  });
});

// ---------------------------------------------------------------------------
// /api/jobs/[id]/interviews — cross-user and nested ownership
// ---------------------------------------------------------------------------
describe("GET /api/jobs/[id]/interviews — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("scopes ownership to the authenticated user", async () => {
    asUserA();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockInterviewFindMany.mockResolvedValue([]);
    await getInterviews(req("GET", `http://localhost/api/jobs/${JOB_ID}/interviews`), params());
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_A_ID } })
    );
  });

  it("User B cannot list User A's interviews — WHERE uses User B's ID", async () => {
    asUserB();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await getInterviews(
      req("GET", `http://localhost/api/jobs/${JOB_ID}/interviews`),
      params()
    );
    expect(res.status).toBe(404);
    expectOwnershipFilterFor(mockJobFindFirst, JOB_ID, USER_B_ID);
    expect(mockInterviewFindMany).not.toHaveBeenCalled();
  });
});

describe("POST /api/jobs/[id]/interviews — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("User B cannot add interviews to User A's job — WHERE uses User B's ID", async () => {
    asUserB();
    mockJobFindFirst.mockResolvedValue(null);
    const body = { roundType: "Technical", date: "2026-06-01T10:00:00Z" };
    const res = await postInterview(
      req("POST", `http://localhost/api/jobs/${JOB_ID}/interviews`, body),
      params()
    );
    expect(res.status).toBe(404);
    expectOwnershipFilterFor(mockJobFindFirst, JOB_ID, USER_B_ID);
  });
});

describe("PATCH /api/jobs/[id]/interviews — nested ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("User B cannot update an interview — job check uses User B's ID", async () => {
    asUserB();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await patchInterview(
      req("PATCH", `http://localhost/api/jobs/${JOB_ID}/interviews`, {
        id: INT_ID,
        roundType: "Final",
      }),
      params()
    );
    expect(res.status).toBe(404);
    expectOwnershipFilterFor(mockJobFindFirst, JOB_ID, USER_B_ID);
  });

  it("interview belonging to a DIFFERENT job is rejected — interview check includes jobId", async () => {
    asUserA();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID }); // user owns this job
    mockInterviewFindFirst.mockResolvedValue(null); // but this interview isn't in this job
    const res = await patchInterview(
      req("PATCH", `http://localhost/api/jobs/${JOB_ID}/interviews`, {
        id: INT_ID,
        roundType: "Final",
      }),
      params()
    );
    expect(res.status).toBe(404);
    expect(mockInterviewFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: INT_ID, jobId: JOB_ID } })
    );
  });
});

describe("DELETE /api/jobs/[id]/interviews — nested ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("User B cannot delete an interview — job check uses User B's ID", async () => {
    asUserB();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await deleteInterview(
      req("DELETE", `http://localhost/api/jobs/${JOB_ID}/interviews`, { id: INT_ID }),
      params()
    );
    expect(res.status).toBe(404);
    expectOwnershipFilterFor(mockJobFindFirst, JOB_ID, USER_B_ID);
  });

  it("interview in a different job is rejected — interview check includes jobId", async () => {
    asUserA();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockInterviewFindFirst.mockResolvedValue(null);
    const res = await deleteInterview(
      req("DELETE", `http://localhost/api/jobs/${JOB_ID}/interviews`, { id: INT_ID }),
      params()
    );
    expect(res.status).toBe(404);
    expect(mockInterviewFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: INT_ID, jobId: JOB_ID } })
    );
  });
});

// ---------------------------------------------------------------------------
// /api/jobs/[id]/follow-ups — cross-user and nested ownership
// ---------------------------------------------------------------------------
describe("GET /api/jobs/[id]/follow-ups — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("scopes job ownership to the authenticated user", async () => {
    asUserA();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockFollowUpFindMany.mockResolvedValue([]);
    await getFollowUps(req("GET", `http://localhost/api/jobs/${JOB_ID}/follow-ups`), params());
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_A_ID } })
    );
  });

  it("User B cannot list User A's follow-ups — WHERE uses User B's ID", async () => {
    asUserB();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await getFollowUps(
      req("GET", `http://localhost/api/jobs/${JOB_ID}/follow-ups`),
      params()
    );
    expect(res.status).toBe(404);
    expectOwnershipFilterFor(mockJobFindFirst, JOB_ID, USER_B_ID);
    expect(mockFollowUpFindMany).not.toHaveBeenCalled();
  });
});

describe("POST /api/jobs/[id]/follow-ups — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("User B cannot add follow-ups to User A's job", async () => {
    asUserB();
    mockJobFindFirst.mockResolvedValue(null);
    const body = { title: "Check in", dueDate: "2026-06-01" };
    const res = await postFollowUp(
      req("POST", `http://localhost/api/jobs/${JOB_ID}/follow-ups`, body),
      params()
    );
    expect(res.status).toBe(404);
    expectOwnershipFilterFor(mockJobFindFirst, JOB_ID, USER_B_ID);
  });
});

describe("PATCH /api/jobs/[id]/follow-ups — nested ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("User B cannot update a follow-up — job check uses User B's ID", async () => {
    asUserB();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await patchFollowUp(
      req("PATCH", `http://localhost/api/jobs/${JOB_ID}/follow-ups`, {
        id: FU_ID,
        title: "Updated",
      }),
      params()
    );
    expect(res.status).toBe(404);
    expectOwnershipFilterFor(mockJobFindFirst, JOB_ID, USER_B_ID);
  });

  it("follow-up belonging to a different job is rejected — check includes jobId", async () => {
    asUserA();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockFollowUpFindFirst.mockResolvedValue(null); // not in this job
    const res = await patchFollowUp(
      req("PATCH", `http://localhost/api/jobs/${JOB_ID}/follow-ups`, {
        id: FU_ID,
        title: "Updated",
      }),
      params()
    );
    expect(res.status).toBe(404);
    expect(mockFollowUpFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: FU_ID, jobId: JOB_ID } })
    );
  });
});

describe("DELETE /api/jobs/[id]/follow-ups — nested ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("User B cannot delete a follow-up — job check uses User B's ID", async () => {
    asUserB();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await deleteFollowUp(
      req("DELETE", `http://localhost/api/jobs/${JOB_ID}/follow-ups`, { id: FU_ID }),
      params()
    );
    expect(res.status).toBe(404);
    expectOwnershipFilterFor(mockJobFindFirst, JOB_ID, USER_B_ID);
  });

  it("follow-up in a different job is rejected — check includes jobId", async () => {
    asUserA();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockFollowUpFindFirst.mockResolvedValue(null);
    const res = await deleteFollowUp(
      req("DELETE", `http://localhost/api/jobs/${JOB_ID}/follow-ups`, { id: FU_ID }),
      params()
    );
    expect(res.status).toBe(404);
    expect(mockFollowUpFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: FU_ID, jobId: JOB_ID } })
    );
  });
});

// ---------------------------------------------------------------------------
// AI routes — ownership of the parent job
// ---------------------------------------------------------------------------
describe("POST /api/jobs/[id]/ai/resume — ownership", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProfileFindUnique.mockResolvedValue(null);
    mockUserFindUnique.mockResolvedValue({ email: "a@example.com" });
  });

  it("scopes job ownership check to the authenticated user", async () => {
    asUserA();
    mockJobFindFirst.mockResolvedValue({ title: "SWE", company: "Acme", description: null });
    mockGenerateText.mockResolvedValue({ text: "draft" });
    await postAiResume(req("POST", `http://localhost/api/jobs/${JOB_ID}/ai/resume`), params());
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_A_ID } })
    );
  });

  it("User B cannot generate a resume for User A's job — WHERE uses User B's ID", async () => {
    asUserB();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await postAiResume(
      req("POST", `http://localhost/api/jobs/${JOB_ID}/ai/resume`),
      params()
    );
    expect(res.status).toBe(404);
    expectOwnershipFilterFor(mockJobFindFirst, JOB_ID, USER_B_ID);
    expect(mockGenerateText).not.toHaveBeenCalled();
  });
});

describe("POST /api/jobs/[id]/ai/cover-letter — ownership", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProfileFindUnique.mockResolvedValue(null);
    mockUserFindUnique.mockResolvedValue({ email: "a@example.com" });
  });

  it("scopes job ownership check to the authenticated user", async () => {
    asUserA();
    mockJobFindFirst.mockResolvedValue({ title: "SWE", company: "Acme", description: null });
    mockGenerateText.mockResolvedValue({ text: "draft" });
    await postAiCoverLetter(
      req("POST", `http://localhost/api/jobs/${JOB_ID}/ai/cover-letter`),
      params()
    );
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_A_ID } })
    );
  });

  it("User B cannot generate a cover letter for User A's job — WHERE uses User B's ID", async () => {
    asUserB();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await postAiCoverLetter(
      req("POST", `http://localhost/api/jobs/${JOB_ID}/ai/cover-letter`),
      params()
    );
    expect(res.status).toBe(404);
    expectOwnershipFilterFor(mockJobFindFirst, JOB_ID, USER_B_ID);
    expect(mockGenerateText).not.toHaveBeenCalled();
  });
});

describe("POST /api/jobs/[id]/ai/rewrite — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("scopes job ownership check to the authenticated user", async () => {
    asUserA();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockGenerateText.mockResolvedValue({ text: "improved" });
    const body = { content: "Draft text", type: "resume" };
    await postAiRewrite(
      req("POST", `http://localhost/api/jobs/${JOB_ID}/ai/rewrite`, body),
      params()
    );
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_A_ID } })
    );
  });

  it("User B cannot rewrite content for User A's job — WHERE uses User B's ID", async () => {
    asUserB();
    mockJobFindFirst.mockResolvedValue(null);
    const body = { content: "Draft", type: "resume" };
    const res = await postAiRewrite(
      req("POST", `http://localhost/api/jobs/${JOB_ID}/ai/rewrite`, body),
      params()
    );
    expect(res.status).toBe(404);
    expectOwnershipFilterFor(mockJobFindFirst, JOB_ID, USER_B_ID);
    expect(mockGenerateText).not.toHaveBeenCalled();
  });
});
