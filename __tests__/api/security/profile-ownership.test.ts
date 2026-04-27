/**
 * Security tests — profile sub-resource ownership and cross-user isolation.
 *
 * Profile data is stored in a two-level ownership chain:
 *   auth.user → profile → education / experience / skill
 *
 * For collection routes (GET/POST), the query must include:
 *   profile.findUnique({ where: { userId: authenticatedUserId } })
 *
 * For item routes (PATCH/DELETE /api/profile/X/[id]), the query must include:
 *   findFirst({ where: { id, profile: { userId: authenticatedUserId } } })
 *
 * These tests verify both levels of the chain cannot be bypassed by a
 * different authenticated user.
 */

import { NextRequest } from "next/server";

// Collection routes
import { GET as getEducation, POST as postEducation } from "@/app/api/profile/education/route";
import { GET as getExperiences, POST as postExperience } from "@/app/api/profile/experiences/route";
import { GET as getSkills, POST as postSkill } from "@/app/api/profile/skills/route";

// Item routes
import {
  PATCH as patchEducation,
  DELETE as deleteEducation,
} from "@/app/api/profile/education/[id]/route";
import {
  PATCH as patchExperience,
  DELETE as deleteExperience,
} from "@/app/api/profile/experiences/[id]/route";
import { PATCH as patchSkill, DELETE as deleteSkill } from "@/app/api/profile/skills/[id]/route";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const USER_A_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const USER_B_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";

// Profile rows — each user has their own
const PROFILE_A_ID = "11111111-1111-4111-1111-111111111111";
const PROFILE_B_ID = "22222222-2222-4222-2222-222222222222";

// Resource IDs belonging to User A
const EDU_ID = "cccccccc-cccc-4ccc-cccc-cccccccccccc";
const EXP_ID = "dddddddd-dddd-4ddd-dddd-dddddddddddd";
const SKLL_ID = "eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const mockGetUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: () => mockGetUser() } })
  ),
}));

const mockProfileFindUnique = jest.fn();
const mockProfileUpsert = jest.fn();
const mockEduFindMany = jest.fn();
const mockEduFindFirst = jest.fn();
const mockEduCreate = jest.fn();
const mockEduUpdate = jest.fn();
const mockEduDelete = jest.fn();
const mockExpFindMany = jest.fn();
const mockExpFindFirst = jest.fn();
const mockExpCreate = jest.fn();
const mockExpUpdate = jest.fn();
const mockExpDelete = jest.fn();
const mockSkillFindMany = jest.fn();
const mockSkillFindFirst = jest.fn();
const mockSkillCreate = jest.fn();
const mockSkillUpdate = jest.fn();
const mockSkillDelete = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    profile: {
      findUnique: (...a: unknown[]) => mockProfileFindUnique(...a),
      upsert: (...a: unknown[]) => mockProfileUpsert(...a),
    },
    education: {
      findMany: (...a: unknown[]) => mockEduFindMany(...a),
      findFirst: (...a: unknown[]) => mockEduFindFirst(...a),
      create: (...a: unknown[]) => mockEduCreate(...a),
      update: (...a: unknown[]) => mockEduUpdate(...a),
      delete: (...a: unknown[]) => mockEduDelete(...a),
    },
    experience: {
      findMany: (...a: unknown[]) => mockExpFindMany(...a),
      findFirst: (...a: unknown[]) => mockExpFindFirst(...a),
      create: (...a: unknown[]) => mockExpCreate(...a),
      update: (...a: unknown[]) => mockExpUpdate(...a),
      delete: (...a: unknown[]) => mockExpDelete(...a),
    },
    skill: {
      findMany: (...a: unknown[]) => mockSkillFindMany(...a),
      findFirst: (...a: unknown[]) => mockSkillFindFirst(...a),
      create: (...a: unknown[]) => mockSkillCreate(...a),
      update: (...a: unknown[]) => mockSkillUpdate(...a),
      delete: (...a: unknown[]) => mockSkillDelete(...a),
    },
  },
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

