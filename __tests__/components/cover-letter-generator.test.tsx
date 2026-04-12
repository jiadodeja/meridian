/**
 * Unit tests for CoverLetterGenerator component
 */

import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { CoverLetterGenerator } from "@/components/cover-letter-generator";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
jest.mock("sonner", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));

const mockFetch = jest.fn();
global.fetch = mockFetch;

const DEFAULT_PROPS = {
  jobId: "job-456",
  jobTitle: "Product Manager",
  jobCompany: "Globex",
  hasProfile: true,
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("CoverLetterGenerator", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders the generate button", () => {
    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    expect(screen.getByText("Generate Cover Letter Draft")).toBeInTheDocument();
  });

  it("shows profile incomplete warning when hasProfile is false", () => {
    render(<CoverLetterGenerator {...DEFAULT_PROPS} hasProfile={false} />);
    expect(screen.getByText(/complete your profile/i)).toBeInTheDocument();
  });

  it("disables generate button when hasProfile is false", () => {
    render(<CoverLetterGenerator {...DEFAULT_PROPS} hasProfile={false} />);
    expect(screen.getByRole("button", { name: /generate cover letter draft/i })).toBeDisabled();
  });

  it("does not show profile warning when hasProfile is true", () => {
    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    expect(screen.queryByText(/complete your profile/i)).not.toBeInTheDocument();
  });

  it("does not show textarea before generation", () => {
    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("shows draft textarea and save button after successful generation", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ draft: "Dear Hiring Manager..." }),
    });

    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    fireEvent.click(screen.getByText("Generate Cover Letter Draft"));

    await waitFor(() => {
      expect(screen.getByRole("textbox")).toBeInTheDocument();
      expect(screen.getByText(/save draft to document library/i)).toBeInTheDocument();
    });
  });

  it("shows Regenerate button after draft is generated", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ draft: "Dear Hiring Manager..." }),
    });

    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    fireEvent.click(screen.getByText("Generate Cover Letter Draft"));

    await waitFor(() => {
      expect(screen.getByText("Regenerate Cover Letter Draft")).toBeInTheDocument();
    });
  });

  it("calls the correct API endpoint on generate", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ draft: "Cover letter content" }),
    });

    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    fireEvent.click(screen.getByText("Generate Cover Letter Draft"));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/jobs/job-456/ai/cover-letter",
        expect.objectContaining({ method: "POST" })
      );
    });
  });

  it("calls the correct save endpoint with cover_letter type", async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ draft: "Cover letter content" }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ document: {}, version: {} }) });

    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    fireEvent.click(screen.getByText("Generate Cover Letter Draft"));

    await waitFor(() => screen.getByText(/save draft/i));
    fireEvent.click(screen.getByText(/save draft/i));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/jobs/job-456/documents",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"type":"cover_letter"'),
        })
      );
    });
  });

  it("saves with auto-generated name containing job title and company", async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ draft: "Cover letter content" }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ document: {}, version: {} }) });

    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    fireEvent.click(screen.getByText("Generate Cover Letter Draft"));

    await waitFor(() => screen.getByText(/save draft/i));
    fireEvent.click(screen.getByText(/save draft/i));

    await waitFor(() => {
      const saveCall = mockFetch.mock.calls[1];
      const body = JSON.parse(saveCall[1].body);
      expect(body.name).toContain("Product Manager");
      expect(body.name).toContain("Globex");
    });
  });
});
