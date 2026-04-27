/**
 * Unit tests for GET /api/documents/[id]/versions/[versionId]/download
 */

import { NextRequest } from "next/server";
import { GET } from "@/app/api/documents/[id]/versions/[versionId]/download/route";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const USER_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const OTHER_USER_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
const DOCUMENT_ID = "dddddddd-dddd-4ddd-dddd-dddddddddddd";
const VERSION_ID = "vvvvvvvv-vvvv-4vvv-vvvv-vvvvvvvvvvvv";
const WRONG_DOC_ID = "ffffffff-ffff-4fff-ffff-ffffffffffff";

const mockGetUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: () => mockGetUser() } })
  ),
}));

const mockVersionFindUnique = jest.fn();
jest.mock("@/lib/prisma", () => ({
  prisma: {
    documentVersion: {
      findUnique: (...args: unknown[]) => mockVersionFindUnique(...args),
    },
  },
}));

const mockCreateSignedUrl = jest.fn();
jest.mock("@supabase/supabase-js", () => ({
  createClient: jest.fn(() => ({
    storage: {
      from: jest.fn(() => ({
        createSignedUrl: mockCreateSignedUrl,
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

function makeRequest() {
  return new NextRequest(
    `http://localhost/api/documents/${DOCUMENT_ID}/versions/${VERSION_ID}/download`
  );
}

function makeParams(docId = DOCUMENT_ID, versionId = VERSION_ID) {
  return { params: Promise.resolve({ id: docId, versionId }) };
}

// A version backed by a file in Supabase Storage
const fileVersion = {
  id: VERSION_ID,
  content: null,
  storagePath: `${USER_ID}/${DOCUMENT_ID}/resume.pdf`,
  document: { id: DOCUMENT_ID, userId: USER_ID, name: "My Resume" },
};

// A version backed by AI-generated text
const textVersion = {
  id: VERSION_ID,
  content: "This is my tailored resume content.",
  storagePath: null,
  document: { id: DOCUMENT_ID, userId: USER_ID, name: "My Resume" },
};

// A version with neither content nor storagePath
const emptyVersion = {
  id: VERSION_ID,
  content: null,
  storagePath: null,
  document: { id: DOCUMENT_ID, userId: USER_ID, name: "My Resume" },
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("GET /api/documents/[id]/versions/[versionId]/download", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ---- Auth ----------------------------------------------------------------

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockVersionFindUnique).not.toHaveBeenCalled();
  });

  // ---- Not found -----------------------------------------------------------

  it("returns 404 when version does not exist", async () => {
    authenticatedUser();
    mockVersionFindUnique.mockResolvedValue(null);

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json.error).toBe("Not found");
  });

  it("returns 404 when the URL document ID does not match the version's parent document", async () => {
    authenticatedUser();
    mockVersionFindUnique.mockResolvedValue(fileVersion);

    // Pass a different doc ID in the URL
    const res = await GET(makeRequest(), makeParams(WRONG_DOC_ID, VERSION_ID));
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json.error).toBe("Not found");
  });

  it("returns 404 when version has neither storagePath nor content", async () => {
    authenticatedUser();
    mockVersionFindUnique.mockResolvedValue(emptyVersion);

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json.error).toMatch(/no downloadable content/i);
  });

  // ---- Ownership -----------------------------------------------------------

  it("returns 403 when document belongs to a different user", async () => {
    authenticatedUser();
    mockVersionFindUnique.mockResolvedValue({
      ...fileVersion,
      document: { ...fileVersion.document, userId: OTHER_USER_ID },
    });

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error).toBe("Forbidden");
    expect(mockCreateSignedUrl).not.toHaveBeenCalled();
  });

  // ---- File-backed version -------------------------------------------------

  it("returns signed URL for a file-backed version", async () => {
    authenticatedUser();
    mockVersionFindUnique.mockResolvedValue(fileVersion);
    mockCreateSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://storage.example.com/signed?token=abc" },
      error: null,
    });

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.type).toBe("url");
    expect(json.url).toBe("https://storage.example.com/signed?token=abc");
    expect(json.filename).toBe("resume.pdf");
  });

  it("requests a signed URL with download:true", async () => {
    authenticatedUser();
    mockVersionFindUnique.mockResolvedValue(fileVersion);
    mockCreateSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://storage.example.com/signed" },
      error: null,
    });

    await GET(makeRequest(), makeParams());

    expect(mockCreateSignedUrl).toHaveBeenCalledWith(
      fileVersion.storagePath,
      60,
      expect.objectContaining({ download: true })
    );
  });

  it("derives filename from the last segment of storagePath", async () => {
    authenticatedUser();
    mockVersionFindUnique.mockResolvedValue({
      ...fileVersion,
      storagePath: `${USER_ID}/${DOCUMENT_ID}/my-cover-letter-v2.docx`,
    });
    mockCreateSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://storage.example.com/signed" },
      error: null,
    });

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();

    expect(json.filename).toBe("my-cover-letter-v2.docx");
  });

  it("returns 500 when Supabase Storage fails to create a signed URL", async () => {
    authenticatedUser();
    mockVersionFindUnique.mockResolvedValue(fileVersion);
    mockCreateSignedUrl.mockResolvedValue({
      data: null,
      error: new Error("Storage error"),
    });

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.error).toMatch(/failed to generate download link/i);
  });

  it("returns 500 when signedUrl is missing from response data", async () => {
    authenticatedUser();
    mockVersionFindUnique.mockResolvedValue(fileVersion);
    mockCreateSignedUrl.mockResolvedValue({
      data: { signedUrl: null },
      error: null,
    });

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.error).toMatch(/failed to generate download link/i);
  });

  // ---- Text-based version --------------------------------------------------

  it("returns text content and .txt filename for a text-based version", async () => {
    authenticatedUser();
    mockVersionFindUnique.mockResolvedValue(textVersion);

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.type).toBe("text");
    expect(json.content).toBe("This is my tailored resume content.");
    expect(json.filename).toBe("My Resume.txt");
  });

  it("does not call Supabase Storage for text-based versions", async () => {
    authenticatedUser();
    mockVersionFindUnique.mockResolvedValue(textVersion);

    await GET(makeRequest(), makeParams());

    expect(mockCreateSignedUrl).not.toHaveBeenCalled();
  });

  it("uses document name as the base for the text filename", async () => {
    authenticatedUser();
    mockVersionFindUnique.mockResolvedValue({
      ...textVersion,
      document: { ...textVersion.document, name: "Senior Engineer Cover Letter" },
    });

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();

    expect(json.filename).toBe("Senior Engineer Cover Letter.txt");
  });

  it("storagePath takes priority over content when a version has both", async () => {
    authenticatedUser();
    mockVersionFindUnique.mockResolvedValue({
      id: VERSION_ID,
      content: "Also has text content",
      storagePath: `${USER_ID}/${DOCUMENT_ID}/resume.pdf`,
      document: { id: DOCUMENT_ID, userId: USER_ID, name: "My Resume" },
    });
    mockCreateSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://storage.example.com/signed" },
      error: null,
    });

    const res = await GET(makeRequest(), makeParams());
    const json = await res.json();

    // Must return a signed URL, not the text content
    expect(json.type).toBe("url");
    expect(json.url).toBeDefined();
    expect(json.content).toBeUndefined();
  });

  // ---- DB query ------------------------------------------------------------

  it("looks up version by versionId and selects storagePath, content, and document ownership", async () => {
    authenticatedUser();
    mockVersionFindUnique.mockResolvedValue(textVersion);

    await GET(makeRequest(), makeParams());

    expect(mockVersionFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: VERSION_ID },
        select: expect.objectContaining({
          storagePath: true,
          content: true,
          document: expect.objectContaining({
            select: expect.objectContaining({
              userId: true,
            }),
          }),
        }),
      })
    );
  });
});
