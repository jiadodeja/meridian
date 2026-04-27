/**
 * Unit tests for GET and POST /api/jobs/[id]/documents
 */

import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/jobs/[id]/documents/route";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const USER_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const USER_B_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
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
const mockLinkFindMany = jest.fn();
const mockTransaction = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    job: { findFirst: (...args: unknown[]) => mockJobFindFirst(...args) },
    jobDocumentLink: { findMany: (...args: unknown[]) => mockLinkFindMany(...args) },
    $transaction: (fn: (tx: unknown) => unknown) => mockTransaction(fn),
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function auth(userId = USER_ID) {
  mockGetUser.mockResolvedValue({ data: { user: { id: userId } } });
}

function unauth() {
  mockGetUser.mockResolvedValue({ data: { user: null } });
}

function makeParams(id = JOB_ID) {
  return { params: Promise.resolve({ id }) };
}

function makeGetRequest(): NextRequest {
  return new NextRequest(`http://localhost/api/jobs/${JOB_ID}/documents`, { method: "GET" });
}

function makePostRequest(body: unknown): NextRequest {
  return new NextRequest(`http://localhost/api/jobs/${JOB_ID}/documents`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const stubLink = {
  documentVersion: {
    id: "ver-1",
    label: "v1",
    status: "Draft",
    content: "Resume text",
    isAiGenerated: true,
    createdAt: new Date("2026-04-01"),
    document: { id: "doc-1", name: "My Resume", type: "resume" },
  },
};

// ---------------------------------------------------------------------------
// GET /api/jobs/[id]/documents
// ---------------------------------------------------------------------------
describe("GET /api/jobs/[id]/documents", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await GET(makeGetRequest(), makeParams());
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe("Unauthorized");
    expect(mockJobFindFirst).not.toHaveBeenCalled();
  });

  it("returns 404 when job does not belong to user", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await GET(makeGetRequest(), makeParams());
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("Job not found");
    expect(mockLinkFindMany).not.toHaveBeenCalled();
  });

  it("scopes job ownership check to the authenticated user", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    await GET(makeGetRequest(), makeParams());
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_ID } })
    );
  });

  it("returns empty array when job has no linked documents", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockLinkFindMany.mockResolvedValue([]);
    const res = await GET(makeGetRequest(), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.documents).toEqual([]);
  });

  it("returns flattened document records", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockLinkFindMany.mockResolvedValue([stubLink]);
    const res = await GET(makeGetRequest(), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.documents).toHaveLength(1);
    const doc = json.documents[0];
    expect(doc.documentId).toBe("doc-1");
    expect(doc.name).toBe("My Resume");
    expect(doc.type).toBe("resume");
    expect(doc.versionId).toBe("ver-1");
    expect(doc.content).toBe("Resume text");
  });

  it("queries links scoped to the job id", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockLinkFindMany.mockResolvedValue([]);
    await GET(makeGetRequest(), makeParams());
    expect(mockLinkFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { jobId: JOB_ID } })
    );
  });

  // Cross-user isolation
  it("User B cannot read documents of User A's job — ownership check uses User B's ID", async () => {
    auth(USER_B_ID);
    mockJobFindFirst.mockResolvedValue(null); // no match for User B's ownership
    const res = await GET(makeGetRequest(), makeParams());
    expect(res.status).toBe(404);
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_B_ID } })
    );
    expect(mockJobFindFirst).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_ID } })
    );
  });
});

// ---------------------------------------------------------------------------
// POST /api/jobs/[id]/documents
// ---------------------------------------------------------------------------
describe("POST /api/jobs/[id]/documents", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when user is not authenticated", async () => {
    unauth();

    const res = await POST(
      makePostRequest({ name: "Resume", type: "resume", content: "text" }),
      makeParams()
    );
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockJobFindFirst).not.toHaveBeenCalled();
  });

  it("returns 404 when job does not belong to user", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);

    const res = await POST(
      makePostRequest({ name: "Resume", type: "resume", content: "text" }),
      makeParams()
    );
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json.error).toBe("Job not found");
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("returns 400 when name is missing", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });

    const res = await POST(makePostRequest({ type: "resume", content: "text" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/required/i);
  });

  it("returns 400 when type is missing", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });

    const res = await POST(makePostRequest({ name: "Resume", content: "text" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/required/i);
  });

  it("returns 400 when content is missing", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });

    const res = await POST(makePostRequest({ name: "Resume", type: "resume" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/required/i);
  });

  it("returns 400 when content exceeds 100,000 characters", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });

    const res = await POST(
      makePostRequest({ name: "Resume", type: "resume", content: "x".repeat(100_001) }),
      makeParams()
    );
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/exceeds/i);
  });

  it("returns 201 and calls transaction on valid input", async () => {
    auth();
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
      makePostRequest({ name: "Resume", type: "resume", content: "Resume content here" }),
      makeParams()
    );
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.document).toEqual(mockDoc);
    expect(json.version).toEqual(mockVersion);
  });

  it("scopes job ownership check to authenticated user", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);

    await POST(makePostRequest({ name: "Resume", type: "resume", content: "text" }), makeParams());

    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_ID } })
    );
  });

  it("returns 500 when transaction throws", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockTransaction.mockRejectedValue(new Error("DB error"));

    const res = await POST(
      makePostRequest({ name: "Resume", type: "resume", content: "text" }),
      makeParams()
    );
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.error).toMatch(/failed to save/i);
  });

  // Cross-user isolation
  it("User B cannot save documents to User A's job — ownership check uses User B's ID", async () => {
    auth(USER_B_ID);
    mockJobFindFirst.mockResolvedValue(null);

    const res = await POST(
      makePostRequest({ name: "Resume", type: "resume", content: "text" }),
      makeParams()
    );

    expect(res.status).toBe(404);
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_B_ID } })
    );
    expect(mockJobFindFirst).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_ID } })
    );
  });
});