function itemParams(id: string) {
  return { params: Promise.resolve({ id }) };
}

function patchReq(path: string, body: unknown): NextRequest {
  return new NextRequest(`http://localhost${path}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function deleteReq(path: string): NextRequest {
  return new NextRequest(`http://localhost${path}`, { method: "DELETE" });
}

// ---------------------------------------------------------------------------
// Education collection routes
// ---------------------------------------------------------------------------
describe("GET /api/profile/education — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("scopes profile lookup to the authenticated user", async () => {
    asUserA();
    mockProfileFindUnique.mockResolvedValue({ id: PROFILE_A_ID });
    mockEduFindMany.mockResolvedValue([]);
    await getEducation();
    expect(mockProfileFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER_A_ID } })
    );
  });

  it("User B gets their own (empty) profile — never sees User A's data", async () => {
    asUserB();
    mockProfileFindUnique.mockResolvedValue({ id: PROFILE_B_ID });
    mockEduFindMany.mockResolvedValue([]);
    await getEducation();
    expect(mockProfileFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER_B_ID } })
    );
    expect(mockProfileFindUnique).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER_A_ID } })
    );
    // Education query must use User B's profile ID, not User A's
    expect(mockEduFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: PROFILE_B_ID } })
    );
    expect(mockEduFindMany).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: PROFILE_A_ID } })
    );
  });
});

describe("POST /api/profile/education — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("upserts profile scoped to the authenticated user", async () => {
    asUserB();
    mockProfileUpsert.mockResolvedValue({ id: PROFILE_B_ID });
    mockEduCreate.mockResolvedValue({ id: EDU_ID, institution: "MIT" });
    const req = new NextRequest("http://localhost/api/profile/education", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ institution: "MIT" }),
    });
    await postEducation(req);
    // The upsert must use User B's ID — not User A's
    expect(mockProfileUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: USER_B_ID },
        create: expect.objectContaining({ userId: USER_B_ID }),
      })
    );
    expect(mockProfileUpsert).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER_A_ID } })
    );
  });
});

// ---------------------------------------------------------------------------
// Education item routes — two-level ownership check
// ---------------------------------------------------------------------------
describe("PATCH /api/profile/education/[id] — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("ownership check joins through profile.userId", async () => {
    asUserA();
    mockEduFindFirst.mockResolvedValue({ id: EDU_ID });
    mockEduUpdate.mockResolvedValue({ id: EDU_ID });
    await patchEducation(
      patchReq(`/api/profile/education/${EDU_ID}`, { institution: "Harvard" }),
      itemParams(EDU_ID)
    );
    expect(mockEduFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: EDU_ID, profile: { userId: USER_A_ID } },
      })
    );
  });

  it("User B cannot patch User A's education — ownership filter uses User B's ID", async () => {
    asUserB();
    mockEduFindFirst.mockResolvedValue(null); // User A's edu not visible to User B
    const res = await patchEducation(
      patchReq(`/api/profile/education/${EDU_ID}`, { institution: "Harvard" }),
      itemParams(EDU_ID)
    );
    expect(res.status).toBe(404);
    expect(mockEduFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: EDU_ID, profile: { userId: USER_B_ID } },
      })
    );
    expect(mockEduFindFirst).not.toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: EDU_ID, profile: { userId: USER_A_ID } },
      })
    );
    expect(mockEduUpdate).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/profile/education/[id] — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("User B cannot delete User A's education", async () => {
    asUserB();
    mockEduFindFirst.mockResolvedValue(null);
    const res = await deleteEducation(
      deleteReq(`/api/profile/education/${EDU_ID}`),
      itemParams(EDU_ID)
    );
    expect(res.status).toBe(404);
    expect(mockEduFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: EDU_ID, profile: { userId: USER_B_ID } } })
    );
    expect(mockEduDelete).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Experience collection routes
