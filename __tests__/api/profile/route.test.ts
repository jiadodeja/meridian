/**
 * Unit tests for GET /api/profile and PATCH /api/profile
 */

import { NextRequest } from "next/server";
import { GET, PATCH } from "@/app/api/profile/route";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const VALID_UUID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

const mockGetUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({
      auth: {
        getUser: () => mockGetUser(),
      },
    })
  ),
}));

const mockProfileFindUnique = jest.fn();
const mockProfileUpsert = jest.fn();
const mockUserFindUnique = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    profile: {
      findUnique: (...args: unknown[]) => mockProfileFindUnique(...args),
      upsert: (...args: unknown[]) => mockProfileUpsert(...args),
    },
    user: {
      findUnique: (...args: unknown[]) => mockUserFindUnique(...args),
    },
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makeRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/profile", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function authenticatedUser() {
  mockGetUser.mockResolvedValue({
    data: { user: { id: VALID_UUID, email: "user@example.com" } },
  });
}

function unauthenticatedUser() {
  mockGetUser.mockResolvedValue({ data: { user: null } });
}

const existingProfile = {
  firstName: "Jane",
  lastName: "Smith",
  headline: "Software Engineer",
  phone: "555-111-2222",
  location: "New York, NY",
  linkedIn: "https://linkedin.com/in/jane",
  website: "https://janesmith.dev",
  summary: "Experienced engineer.",
  targetRoles: ["Software Engineer", "Backend Engineer"],
  targetLocations: ["New York", "Remote"],
  workMode: "Hybrid",
  salaryNote: "Open to discussion",
};

// ---------------------------------------------------------------------------
// GET /api/profile
// ---------------------------------------------------------------------------
describe("GET /api/profile", () => {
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

  it("returns profile data and email when profile exists", async () => {
    authenticatedUser();
    mockProfileFindUnique.mockResolvedValue(existingProfile);
    mockUserFindUnique.mockResolvedValue({ email: "user@example.com" });

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.profile).toEqual(existingProfile);
    expect(json.email).toBe("user@example.com");
    expect(mockProfileFindUnique).toHaveBeenCalledWith({
      where: { userId: VALID_UUID },
      select: {
        firstName: true,
        lastName: true,
        headline: true,
        phone: true,
        location: true,
        linkedIn: true,
        website: true,
        summary: true,
        targetRoles: true,
        targetLocations: true,
        workMode: true,
        salaryNote: true,
      },
    });
  });

  it("returns profile: null when no profile row exists yet", async () => {
    authenticatedUser();
    mockProfileFindUnique.mockResolvedValue(null);
    mockUserFindUnique.mockResolvedValue({ email: "user@example.com" });

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.profile).toBeNull();
    expect(json.email).toBe("user@example.com");
  });
});

