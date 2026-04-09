/**
 * Unit tests for PATCH /api/profile/skills/[id] and DELETE /api/profile/skills/[id]
 */

import { NextRequest } from "next/server";
import { PATCH, DELETE } from "@/app/api/profile/skills/[id]/route";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const USER_ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const SKILL_ID = "skill-uuid-1234";

const mockGetUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: () => mockGetUser() } })
  ),
}));

const mockSkillFindFirst = jest.fn();
const mockSkillUpdate = jest.fn();
const mockSkillDelete = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    skill: {
      findFirst: (...args: unknown[]) => mockSkillFindFirst(...args),
      update: (...args: unknown[]) => mockSkillUpdate(...args),
      delete: (...args: unknown[]) => mockSkillDelete(...args),
    },
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makePatchRequest(body: unknown): NextRequest {
  return new NextRequest(`http://localhost/api/profile/skills/${SKILL_ID}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeDeleteRequest(): NextRequest {
  return new NextRequest(`http://localhost/api/profile/skills/${SKILL_ID}`, {
    method: "DELETE",
  });
}

function makeParams(id: string = SKILL_ID) {
  return { params: Promise.resolve({ id }) };
}

function authenticatedUser() {
  mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
}

function unauthenticatedUser() {
  mockGetUser.mockResolvedValue({ data: { user: null } });
}

function ownedSkill() {
  mockSkillFindFirst.mockResolvedValue({ id: SKILL_ID });
}

function notOwnedSkill() {
  mockSkillFindFirst.mockResolvedValue(null);
}

const updatedSkill = {
  id: SKILL_ID,
  name: "TypeScript",
  category: "Programming Languages",
  proficiency: "Expert",
  sortOrder: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
};

// ---------------------------------------------------------------------------
// PATCH /api/profile/skills/[id]
// ---------------------------------------------------------------------------
describe("PATCH /api/profile/skills/[id]", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await PATCH(makePatchRequest({ name: "TypeScript" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockSkillUpdate).not.toHaveBeenCalled();
  });

  it("returns 404 when skill is not owned by the user", async () => {
    authenticatedUser();
    notOwnedSkill();

    const res = await PATCH(makePatchRequest({ name: "TypeScript" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json.error).toBe("Skill not found");
    expect(mockSkillUpdate).not.toHaveBeenCalled();
  });

  it("returns 400 when body is not valid JSON", async () => {
    authenticatedUser();
    ownedSkill();

    const req = new NextRequest(`http://localhost/api/profile/skills/${SKILL_ID}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: "not json {{{",
    });

    const res = await PATCH(req, makeParams());
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toBe("Invalid JSON body");
  });

  it("returns 422 when name is an empty string", async () => {
    authenticatedUser();
    ownedSkill();

    const res = await PATCH(makePatchRequest({ name: "" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.name).toBeDefined();
    expect(mockSkillUpdate).not.toHaveBeenCalled();
  });

  it("returns 422 when name exceeds 100 characters", async () => {
    authenticatedUser();
    ownedSkill();

    const res = await PATCH(makePatchRequest({ name: "A".repeat(101) }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.name).toBeDefined();
    expect(mockSkillUpdate).not.toHaveBeenCalled();
  });

  it("returns 200 and the updated skill on success", async () => {
    authenticatedUser();
    ownedSkill();
    mockSkillUpdate.mockResolvedValue(updatedSkill);

    const res = await PATCH(makePatchRequest({ name: "TypeScript" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.skill.name).toBe("TypeScript");
    expect(mockSkillUpdate).toHaveBeenCalledTimes(1);
  });

  it("updates sortOrder when provided", async () => {
    authenticatedUser();
    ownedSkill();
    mockSkillUpdate.mockResolvedValue({ ...updatedSkill, sortOrder: 2 });

    await PATCH(makePatchRequest({ sortOrder: 2 }), makeParams());

    expect(mockSkillUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ sortOrder: 2 }),
      })
    );
  });

  it("checks ownership using the authenticated user's ID", async () => {
    authenticatedUser();
    ownedSkill();
    mockSkillUpdate.mockResolvedValue(updatedSkill);

    await PATCH(makePatchRequest({ name: "TypeScript" }), makeParams());

    expect(mockSkillFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: SKILL_ID, profile: { userId: USER_ID } },
      })
    );
  });
});

// ---------------------------------------------------------------------------
// DELETE /api/profile/skills/[id]
// ---------------------------------------------------------------------------
describe("DELETE /api/profile/skills/[id]", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await DELETE(makeDeleteRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockSkillDelete).not.toHaveBeenCalled();
  });

  it("returns 404 when skill is not owned by the user", async () => {
    authenticatedUser();
    notOwnedSkill();

    const res = await DELETE(makeDeleteRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json.error).toBe("Skill not found");
    expect(mockSkillDelete).not.toHaveBeenCalled();
  });

  it("returns 200 and deletes the skill on success", async () => {
    authenticatedUser();
    ownedSkill();
    mockSkillDelete.mockResolvedValue(undefined);

    const res = await DELETE(makeDeleteRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(mockSkillDelete).toHaveBeenCalledWith({ where: { id: SKILL_ID } });
  });
});

// ---------------------------------------------------------------------------
// Ownership isolation
// ---------------------------------------------------------------------------
describe("Ownership isolation", () => {
  const USER_B_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("PATCH returns 404 when User B tries to update User A's skill", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_B_ID } } });
    notOwnedSkill();

    const res = await PATCH(makePatchRequest({ name: "TypeScript" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(mockSkillUpdate).not.toHaveBeenCalled();
  });

  it("DELETE returns 404 when User B tries to delete User A's skill", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_B_ID } } });
    notOwnedSkill();

    const res = await DELETE(makeDeleteRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(mockSkillDelete).not.toHaveBeenCalled();
  });
});
