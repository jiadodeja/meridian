/**
 * Unit tests for PATCH /api/profile/experiences/[id] and DELETE /api/profile/experiences/[id]
 */

import { NextRequest } from "next/server";
import { PATCH, DELETE } from "@/app/api/profile/experiences/[id]/route";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const USER_ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const EXPERIENCE_ID = "exp-uuid-1234";

const mockGetUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: () => mockGetUser() } })
  ),
}));

const mockExperienceFindFirst = jest.fn();
const mockExperienceUpdate = jest.fn();
const mockExperienceDelete = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    experience: {
      findFirst: (...args: unknown[]) => mockExperienceFindFirst(...args),
      update: (...args: unknown[]) => mockExperienceUpdate(...args),
      delete: (...args: unknown[]) => mockExperienceDelete(...args),
    },
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makePatchRequest(body: unknown): NextRequest {
  return new NextRequest(`http://localhost/api/profile/experiences/${EXPERIENCE_ID}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeDeleteRequest(): NextRequest {
  return new NextRequest(`http://localhost/api/profile/experiences/${EXPERIENCE_ID}`, {
    method: "DELETE",
  });
}

function makeParams(id: string = EXPERIENCE_ID) {
  return { params: Promise.resolve({ id }) };
}

function authenticatedUser() {
  mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
}

function unauthenticatedUser() {
  mockGetUser.mockResolvedValue({ data: { user: null } });
}

function ownedExperience() {
  mockExperienceFindFirst.mockResolvedValue({ id: EXPERIENCE_ID });
}

function notOwnedExperience() {
  mockExperienceFindFirst.mockResolvedValue(null);
}

const updatedExperience = {
  id: EXPERIENCE_ID,
  type: "employment",
  title: "Senior Engineer",
  organization: "Acme Corp",
  location: null,
  startDate: new Date("2022-01-01"),
  endDate: null,
  current: true,
  description: null,
  bullets: [],
  sortOrder: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
};

// ---------------------------------------------------------------------------
// PATCH /api/profile/experiences/[id]
// ---------------------------------------------------------------------------
describe("PATCH /api/profile/experiences/[id]", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await PATCH(makePatchRequest({ title: "Engineer" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockExperienceUpdate).not.toHaveBeenCalled();
  });

  it("returns 404 when experience is not owned by the user", async () => {
    authenticatedUser();
    notOwnedExperience();

    const res = await PATCH(makePatchRequest({ title: "Engineer" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json.error).toBe("Experience not found");
    expect(mockExperienceUpdate).not.toHaveBeenCalled();
  });

  it("returns 400 when body is not valid JSON", async () => {
    authenticatedUser();
    ownedExperience();

    const req = new NextRequest(`http://localhost/api/profile/experiences/${EXPERIENCE_ID}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: "not json {{{",
    });

    const res = await PATCH(req, makeParams());
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toBe("Invalid JSON body");
  });

  it("returns 422 when title is an empty string", async () => {
    authenticatedUser();
    ownedExperience();

    const res = await PATCH(makePatchRequest({ title: "" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.title).toBeDefined();
    expect(mockExperienceUpdate).not.toHaveBeenCalled();
  });

  it("returns 422 when type is not a valid value", async () => {
    authenticatedUser();
    ownedExperience();

    const res = await PATCH(makePatchRequest({ type: "internship" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.type).toBeDefined();
    expect(mockExperienceUpdate).not.toHaveBeenCalled();
  });

  it("returns 422 when bullets array exceeds 20 items", async () => {
    authenticatedUser();
    ownedExperience();

    const res = await PATCH(makePatchRequest({ bullets: Array(21).fill("bullet") }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.bullets).toBeDefined();
  });

  it("returns 200 and the updated experience on success", async () => {
    authenticatedUser();
    ownedExperience();
    mockExperienceUpdate.mockResolvedValue(updatedExperience);

    const res = await PATCH(makePatchRequest({ title: "Senior Engineer" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.experience.title).toBe("Senior Engineer");
    expect(mockExperienceUpdate).toHaveBeenCalledTimes(1);
  });

  it("converts date strings to Date objects when provided", async () => {
    authenticatedUser();
    ownedExperience();
    mockExperienceUpdate.mockResolvedValue(updatedExperience);

    await PATCH(makePatchRequest({ startDate: "2022-06-01", endDate: "2024-01-15" }), makeParams());

    expect(mockExperienceUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          startDate: new Date("2022-06-01"),
          endDate: new Date("2024-01-15"),
        }),
      })
    );
  });

  it("does not include dates in update when they are absent from the payload", async () => {
    authenticatedUser();
    ownedExperience();
    mockExperienceUpdate.mockResolvedValue(updatedExperience);

    await PATCH(makePatchRequest({ sortOrder: 2 }), makeParams());

    const callData = mockExperienceUpdate.mock.calls[0][0].data;
    expect(callData).not.toHaveProperty("startDate");
    expect(callData).not.toHaveProperty("endDate");
  });

  it("sets date to null when null is explicitly sent", async () => {
    authenticatedUser();
    ownedExperience();
    mockExperienceUpdate.mockResolvedValue(updatedExperience);

    await PATCH(makePatchRequest({ startDate: null }), makeParams());

    expect(mockExperienceUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ startDate: null }),
      })
    );
  });

  it("checks ownership using the authenticated user's ID", async () => {
    authenticatedUser();
    ownedExperience();
    mockExperienceUpdate.mockResolvedValue(updatedExperience);

    await PATCH(makePatchRequest({ title: "Engineer" }), makeParams());

    expect(mockExperienceFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: EXPERIENCE_ID, profile: { userId: USER_ID } },
      })
    );
  });
});

// ---------------------------------------------------------------------------
// DELETE /api/profile/experiences/[id]
// ---------------------------------------------------------------------------
describe("DELETE /api/profile/experiences/[id]", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await DELETE(makeDeleteRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockExperienceDelete).not.toHaveBeenCalled();
  });

  it("returns 404 when experience is not owned by the user", async () => {
    authenticatedUser();
    notOwnedExperience();

    const res = await DELETE(makeDeleteRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json.error).toBe("Experience not found");
    expect(mockExperienceDelete).not.toHaveBeenCalled();
  });

  it("returns 200 and deletes the experience on success", async () => {
    authenticatedUser();
    ownedExperience();
    mockExperienceDelete.mockResolvedValue(undefined);

    const res = await DELETE(makeDeleteRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(mockExperienceDelete).toHaveBeenCalledWith({ where: { id: EXPERIENCE_ID } });
  });
});

// ---------------------------------------------------------------------------
// Cross-user ownership isolation
// ---------------------------------------------------------------------------
describe("Ownership isolation", () => {
  const USER_B_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("PATCH returns 404 when User B tries to update User A's experience", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_B_ID } } });
    notOwnedExperience();

    const res = await PATCH(makePatchRequest({ title: "Hacked" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(mockExperienceUpdate).not.toHaveBeenCalled();
    expect(mockExperienceFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: EXPERIENCE_ID, profile: { userId: USER_B_ID } },
      })
    );
  });

  it("DELETE returns 404 when User B tries to delete User A's experience", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_B_ID } } });
    notOwnedExperience();

    const res = await DELETE(makeDeleteRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(mockExperienceDelete).not.toHaveBeenCalled();
    expect(mockExperienceFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: EXPERIENCE_ID, profile: { userId: USER_B_ID } },
      })
    );
  });
});
