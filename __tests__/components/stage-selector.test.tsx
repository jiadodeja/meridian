/**
 * Unit tests for the StageSelector component
 */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  StageSelector,
  STAGES,
  stageBadgeColors,
  stageCardColors,
} from "@/components/stage-selector";
import type { Stage } from "@/components/stage-selector";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const mockFetch = jest.fn();
global.fetch = mockFetch;

jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function mockPatchSuccess(updatedStage: string) {
  mockFetch.mockResolvedValue({
    ok: true,
    json: async () => ({
      job: { id: "job-1", stage: updatedStage, stageChangedAt: new Date().toISOString() },
    }),
  });
}

function mockPatchFailure() {
  mockFetch.mockResolvedValue({ ok: false, json: async () => ({ error: "Server error" }) });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("StageSelector", () => {
  const onStageChange = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders a select with the current stage selected", () => {
    render(<StageSelector jobId="job-1" currentStage="Applied" onStageChange={onStageChange} />);
    const select = screen.getByRole("combobox", { name: /change stage/i });
    expect(select).toHaveValue("Applied");
  });

  it("renders all six stage options", () => {
    render(<StageSelector jobId="job-1" currentStage="Interested" onStageChange={onStageChange} />);
    const options = screen.getAllByRole("option");
    const optionValues = options.map((o) => o.textContent);
    expect(optionValues).toEqual([
      "Interested",
      "Applied",
      "Interview",
      "Offer",
      "Rejected",
      "Archived",
    ]);
  });

  it("calls PATCH /api/jobs/[id] when a new stage is selected", async () => {
    const user = userEvent.setup();
    mockPatchSuccess("Interview");
    render(<StageSelector jobId="job-1" currentStage="Applied" onStageChange={onStageChange} />);

    await user.selectOptions(screen.getByRole("combobox"), "Interview");

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/jobs/job-1",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ stage: "Interview" }),
        })
      );
    });
  });

  it("does NOT call fetch when the same stage is selected", async () => {
    const user = userEvent.setup();
    render(<StageSelector jobId="job-1" currentStage="Applied" onStageChange={onStageChange} />);

    await user.selectOptions(screen.getByRole("combobox"), "Applied");

    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("calls onStageChange with the updated job on success", async () => {
    const user = userEvent.setup();
    mockPatchSuccess("Offer");
    render(<StageSelector jobId="job-1" currentStage="Interview" onStageChange={onStageChange} />);

    await user.selectOptions(screen.getByRole("combobox"), "Offer");

    await waitFor(() => {
      expect(onStageChange).toHaveBeenCalledWith(expect.objectContaining({ stage: "Offer" }));
    });
  });

  it("keeps saving until an async onStageChange callback resolves", async () => {
    const user = userEvent.setup();
    mockPatchSuccess("Offer");
    let resolveStageChange!: () => void;
    const asyncOnStageChange = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveStageChange = resolve;
        })
    );
    render(
      <StageSelector jobId="job-1" currentStage="Interview" onStageChange={asyncOnStageChange} />
    );

    await user.selectOptions(screen.getByRole("combobox"), "Offer");

    expect(screen.getByRole("combobox")).toBeDisabled();
    resolveStageChange();

    await waitFor(() => {
      expect(screen.getByRole("combobox")).not.toBeDisabled();
    });
  });

  it("does NOT call onStageChange on API failure", async () => {
    const user = userEvent.setup();
    mockPatchFailure();
    render(<StageSelector jobId="job-1" currentStage="Applied" onStageChange={onStageChange} />);

    await user.selectOptions(screen.getByRole("combobox"), "Interview");

    await waitFor(() => {
      expect(onStageChange).not.toHaveBeenCalled();
    });
  });

  it("disables the select while a PATCH is in-flight", async () => {
    const user = userEvent.setup();
    // Never resolves — keeps loading state active
    mockFetch.mockReturnValue(new Promise(() => {}));
    render(<StageSelector jobId="job-1" currentStage="Applied" onStageChange={onStageChange} />);

    await user.selectOptions(screen.getByRole("combobox"), "Interview");

    expect(screen.getByRole("combobox")).toBeDisabled();
  });

  it("passes the correct jobId in the PATCH URL", async () => {
    const user = userEvent.setup();
    mockPatchSuccess("Applied");
    render(
      <StageSelector
        jobId="unique-job-xyz"
        currentStage="Interested"
        onStageChange={onStageChange}
      />
    );

    await user.selectOptions(screen.getByRole("combobox"), "Applied");

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith("/api/jobs/unique-job-xyz", expect.anything());
    });
  });
});

// ---------------------------------------------------------------------------
// STAGES / stageBadgeColors / stageCardColors exports
// ---------------------------------------------------------------------------
describe("STAGES constant", () => {
  it("contains exactly the six expected stages in order", () => {
    expect(STAGES).toEqual(["Interested", "Applied", "Interview", "Offer", "Rejected", "Archived"]);
  });
});

describe("stageBadgeColors", () => {
  it("has an entry for every stage", () => {
    for (const stage of STAGES) {
      expect(stageBadgeColors[stage as Stage]).toBeTruthy();
    }
  });

  it("each entry is a non-empty string", () => {
    for (const stage of STAGES) {
      expect(typeof stageBadgeColors[stage as Stage]).toBe("string");
      expect(stageBadgeColors[stage as Stage].length).toBeGreaterThan(0);
    }
  });
});

describe("stageCardColors", () => {
  it("has an entry for every stage", () => {
    for (const stage of STAGES) {
      expect(stageCardColors[stage as Stage]).toBeTruthy();
    }
  });

  it("each entry has card, label, value, and sub keys", () => {
    for (const stage of STAGES) {
      const c = stageCardColors[stage as Stage];
      expect(c).toHaveProperty("card");
      expect(c).toHaveProperty("label");
      expect(c).toHaveProperty("value");
      expect(c).toHaveProperty("sub");
    }
  });

  it("all color class values are non-empty strings", () => {
    for (const stage of STAGES) {
      const c = stageCardColors[stage as Stage];
      expect(c.card.length).toBeGreaterThan(0);
      expect(c.label.length).toBeGreaterThan(0);
      expect(c.value.length).toBeGreaterThan(0);
      expect(c.sub.length).toBeGreaterThan(0);
    }
  });
});
