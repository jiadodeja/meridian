/**
 * Unit tests for PATCH /api/profile/education/[id] and DELETE /api/profile/education/[id]
 */

import { NextRequest } from "next/server";
import { PATCH, DELETE } from "@/app/api/profile/education/[id]/route";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const USER_ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const EDUCATION_ID = "edu-uuid-1234";

const mockGetUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: () => mockGetUser() } })
  ),
}));

const mockEducationFindFirst = jest.fn();
const mockEducationUpdate = jest.fn();
const mockEducationDelete = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    education: {
      findFirst: (...args: unknown[]) => mockEducationFindFirst(...args),
      update: (...args: unknown[]) => mockEducationUpdate(...args),
      delete: (...args: unknown[]) => mockEducationDelete(...args),
    },
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makePatchRequest(body: unknown): NextRequest {
  return new NextRequest(`http://localhost/api/profile/education/${EDUCATION_ID}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeDeleteRequest(): NextRequest {
  return new NextRequest(`http://localhost/api/profile/education/${EDUCATION_ID}`, {
    method: "DELETE",
  });
}

function makeParams(id: string = EDUCATION_ID) {
  return { params: Promise.resolve({ id }) };
}

function authenticatedUser() {
  mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
}

function unauthenticatedUser() {
  mockGetUser.mockResolvedValue({ data: { user: null } });
}

function ownedEducation() {
  mockEducationFindFirst.mockResolvedValue({ id: EDUCATION_ID });
}

function notOwnedEducation() {
  mockEducationFindFirst.mockResolvedValue(null);
}

const updatedEducation = {
  id: EDUCATION_ID,
  institution: "MIT",
  degree: "Master of Science",
  field: "Computer Science",
  startDate: new Date("2022-09-01"),
  endDate: null,
  gpa: null,
  honors: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

// ---------------------------------------------------------------------------
// PATCH /api/profile/education/[id]
// ---------------------------------------------------------------------------
describe("PATCH /api/profile/education/[id]", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await PATCH(makePatchRequest({ institution: "MIT" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockEducationUpdate).not.toHaveBeenCalled();
  });

  it("returns 404 when education is not owned by the user", async () => {
    authenticatedUser();
    notOwnedEducation();

    const res = await PATCH(makePatchRequest({ institution: "MIT" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json.error).toBe("Education not found");
    expect(mockEducationUpdate).not.toHaveBeenCalled();
  });

  it("returns 400 when body is not valid JSON", async () => {
    authenticatedUser();
    ownedEducation();

    const req = new NextRequest(`http://localhost/api/profile/education/${EDUCATION_ID}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: "not json {{{",
    });

    const res = await PATCH(req, makeParams());
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toBe("Invalid JSON body");
  });

  it("returns 422 when institution is an empty string", async () => {
    authenticatedUser();
    ownedEducation();

    const res = await PATCH(makePatchRequest({ institution: "" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.institution).toBeDefined();
    expect(mockEducationUpdate).not.toHaveBeenCalled();
  });

  it("returns 422 when institution exceeds 200 characters", async () => {
    authenticatedUser();
    ownedEducation();

    const res = await PATCH(makePatchRequest({ institution: "A".repeat(201) }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.institution).toBeDefined();
    expect(mockEducationUpdate).not.toHaveBeenCalled();
  });

  it("returns 200 and the updated education on success", async () => {
    authenticatedUser();
    ownedEducation();
    mockEducationUpdate.mockResolvedValue(updatedEducation);

    const res = await PATCH(makePatchRequest({ institution: "MIT" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.education.institution).toBe("MIT");
    expect(mockEducationUpdate).toHaveBeenCalledTimes(1);
  });

  it("converts date strings to Date objects when provided", async () => {
    authenticatedUser();
    ownedEducation();
    mockEducationUpdate.mockResolvedValue(updatedEducation);

    await PATCH(makePatchRequest({ startDate: "2022-09-01", endDate: "2026-05-15" }), makeParams());

    expect(mockEducationUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          startDate: new Date("2022-09-01"),
          endDate: new Date("2026-05-15"),
        }),
      })
    );
  });

  it("does not include dates in update when they are absent from the payload", async () => {
    authenticatedUser();
    ownedEducation();
    mockEducationUpdate.mockResolvedValue(updatedEducation);

    await PATCH(makePatchRequest({ gpa: "3.8" }), makeParams());

    const callData = mockEducationUpdate.mock.calls[0][0].data;
    expect(callData).not.toHaveProperty("startDate");
    expect(callData).not.toHaveProperty("endDate");
  });

  it("sets date to null when null is explicitly sent", async () => {
    authenticatedUser();
    ownedEducation();
    mockEducationUpdate.mockResolvedValue(updatedEducation);

    await PATCH(makePatchRequest({ endDate: null }), makeParams());

    expect(mockEducationUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ endDate: null }),
      })
    );
  });

  it("checks ownership using the authenticated user's ID", async () => {
    authenticatedUser();
    ownedEducation();
    mockEducationUpdate.mockResolvedValue(updatedEducation);

    await PATCH(makePatchRequest({ institution: "MIT" }), makeParams());

    expect(mockEducationFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: EDUCATION_ID, profile: { userId: USER_ID } },
      })
    );
  });
});

// ---------------------------------------------------------------------------
// DELETE /api/profile/education/[id]
// ---------------------------------------------------------------------------
describe("DELETE /api/profile/education/[id]", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await DELETE(makeDeleteRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockEducationDelete).not.toHaveBeenCalled();
  });

  it("returns 404 when education is not owned by the user", async () => {
    authenticatedUser();
    notOwnedEducation();

    const res = await DELETE(makeDeleteRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json.error).toBe("Education not found");
    expect(mockEducationDelete).not.toHaveBeenCalled();
  });

  it("returns 200 and deletes the education on success", async () => {
    authenticatedUser();
    ownedEducation();
    mockEducationDelete.mockResolvedValue(undefined);

    const res = await DELETE(makeDeleteRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(mockEducationDelete).toHaveBeenCalledWith({ where: { id: EDUCATION_ID } });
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

  it("PATCH returns 404 when User B tries to update User A's education", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_B_ID } } });
    notOwnedEducation();

    const res = await PATCH(makePatchRequest({ institution: "MIT" }), makeParams());
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(mockEducationUpdate).not.toHaveBeenCalled();
  });

  it("DELETE returns 404 when User B tries to delete User A's education", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_B_ID } } });
    notOwnedEducation();

    const res = await DELETE(makeDeleteRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(mockEducationDelete).not.toHaveBeenCalled();
  });
});
