/**
 * Security tests — document ownership and cross-user isolation.
 *
 * Documents use a 403 Forbidden pattern (not 404) for ownership violations,
 * meaning the API explicitly rejects access rather than hiding resource
 * existence. This file verifies:
 *
 *   1. User B cannot list versions of User A's document → 403
 *   2. User B cannot add a version to User A's document → 403
 *   3. User B cannot download a version of User A's document → 403
 *   4. The ownership comparison is driven by the authenticated user's ID —
 *      the route fetches the document's userId from the DB and compares it
 *      to user.id from auth (not from URL params).
 *   5. Job link creation in version POST is scoped to the authenticated user's
 *      jobs — User B cannot link a version to User A's job.
 */

import { NextRequest } from "next/server";
import { GET as getVersions, POST as postVersion } from "@/app/api/documents/[id]/versions/route";
import { GET as getDownload } from "@/app/api/documents/[id]/versions/[versionId]/download/route";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const USER_A_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa"; // document owner
const USER_B_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb"; // attacker

const DOC_ID = "cccccccc-cccc-4ccc-cccc-cccccccccccc"; // belongs to User A
const VERSION_ID = "dddddddd-dddd-4ddd-dddd-dddddddddddd";
const JOB_A_ID = "eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee"; // belongs to User A

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const mockGetUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: () => mockGetUser() } })
  ),
}));

const mockDocumentFindUnique = jest.fn();
const mockVersionFindUnique = jest.fn();
const mockVersionFindMany = jest.fn();
const mockJobFindFirst = jest.fn();
const mockJobDocumentLinkCreate = jest.fn();
const mockVersionCreate = jest.fn();
const mockTransaction = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    document: { findUnique: (...a: unknown[]) => mockDocumentFindUnique(...a) },
    documentVersion: {
      findUnique: (...a: unknown[]) => mockVersionFindUnique(...a),
      findMany: (...a: unknown[]) => mockVersionFindMany(...a),
      create: (...a: unknown[]) => mockVersionCreate(...a),
    },
    $transaction: (fn: (tx: unknown) => unknown) => mockTransaction(fn),
  },
}));

jest.mock("@supabase/supabase-js", () => ({
  createClient: jest.fn(() => ({
    storage: { from: jest.fn(() => ({ createSignedUrl: jest.fn() })) },
  })),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function asUserA() {
  mockGetUser.mockResolvedValue({ data: { user: { id: USER_A_ID } } });
}
function asUserB() {
  mockGetUser.mockResolvedValue({ data: { user: { id: USER_B_ID } } });
}

function docParams(id = DOC_ID) {
  return { params: Promise.resolve({ id }) };
}

function downloadParams(docId = DOC_ID, versionId = VERSION_ID) {
  return { params: Promise.resolve({ id: docId, versionId }) };
}

function getReq(url: string) {
  return new NextRequest(url);
}

function postReq(url: string, body: unknown) {
  return new NextRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// ---------------------------------------------------------------------------
// 1. GET /api/documents/[id]/versions — list versions
// ---------------------------------------------------------------------------
describe("GET /api/documents/[id]/versions — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 200 when User A accesses their own document versions", async () => {
    asUserA();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_A_ID });
    mockVersionFindMany.mockResolvedValue([]);
    const res = await getVersions(
      getReq(`http://localhost/api/documents/${DOC_ID}/versions`),
      docParams()
    );
    expect(res.status).toBe(200);
  });

  it("returns 403 when User B tries to list User A's document versions", async () => {
    asUserB();
    // Document exists and belongs to User A
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_A_ID });
    const res = await getVersions(
      getReq(`http://localhost/api/documents/${DOC_ID}/versions`),
      docParams()
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Forbidden");
    // Versions must NOT be fetched for User B
    expect(mockVersionFindMany).not.toHaveBeenCalled();
  });

  it("ownership check is driven by auth user.id — not URL param", async () => {
    // User B is authenticated and tries to access DOC_ID
    asUserB();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_A_ID });
    await getVersions(getReq(`http://localhost/api/documents/${DOC_ID}/versions`), docParams());
    // The route must look up the document (to get its userId)
    expect(mockDocumentFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: DOC_ID } })
    );
    // The 403 comes from comparing document.userId (USER_A_ID) !== user.id (USER_B_ID)
    // — not from a URL-level check — so we verify the document was fetched
  });
});

