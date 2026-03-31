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

const mockFindUnique = jest.fn();
const mockUpsert = jest.fn();
const mockUserFindUnique = jest.fn();
jest.mock("@/lib/prisma", () => ({
  prisma: {
    profile: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
      upsert: (...args: unknown[]) => mockUpsert(...args),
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
  mockGetUser.mockResolvedValue({ data: { user: { id: VALID_UUID } } });
}

function unauthenticatedUser() {
  mockGetUser.mockResolvedValue({ data: { user: null } });
}

const existingProfile = {
  firstName: "Jane",
  lastName: "Smith",
  headline: "Software Engineer",
};

// ---------------------------------------------------------------------------
// GET /api/profile
// ---------------------------------------------------------------------------
describe("GET /api/profile", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUserFindUnique.mockResolvedValue({ email: "jane@example.com" });
  });

  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockFindUnique).not.toHaveBeenCalled();
  });

  it("returns profile data when profile exists", async () => {
    authenticatedUser();
    mockFindUnique.mockResolvedValue(existingProfile);

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.profile).toEqual(existingProfile);
    expect(mockFindUnique).toHaveBeenCalledWith({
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
      },
    });
  });

  it("returns profile: null when no profile row exists yet", async () => {
    authenticatedUser();
    mockFindUnique.mockResolvedValue(null);

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.profile).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// PATCH /api/profile
// ---------------------------------------------------------------------------
describe("PATCH /api/profile", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Auth guard
  it("returns 401 when user is not authenticated", async () => {
    unauthenticatedUser();

    const res = await PATCH(makeRequest({ firstName: "Jane" }));
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe("Unauthorized");
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  // Happy path — full payload
  it("returns 200 and upserts profile with all fields", async () => {
    authenticatedUser();
    mockUpsert.mockResolvedValue(existingProfile);

    const res = await PATCH(
      makeRequest({
        firstName: "Jane",
        lastName: "Smith",
        headline: "Software Engineer",
      })
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.profile).toEqual(existingProfile);
    expect(mockUpsert).toHaveBeenCalledTimes(1);
  });

  // Happy path — partial payload (all fields optional on PATCH)
  it("returns 200 with only firstName provided", async () => {
    authenticatedUser();
    mockUpsert.mockResolvedValue({
      firstName: "Jane",
      lastName: null,
      headline: null,
    });

    const res = await PATCH(makeRequest({ firstName: "Jane" }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.profile.firstName).toBe("Jane");
  });

  // Validation — firstName too long
  it("returns 422 when firstName exceeds 50 characters", async () => {
    authenticatedUser();

    const res = await PATCH(makeRequest({ firstName: "A".repeat(51) }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.firstName).toBeDefined();
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  // Validation — headline too long
  it("returns 422 when headline exceeds 120 characters", async () => {
    authenticatedUser();

    const res = await PATCH(makeRequest({ headline: "A".repeat(121) }));
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.fields.headline).toBeDefined();
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  // Malformed body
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
    mockUserFindUnique.mockResolvedValue({ email: "bob@example.com" });
  });

  it("GET scopes query to User B's ID when User B is authenticated — not User A's", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_B_ID } } });
    mockFindUnique.mockResolvedValue({ firstName: "Bob", lastName: "B", headline: null });

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(mockFindUnique).toHaveBeenCalledWith({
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
      },
    });
    expect(mockFindUnique).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER_A_ID } })
    );
  });

  it("PATCH scopes upsert to User B's ID when User B is authenticated — not User A's", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_B_ID } } });
    mockUpsert.mockResolvedValue({ firstName: "Bob", lastName: "B", headline: null });

    const res = await PATCH(makeRequest({ firstName: "Bob" }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: USER_B_ID },
        create: expect.objectContaining({ userId: USER_B_ID }),
      })
    );
    expect(mockUpsert).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER_A_ID } })
    );
  });
});
