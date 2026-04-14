/**
 * Component tests for the Profile page
 *
 * Structure: completion tracker above a single Tabs component.
 * Tabs: Identity & Contact (default) | Experience | Education | Skills | Career Preferences
 * Identity & Contact tab contains both the identity form and the professional summary form.
 */

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";

import ProfilePage from "@/app/(dashboard)/profile/page";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
jest.mock("next/navigation", () => ({
  useRouter: jest.fn(() => ({ push: jest.fn() })),
}));

// Mock the tab child sections — they make their own fetch calls and
// are tested independently. Here we just need them to render without error.
jest.mock("@/app/(dashboard)/profile/_components/experience-section", () => ({
  ExperienceSection: () => <div data-testid="experience-section">Experience</div>,
}));

jest.mock("@/app/(dashboard)/profile/_components/education-section", () => ({
  EducationSection: () => <div data-testid="education-section">Education</div>,
}));

jest.mock("@/app/(dashboard)/profile/_components/skills-section", () => ({
  SkillsSection: () => <div data-testid="skills-section">Skills</div>,
}));

jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

import { toast } from "sonner";
const mockToastSuccess = toast.success as jest.Mock;
const mockToastError = toast.error as jest.Mock;

const mockFetch = jest.fn();
global.fetch = mockFetch;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
interface ProfileData {
  firstName?: string;
  lastName?: string;
  headline?: string;
  phone?: string;
  location?: string;
  linkedIn?: string;
  website?: string;
  summary?: string;
  targetRoles?: string[];
  targetLocations?: string[];
  workMode?: string;
  salaryNote?: string;
}

function mockGetProfile(profile: ProfileData | null, email = "user@example.com", ok = true) {
  mockFetch.mockResolvedValueOnce({
    ok,
    status: ok ? 200 : 500,
    json: async () => ({ profile, email }),
  });
}

function mockPatchSuccess(returnedProfile: Partial<ProfileData> = {}) {
  mockFetch.mockResolvedValueOnce({
    ok: true,
    status: 200,
    json: async () => ({ profile: returnedProfile }),
  });
}

function mockPatchFailure(
  error = "Something went wrong. Please try again.",
  fields?: Record<string, string[]>
) {
  mockFetch.mockResolvedValueOnce({
    ok: false,
    status: fields ? 422 : 500,
    json: async () => (fields ? { error, fields } : { error }),
  });
}

const fullProfile: ProfileData = {
  firstName: "Jane",
  lastName: "Smith",
  headline: "Software Engineer",
  phone: "555-111-2222",
  location: "New York, NY",
  linkedIn: "https://linkedin.com/in/jane",
  website: "https://janesmith.dev",
  summary: "Experienced software engineer.",
  targetRoles: ["Software Engineer", "Backend Engineer"],
  targetLocations: ["New York", "Remote"],
  workMode: "Hybrid",
  salaryNote: "Open to discussion",
};

async function openTab(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await waitFor(() => {
    expect(screen.getByRole("tab", { name })).toBeInTheDocument();
  });
  await user.click(screen.getByRole("tab", { name }));
}

// ---------------------------------------------------------------------------
// Loading state
// ---------------------------------------------------------------------------
describe("ProfilePage — loading", () => {
  beforeEach(() => jest.clearAllMocks());

  it("shows a loading spinner before the profile fetch completes", () => {
    mockFetch.mockReturnValueOnce(new Promise(() => {}));
    render(<ProfilePage />);
    expect(screen.getByText(/loading profile/i)).toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });

  it("renders all five tabs after load", async () => {
    mockGetProfile(null);
    render(<ProfilePage />);
    await waitFor(() => {
      expect(screen.getByRole("tab", { name: /identity.*contact/i })).toBeInTheDocument();
    });
    expect(screen.getByRole("tab", { name: /experience/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /education/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /skills/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /career preferences/i })).toBeInTheDocument();
  });

  it("defaults to the Identity & Contact tab", async () => {
    mockGetProfile(null);
    render(<ProfilePage />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /save identity/i })).toBeInTheDocument();
    });
  });

  it("shows the Professional Summary form on the Identity & Contact tab", async () => {
    mockGetProfile(null);
    render(<ProfilePage />);
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /save professional summary/i })
      ).toBeInTheDocument();
    });
  });
});

