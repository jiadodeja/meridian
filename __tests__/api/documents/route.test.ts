/**
 * Unit tests for GET and POST /api/documents
 */

import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/documents/route";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const USER_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";

const mockGetUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: () => mockGetUser() } })
  ),
}));

const mockDocumentFindMany = jest.fn();
const mockDocumentCreate = jest.fn();
const mockDocumentDelete = jest.fn();
const mockDocumentVersionCreate = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    document: {
      findMany: (...args: unknown[]) => mockDocumentFindMany(...args),
      create: (...args: unknown[]) => mockDocumentCreate(...args),
      delete: (...args: unknown[]) => mockDocumentDelete(...args),
    },
    documentVersion: {
      create: (...args: unknown[]) => mockDocumentVersionCreate(...args),
    },
  },
}));

// Supabase storage mock
const mockStorageUpload = jest.fn();
const mockStorageRemove = jest.fn();

jest.mock("@supabase/supabase-js", () => ({
  createClient: jest.fn(() => ({
    storage: {
      from: jest.fn(() => ({
        upload: mockStorageUpload,
        remove: mockStorageRemove,
      })),
    },
  })),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function authenticatedUser() {
  mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
}

function unauthenticatedUser() {
  mockGetUser.mockResolvedValue({ data: { user: null } });
}

function makeMultipartRequest(fields: {
  file?: File | null;
  name?: string;
  type?: string;
  tags?: string;
}): NextRequest {
  const form = new FormData();
  if (fields.file) form.append("file", fields.file);
  if (fields.name !== undefined) form.append("name", fields.name);
  if (fields.type !== undefined) form.append("type", fields.type);
  if (fields.tags !== undefined) form.append("tags", fields.tags);

  return new NextRequest("http://localhost/api/documents", {
    method: "POST",
    body: form,
  });
}

function makePdfFile(name = "resume.pdf", size = 1024): File {
  const content = new Uint8Array(size).fill(65); // 'A' bytes
  return new File([content], name, { type: "application/pdf" });
}

function makeDocxFile(name = "resume.docx", size = 1024): File {
  const content = new Uint8Array(size).fill(65);
  return new File([content], name, {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

const mockDocuments = [
  {
    id: "doc-1",
    name: "Resume — Engineer at Acme",
    type: "resume",
    status: "Draft",
    tags: [],
    createdAt: new Date("2026-04-01"),
    updatedAt: new Date("2026-04-01"),
    _count: { versions: 2 },
    versions: [
      {
        id: "ver-1",
        label: "v1",
        status: "Draft",
        content: "Resume content",
        isAiGenerated: true,
        createdAt: new Date("2026-04-01"),
        jobDocumentLinks: [{ job: { id: "job-1", title: "Engineer", company: "Acme" } }],
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// GET tests
// ---------------------------------------------------------------------------
describe("GET /api/documents", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockDocumentFindMany).not.toHaveBeenCalled();
  });

  it("returns 200 with documents array on success", async () => {
    authenticatedUser();
    mockDocumentFindMany.mockResolvedValue(mockDocuments);

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.documents).toHaveLength(1);
    expect(json.documents[0].name).toBe("Resume — Engineer at Acme");
  });

  it("returns 200 with empty array when user has no documents", async () => {
    authenticatedUser();
    mockDocumentFindMany.mockResolvedValue([]);

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.documents).toEqual([]);
  });

  it("scopes query to authenticated user's ID", async () => {
    authenticatedUser();
    mockDocumentFindMany.mockResolvedValue([]);

    await GET();

    expect(mockDocumentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER_ID } })
    );
  });

  it("orders documents by createdAt descending", async () => {
    authenticatedUser();
    mockDocumentFindMany.mockResolvedValue([]);

    await GET();

    expect(mockDocumentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { createdAt: "desc" } })
    );
  });

  it("includes version count in the response", async () => {
    authenticatedUser();
    mockDocumentFindMany.mockResolvedValue(mockDocuments);

    const res = await GET();
    const json = await res.json();

    expect(json.documents[0]._count.versions).toBe(2);
  });

  it("requests _count.versions in the query", async () => {
    authenticatedUser();
    mockDocumentFindMany.mockResolvedValue([]);

    await GET();

    expect(mockDocumentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          _count: { select: { versions: true } },
        }),
      })
    );
  });
});

