/**
 * Unit tests for ResumeGenerator component
 */

import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ResumeGenerator } from "@/components/resume-generator";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
jest.mock("sonner", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));

const mockFetch = jest.fn();
global.fetch = mockFetch;

const DEFAULT_PROPS = {
  jobId: "job-123",
  jobTitle: "Software Engineer",
  jobCompany: "Acme Corp",
  hasProfile: true,
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("ResumeGenerator", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders the generate button", () => {
    render(<ResumeGenerator {...DEFAULT_PROPS} />);
    expect(screen.getByText("Generate Resume Draft")).toBeInTheDocument();
  });

  it("shows profile incomplete warning when hasProfile is false", () => {
    render(<ResumeGenerator {...DEFAULT_PROPS} hasProfile={false} />);
    expect(screen.getByText(/complete your profile/i)).toBeInTheDocument();
  });

  it("disables generate button when hasProfile is false", () => {
    render(<ResumeGenerator {...DEFAULT_PROPS} hasProfile={false} />);
    expect(screen.getByRole("button", { name: /generate resume draft/i })).toBeDisabled();
  });

  it("does not show profile warning when hasProfile is true", () => {
    render(<ResumeGenerator {...DEFAULT_PROPS} />);
    expect(screen.queryByText(/complete your profile/i)).not.toBeInTheDocument();
  });

  it("does not show textarea before generation", () => {
    render(<ResumeGenerator {...DEFAULT_PROPS} />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("shows draft textarea and save button after successful generation", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ draft: "Resume content here" }),
    });

    render(<ResumeGenerator {...DEFAULT_PROPS} />);
    fireEvent.click(screen.getByText("Generate Resume Draft"));

    await waitFor(() => {
      expect(screen.getByRole("textbox")).toBeInTheDocument();
      expect(screen.getByText(/save draft to document library/i)).toBeInTheDocument();
    });
  });

  it("shows Regenerate button after draft is generated", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ draft: "Resume content here" }),
    });

    render(<ResumeGenerator {...DEFAULT_PROPS} />);
    fireEvent.click(screen.getByText("Generate Resume Draft"));

    await waitFor(() => {
      expect(screen.getByText("Regenerate Resume Draft")).toBeInTheDocument();
    });
  });

  it("calls the correct API endpoint on generate", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ draft: "Resume content" }),
    });

    render(<ResumeGenerator {...DEFAULT_PROPS} />);
    fireEvent.click(screen.getByText("Generate Resume Draft"));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/jobs/job-123/ai/resume",
        expect.objectContaining({ method: "POST" })
      );
    });
  });

  it("calls the correct save endpoint with resume type", async () => {
    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ draft: "Resume content" }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ document: {}, version: {} }) });

    render(<ResumeGenerator {...DEFAULT_PROPS} />);
    fireEvent.click(screen.getByText("Generate Resume Draft"));

    await waitFor(() => screen.getByText(/save draft/i));
    fireEvent.click(screen.getByText(/save draft/i));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/jobs/job-123/documents",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"type":"resume"'),
        })
      );
    });
  });

  it("saves with auto-generated name containing job title and company", async () => {
    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ draft: "Resume content" }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ document: {}, version: {} }) });

    render(<ResumeGenerator {...DEFAULT_PROPS} />);
    fireEvent.click(screen.getByText("Generate Resume Draft"));

    await waitFor(() => screen.getByText(/save draft/i));
    fireEvent.click(screen.getByText(/save draft/i));

    await waitFor(() => {
      const saveCall = mockFetch.mock.calls[1];
      const body = JSON.parse(saveCall[1].body);
      expect(body.name).toContain("Software Engineer");
      expect(body.name).toContain("Acme Corp");
    });
  });
});