// ---------------------------------------------------------------------------
// 401 redirect
// ---------------------------------------------------------------------------
describe("ProfilePage — authentication", () => {
  beforeEach(() => jest.clearAllMocks());

  it("redirects to /login when GET returns 401", async () => {
    const push = jest.fn();
    const { useRouter } = jest.requireMock("next/navigation");
    useRouter.mockReturnValue({ push });

    mockFetch.mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({}) });
    render(<ProfilePage />);

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/login");
    });
  });
});

// ---------------------------------------------------------------------------
// Completion tracker — tracks 6 scalar fields only
// ---------------------------------------------------------------------------
describe("ProfilePage — completion tracker", () => {
  beforeEach(() => jest.clearAllMocks());

  it("shows 0 / 6 when profile is empty", async () => {
    mockGetProfile(null);
    render(<ProfilePage />);
    await waitFor(() => {
      expect(screen.getByText(/profile completion: 0 \/ 6/i)).toBeInTheDocument();
    });
  });

  it("shows 6 / 6 and the completed message when all tracked scalar fields are filled", async () => {
    mockGetProfile(fullProfile);
    render(<ProfilePage />);
    await waitFor(() => {
      expect(screen.getByText(/profile completion: 6 \/ 6/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/all key fields are filled out/i)).toBeInTheDocument();
  });

  it("does not count career preference list fields toward the completion total", async () => {
    mockGetProfile({
      targetRoles: ["Engineer"],
      targetLocations: ["Remote"],
      workMode: "Remote",
      salaryNote: "Open",
    });
    render(<ProfilePage />);
    await waitFor(() => {
      expect(screen.getByText(/profile completion: 0 \/ 6/i)).toBeInTheDocument();
    });
  });
});

// ---------------------------------------------------------------------------
// Identity & Contact tab
// ---------------------------------------------------------------------------
describe("ProfilePage — Identity & Contact tab", () => {
  beforeEach(() => jest.clearAllMocks());

  it("pre-fills identity fields from loaded profile", async () => {
    mockGetProfile(fullProfile);
    render(<ProfilePage />);
    await waitFor(() => {
      expect(screen.getByDisplayValue("Software Engineer")).toBeInTheDocument();
    });
    expect(screen.getByDisplayValue("555-111-2222")).toBeInTheDocument();
    expect(screen.getByDisplayValue("New York, NY")).toBeInTheDocument();
  });

  it("shows first name and last name as disabled inputs", async () => {
    mockGetProfile(fullProfile);
    render(<ProfilePage />);
    await waitFor(() => {
      expect(screen.getByDisplayValue("Jane")).toBeDisabled();
    });
    expect(screen.getByDisplayValue("Smith")).toBeDisabled();
  });

  it("shows the user email as a disabled input", async () => {
    mockGetProfile(fullProfile, "jane@example.com");
    render(<ProfilePage />);
    await waitFor(() => {
      expect(screen.getByDisplayValue("jane@example.com")).toBeDisabled();
    });
  });

  it("pre-fills the summary textarea from loaded profile", async () => {
    mockGetProfile(fullProfile);
    render(<ProfilePage />);
    await waitFor(() => {
      expect(screen.getByDisplayValue("Experienced software engineer.")).toBeInTheDocument();
    });
  });

  it("calls PATCH with identity fields on save and shows success toast", async () => {
    const user = userEvent.setup();
    mockGetProfile(fullProfile);
    mockPatchSuccess(fullProfile);
    render(<ProfilePage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Software Engineer")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /save identity/i }));

    await waitFor(() => {
      expect(mockToastSuccess).toHaveBeenCalledWith("Identity & contact saved.");
    });

    const patchCall = mockFetch.mock.calls.find((c) => c[1]?.method === "PATCH");
    expect(patchCall).toBeDefined();
    const body = JSON.parse(patchCall![1].body);
    expect(body).toMatchObject({ headline: "Software Engineer" });
  });

  it("calls PATCH with summary on save and shows success toast", async () => {
    const user = userEvent.setup();
    mockGetProfile(fullProfile);
    mockPatchSuccess(fullProfile);
    render(<ProfilePage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Experienced software engineer.")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /save professional summary/i }));

    await waitFor(() => {
      expect(mockToastSuccess).toHaveBeenCalledWith("Professional summary saved.");
    });
  });

  it("shows an error toast when identity PATCH fails", async () => {
    const user = userEvent.setup();
    mockGetProfile(fullProfile);
    mockPatchFailure("Something went wrong. Please try again.");
    render(<ProfilePage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Software Engineer")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /save identity/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("Something went wrong. Please try again.");
    });
  });

  it("shows an error toast when the identity PATCH throws a network error", async () => {
    const user = userEvent.setup();
    mockGetProfile(fullProfile);
    mockFetch.mockRejectedValueOnce(new Error("Network error"));
    render(<ProfilePage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Software Engineer")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /save identity/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("Unable to reach the server. Please try again.");
    });
  });
});

// ---------------------------------------------------------------------------
// Career Preferences tab
// ---------------------------------------------------------------------------
describe("ProfilePage — Career Preferences tab", () => {
  beforeEach(() => jest.clearAllMocks());

  it("shows the Career Preferences form when the career tab is clicked", async () => {
    const user = userEvent.setup();
    mockGetProfile(fullProfile);
    render(<ProfilePage />);
    await openTab(user, /career preferences/i);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /save career preferences/i })).toBeInTheDocument();
    });
  });

  it("pre-fills target roles as comma-separated text", async () => {
    const user = userEvent.setup();
    mockGetProfile(fullProfile);
    render(<ProfilePage />);
    await openTab(user, /career preferences/i);
    await waitFor(() => {
      expect(screen.getByDisplayValue("Software Engineer, Backend Engineer")).toBeInTheDocument();
    });
  });

  it("pre-fills target locations as comma-separated text", async () => {
    const user = userEvent.setup();
    mockGetProfile(fullProfile);
    render(<ProfilePage />);
    await openTab(user, /career preferences/i);
    await waitFor(() => {
      expect(screen.getByDisplayValue("New York, Remote")).toBeInTheDocument();
    });
  });

  it("pre-fills workMode select with the saved value", async () => {
    const user = userEvent.setup();
    mockGetProfile(fullProfile);
    render(<ProfilePage />);
    await openTab(user, /career preferences/i);
    await waitFor(() => {
      expect(screen.getByRole("combobox")).toHaveValue("Hybrid");
    });
  });

  it("pre-fills salary note from loaded profile", async () => {
    const user = userEvent.setup();
    mockGetProfile(fullProfile);
    render(<ProfilePage />);
    await openTab(user, /career preferences/i);
    await waitFor(() => {
      expect(screen.getByDisplayValue("Open to discussion")).toBeInTheDocument();
    });
  });

  it("sends parsed arrays (not raw text) to the PATCH endpoint", async () => {
    const user = userEvent.setup();
    mockGetProfile(fullProfile);
    mockPatchSuccess(fullProfile);
    render(<ProfilePage />);

    await openTab(user, /career preferences/i);
    await waitFor(() => {
      expect(screen.getByDisplayValue("Software Engineer, Backend Engineer")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /save career preferences/i }));

    await waitFor(() => {
      expect(mockToastSuccess).toHaveBeenCalledWith("Career preferences saved.");
    });

    const patchCall = mockFetch.mock.calls.find((c) => c[1]?.method === "PATCH");
    const body = JSON.parse(patchCall![1].body);
    expect(body.targetRoles).toEqual(["Software Engineer", "Backend Engineer"]);
    expect(body.targetLocations).toEqual(["New York", "Remote"]);
    expect(body.workMode).toBe("Hybrid");
    expect(body.salaryNote).toBe("Open to discussion");
  });

  it("filters out empty entries from comma-separated role input", async () => {
    const user = userEvent.setup();
    mockGetProfile({ ...fullProfile, targetRoles: [] });
    mockPatchSuccess(fullProfile);
    render(<ProfilePage />);

    await openTab(user, /career preferences/i);
    const rolesTextarea = await screen.findByPlaceholderText(/enter roles separated by commas/i);
    await user.clear(rolesTextarea);
    await user.type(rolesTextarea, "Engineer, , , Designer");

    await user.click(screen.getByRole("button", { name: /save career preferences/i }));

    await waitFor(() => {
      const patchCall = mockFetch.mock.calls.find((c) => c[1]?.method === "PATCH");
      const body = JSON.parse(patchCall![1].body);
      expect(body.targetRoles).toEqual(["Engineer", "Designer"]);
    });
  });

  it("renders the work mode select with all four options", async () => {
    const user = userEvent.setup();
    mockGetProfile(null);
    render(<ProfilePage />);
    await openTab(user, /career preferences/i);
    await waitFor(() => {
      expect(screen.getByRole("combobox")).toBeInTheDocument();
    });
    const select = screen.getByRole("combobox");
    const options = within(select).getAllByRole("option");
    const optionValues = options.map((o) => o.getAttribute("value"));
    expect(optionValues).toEqual(["", "Remote", "Hybrid", "On-site", "Open to any"]);
  });

  it("shows an error toast when career preferences PATCH fails", async () => {
    const user = userEvent.setup();
    mockGetProfile(fullProfile);
    mockPatchFailure("Something went wrong. Please try again.");
    render(<ProfilePage />);

    await openTab(user, /career preferences/i);
    await waitFor(() => {
      expect(screen.getByDisplayValue("New York, Remote")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /save career preferences/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("Something went wrong. Please try again.");
    });
  });

  it("shows a validation toast when server returns 422 with fields", async () => {
    const user = userEvent.setup();
    mockGetProfile(fullProfile);
    mockPatchFailure("Validation failed", { targetRoles: ["Too many roles"] });
    render(<ProfilePage />);

    await openTab(user, /career preferences/i);
    await waitFor(() => {
      expect(screen.getByDisplayValue("New York, Remote")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /save career preferences/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(
        "Please fix the validation errors and try again."
      );
    });
  });

  it("shows an error toast when career PATCH throws a network error", async () => {
    const user = userEvent.setup();
    mockGetProfile(fullProfile);
    mockFetch.mockRejectedValueOnce(new Error("Network error"));
    render(<ProfilePage />);

    await openTab(user, /career preferences/i);
    await waitFor(() => {
      expect(screen.getByDisplayValue("New York, Remote")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /save career preferences/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("Unable to reach the server. Please try again.");
    });
  });
});

// ---------------------------------------------------------------------------
// Section isolation
// ---------------------------------------------------------------------------
describe("ProfilePage — section isolation", () => {
  beforeEach(() => jest.clearAllMocks());

  it("does not reset the summary form when the identity form is saved", async () => {
    const user = userEvent.setup();
    mockGetProfile(fullProfile);
    mockPatchSuccess(fullProfile);
    render(<ProfilePage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Experienced software engineer.")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /save identity/i }));

    await waitFor(() => {
      expect(mockToastSuccess).toHaveBeenCalledWith("Identity & contact saved.");
    });

    expect(screen.getByDisplayValue("Experienced software engineer.")).toBeInTheDocument();
  });

  it("does not reset the identity form when the summary form is saved", async () => {
    const user = userEvent.setup();
    mockGetProfile(fullProfile);
    mockPatchSuccess(fullProfile);
    render(<ProfilePage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Software Engineer")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /save professional summary/i }));

    await waitFor(() => {
      expect(mockToastSuccess).toHaveBeenCalledWith("Professional summary saved.");
    });

    expect(screen.getByDisplayValue("Software Engineer")).toBeInTheDocument();
  });
});
