import { NextRequest } from "next/server";
import { POST } from "@/app/api/jobs/[id]/ai/research/route";

const USER_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const JOB_ID = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";

const mockGetUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: () => mockGetUser() } })
  ),
}));

const mockJobFindFirst = jest.fn();
jest.mock("@/lib/prisma", () => ({
  prisma: {
    job: { findFirst: (...args: unknown[]) => mockJobFindFirst(...args) },
  },
}));

const mockGenerateText = jest.fn();
jest.mock("ai", () => ({ generateText: (...args: unknown[]) => mockGenerateText(...args) }));
jest.mock("@ai-sdk/google", () => ({ google: jest.fn(() => "mock-model") }));

function auth() {
  mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
}

function unauth() {
  mockGetUser.mockResolvedValue({ data: { user: null } });
}

function makeParams() {
  return { params: Promise.resolve({ id: JOB_ID }) };
}

function makeRequest(body: unknown): NextRequest {
  return new NextRequest(`http://localhost/api/jobs/${JOB_ID}/ai/research`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const baseJob = {
  company: "Acme Corp",
  title: "Software Engineer",
  description: "Build great things.",
};

describe("POST /api/jobs/[id]/ai/research", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await POST(makeRequest({ context: "Tell me about Acme." }), makeParams());
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe("Unauthorized");
  });

  it("returns 404 when job not found or not owned", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await POST(makeRequest({ context: "Tell me about Acme." }), makeParams());
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("Job not found");
  });

  it("scopes ownership check to the authenticated user", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    await POST(makeRequest({ context: "Tell me about Acme." }), makeParams());
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_ID } })
    );
  });

  it("generates a generic brief when context is missing", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockResolvedValue({ text: "Generic research brief..." });
    const res = await POST(makeRequest({}), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.draft).toBe("Generic research brief...");
  });

  it("generates a generic brief when context is an empty string", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockResolvedValue({ text: "Generic research brief..." });
    const res = await POST(makeRequest({ context: "   " }), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.draft).toBe("Generic research brief...");
  });

  it("returns 400 when context exceeds 1000 characters", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    const res = await POST(makeRequest({ context: "a".repeat(1001) }), makeParams());
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/1000/);
  });

  it("returns a draft on success", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockResolvedValue({ text: "Acme Corp overview..." });
    const res = await POST(makeRequest({ context: "What is the interview style?" }), makeParams());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.draft).toBe("Acme Corp overview...");
  });

  it("calls generateText once with a non-empty prompt", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockResolvedValue({ text: "Research output" });
    await POST(makeRequest({ context: "Any recent layoffs?" }), makeParams());
    expect(mockGenerateText).toHaveBeenCalledTimes(1);
    const { prompt } = mockGenerateText.mock.calls[0][0];
    expect(typeof prompt).toBe("string");
    expect(prompt.length).toBeGreaterThan(0);
  });

  it("includes company name and job title in the prompt", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockResolvedValue({ text: "Research output" });
    await POST(makeRequest({ context: "Culture?" }), makeParams());
    const { prompt } = mockGenerateText.mock.calls[0][0];
    expect(prompt).toContain("Acme Corp");
    expect(prompt).toContain("Software Engineer");
  });

  it("includes the user context in the prompt", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockResolvedValue({ text: "Research output" });
    await POST(makeRequest({ context: "What is their remote work policy?" }), makeParams());
    const { prompt } = mockGenerateText.mock.calls[0][0];
    expect(prompt).toContain("What is their remote work policy?");
  });

  it("returns 500 when AI call fails", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    mockGenerateText.mockRejectedValue(new Error("Gemini error"));
    const res = await POST(makeRequest({ context: "Culture?" }), makeParams());
    expect(res.status).toBe(500);
    expect((await res.json()).error).toMatch(/research generation failed/i);
  });

  it("returns 400 on invalid JSON body", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(baseJob);
    const req = new NextRequest(`http://localhost/api/jobs/${JOB_ID}/ai/research`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not-json",
    });
    const res = await POST(req, makeParams());
    expect(res.status).toBe(400);
  });
});
