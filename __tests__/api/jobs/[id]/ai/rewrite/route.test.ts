/**
 * Unit tests for POST /api/jobs/[id]/ai/rewrite
 */

import { NextRequest } from "next/server";
import { POST } from "@/app/api/jobs/[id]/ai/rewrite/route";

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
jest.mock("@/lib/prisma", () => ({
  prisma: {
    job: {
      findFirst: (...args: unknown[]) => mockJobFindFirst(...args),
    },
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

function makeRequest(body?: unknown): NextRequest {
  return new NextRequest(`http://localhost/api/jobs/${JOB_ID}/ai/rewrite`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("POST /api/jobs/[id]/ai/rewrite", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    unauth();
    const res = await POST(makeRequest({ content: "draft", type: "resume" }), makeParams());
    expect(res.status).toBe(401);
  });

  it("returns 404 when job not found or not owned", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    const res = await POST(makeRequest({ content: "draft", type: "resume" }), makeParams());
    expect(res.status).toBe(404);
  });

  it("scopes ownership check to the authenticated user", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue(null);
    await POST(makeRequest({ content: "draft", type: "resume" }), makeParams());
    expect(mockJobFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: JOB_ID, userId: USER_ID } })
    );
  });

  it("returns 400 on malformed JSON", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    const req = new NextRequest(`http://localhost/api/jobs/${JOB_ID}/ai/rewrite`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not json",
    });
    const res = await POST(req, makeParams());
    expect(res.status).toBe(400);
  });

  it("returns 400 when content is missing", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    const res = await POST(makeRequest({ type: "resume" }), makeParams());
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/content/i);
  });

  it("returns 400 when content is an empty string", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    const res = await POST(makeRequest({ content: "   ", type: "resume" }), makeParams());
    expect(res.status).toBe(400);
  });

  it("returns 400 when content exceeds 100,000 characters", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    const res = await POST(
      makeRequest({ content: "a".repeat(100_001), type: "resume" }),
      makeParams()
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/exceeds maximum/i);
  });

  it("returns 400 when type is invalid", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    const res = await POST(makeRequest({ content: "draft", type: "invalid_type" }), makeParams());
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/type/i);
  });

  it("returns the improved text on success", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockGenerateText.mockResolvedValue({ text: "Improved resume content" });

    const res = await POST(
      makeRequest({ content: "Original draft", type: "resume" }),
      makeParams()
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.improved).toBe("Improved resume content");
  });

  it("accepts cover_letter as a valid type", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockGenerateText.mockResolvedValue({ text: "Improved cover letter" });

    const res = await POST(
      makeRequest({ content: "Dear Hiring Manager...", type: "cover_letter" }),
      makeParams()
    );
    expect(res.status).toBe(200);
  });

  it("uses default instructions when instructions field is absent", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockGenerateText.mockResolvedValue({ text: "Improved" });

    await POST(makeRequest({ content: "draft", type: "resume" }), makeParams());

    const calledPrompt = mockGenerateText.mock.calls[0][0].prompt;
    expect(calledPrompt).toContain("Apply general quality improvements only.");
  });

  it("uses user-supplied instructions when provided", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockGenerateText.mockResolvedValue({ text: "Improved" });

    await POST(
      makeRequest({ content: "draft", type: "resume", instructions: "make it more concise" }),
      makeParams()
    );

    const calledPrompt = mockGenerateText.mock.calls[0][0].prompt;
    expect(calledPrompt).toContain("make it more concise");
  });

  it("returns 500 when OpenAI call fails", async () => {
    auth();
    mockJobFindFirst.mockResolvedValue({ id: JOB_ID });
    mockGenerateText.mockRejectedValue(new Error("OpenAI error"));

    const res = await POST(makeRequest({ content: "draft", type: "resume" }), makeParams());
    expect(res.status).toBe(500);
  });
});
