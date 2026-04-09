/**
 * Unit tests for GET /api/profile/skills and POST /api/profile/skills
 */

import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/profile/skills/route";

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
const mockSkillFindMany = jest.fn();
const mockSkillCreate = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    profile: {
      findUnique: (...args: unknown[]) => mockProfileFindUnique(...args),
      upsert: (...args: unknown[]) => mockProfileUpsert(...args),
    },
    skill: {
      findMany: (...args: unknown[]) => mockSkillFindMany(...args),
      create: (...args: unknown[]) => mockSkillCreate(...args),
    },
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makePostRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/profile/skills", {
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

const sampleSkill = {
  id: "skill-1",
  name: "TypeScript",
  category: "Programming Languages",
  proficiency: "Expert",
  sortOrder: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
};

// ---------------------------------------------------------------------------
// GET /api/profile/skills
// ---------------------------------------------------------------------------
describe("GET /api/profile/skills", () => {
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
    expect(json.skills).toEqual([]);
    expect(mockSkillFindMany).not.toHaveBeenCalled();
  });

  it("returns skills ordered by sortOrder ascending", async () => {
    authenticatedUser();
    mockProfileFindUnique.mockResolvedValue({ id: PROFILE_ID });
    mockSkillFindMany.mockResolvedValue([sampleSkill]);

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.skills).toHaveLength(1);
    expect(mockSkillFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { profileId: PROFILE_ID },
        orderBy: { sortOrder: "asc" },
      })
    );
  });

  it("scopes query to the authenticated user's profile", async () => {
    const OTHER_PROFILE_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
    authenticatedUser();
    mockProfileFindUnique.mockResolvedValue({ id: PROFILE_ID });
    mockSkillFindMany.mockResolvedValue([]);

    await GET();

    expect(mockSkillFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: PROFILE_ID } })
    );
    expect(mockSkillFindMany).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: OTHER_PROFILE_ID } })
    );
  });
});

// ---------------------------------------------------------------------------
// POST /api/profile/skills
// ---------------------------------------------------------------------------
describe("POST /api/profile/skills", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProfileUpsert.mockResolvedValue({ id: PROFILE_ID });
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await POST(makePostRequest({ name: "TypeScript" }));
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockSkillCreate).not.toHaveBeenCalled();
  });

  it("returns 400 when body is not valid JSON", async () => {
    authenticatedUser();

    const req = new NextRequest("http://localhost/api/profile/skills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not json {{{",
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toBe("Invalid JSON body");
  });

  it("returns 422 when name is missing", async () => {
    authenticatedUser();

    const res = await POST(makePostRequest({ category: "Languages" }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.name).toBeDefined();
    expect(mockSkillCreate).not.toHaveBeenCalled();
  });

  it("returns 422 when name is an empty string", async () => {
    authenticatedUser();

    const res = await POST(makePostRequest({ name: "" }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.name).toBeDefined();
    expect(mockSkillCreate).not.toHaveBeenCalled();
  });

  it("returns 422 when name exceeds 100 characters", async () => {
    authenticatedUser();

    const res = await POST(makePostRequest({ name: "A".repeat(101) }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.name).toBeDefined();
    expect(mockSkillCreate).not.toHaveBeenCalled();
  });

  it("returns 201 and the created skill on success", async () => {
    authenticatedUser();
    mockSkillCreate.mockResolvedValue(sampleSkill);

    const res = await POST(makePostRequest({ name: "TypeScript", sortOrder: 0 }));
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.skill.name).toBe("TypeScript");
    expect(mockSkillCreate).toHaveBeenCalledTimes(1);
  });

  it("upserts profile before creating skill", async () => {
    authenticatedUser();
    mockSkillCreate.mockResolvedValue(sampleSkill);

    await POST(makePostRequest({ name: "TypeScript", sortOrder: 0 }));

    expect(mockProfileUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: USER_ID },
        create: expect.objectContaining({ userId: USER_ID }),
      })
    );
    expect(mockSkillCreate).toHaveBeenCalled();
  });

  it("includes sortOrder in the created skill", async () => {
    authenticatedUser();
    mockSkillCreate.mockResolvedValue(sampleSkill);

    await POST(makePostRequest({ name: "TypeScript", sortOrder: 3 }));

    expect(mockSkillCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ sortOrder: 3 }),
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
    mockSkillFindMany.mockResolvedValue([]);

    await GET();

    expect(mockSkillFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: USER_B_PROFILE_ID } })
    );
    expect(mockSkillFindMany).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: USER_A_PROFILE_ID } })
    );
  });
});
