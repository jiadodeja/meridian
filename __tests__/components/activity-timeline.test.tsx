/**
 * Unit tests for the ActivityTimeline component
 * and the resolveEvent / formatDate helper logic.
 */

import { render, screen, waitFor } from "@testing-library/react";
import { ActivityTimeline } from "@/components/activity-timeline";
import type { TimelineEvent } from "@/app/api/jobs/[id]/timeline/route";

// ---------------------------------------------------------------------------
// Mock fetch
// ---------------------------------------------------------------------------
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock sonner toast (used inside component)
jest.mock("sonner", () => ({ toast: { error: jest.fn() } }));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makeEvent(overrides: Partial<TimelineEvent>): TimelineEvent {
  return {
    id: "evt-1",
    kind: "stage",
    label: "Stage",
    description: null,
    date: new Date("2026-03-01T00:00:00Z").toISOString(),
    meta: "initial stage",
    stageName: "Interested",
    ...overrides,
  };
}

function mockApiSuccess(events: TimelineEvent[]) {
  mockFetch.mockResolvedValue({
    ok: true,
    json: async () => ({ events }),
  });
}

function mockApiFailure() {
  mockFetch.mockResolvedValue({ ok: false });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("ActivityTimeline", () => {
  beforeEach(() => jest.clearAllMocks());

  it("renders a loading spinner initially", () => {
    mockApiSuccess([]);
    render(<ActivityTimeline jobId="job-1" />);
    expect(screen.getByText(/loading timeline/i)).toBeInTheDocument();
  });

  it("renders empty state when no events are returned", async () => {
    mockApiSuccess([]);
    render(<ActivityTimeline jobId="job-1" />);
    await waitFor(() => {
      expect(screen.getByText(/no activity recorded yet/i)).toBeInTheDocument();
    });
  });

  it("renders a stage event with the stage name as badge", async () => {
    mockApiSuccess([
      makeEvent({ kind: "stage", stageName: "Applied", label: "Applied", meta: "from Interested" }),
    ]);
    render(<ActivityTimeline jobId="job-1" />);
    await waitFor(() => {
      expect(screen.getAllByText("Applied")).toHaveLength(2);
    });
  });

  it("renders the meta text for a stage transition", async () => {
    mockApiSuccess([makeEvent({ kind: "stage", stageName: "Interview", meta: "from Applied" })]);
    render(<ActivityTimeline jobId="job-1" />);
    await waitFor(() => {
      expect(screen.getByText("from Applied")).toBeInTheDocument();
    });
  });

  it("renders an interview event with the round type as label", async () => {
    mockApiSuccess([
      makeEvent({
        id: "int-1",
        kind: "interview",
        label: "Technical",
        description: "Good session",
        meta: "Apr 5, 2026, 10:00 AM",
      }),
    ]);
    render(<ActivityTimeline jobId="job-1" />);
    await waitFor(() => {
      expect(screen.getByText("Technical")).toBeInTheDocument();
      expect(screen.getByText("Good session")).toBeInTheDocument();
    });
  });

  it("renders interview badge text", async () => {
    mockApiSuccess([
      makeEvent({ id: "int-2", kind: "interview", label: "Phone Screen", meta: null }),
    ]);
    render(<ActivityTimeline jobId="job-1" />);
    await waitFor(() => {
      expect(screen.getByText("interview")).toBeInTheDocument();
    });
  });

  it("renders a follow-up event with its title", async () => {
    mockApiSuccess([
      makeEvent({
        id: "fu-1",
        kind: "followup",
        label: "Send thank you",
        description: null,
        meta: "Due Apr 15, 2026",
      }),
    ]);
    render(<ActivityTimeline jobId="job-1" />);
    await waitFor(() => {
      expect(screen.getByText("Send thank you")).toBeInTheDocument();
      expect(screen.getByText("follow-up")).toBeInTheDocument();
    });
  });

  it("renders the event description when present", async () => {
    mockApiSuccess([makeEvent({ description: "Great conversation with recruiter" })]);
    render(<ActivityTimeline jobId="job-1" />);
    await waitFor(() => {
      expect(screen.getByText("Great conversation with recruiter")).toBeInTheDocument();
    });
  });

  it("renders multiple events in order", async () => {
    mockApiSuccess([
      makeEvent({ id: "evt-1", label: "Stage", stageName: "Interview", meta: "from Applied" }),
      makeEvent({ id: "evt-2", kind: "followup", label: "Follow up email", meta: "Due May 1" }),
    ]);
    render(<ActivityTimeline jobId="job-1" />);
    await waitFor(() => {
      const items = screen.getAllByRole("listitem");
      expect(items).toHaveLength(2);
    });
  });

  it("calls the correct API endpoint for the job", async () => {
    mockApiSuccess([]);
    render(<ActivityTimeline jobId="job-42" />);
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith("/api/jobs/job-42/timeline");
    });
  });

  it("shows empty state (not a crash) on API failure", async () => {
    mockApiFailure();
    render(<ActivityTimeline jobId="job-1" />);
    await waitFor(() => {
      expect(screen.queryByText(/loading timeline/i)).not.toBeInTheDocument();
    });
  });

  it("renders stage badge for all known stages without crashing", async () => {
    const stages = ["Interested", "Applied", "Interview", "Offer", "Rejected", "Archived"];
    for (const stage of stages) {
      jest.clearAllMocks();
      mockApiSuccess([makeEvent({ stageName: stage, label: stage, id: `evt-${stage}` })]);
      const { unmount } = render(<ActivityTimeline jobId="job-1" />);
      await waitFor(() => {
        expect(screen.getAllByText(stage)).toHaveLength(2);
      });
      unmount();
    }
  });
});
