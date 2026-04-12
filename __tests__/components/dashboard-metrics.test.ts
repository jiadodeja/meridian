/**
 * Unit tests for dashboard metric calculations.
 *
 * The dashboard derives several computed metrics from the jobs array:
 *   - stageCounts (per-stage count)
 *   - activeJobs (not Rejected/Archived)
 *   - responseRate (interviews+offers / total applied)
 *   - offerRate (offers / interviews+offers+rejections)
 *   - rejectionRate (rejections / total applied)
 *
 * These are pure derivations from the jobs array, so we test them as
 * isolated utility functions mirroring the dashboard page logic.
 */

// ---------------------------------------------------------------------------
// Types (matches the Job interface in dashboard/page.tsx)
// ---------------------------------------------------------------------------
interface Job {
  id: string;
  stage: string;
  priority: boolean;
  title: string;
  company: string;
  location: string | null;
  deadline: string | null;
  appliedAt: string | null;
  updatedAt: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Pure metric helpers — mirrored from dashboard/page.tsx
// ---------------------------------------------------------------------------
function getStageCounts(jobs: Job[]): Record<string, number> {
  return jobs.reduce<Record<string, number>>((acc, job) => {
    acc[job.stage] = (acc[job.stage] || 0) + 1;
    return acc;
  }, {});
}

function getActiveJobs(jobs: Job[]): number {
  return jobs.filter((j) => j.stage !== "Rejected" && j.stage !== "Archived").length;
}

function getResponseRate(stageCounts: Record<string, number>): number | null {
  const appliedTotal =
    (stageCounts["Applied"] || 0) +
    (stageCounts["Interview"] || 0) +
    (stageCounts["Offer"] || 0) +
    (stageCounts["Rejected"] || 0);

  if (appliedTotal === 0) return null;
  return Math.round(
    (((stageCounts["Interview"] || 0) + (stageCounts["Offer"] || 0)) / appliedTotal) * 100
  );
}

function getOfferRate(stageCounts: Record<string, number>): number | null {
  const denominator =
    (stageCounts["Interview"] || 0) + (stageCounts["Offer"] || 0) + (stageCounts["Rejected"] || 0);

  if (denominator === 0) return null;
  return Math.round(((stageCounts["Offer"] || 0) / denominator) * 100);
}

function getRejectionRate(stageCounts: Record<string, number>): number | null {
  const appliedTotal =
    (stageCounts["Applied"] || 0) +
    (stageCounts["Interview"] || 0) +
    (stageCounts["Offer"] || 0) +
    (stageCounts["Rejected"] || 0);

  if (appliedTotal === 0) return null;
  return Math.round(((stageCounts["Rejected"] || 0) / appliedTotal) * 100);
}

// ---------------------------------------------------------------------------
// Fixture factory
// ---------------------------------------------------------------------------
let _nextId = 1;
function makeJob(stage: string): Job {
  const id = String(_nextId++);
  return {
    id,
    stage,
    priority: false,
    title: "Engineer",
    company: "Acme",
    location: null,
    deadline: null,
    appliedAt: null,
    updatedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
}

beforeEach(() => {
  _nextId = 1;
});

// ---------------------------------------------------------------------------
// getStageCounts
// ---------------------------------------------------------------------------
describe("getStageCounts", () => {
  it("returns empty object when no jobs", () => {
    expect(getStageCounts([])).toEqual({});
  });

  it("counts a single stage correctly", () => {
    const jobs = [makeJob("Interested"), makeJob("Interested")];
    expect(getStageCounts(jobs)).toEqual({ Interested: 2 });
  });

  it("counts multiple stages independently", () => {
    const jobs = [
      makeJob("Interested"),
      makeJob("Applied"),
      makeJob("Applied"),
      makeJob("Interview"),
    ];
    const counts = getStageCounts(jobs);
    expect(counts["Interested"]).toBe(1);
    expect(counts["Applied"]).toBe(2);
    expect(counts["Interview"]).toBe(1);
    expect(counts["Rejected"]).toBeUndefined();
  });

  it("counts all six stages when all are present", () => {
    const stages = ["Interested", "Applied", "Interview", "Offer", "Rejected", "Archived"];
    const jobs = stages.map(makeJob);
    const counts = getStageCounts(jobs);
    for (const stage of stages) {
      expect(counts[stage]).toBe(1);
    }
  });
});

// ---------------------------------------------------------------------------
// getActiveJobs
// ---------------------------------------------------------------------------
describe("getActiveJobs", () => {
  it("returns 0 when no jobs", () => {
    expect(getActiveJobs([])).toBe(0);
  });

  it("excludes Rejected jobs from active count", () => {
    const jobs = [makeJob("Applied"), makeJob("Rejected")];
    expect(getActiveJobs(jobs)).toBe(1);
  });

  it("excludes Archived jobs from active count", () => {
    const jobs = [makeJob("Interested"), makeJob("Archived")];
    expect(getActiveJobs(jobs)).toBe(1);
  });

  it("counts all non-rejected non-archived stages as active", () => {
    const jobs = [
      makeJob("Interested"),
      makeJob("Applied"),
      makeJob("Interview"),
      makeJob("Offer"),
      makeJob("Rejected"),
      makeJob("Archived"),
    ];
    expect(getActiveJobs(jobs)).toBe(4);
  });

  it("returns full count when no Rejected or Archived jobs", () => {
    const jobs = [makeJob("Interested"), makeJob("Applied"), makeJob("Interview")];
    expect(getActiveJobs(jobs)).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// getResponseRate
// ---------------------------------------------------------------------------
describe("getResponseRate", () => {
  it("returns null when appliedTotal is 0", () => {
    expect(getResponseRate({})).toBeNull();
    expect(getResponseRate({ Interested: 5 })).toBeNull();
  });

  it("returns 0 when no interviews or offers", () => {
    expect(getResponseRate({ Applied: 4, Rejected: 1 })).toBe(0);
  });

  it("calculates correctly with only interviews", () => {
    // 2 interviews / (2 applied + 2 interviews) = 50%
    expect(getResponseRate({ Applied: 2, Interview: 2 })).toBe(50);
  });

  it("includes Offer count in numerator", () => {
    // (1 interview + 1 offer) / (1 applied + 1 interview + 1 offer) = 2/3 ≈ 67%
    expect(getResponseRate({ Applied: 1, Interview: 1, Offer: 1 })).toBe(67);
  });

  it("returns 100 when all applications led to interviews or offers", () => {
    expect(getResponseRate({ Interview: 3 })).toBe(100);
    expect(getResponseRate({ Offer: 2 })).toBe(100);
  });

  it("rounds to nearest integer", () => {
    // 1 interview / 3 applied = 33.33% → rounds to 33
    expect(getResponseRate({ Applied: 2, Interview: 1 })).toBe(33);
  });
});

// ---------------------------------------------------------------------------
// getOfferRate
// ---------------------------------------------------------------------------
describe("getOfferRate", () => {
  it("returns null when denominator is 0", () => {
    expect(getOfferRate({})).toBeNull();
    expect(getOfferRate({ Applied: 3, Interested: 2 })).toBeNull();
  });

  it("returns 0 when there are interviews but no offers", () => {
    expect(getOfferRate({ Interview: 3 })).toBe(0);
  });

  it("returns 0 when there are only rejections", () => {
    expect(getOfferRate({ Rejected: 5 })).toBe(0);
  });

  it("calculates correctly with offers and interviews", () => {
    // 1 offer / (2 interviews + 1 offer) = 33.33% → 33
    expect(getOfferRate({ Interview: 2, Offer: 1 })).toBe(33);
  });

  it("returns 100 when all interview-stage+ jobs are offers", () => {
    expect(getOfferRate({ Offer: 3 })).toBe(100);
  });

  it("includes rejections in denominator", () => {
    // 1 offer / (1 interview + 1 offer + 1 rejected) = 33.33% → 33
    expect(getOfferRate({ Interview: 1, Offer: 1, Rejected: 1 })).toBe(33);
  });
});

// ---------------------------------------------------------------------------
// getRejectionRate
// ---------------------------------------------------------------------------
describe("getRejectionRate", () => {
  it("returns null when appliedTotal is 0", () => {
    expect(getRejectionRate({})).toBeNull();
    expect(getRejectionRate({ Interested: 3 })).toBeNull();
  });

  it("returns 0 when there are no rejections", () => {
    expect(getRejectionRate({ Applied: 3, Interview: 1 })).toBe(0);
  });

  it("calculates correctly", () => {
    // 2 rejected / (2 applied + 2 rejected) = 50%
    expect(getRejectionRate({ Applied: 2, Rejected: 2 })).toBe(50);
  });

  it("returns 100 when all applied jobs were rejected", () => {
    expect(getRejectionRate({ Rejected: 4 })).toBe(100);
  });

  it("rounds to nearest integer", () => {
    // 1 rejected / 3 total applied-downstream = 33.33% → 33
    expect(getRejectionRate({ Applied: 2, Rejected: 1 })).toBe(33);
  });

  it("does not count Interested or Archived in denominator", () => {
    // Only Applied, Interview, Offer, Rejected count
    expect(getRejectionRate({ Interested: 10, Archived: 5, Rejected: 1, Applied: 1 })).toBe(50);
  });
});
