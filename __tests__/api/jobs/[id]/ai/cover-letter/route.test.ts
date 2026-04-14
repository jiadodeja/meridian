/**
 * Unit tests for POST /api/jobs/[id]/ai/cover-letter
 */

import { NextRequest } from "next/server";
import { POST } from "@/app/api/jobs/[id]/ai/cover-letter/route";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const USER_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const JOB_ID = "cccccccc-cccc-4ccc-cccc-cccccccccccc";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const mockGetUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: () => mockGetUser() } })
  ),
}));

const mockJobFindFirst = jest.fn();
const mockProfileFindUnique = jest.fn();
const mockUserFindUnique = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    job: { findFirst: (...args: unknown[]) => mockJobFindFirst(...args) },
    profile: { findUnique: (...args: unknown[]) => mockProfileFindUnique(...args) },
    user: { findUnique: (...args: unknown[]) => mockUserFindUnique(...args) },
  },
}));

const mockGenerateText = jest.fn();
jest.mock("ai", () => ({ generateText: (...args: unknown[]) => mockGenerateText(...args) }));
jest.mock("@ai-sdk/openai", () => ({ openai: jest.fn(() => "mock-model") }));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function auth() {
  mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
}

function unauth() {
  mockGetUser.mockResolvedValue({ data: { user: null } });
}

function makeParams() {
  return { params: Promise.resolve({ id: JOB_ID }) };
}

function makeRequest(): NextRequest {
  return new NextRequest(`http://localhost/api/jobs/${JOB_ID}/ai/cover-letter`, { method: "POST" });
}

const baseJob = {
  id: JOB_ID,
  title: "Product Manager",
  company: "Globex Corp",
  description: "Lead product strategy.",
};

const baseProfile = {
  firstName: "Jane",
  lastName: "Doe",
  headline: "Senior PM",
  location: "San Francisco, CA",
  phone: "555-5678",
  linkedIn: "https://linkedin.com/in/janedoe",
  website: "https://janedoe.dev",
  summary: "Results-driven product manager.",
  experiences: [],
  education: [],
  skills: [],
};

const baseUser = { email: "jane@example.com" };

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("POST /api/jobs/[id]/ai/cover-letter", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProfileFindUnique.mockResolvedValue(baseProfile);
    mockUserFindUnique.mockResolvedValue(baseUser);
  });

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await POST(makeRequest(), makeParams());
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe("Unauthorized");
  });

  it("returns 404 when job not found or not owned", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await POST(makeRequest(), makeParams());
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("Job not found");
  });

  it("scopes ownership check to the authenticated user", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    await POST(makeRequest(), makeParams());
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_ID } })
    );
  });

  it("returns a draft on success", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockResolvedValue({ text: "Dear Hiring Manager,\n\nI am excited..." });

    const res = await POST(makeRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.draft).toBe("Dear Hiring Manager,\n\nI am excited...");
  });

  it("calls generateText once with a non-empty prompt", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockResolvedValue({ text: "Cover letter draft" });

    await POST(makeRequest(), makeParams());

    expect(mockGenerateText).toHaveBeenCalledTimes(1);
    const { prompt } = mockGenerateText.mock.calls[0][0];
    expect(typeof prompt).toBe("string");
    expect(prompt.length).toBeGreaterThan(0);
  });

  it("includes job title and company in the prompt", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockResolvedValue({ text: "Cover letter draft" });

    await POST(makeRequest(), makeParams());

    const { prompt } = mockGenerateText.mock.calls[0][0];
    expect(prompt).toContain("Product Manager");
    expect(prompt).toContain("Globex Corp");
  });

  it("includes candidate name in the prompt when profile exists", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockResolvedValue({ text: "Cover letter draft" });

    await POST(makeRequest(), makeParams());

    const { prompt } = mockGenerateText.mock.calls[0][0];
    expect(prompt).toContain("Jane");
    expect(prompt).toContain("Doe");
  });

  it("fetches profile and user in parallel", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockResolvedValue({ text: "Cover letter draft" });

    await POST(makeRequest(), makeParams());

    expect(mockProfileFindUnique).toHaveBeenCalledTimes(1);
    expect(mockUserFindUnique).toHaveBeenCalledTimes(1);
  });

  it("returns 500 when OpenAI call fails", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockRejectedValue(new Error("OpenAI rate limit"));

    const res = await POST(makeRequest(), makeParams());
    expect(res.status).toBe(500);
    expect((await res.json()).error).toMatch(/generation failed/i);
  });

  it("handles a profile with experiences and renders them into the prompt", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockProfileFindUnique.mockResolvedValue({
      ...baseProfile,
      experiences: [
        {
          type: "employment",
          title: "Associate PM",
          organization: "StartupCo",
          location: "Remote",
          startDate: new Date("2021-06-01"),
          endDate: new Date("2023-12-01"),
          current: false,
          description: "Launched core product.",
          bullets: ["Grew user base by 200%"],
        },
      ],
    });
    mockGenerateText.mockResolvedValue({ text: "Cover letter with experience" });

    await POST(makeRequest(), makeParams());

    const { prompt } = mockGenerateText.mock.calls[0][0];
    expect(prompt).toContain("Associate PM");
    expect(prompt).toContain("StartupCo");
    expect(prompt).toContain("Grew user base by 200%");
  });

  it("handles a null profile gracefully (empty placeholders)", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockProfileFindUnique.mockResolvedValue(null);
    mockGenerateText.mockResolvedValue({ text: "Minimal cover letter" });

    const res = await POST(makeRequest(), makeParams());
    expect(res.status).toBe(200);
  });

  it("includes the job description in the prompt when present", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockResolvedValue({ text: "Cover letter draft" });

    await POST(makeRequest(), makeParams());

    const { prompt } = mockGenerateText.mock.calls[0][0];
    expect(prompt).toContain("Lead product strategy.");
  });
});