// ---------------------------------------------------------------------------
// PATCH /api/profile
// ---------------------------------------------------------------------------
describe("PATCH /api/profile", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await PATCH(makeRequest({ firstName: "Jane" }));
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockProfileUpsert).not.toHaveBeenCalled();
  });

  it("returns 200 and upserts profile with section data", async () => {
    authenticatedUser();
    mockProfileUpsert.mockResolvedValue(existingProfile);

    const res = await PATCH(
      makeRequest({
        headline: "Software Engineer",
        phone: "555-111-2222",
        location: "New York, NY",
      })
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.profile).toEqual(existingProfile);
    expect(mockProfileUpsert).toHaveBeenCalledTimes(1);
  });

  it("returns 200 when saving career preferences", async () => {
    authenticatedUser();
    mockProfileUpsert.mockResolvedValue(existingProfile);

    const res = await PATCH(
      makeRequest({
        targetRoles: ["Software Engineer", "Backend Engineer"],
        targetLocations: ["Remote", "New York"],
        workMode: "Hybrid",
        salaryNote: "Open to discussion",
      })
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.profile.targetRoles).toEqual(existingProfile.targetRoles);
    expect(json.profile.workMode).toBe("Hybrid");
  });

  it("returns 422 when headline exceeds 120 characters", async () => {
    authenticatedUser();

    const res = await PATCH(makeRequest({ headline: "A".repeat(121) }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.headline).toBeDefined();
    expect(mockProfileUpsert).not.toHaveBeenCalled();
  });

  it("returns 422 when summary exceeds 2000 characters", async () => {
    authenticatedUser();

    const res = await PATCH(makeRequest({ summary: "A".repeat(2001) }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.summary).toBeDefined();
    expect(mockProfileUpsert).not.toHaveBeenCalled();
  });

  it("returns 422 when too many target roles are provided", async () => {
    authenticatedUser();

    const res = await PATCH(
      makeRequest({
        targetRoles: new Array(21).fill("Engineer"),
      })
    );
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.targetRoles).toBeDefined();
    expect(mockProfileUpsert).not.toHaveBeenCalled();
  });

  it("returns 422 when a single target role exceeds 100 characters", async () => {
    authenticatedUser();

    const res = await PATCH(
      makeRequest({
        targetRoles: ["A".repeat(101)],
      })
    );
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.targetRoles).toBeDefined();
    expect(mockProfileUpsert).not.toHaveBeenCalled();
  });

  it("returns 422 when too many target locations are provided", async () => {
    authenticatedUser();

    const res = await PATCH(
      makeRequest({
        targetLocations: new Array(21).fill("New York"),
      })
    );
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.targetLocations).toBeDefined();
    expect(mockProfileUpsert).not.toHaveBeenCalled();
  });

  it("returns 422 when a single target location exceeds 100 characters", async () => {
    authenticatedUser();

    const res = await PATCH(
      makeRequest({
        targetLocations: ["A".repeat(101)],
      })
    );
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.targetLocations).toBeDefined();
    expect(mockProfileUpsert).not.toHaveBeenCalled();
  });

  it("returns 422 when workMode exceeds 100 characters", async () => {
    authenticatedUser();

    const res = await PATCH(
      makeRequest({
        workMode: "A".repeat(101),
      })
    );
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.workMode).toBeDefined();
    expect(mockProfileUpsert).not.toHaveBeenCalled();
  });

  it("returns 422 when salaryNote exceeds 300 characters", async () => {
    authenticatedUser();

    const res = await PATCH(
      makeRequest({
        salaryNote: "A".repeat(301),
      })
    );
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.salaryNote).toBeDefined();
    expect(mockProfileUpsert).not.toHaveBeenCalled();
  });

  it("returns 200 when targetLocations list is at the 20-item limit", async () => {
    authenticatedUser();
    mockProfileUpsert.mockResolvedValue(existingProfile);

    const res = await PATCH(
      makeRequest({
        targetLocations: new Array(20).fill("New York"),
      })
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.profile).toEqual(existingProfile);
    expect(mockProfileUpsert).toHaveBeenCalledTimes(1);
  });

  it("returns 200 when targetRoles list is at the 20-item limit", async () => {
    authenticatedUser();
    mockProfileUpsert.mockResolvedValue(existingProfile);

    const res = await PATCH(
      makeRequest({
        targetRoles: new Array(20).fill("Engineer"),
      })
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.profile).toEqual(existingProfile);
    expect(mockProfileUpsert).toHaveBeenCalledTimes(1);
  });

  it("returns 400 when body is not valid JSON", async () => {
    authenticatedUser();

    const req = new NextRequest("http://localhost/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: "not json {{{",
    });

    const res = await PATCH(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toBe("Invalid JSON body");
  });
});

// ---------------------------------------------------------------------------
// Cross-user ownership isolation
// ---------------------------------------------------------------------------
describe("Ownership isolation", () => {
  const USER_A_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
  const USER_B_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("GET scopes query to User B's ID when User B is authenticated — not User A's", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_B_ID, email: "b@example.com" } } });
    mockProfileFindUnique.mockResolvedValue(existingProfile);
    mockUserFindUnique.mockResolvedValue({ email: "b@example.com" });

    const res = await GET();

    expect(res.status).toBe(200);
    expect(mockProfileFindUnique).toHaveBeenCalledWith({
      where: { userId: USER_B_ID },
      select: {
        firstName: true,
        lastName: true,
        headline: true,
        phone: true,
        location: true,
        linkedIn: true,
        website: true,
        summary: true,
        targetRoles: true,
        targetLocations: true,
        workMode: true,
        salaryNote: true,
      },
    });
    expect(mockProfileFindUnique).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER_A_ID } })
    );
  });

  it("PATCH scopes upsert to User B's ID when User B is authenticated — not User A's", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_B_ID, email: "b@example.com" } } });
    mockProfileUpsert.mockResolvedValue(existingProfile);

    const res = await PATCH(makeRequest({ workMode: "Remote" }));

    expect(res.status).toBe(200);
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
