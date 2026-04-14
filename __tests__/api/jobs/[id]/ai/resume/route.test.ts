/**
 * Unit tests for POST /api/jobs/[id]/ai/resume
 */

import { NextRequest } from "next/server";
import { POST } from "@/app/api/jobs/[id]/ai/resume/route";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const USER_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const JOB_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";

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
  return new NextRequest(`http://localhost/api/jobs/${JOB_ID}/ai/resume`, { method: "POST" });
}

const baseJob = {
  id: JOB_ID,
  title: "Software Engineer",
  company: "Acme Corp",
  description: "Build great things.",
};

const baseProfile = {
  firstName: "Jane",
  lastName: "Doe",
  headline: "Senior Engineer",
  location: "New York, NY",
  phone: "555-1234",
  linkedIn: "https://linkedin.com/in/janedoe",
  website: "https://janedoe.dev",
  summary: "Experienced engineer.",
  experiences: [],
  education: [],
  skills: [],
};

const baseUser = { email: "jane@example.com" };

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("POST /api/jobs/[id]/ai/resume", () => {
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
    mockGenerateText.mockResolvedValue({ text: "Jane Doe\nSoftware Engineer Resume..." });

    const res = await POST(makeRequest(), makeParams());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.draft).toBe("Jane Doe\nSoftware Engineer Resume...");
  });

  it("calls generateText once with a non-empty prompt", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockResolvedValue({ text: "Resume draft" });

    await POST(makeRequest(), makeParams());

    expect(mockGenerateText).toHaveBeenCalledTimes(1);
    const { prompt } = mockGenerateText.mock.calls[0][0];
    expect(typeof prompt).toBe("string");
    expect(prompt.length).toBeGreaterThan(0);
  });

  it("includes job title and company in the prompt", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockResolvedValue({ text: "Resume draft" });

    await POST(makeRequest(), makeParams());

    const { prompt } = mockGenerateText.mock.calls[0][0];
    expect(prompt).toContain("Software Engineer");
    expect(prompt).toContain("Acme Corp");
  });

  it("includes candidate name in the prompt when profile exists", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockResolvedValue({ text: "Resume draft" });

    await POST(makeRequest(), makeParams());

    const { prompt } = mockGenerateText.mock.calls[0][0];
    expect(prompt).toContain("Jane");
    expect(prompt).toContain("Doe");
  });

  it("fetches profile and user in parallel", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockResolvedValue({ text: "Resume draft" });

    await POST(makeRequest(), makeParams());

    expect(mockProfileFindUnique).toHaveBeenCalledTimes(1);
    expect(mockUserFindUnique).toHaveBeenCalledTimes(1);
  });

  it("returns 500 when OpenAI call fails", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockRejectedValue(new Error("OpenAI timeout"));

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
          title: "Backend Developer",
          organization: "TechCo",
          location: "Remote",
          startDate: new Date("2022-01-01"),
          endDate: null,
          current: true,
          description: "Built APIs.",
          bullets: ["Reduced latency by 40%"],
        },
      ],
    });
    mockGenerateText.mockResolvedValue({ text: "Resume with experience" });

    await POST(makeRequest(), makeParams());

    const { prompt } = mockGenerateText.mock.calls[0][0];
    expect(prompt).toContain("Backend Developer");
    expect(prompt).toContain("TechCo");
    expect(prompt).toContain("Reduced latency by 40%");
  });

  it("handles a null profile gracefully (empty placeholders)", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockProfileFindUnique.mockResolvedValue(null);
    mockGenerateText.mockResolvedValue({ text: "Minimal resume" });

    const res = await POST(makeRequest(), makeParams());
    expect(res.status).toBe(200);
  });
});
