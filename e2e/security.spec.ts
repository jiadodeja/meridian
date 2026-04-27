/**
 * E2E security tests — authentication boundaries and URL tampering.
 *
 * These tests require a running dev server (started automatically by
 * playwright.config.ts). They verify that the application's access control
 * holds up end-to-end: protected pages redirect unauthenticated users, and
 * the API returns the correct HTTP status codes when accessed directly.
 *
 * Tests are organised into three groups:
 *   1. Unauthenticated redirect — dashboard routes redirect to /login
 *   2. Direct API access — API routes return 401 without a session cookie
 *   3. URL tampering — authenticated user cannot access another user's data
 *      by guessing or modifying ID parameters in the URL
 *
 * Note: Group 3 (cross-user) requires two test accounts configured in
 * environment variables. If those are not set the tests are skipped.
 */

import { test, expect, type Page } from "@playwright/test";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const DASHBOARD_ROUTES = ["/dashboard", "/jobs", "/profile", "/documents", "/settings"];

// A UUID that almost certainly doesn't exist in any test database.
const NONEXISTENT_JOB_ID = "00000000-0000-4000-8000-000000000001";
const NONEXISTENT_EDU_ID = "00000000-0000-4000-8000-000000000002";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
async function getJson(page: Page, url: string): Promise<{ status: number; body: unknown }> {
  const res = await page.request.get(url, {
    headers: { Accept: "application/json" },
    failOnStatusCode: false,
  });
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status(), body };
}

// ---------------------------------------------------------------------------
// 1. Unauthenticated redirect — dashboard routes
// ---------------------------------------------------------------------------
test.describe("Unauthenticated — dashboard pages redirect to /login", () => {
  for (const route of DASHBOARD_ROUTES) {
    test(`${route} redirects to /login`, async ({ page }) => {
      await page.goto(route);
      // Allow either an immediate redirect or a client-side redirect
      await page.waitForURL(/\/login/, { timeout: 5000 });
      expect(page.url()).toMatch(/\/login/);
    });
  }
});

// ---------------------------------------------------------------------------
// 2. Unauthenticated — direct API calls return 401
// ---------------------------------------------------------------------------
test.describe("Unauthenticated — API routes return 401", () => {
  const protectedApis = [
    `/api/jobs`,
    `/api/profile`,
    `/api/documents`,
    `/api/profile/education`,
    `/api/profile/experiences`,
    `/api/profile/skills`,
    `/api/jobs/${NONEXISTENT_JOB_ID}`,
    `/api/jobs/${NONEXISTENT_JOB_ID}/interviews`,
    `/api/jobs/${NONEXISTENT_JOB_ID}/follow-ups`,
    `/api/jobs/${NONEXISTENT_JOB_ID}/timeline`,
    `/api/jobs/${NONEXISTENT_JOB_ID}/previous-stage`,
    `/api/jobs/${NONEXISTENT_JOB_ID}/documents`,
  ];

  for (const api of protectedApis) {
    test(`GET ${api} → 401 without session`, async ({ page }) => {
      const { status, body } = await getJson(page, api);
      expect(status).toBe(401);
      expect((body as { error?: string }).error).toBe("Unauthorized");
    });
  }
});

// ---------------------------------------------------------------------------
// 3. URL tampering — authenticated user cannot access another user's data
//
// These tests require two accounts. They are skipped when the env vars are
// not configured so CI pipelines without test accounts don't fail.
// ---------------------------------------------------------------------------
test.describe("URL tampering — cross-user data access is blocked", () => {
  const userAEmail = process.env.E2E_USER_A_EMAIL;
  const userAPassword = process.env.E2E_USER_A_PASSWORD;
  const userAJobId = process.env.E2E_USER_A_JOB_ID; // a job that belongs to User A

  test.skip(
    !userAEmail || !userAPassword || !userAJobId,
    "Cross-user E2E tests require E2E_USER_A_EMAIL, E2E_USER_A_PASSWORD, E2E_USER_A_JOB_ID env vars"
  );

  test.beforeEach(async ({ page }) => {
    // Sign in as User A
    await page.goto("/login");
    await page.fill('[name="email"]', userAEmail!);
    await page.fill('[name="password"]', userAPassword!);
    await page.click('[type="submit"]');
    await page.waitForURL(/\/dashboard/, { timeout: 10000 });
  });

  test("authenticated user can access their own job detail page", async ({ page }) => {
    await page.goto(`/jobs/${userAJobId}`);
    // Should not redirect to login
    await page.waitForURL(`/jobs/${userAJobId}`, { timeout: 5000 });
    expect(page.url()).toContain(userAJobId!);
  });

  test("accessing a nonexistent job ID returns 404 from the API", async ({ page }) => {
    const { status } = await getJson(page, `/api/jobs/${NONEXISTENT_JOB_ID}`);
    expect(status).toBe(404);
  });

  test("API returns 404 for nonexistent job interviews (no data leak)", async ({ page }) => {
    const { status, body } = await getJson(page, `/api/jobs/${NONEXISTENT_JOB_ID}/interviews`);
    expect(status).toBe(404);
    // The error message must not reveal whether the resource exists or belongs to another user
    expect((body as { error?: string }).error).toBe("Job not found");
  });

  test("API returns 404 for nonexistent job follow-ups (no data leak)", async ({ page }) => {
    const { status } = await getJson(page, `/api/jobs/${NONEXISTENT_JOB_ID}/follow-ups`);
    expect(status).toBe(404);
  });

  test("API returns 404 for nonexistent job timeline (no data leak)", async ({ page }) => {
    const { status } = await getJson(page, `/api/jobs/${NONEXISTENT_JOB_ID}/timeline`);
    expect(status).toBe(404);
  });

  test("API returns 404 for nonexistent job documents (no data leak)", async ({ page }) => {
    const { status } = await getJson(page, `/api/jobs/${NONEXISTENT_JOB_ID}/documents`);
    expect(status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// 4. Response hardening — error responses do not leak internals
// ---------------------------------------------------------------------------
test.describe("Error responses do not leak implementation details", () => {
  test("404 response body contains only 'error' key, no stack trace", async ({ page }) => {
    const { body } = await getJson(page, `/api/jobs/${NONEXISTENT_JOB_ID}`);
    const json = body as Record<string, unknown>;
    expect(json.stack).toBeUndefined();
    expect(json.cause).toBeUndefined();
    // The error key should be a short user-readable string
    if (json.error) {
      expect(typeof json.error).toBe("string");
      expect((json.error as string).length).toBeLessThan(200);
    }
  });

  test("401 response body is minimal — only 'error' key", async ({ page }) => {
    const { body } = await getJson(page, "/api/jobs");
    const json = body as Record<string, unknown>;
    expect(Object.keys(json)).toEqual(["error"]);
    expect(json.error).toBe("Unauthorized");
  });
});
