/**
 * Unit tests for GET /api/documents
 */

import { GET } from "@/app/api/documents/route";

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
jest.mock("@/lib/prisma", () => ({
  prisma: {
    document: { findMany: (...args: unknown[]) => mockDocumentFindMany(...args) },
  },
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

const mockDocuments = [
  {
    id: "doc-1",
    name: "Resume — Engineer at Acme",
    type: "resume",
    tag: null,
    createdAt: new Date("2026-04-01"),
    updatedAt: new Date("2026-04-01"),
    versions: [
      {
        id: "ver-1",
        label: "v1",
        status: "Draft",
        isAiGenerated: true,
        createdAt: new Date("2026-04-01"),
        jobDocumentLinks: [{ job: { id: "job-1", title: "Engineer", company: "Acme" } }],
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Tests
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
});