// ---------------------------------------------------------------------------
// POST tests
// ---------------------------------------------------------------------------
describe("POST /api/documents", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStorageUpload.mockResolvedValue({ error: null });
    mockStorageRemove.mockResolvedValue({ error: null });
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const req = makeMultipartRequest({ file: makePdfFile(), name: "My Resume", type: "resume" });
    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockDocumentCreate).not.toHaveBeenCalled();
  });

  it("returns 400 when name is missing", async () => {
    authenticatedUser();

    const req = makeMultipartRequest({ file: makePdfFile(), name: "", type: "resume" });
    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/name is required/i);
  });

  it("returns 400 when type is invalid", async () => {
    authenticatedUser();

    const req = makeMultipartRequest({
      file: makePdfFile(),
      name: "My Resume",
      type: "invalid_type",
    });
    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/type must be one of/i);
  });

  it("returns 400 when no file is provided", async () => {
    authenticatedUser();

    const req = makeMultipartRequest({ name: "My Resume", type: "resume" });
    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/file is required/i);
  });

  it("returns 400 when file has an unsupported extension", async () => {
    authenticatedUser();

    const txtFile = new File(["content"], "resume.txt", { type: "text/plain" });
    const req = makeMultipartRequest({ file: txtFile, name: "My Resume", type: "resume" });
    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/only .pdf, .docx/i);
  });

  it("returns 400 when file has an unsupported MIME type", async () => {
    authenticatedUser();

    // Extension matches but MIME type doesn't
    const badFile = new File(["content"], "resume.pdf", { type: "text/plain" });
    const req = makeMultipartRequest({ file: badFile, name: "My Resume", type: "resume" });
    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/unsupported file type/i);
  });

  it("returns 400 when file exceeds 5 MB", async () => {
    authenticatedUser();

    const bigFile = makePdfFile("big.pdf", 5 * 1024 * 1024 + 1);
    const req = makeMultipartRequest({ file: bigFile, name: "My Resume", type: "resume" });
    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/5 MB/i);
  });

  it("returns 400 when file is empty (0 bytes)", async () => {
    authenticatedUser();

    const emptyFile = makePdfFile("empty.pdf", 0);
    const req = makeMultipartRequest({ file: emptyFile, name: "My Resume", type: "resume" });
    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/empty/i);
  });

  it("returns 201 with document and version on successful PDF upload", async () => {
    authenticatedUser();

    const createdDoc = { id: "doc-new" };
    const createdVersion = {
      id: "ver-1",
      label: "v1",
      storagePath: `${USER_ID}/doc-new/resume.pdf`,
      createdAt: new Date(),
    };

    mockDocumentCreate.mockResolvedValue(createdDoc);
    mockDocumentVersionCreate.mockResolvedValue(createdVersion);

    const req = makeMultipartRequest({ file: makePdfFile(), name: "My Resume", type: "resume" });
    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.document.id).toBe("doc-new");
    expect(json.document.name).toBe("My Resume");
    expect(json.document.type).toBe("resume");
    expect(json.document.version.id).toBe("ver-1");
    expect(json.document.version.label).toBe("v1");
  });

  it("returns 201 on successful DOCX upload", async () => {
    authenticatedUser();

    mockDocumentCreate.mockResolvedValue({ id: "doc-new" });
    mockDocumentVersionCreate.mockResolvedValue({
      id: "ver-1",
      label: "v1",
      storagePath: `${USER_ID}/doc-new/cover.docx`,
      createdAt: new Date(),
    });

    const req = makeMultipartRequest({
      file: makeDocxFile("cover.docx"),
      name: "Cover Letter",
      type: "cover_letter",
    });
    const res = await POST(req);

    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.document.type).toBe("cover_letter");
  });

  it("uploads file to Supabase Storage with correct path", async () => {
    authenticatedUser();

    const docId = "doc-abc";
    mockDocumentCreate.mockResolvedValue({ id: docId });
    mockDocumentVersionCreate.mockResolvedValue({
      id: "ver-1",
      label: "v1",
      storagePath: `${USER_ID}/${docId}/resume.pdf`,
      createdAt: new Date(),
    });

    const req = makeMultipartRequest({
      file: makePdfFile("resume.pdf"),
      name: "My Resume",
      type: "resume",
    });
    await POST(req);

    expect(mockStorageUpload).toHaveBeenCalledWith(
      `${USER_ID}/${docId}/resume.pdf`,
      expect.any(ArrayBuffer),
      expect.objectContaining({ contentType: "application/pdf" })
    );
  });

  it("creates document version with storagePath and isAiGenerated: false", async () => {
    authenticatedUser();

    const docId = "doc-xyz";
    mockDocumentCreate.mockResolvedValue({ id: docId });
    mockDocumentVersionCreate.mockResolvedValue({
      id: "ver-1",
      label: "v1",
      storagePath: `${USER_ID}/${docId}/resume.pdf`,
      createdAt: new Date(),
    });

    const req = makeMultipartRequest({ file: makePdfFile(), name: "My Resume", type: "resume" });
    await POST(req);

    expect(mockDocumentVersionCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          documentId: docId,
          label: "v1",
          isAiGenerated: false,
          storagePath: expect.stringContaining(docId),
        }),
      })
    );
  });

  it("parses comma-separated tags and stores them", async () => {
    authenticatedUser();

    mockDocumentCreate.mockResolvedValue({ id: "doc-1" });
    mockDocumentVersionCreate.mockResolvedValue({
      id: "ver-1",
      label: "v1",
      storagePath: "path",
      createdAt: new Date(),
    });

    const req = makeMultipartRequest({
      file: makePdfFile(),
      name: "My Resume",
      type: "resume",
      tags: "backend, senior, remote",
    });
    await POST(req);

    expect(mockDocumentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tags: ["backend", "senior", "remote"],
        }),
      })
    );
  });

  it("rolls back document record when storage upload fails", async () => {
    authenticatedUser();
    mockDocumentCreate.mockResolvedValue({ id: "doc-fail" });
    mockDocumentDelete.mockResolvedValue({ id: "doc-fail" });
    mockStorageUpload.mockResolvedValue({ error: new Error("Upload error") });

    const req = makeMultipartRequest({ file: makePdfFile(), name: "My Resume", type: "resume" });
    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.error).toMatch(/failed to upload/i);
    expect(mockDocumentDelete).toHaveBeenCalledWith({ where: { id: "doc-fail" } });
    expect(mockDocumentVersionCreate).not.toHaveBeenCalled();
  });

  it("rolls back storage object AND document record when version creation fails", async () => {
    authenticatedUser();

    const mockStorageRemoveInner = jest.fn().mockResolvedValue({ error: null });
    const { createClient } = jest.requireMock("@supabase/supabase-js") as {
      createClient: jest.Mock;
    };
    createClient.mockReturnValue({
      storage: {
        from: jest.fn(() => ({
          upload: mockStorageUpload,
          remove: mockStorageRemoveInner,
        })),
      },
    });

    const docId = "doc-ver-fail";
    mockDocumentCreate.mockResolvedValue({ id: docId });
    mockDocumentDelete.mockResolvedValue({ id: docId });
    mockStorageUpload.mockResolvedValue({ error: null });
    mockDocumentVersionCreate.mockRejectedValue(new Error("DB write failed"));

    const req = makeMultipartRequest({
      file: makePdfFile("resume.pdf"),
      name: "Resume",
      type: "resume",
    });
    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.error).toMatch(/failed to save document version/i);
    // Storage object should be removed
    expect(mockStorageRemoveInner).toHaveBeenCalledWith(
      expect.arrayContaining([expect.stringContaining(docId)])
    );
    // Document record should be deleted
    expect(mockDocumentDelete).toHaveBeenCalledWith({ where: { id: docId } });
  });
});
