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
// Helpers
// ---------------------------------------------------------------------------
async function generateDraft(content = "Dear Hiring Manager...") {
  mockFetch.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ draft: content }),
  });
  fireEvent.click(screen.getByText("Generate Cover Letter Draft"));
  await waitFor(() => screen.getByDisplayValue(content));
}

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

  it("does not show any textbox before generation", () => {
    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
  });

  it("shows draft textarea, instructions input, and save button after successful generation", async () => {
    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    await generateDraft();
    expect(screen.getAllByRole("textbox")).toHaveLength(3); // draft textarea + instructions input + doc name input
    expect(screen.getByText(/save to document library/i)).toBeInTheDocument();
  });

  it("shows Improve with AI button after generation", async () => {
    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    await generateDraft();
    expect(screen.getByText("Improve with AI")).toBeInTheDocument();
  });

  it("shows Regenerate button after draft is generated", async () => {
    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    await generateDraft();
    expect(screen.getByText("Regenerate Cover Letter Draft")).toBeInTheDocument();
  });

  it("calls the correct API endpoint on generate", async () => {
    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    await generateDraft();
    expect(mockFetch).toHaveBeenCalledWith(
      "/api/jobs/job-456/ai/cover-letter",
      expect.objectContaining({ method: "POST" })
    );
  });

  // -------------------------------------------------------------------------
  // Improve / rewrite flow
  // -------------------------------------------------------------------------
  it("calls the rewrite endpoint with correct type and content on improve", async () => {
    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    await generateDraft("My cover letter draft");

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ improved: "My improved cover letter" }),
    });
    fireEvent.click(screen.getByText("Improve with AI"));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/jobs/job-456/ai/rewrite",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"type":"cover_letter"'),
        })
      );
      const body = JSON.parse(mockFetch.mock.calls[1][1].body);
      expect(body.content).toBe("My cover letter draft");
    });
  });

  it("sends user instructions to the rewrite endpoint when provided", async () => {
    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    await generateDraft("My cover letter draft");

    const instructionsInput = screen.getByPlaceholderText(/improvement instructions/i);
    fireEvent.change(instructionsInput, { target: { value: "use a more formal tone" } });

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ improved: "Formal cover letter" }),
    });
    fireEvent.click(screen.getByText("Improve with AI"));

    await waitFor(() => {
      const body = JSON.parse(mockFetch.mock.calls[1][1].body);
      expect(body.instructions).toBe("use a more formal tone");
    });
  });

  it("shows compare mode with Current and Improved panels after rewrite", async () => {
    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    await generateDraft("Original draft");

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ improved: "Improved draft" }),
    });
    fireEvent.click(screen.getByText("Improve with AI"));

    await waitFor(() => {
      expect(screen.getByText("Current")).toBeInTheDocument();
      expect(screen.getByText("Improved")).toBeInTheDocument();
      expect(screen.getByText("Keep Current")).toBeInTheDocument();
      expect(screen.getByText("Use Improved Version")).toBeInTheDocument();
    });
  });

  it("replaces draft with improved version when Use Improved Version is clicked", async () => {
    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    await generateDraft("Original draft");

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ improved: "Improved draft" }),
    });
    fireEvent.click(screen.getByText("Improve with AI"));
    await waitFor(() => screen.getByText("Use Improved Version"));
    fireEvent.click(screen.getByText("Use Improved Version"));

    await waitFor(() => {
      expect(screen.getByDisplayValue("Improved draft")).toBeInTheDocument();
      expect(screen.queryByText("Current")).not.toBeInTheDocument();
    });
  });

  it("discards improved version and returns to normal mode when Keep Current is clicked", async () => {
    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    await generateDraft("Original draft");

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ improved: "Improved draft" }),
    });
    fireEvent.click(screen.getByText("Improve with AI"));
    await waitFor(() => screen.getByText("Keep Current"));
    fireEvent.click(screen.getByText("Keep Current"));

    await waitFor(() => {
      expect(screen.getByDisplayValue("Original draft")).toBeInTheDocument();
      expect(screen.queryByText("Current")).not.toBeInTheDocument();
    });
  });

  it("shows error toast when rewrite fails", async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { toast } = require("sonner");
    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    await generateDraft("My draft");

    mockFetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: "Rewrite failed." }),
    });
    fireEvent.click(screen.getByText("Improve with AI"));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("Rewrite failed.");
    });
  });

  // -------------------------------------------------------------------------
  // Save flow
  // -------------------------------------------------------------------------
  it("calls the correct save endpoint with cover_letter type", async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ draft: "Cover letter content" }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ document: {}, version: {} }) });

    render(<CoverLetterGenerator {...DEFAULT_PROPS} />);
    fireEvent.click(screen.getByText("Generate Cover Letter Draft"));

    await waitFor(() => screen.getByText(/save to document library/i));
    fireEvent.click(screen.getByText(/save to document library/i));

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

    await waitFor(() => screen.getByText(/save to document library/i));
    fireEvent.click(screen.getByText(/save to document library/i));

    await waitFor(() => {
      const saveCall = mockFetch.mock.calls[1];
      const body = JSON.parse(saveCall[1].body);
      expect(body.name).toContain("Product Manager");
      expect(body.name).toContain("Globex");
    });
  });
});