// ---------------------------------------------------------------------------
// 2. POST /api/documents/[id]/versions — add a version
// ---------------------------------------------------------------------------
describe("POST /api/documents/[id]/versions — ownership", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTransaction.mockImplementation((fn: (tx: unknown) => unknown) =>
      fn({
        documentVersion: { create: mockVersionCreate },
        job: { findFirst: mockJobFindFirst },
        jobDocumentLink: { create: mockJobDocumentLinkCreate },
      })
    );
  });

  it("returns 201 when User A adds a version to their own document", async () => {
    asUserA();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_A_ID, _count: { versions: 1 } });
    mockVersionCreate.mockResolvedValue({
      id: "ver-2",
      label: "v2",
      status: "Draft",
      content: "text",
      isAiGenerated: true,
      createdAt: new Date(),
    });
    const res = await postVersion(
      postReq(`http://localhost/api/documents/${DOC_ID}/versions`, { content: "Updated resume" }),
      docParams()
    );
    expect(res.status).toBe(201);
  });

  it("returns 403 when User B tries to add a version to User A's document", async () => {
    asUserB();
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_A_ID, _count: { versions: 1 } });
    const res = await postVersion(
      postReq(`http://localhost/api/documents/${DOC_ID}/versions`, {
        content: "Malicious content",
      }),
      docParams()
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Forbidden");
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("User B cannot link a version to User A's job — job lookup uses User B's ID", async () => {
    // User B somehow passes the document ownership check (hypothetical) but tries to link User A's job.
    // In practice User B is blocked at the document check, but we verify the job query is also scoped.
    asUserB();
    // Simulate User B owning the document (just to reach the job-link code)
    mockDocumentFindUnique.mockResolvedValue({ userId: USER_B_ID, _count: { versions: 1 } });
    mockVersionCreate.mockResolvedValue({
      id: "ver-2",
      label: "v2",
      status: "Draft",
      content: "text",
      isAiGenerated: true,
      createdAt: new Date(),
    });
    // Job A belongs to User A — findFirst with User B's ID returns null
    mockJobFindFirst.mockResolvedValue(null);

    await postVersion(
      postReq(`http://localhost/api/documents/${DOC_ID}/versions`, {
        content: "text",
        jobId: JOB_A_ID,
      }),
      docParams()
    );

    // The job lookup must use User B's authenticated ID — not User A's
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_A_ID, userId: USER_B_ID } })
    );
    // Since the job doesn't belong to User B, no link should be created
    expect(mockJobDocumentLinkCreate).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// 3. GET /api/documents/[id]/versions/[versionId]/download
// ---------------------------------------------------------------------------
describe("GET /api/documents/[id]/versions/[versionId]/download — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 200 when User A downloads their own document version", async () => {
    asUserA();
    mockVersionFindUnique.mockResolvedValue({
      id: VERSION_ID,
      content: "Resume text",
      storagePath: null,
      document: { id: DOC_ID, userId: USER_A_ID, name: "My Resume" },
    });
    const res = await getDownload(
      getReq(`http://localhost/api/documents/${DOC_ID}/versions/${VERSION_ID}/download`),
      downloadParams()
    );
    expect(res.status).toBe(200);
  });

  it("returns 403 when User B tries to download User A's document version", async () => {
    asUserB();
    mockVersionFindUnique.mockResolvedValue({
      id: VERSION_ID,
      content: "Resume text",
      storagePath: null,
      document: { id: DOC_ID, userId: USER_A_ID, name: "My Resume" },
    });
    const res = await getDownload(
      getReq(`http://localhost/api/documents/${DOC_ID}/versions/${VERSION_ID}/download`),
      downloadParams()
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Forbidden");
  });

  it("ownership check uses document.userId from DB — not from URL", async () => {
    // The URL contains DOC_ID but the ownership check must read document.userId from DB
    asUserB();
    mockVersionFindUnique.mockResolvedValue({
      id: VERSION_ID,
      content: "text",
      storagePath: null,
      document: { id: DOC_ID, userId: USER_A_ID, name: "My Resume" },
    });
    await getDownload(
      getReq(`http://localhost/api/documents/${DOC_ID}/versions/${VERSION_ID}/download`),
      downloadParams()
    );
    // Version must have been fetched (so document.userId could be compared)
    expect(mockVersionFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: VERSION_ID } })
    );
  });

  it("returns 404 (not 403) when the version's document ID does not match the URL doc ID", async () => {
    // This prevents a different kind of tampering: using a valid version ID with a wrong document ID in the URL
    asUserA();
    const DIFFERENT_DOC = "11111111-1111-4111-1111-111111111111";
    mockVersionFindUnique.mockResolvedValue({
      id: VERSION_ID,
      content: "text",
      storagePath: null,
      // version belongs to DOC_ID, but the URL says DIFFERENT_DOC
      document: { id: DOC_ID, userId: USER_A_ID, name: "My Resume" },
    });
    const res = await getDownload(
      getReq(`http://localhost/api/documents/${DIFFERENT_DOC}/versions/${VERSION_ID}/download`),
      downloadParams(DIFFERENT_DOC, VERSION_ID)
    );
    // Must return 404 — not 200 or 403 — since [id] in URL doesn't match version's document
    expect(res.status).toBe(404);
  });
});
