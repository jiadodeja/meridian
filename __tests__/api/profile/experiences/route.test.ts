/**
 * Unit tests for GET /api/profile/experiences and POST /api/profile/experiences
 */

import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/profile/experiences/route";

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
const mockExperienceFindMany = jest.fn();
const mockExperienceCreate = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    profile: {
      findUnique: (...args: unknown[]) => mockProfileFindUnique(...args),
      upsert: (...args: unknown[]) => mockProfileUpsert(...args),
    },
    experience: {
      findMany: (...args: unknown[]) => mockExperienceFindMany(...args),
      create: (...args: unknown[]) => mockExperienceCreate(...args),
    },
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makePostRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/profile/experiences", {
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

const sampleExperience = {
  id: "exp-1",
  type: "employment",
  title: "Software Engineer",
  organization: "Acme Corp",
  location: "New York, NY",
  startDate: new Date("2022-01-01"),
  endDate: null,
  current: true,
  description: "Built things.",
  bullets: ["Led team", "Shipped features"],
  sortOrder: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
};

// ---------------------------------------------------------------------------
// GET /api/profile/experiences
// ---------------------------------------------------------------------------
describe("GET /api/profile/experiences", () => {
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
    expect(json.experiences).toEqual([]);
    expect(mockExperienceFindMany).not.toHaveBeenCalled();
  });

  it("returns experiences ordered by sortOrder", async () => {
    authenticatedUser();
    mockProfileFindUnique.mockResolvedValue({ id: PROFILE_ID });
    mockExperienceFindMany.mockResolvedValue([sampleExperience]);

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.experiences).toHaveLength(1);
    expect(mockExperienceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { profileId: PROFILE_ID },
        orderBy: { sortOrder: "asc" },
      })
    );
  });

  it("scopes query to the authenticated user's profile — not another user's", async () => {
    const OTHER_PROFILE_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
    authenticatedUser();
    mockProfileFindUnique.mockResolvedValue({ id: PROFILE_ID });
    mockExperienceFindMany.mockResolvedValue([]);

    await GET();

    expect(mockExperienceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: PROFILE_ID } })
    );
    expect(mockExperienceFindMany).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: OTHER_PROFILE_ID } })
    );
  });
});

// ---------------------------------------------------------------------------
// POST /api/profile/experiences
// ---------------------------------------------------------------------------
describe("POST /api/profile/experiences", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProfileUpsert.mockResolvedValue({ id: PROFILE_ID });
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await POST(makePostRequest({ title: "Engineer" }));
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockExperienceCreate).not.toHaveBeenCalled();
  });

  it("returns 400 when body is not valid JSON", async () => {
    authenticatedUser();

    const req = new NextRequest("http://localhost/api/profile/experiences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not json {{{",
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toBe("Invalid JSON body");
  });

  it("returns 422 when title is missing", async () => {
    authenticatedUser();

    const res = await POST(makePostRequest({ type: "employment" }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.title).toBeDefined();
    expect(mockExperienceCreate).not.toHaveBeenCalled();
  });

  it("returns 422 when title exceeds 200 characters", async () => {
    authenticatedUser();

    const res = await POST(makePostRequest({ title: "A".repeat(201) }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.title).toBeDefined();
    expect(mockExperienceCreate).not.toHaveBeenCalled();
  });

  it("returns 422 when bullets array exceeds 20 items", async () => {
    authenticatedUser();

    const res = await POST(
      makePostRequest({ title: "Engineer", bullets: Array(21).fill("bullet") })
    );
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.bullets).toBeDefined();
    expect(mockExperienceCreate).not.toHaveBeenCalled();
  });

  it("returns 201 and the created experience on success", async () => {
    authenticatedUser();
    mockExperienceCreate.mockResolvedValue(sampleExperience);

    const res = await POST(
      makePostRequest({
        title: "Software Engineer",
        type: "employment",
        current: true,
        bullets: ["Led team"],
        sortOrder: 0,
      })
    );
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.experience.title).toBe("Software Engineer");
    expect(mockExperienceCreate).toHaveBeenCalledTimes(1);
  });

  it("upserts profile before creating experience", async () => {
    authenticatedUser();
    mockExperienceCreate.mockResolvedValue(sampleExperience);

    await POST(makePostRequest({ title: "Engineer", current: false }));

    expect(mockProfileUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: USER_ID },
        create: expect.objectContaining({ userId: USER_ID }),
      })
    );
    expect(mockExperienceCreate).toHaveBeenCalled();
  });

  it("converts date strings to Date objects", async () => {
    authenticatedUser();
    mockExperienceCreate.mockResolvedValue(sampleExperience);

    await POST(
      makePostRequest({
        title: "Engineer",
        startDate: "2022-01-15",
        endDate: "2024-03-01",
        current: false,
      })
    );

    expect(mockExperienceCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          startDate: new Date("2022-01-15"),
          endDate: new Date("2024-03-01"),
        }),
      })
    );
  });

  it("stores null for dates when not provided", async () => {
    authenticatedUser();
    mockExperienceCreate.mockResolvedValue(sampleExperience);

    await POST(makePostRequest({ title: "Engineer", current: true }));

    expect(mockExperienceCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ startDate: null, endDate: null }),
      })
    );
  });
});

// ---------------------------------------------------------------------------
// Cross-user ownership isolation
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
    mockExperienceFindMany.mockResolvedValue([]);

    await GET();

    expect(mockExperienceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: USER_B_PROFILE_ID } })
    );
    expect(mockExperienceFindMany).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: USER_A_PROFILE_ID } })
    );
  });
});
