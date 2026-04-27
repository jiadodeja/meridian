/**
 * Unit tests for GET and POST /api/documents/[id]/versions
 */

import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/documents/[id]/versions/route";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const USER_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const OTHER_USER_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
const DOCUMENT_ID = "dddddddd-dddd-4ddd-dddd-dddddddddddd";
const JOB_ID = "eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee";

const mockGetUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: () => mockGetUser() } })
  ),
}));

const mockDocumentFindUnique = jest.fn();
const mockDocumentVersionFindMany = jest.fn();
const mockDocumentVersionCreate = jest.fn();
const mockJobFindFirst = jest.fn();
const mockJobDocumentLinkCreate = jest.fn();
const mockTransaction = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    document: { findUnique: (...args: unknown[]) => mockDocumentFindUnique(...args) },
    documentVersion: { findMany: (...args: unknown[]) => mockDocumentVersionFindMany(...args) },
    $transaction: (fn: (tx: unknown) => unknown) => mockTransaction(fn),
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makeGetRequest() {
  return new NextRequest(`http://localhost/api/documents/${DOCUMENT_ID}/versions`);
}

function makePostRequest(body: Record<string, unknown>) {
  return new NextRequest(`http://localhost/api/documents/${DOCUMENT_ID}/versions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeParams(id = DOCUMENT_ID) {
  return { params: Promise.resolve({ id }) };
}

function authenticatedUser(id = USER_ID) {
  mockGetUser.mockResolvedValue({ data: { user: { id } } });
}

function unauthenticatedUser() {
  mockGetUser.mockResolvedValue({ data: { user: null } });
}

const mockVersions = [
  {
    id: "ver-2",
    label: "v2",
    status: "Draft",
    content: "Updated resume content",
    storagePath: null,
    isAiGenerated: true,
    createdAt: new Date("2026-04-10"),
    updatedAt: new Date("2026-04-10"),
    jobDocumentLinks: [{ job: { id: "job-1", title: "Engineer", company: "Acme" } }],
  },
  {
    id: "ver-1",
    label: "v1",
    status: "Draft",
    content: "Original resume content",
    storagePath: null,
    isAiGenerated: false,
    createdAt: new Date("2026-04-01"),
    updatedAt: new Date("2026-04-01"),
    jobDocumentLinks: [],
  },
];

// ---------------------------------------------------------------------------
// GET tests
// ---------------------------------------------------------------------------
describe("GET /api/documents/[id]/versions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await GET(makeGetRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockDocumentFindUnique).not.toHaveBeenCalled();
  });

  it("returns 404 when document does not exist", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue(null);

    const res = await GET(makeGetRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json.error).toBe("Not found");
    expect(mockDocumentVersionFindMany).not.toHaveBeenCalled();
  });

  it("returns 403 when document belongs to a different user", async () => {
    authenticatedUser(USER_ID);
    mockDocumentFindUnique.mockResolvedValue({ userId: OTHER_USER_ID });

    const res = await GET(makeGetRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error).toBe("Forbidden");
    expect(mockDocumentVersionFindMany).not.toHaveBeenCalled();
  });

  it("returns 200 with all versions on success", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_ID });
    mockDocumentVersionFindMany.mockResolvedValue(mockVersions);

    const res = await GET(makeGetRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.versions).toHaveLength(2);
    expect(json.versions[0].label).toBe("v2");
    expect(json.versions[1].label).toBe("v1");
  });

  it("returns 200 with empty array when document has no versions", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_ID });
    mockDocumentVersionFindMany.mockResolvedValue([]);

    const res = await GET(makeGetRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.versions).toEqual([]);
  });

  it("scopes query to the correct document ID", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_ID });
    mockDocumentVersionFindMany.mockResolvedValue([]);

    await GET(makeGetRequest(), makeParams());

    expect(mockDocumentVersionFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { documentId: DOCUMENT_ID } })
    );
  });

  it("orders versions by createdAt descending (newest first)", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_ID });
    mockDocumentVersionFindMany.mockResolvedValue([]);

    await GET(makeGetRequest(), makeParams());

    expect(mockDocumentVersionFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { createdAt: "desc" } })
    );
  });
});

// ---------------------------------------------------------------------------
// POST tests
// ---------------------------------------------------------------------------
describe("POST /api/documents/[id]/versions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Default: transaction executes its callback with a mock tx object
    mockTransaction.mockImplementation((fn: (tx: unknown) => unknown) => {
      const mockTx = {
        documentVersion: { create: mockDocumentVersionCreate },
        job: { findFirst: mockJobFindFirst },
        jobDocumentLink: { create: mockJobDocumentLinkCreate },
      };
      return fn(mockTx);
    });
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await POST(makePostRequest({ content: "Resume text" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
  });

  it("returns 404 when document does not exist", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue(null);

    const res = await POST(makePostRequest({ content: "Resume text" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json.error).toBe("Not found");
  });

  it("returns 403 when document belongs to a different user", async () => {
    authenticatedUser(USER_ID);
    mockDocumentFindUnique.mockResolvedValue({
      userId: OTHER_USER_ID,
      _count: { versions: 1 },
    });

    const res = await POST(makePostRequest({ content: "Resume text" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error).toBe("Forbidden");
  });

  it("returns 400 when content is missing", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_ID, _count: { versions: 1 } });

    const res = await POST(makePostRequest({ content: "   " }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toBe("content is required");
  });

  it("returns 400 when content exceeds 100,000 characters", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_ID, _count: { versions: 1 } });

    const res = await POST(makePostRequest({ content: "x".repeat(100_001) }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/exceeds maximum/i);
  });

  it("returns 201 with new version on success", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_ID, _count: { versions: 1 } });

    const newVersion = {
      id: "ver-2",
      label: "v2",
      status: "Draft",
      content: "New resume content",
      isAiGenerated: true,
      createdAt: new Date("2026-04-15"),
    };
    mockDocumentVersionCreate.mockResolvedValue(newVersion);

    const res = await POST(makePostRequest({ content: "New resume content" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.version.label).toBe("v2");
    expect(json.version.id).toBe("ver-2");
  });

  it("auto-labels version as v{n+1} when no label is provided", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_ID, _count: { versions: 3 } });

    const newVersion = {
      id: "ver-4",
      label: "v4",
      status: "Draft",
      content: "text",
      isAiGenerated: true,
      createdAt: new Date(),
    };
    mockDocumentVersionCreate.mockResolvedValue(newVersion);

    await POST(makePostRequest({ content: "text" }), makeParams());

    expect(mockDocumentVersionCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ label: "v4" }),
      })
    );
  });

  it("uses provided label when supplied", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_ID, _count: { versions: 1 } });

    const newVersion = {
      id: "ver-2",
      label: "Backend Focus",
      status: "Draft",
      content: "text",
      isAiGenerated: true,
      createdAt: new Date(),
    };
    mockDocumentVersionCreate.mockResolvedValue(newVersion);

    await POST(makePostRequest({ content: "text", label: "Backend Focus" }), makeParams());

    expect(mockDocumentVersionCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ label: "Backend Focus" }),
      })
    );
  });

  it("links version to job when jobId is provided and job belongs to user", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_ID, _count: { versions: 1 } });

    const newVersion = {
      id: "ver-2",
      label: "v2",
      status: "Draft",
      content: "text",
      isAiGenerated: true,
      createdAt: new Date(),
    };
    mockDocumentVersionCreate.mockResolvedValue(newVersion);
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });

    await POST(makePostRequest({ content: "text", jobId: JOB_ID }), makeParams());

    expect(mockJobDocumentLinkCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { jobId: JOB_ID, documentVersionId: "ver-2" },
      })
    );
  });

  it("does not create job link when job does not belong to user", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_ID, _count: { versions: 1 } });

    const newVersion = {
      id: "ver-2",
      label: "v2",
      status: "Draft",
      content: "text",
      isAiGenerated: true,
      createdAt: new Date(),
    };
    mockDocumentVersionCreate.mockResolvedValue(newVersion);
    mockJobFindFirst.mockResolvedValue(null); // job not found / not owned

    await POST(makePostRequest({ content: "text", jobId: JOB_ID }), makeParams());

    expect(mockJobDocumentLinkCreate).not.toHaveBeenCalled();
  });

  it("does not create job link when no jobId is provided", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_ID, _count: { versions: 1 } });

    const newVersion = {
      id: "ver-2",
      label: "v2",
      status: "Draft",
      content: "text",
      isAiGenerated: true,
      createdAt: new Date(),
    };
    mockDocumentVersionCreate.mockResolvedValue(newVersion);

    await POST(makePostRequest({ content: "text" }), makeParams());

    expect(mockJobFindFirst).not.toHaveBeenCalled();
    expect(mockJobDocumentLinkCreate).not.toHaveBeenCalled();
  });

  it("auto-labels first version as v1 when document has no existing versions (count=0)", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_ID, _count: { versions: 0 } });
    mockDocumentVersionCreate.mockResolvedValue({
      id: "ver-1",
      label: "v1",
      status: "Draft",
      content: "text",
      isAiGenerated: true,
      createdAt: new Date(),
    });

    await POST(makePostRequest({ content: "text" }), makeParams());

    expect(mockDocumentVersionCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ label: "v1" }) })
    );
  });

  it("treats whitespace-only label as absent and auto-labels instead", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_ID, _count: { versions: 2 } });
    mockDocumentVersionCreate.mockResolvedValue({
      id: "ver-3",
      label: "v3",
      status: "Draft",
      content: "text",
      isAiGenerated: true,
      createdAt: new Date(),
    });

    await POST(makePostRequest({ content: "text", label: "   " }), makeParams());

    expect(mockDocumentVersionCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ label: "v3" }) })
    );
  });

  it("returns 500 when the transaction throws", async () => {
    authenticatedUser();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_ID, _count: { versions: 1 } });
    mockTransaction.mockRejectedValue(new Error("DB connection lost"));

    const res = await POST(makePostRequest({ content: "text" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.error).toMatch(/failed to save version/i);
  });

  it("job link query includes authenticated user's ID — not a hardcoded filter", async () => {
    authenticatedUser(USER_ID);
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_ID, _count: { versions: 1 } });
    mockDocumentVersionCreate.mockResolvedValue({
      id: "ver-2",
      label: "v2",
      status: "Draft",
      content: "text",
      isAiGenerated: true,
      createdAt: new Date(),
    });
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });

    await POST(makePostRequest({ content: "text", jobId: JOB_ID }), makeParams());

    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_ID } })
    );
    // Must NOT be called without the userId filter
    expect(mockJobFindFirst).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID } })
    );
  });
});