// ---------------------------------------------------------------------------
describe("GET /api/profile/experiences — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("scopes profile lookup to the authenticated user", async () => {
    asUserA();
    mockProfileFindUnique.mockResolvedValue({ id: PROFILE_A_ID });
    mockExpFindMany.mockResolvedValue([]);
    await getExperiences();
    expect(mockProfileFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER_A_ID } })
    );
  });

  it("User B's query uses their own profile ID", async () => {
    asUserB();
    mockProfileFindUnique.mockResolvedValue({ id: PROFILE_B_ID });
    mockExpFindMany.mockResolvedValue([]);
    await getExperiences();
    expect(mockExpFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: PROFILE_B_ID } })
    );
    expect(mockExpFindMany).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: PROFILE_A_ID } })
    );
  });
});

// ---------------------------------------------------------------------------
// Experience item routes
// ---------------------------------------------------------------------------
describe("PATCH /api/profile/experiences/[id] — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("User B cannot patch User A's experience", async () => {
    asUserB();
    mockExpFindFirst.mockResolvedValue(null);
    const res = await patchExperience(
      patchReq(`/api/profile/experiences/${EXP_ID}`, { title: "Staff Engineer" }),
      itemParams(EXP_ID)
    );
    expect(res.status).toBe(404);
    expect(mockExpFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: EXP_ID, profile: { userId: USER_B_ID } } })
    );
    expect(mockExpUpdate).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/profile/experiences/[id] — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("User B cannot delete User A's experience", async () => {
    asUserB();
    mockExpFindFirst.mockResolvedValue(null);
    const res = await deleteExperience(
      deleteReq(`/api/profile/experiences/${EXP_ID}`),
      itemParams(EXP_ID)
    );
    expect(res.status).toBe(404);
    expect(mockExpFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: EXP_ID, profile: { userId: USER_B_ID } } })
    );
    expect(mockExpDelete).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Skill collection routes
// ---------------------------------------------------------------------------
describe("GET /api/profile/skills — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("scopes profile lookup to the authenticated user", async () => {
    asUserA();
    mockProfileFindUnique.mockResolvedValue({ id: PROFILE_A_ID });
    mockSkillFindMany.mockResolvedValue([]);
    await getSkills();
    expect(mockProfileFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER_A_ID } })
    );
  });

  it("User B's query uses their own profile — not User A's", async () => {
    asUserB();
    mockProfileFindUnique.mockResolvedValue({ id: PROFILE_B_ID });
    mockSkillFindMany.mockResolvedValue([]);
    await getSkills();
    expect(mockSkillFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: PROFILE_B_ID } })
    );
    expect(mockSkillFindMany).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: PROFILE_A_ID } })
    );
  });
});

// ---------------------------------------------------------------------------
// Skill item routes
// ---------------------------------------------------------------------------
describe("PATCH /api/profile/skills/[id] — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("User B cannot patch User A's skill", async () => {
    asUserB();
    mockSkillFindFirst.mockResolvedValue(null);
    const res = await patchSkill(
      patchReq(`/api/profile/skills/${SKLL_ID}`, { name: "TypeScript" }),
      itemParams(SKLL_ID)
    );
    expect(res.status).toBe(404);
    expect(mockSkillFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: SKLL_ID, profile: { userId: USER_B_ID } } })
    );
    expect(mockSkillUpdate).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/profile/skills/[id] — ownership", () => {
  beforeEach(() => jest.clearAllMocks());

  it("User B cannot delete User A's skill", async () => {
    asUserB();
    mockSkillFindFirst.mockResolvedValue(null);
    const res = await deleteSkill(deleteReq(`/api/profile/skills/${SKLL_ID}`), itemParams(SKLL_ID));
    expect(res.status).toBe(404);
    expect(mockSkillFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: SKLL_ID, profile: { userId: USER_B_ID } } })
    );
    expect(mockSkillDelete).not.toHaveBeenCalled();
  });
});
