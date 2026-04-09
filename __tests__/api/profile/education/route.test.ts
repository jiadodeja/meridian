/**
 * Unit tests for GET /api/profile/education and POST /api/profile/education
 */

import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/profile/education/route";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const USER_ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const PROFILE_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";

const mockGetUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: () => mockGetUser() } })
  ),
}));

const mockProfileFindUnique = jest.fn();
const mockProfileUpsert = jest.fn();
const mockEducationFindMany = jest.fn();
const mockEducationCreate = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    profile: {
      findUnique: (...args: unknown[]) => mockProfileFindUnique(...args),
      upsert: (...args: unknown[]) => mockProfileUpsert(...args),
    },
    education: {
      findMany: (...args: unknown[]) => mockEducationFindMany(...args),
      create: (...args: unknown[]) => mockEducationCreate(...args),
    },
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makePostRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/profile/education", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function authenticatedUser() {
  mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
}

function unauthenticatedUser() {
  mockGetUser.mockResolvedValue({ data: { user: null } });
}

const sampleEducation = {
  id: "edu-1",
  institution: "MIT",
  degree: "Bachelor of Science",
  field: "Computer Science",
  startDate: new Date("2018-09-01"),
  endDate: new Date("2022-05-15"),
  gpa: "3.9",
  honors: "Magna Cum Laude",
  createdAt: new Date(),
  updatedAt: new Date(),
};

// ---------------------------------------------------------------------------
// GET /api/profile/education
// ---------------------------------------------------------------------------
describe("GET /api/profile/education", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockProfileFindUnique).not.toHaveBeenCalled();
  });

  it("returns empty array when user has no profile yet", async () => {
    authenticatedUser();
    mockProfileFindUnique.mockResolvedValue(null);

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.education).toEqual([]);
    expect(mockEducationFindMany).not.toHaveBeenCalled();
  });

  it("returns education ordered by startDate descending with nulls last", async () => {
    authenticatedUser();
    mockProfileFindUnique.mockResolvedValue({ id: PROFILE_ID });
    mockEducationFindMany.mockResolvedValue([sampleEducation]);

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.education).toHaveLength(1);
    expect(mockEducationFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { profileId: PROFILE_ID },
        orderBy: { startDate: { sort: "desc", nulls: "last" } },
      })
    );
  });

  it("scopes query to the authenticated user's profile", async () => {
    const OTHER_PROFILE_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
    authenticatedUser();
    mockProfileFindUnique.mockResolvedValue({ id: PROFILE_ID });
    mockEducationFindMany.mockResolvedValue([]);

    await GET();

    expect(mockEducationFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: PROFILE_ID } })
    );
    expect(mockEducationFindMany).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: OTHER_PROFILE_ID } })
    );
  });
});

// ---------------------------------------------------------------------------
// POST /api/profile/education
// ---------------------------------------------------------------------------
describe("POST /api/profile/education", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProfileUpsert.mockResolvedValue({ id: PROFILE_ID });
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await POST(makePostRequest({ institution: "MIT" }));
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockEducationCreate).not.toHaveBeenCalled();
  });

  it("returns 400 when body is not valid JSON", async () => {
    authenticatedUser();

    const req = new NextRequest("http://localhost/api/profile/education", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not json {{{",
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toBe("Invalid JSON body");
  });

  it("returns 422 when institution is missing", async () => {
    authenticatedUser();

    const res = await POST(makePostRequest({ degree: "BSc" }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.institution).toBeDefined();
    expect(mockEducationCreate).not.toHaveBeenCalled();
  });

  it("returns 422 when institution is an empty string", async () => {
    authenticatedUser();

    const res = await POST(makePostRequest({ institution: "" }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.institution).toBeDefined();
    expect(mockEducationCreate).not.toHaveBeenCalled();
  });

  it("returns 422 when institution exceeds 200 characters", async () => {
    authenticatedUser();

    const res = await POST(makePostRequest({ institution: "A".repeat(201) }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.institution).toBeDefined();
    expect(mockEducationCreate).not.toHaveBeenCalled();
  });

  it("returns 201 and the created education on success", async () => {
    authenticatedUser();
    mockEducationCreate.mockResolvedValue(sampleEducation);

    const res = await POST(makePostRequest({ institution: "MIT" }));
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.education.institution).toBe("MIT");
    expect(mockEducationCreate).toHaveBeenCalledTimes(1);
  });

  it("upserts profile before creating education", async () => {
    authenticatedUser();
    mockEducationCreate.mockResolvedValue(sampleEducation);

    await POST(makePostRequest({ institution: "MIT" }));

    expect(mockProfileUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: USER_ID },
        create: expect.objectContaining({ userId: USER_ID }),
      })
    );
    expect(mockEducationCreate).toHaveBeenCalled();
  });

  it("converts date strings to Date objects", async () => {
    authenticatedUser();
    mockEducationCreate.mockResolvedValue(sampleEducation);

    await POST(
      makePostRequest({
        institution: "MIT",
        startDate: "2018-09-01",
        endDate: "2022-05-15",
      })
    );

    expect(mockEducationCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          startDate: new Date("2018-09-01"),
          endDate: new Date("2022-05-15"),
        }),
      })
    );
  });

  it("stores null for dates when not provided", async () => {
    authenticatedUser();
    mockEducationCreate.mockResolvedValue(sampleEducation);

    await POST(makePostRequest({ institution: "MIT" }));

    expect(mockEducationCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ startDate: null, endDate: null }),
      })
    );
  });
});

// ---------------------------------------------------------------------------
// Ownership isolation
// ---------------------------------------------------------------------------
describe("Ownership isolation", () => {
  const USER_A_PROFILE_ID = "cccccccc-cccc-4ccc-cccc-cccccccccccc";
  const USER_B_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
  const USER_B_PROFILE_ID = "dddddddd-dddd-4ddd-dddd-dddddddddddd";

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("GET scopes to User B's profile — never queries User A's profile", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_B_ID } } });
    mockProfileFindUnique.mockResolvedValue({ id: USER_B_PROFILE_ID });
    mockEducationFindMany.mockResolvedValue([]);

    await GET();

    expect(mockEducationFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: USER_B_PROFILE_ID } })
    );
    expect(mockEducationFindMany).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: USER_A_PROFILE_ID } })
    );
  });
});
