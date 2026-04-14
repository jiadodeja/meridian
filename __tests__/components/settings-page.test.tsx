/**
 * Component tests for the Settings page
 *
 * Strategy: render the page in jsdom, mock fetch for GET (profile load) and
 * PATCH (save), and verify UI behaviour — loading state, form pre-fill,
 * successful save, and error handling.
 */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";

import SettingsPage from "@/app/(dashboard)/settings/page";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

// next/navigation — useRouter is called unconditionally in the component
jest.mock("next/navigation", () => ({
  useRouter: jest.fn(() => ({ push: jest.fn() })),
}));

// sonner toast — prevent "not implemented" noise and allow assertions
jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

import { toast } from "sonner";
const mockToastSuccess = toast.success as jest.Mock;
const mockToastError = toast.error as jest.Mock;

// Global fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function mockGetProfile(profile: Record<string, string | null> | null, ok = true) {
  mockFetch.mockResolvedValueOnce({
    ok,
    json: async () => ({ profile }),
  });
}

function mockPatchProfile(ok = true, error?: string) {
  mockFetch.mockResolvedValueOnce({
    ok,
    json: async () =>
      ok
        ? { profile: { firstName: "Jane", lastName: "Smith", headline: "" } }
        : { error: error ?? "Something went wrong. Please try again." },
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("SettingsPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Loading state
  it("shows a loading spinner before profile fetch completes", () => {
    // Never resolve — keep the page in loading state
    mockFetch.mockReturnValueOnce(new Promise(() => {}));

    render(<SettingsPage />);

    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save changes/i })).not.toBeInTheDocument();
  });

  // Form renders after load
  it("renders name and headline fields once profile has loaded", async () => {
    mockGetProfile(null);

    render(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByPlaceholderText("First name")).toBeInTheDocument();
    });

    expect(screen.getByPlaceholderText("Last name")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("e.g. Senior Software Engineer")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("https://example.com/avatar.png")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /save changes/i })).toBeInTheDocument();
  });

  // Pre-fills existing profile data
  it("pre-fills fields with existing profile values", async () => {
    mockGetProfile({
      firstName: "Jane",
      lastName: "Smith",
      headline: "Software Engineer",
    });

    render(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Jane")).toBeInTheDocument();
    });

    expect(screen.getByDisplayValue("Smith")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Software Engineer")).toBeInTheDocument();
  });

  // Successful save
  it("shows success toast on successful save", async () => {
    const user = userEvent.setup();
    mockGetProfile({ firstName: "Jane", lastName: "Smith", headline: "" });
    mockPatchProfile(true);

    render(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Jane")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(mockToastSuccess).toHaveBeenCalledWith("Profile updated.");
    });

    expect(mockFetch).toHaveBeenCalledTimes(2); // GET then PATCH
    expect(mockFetch.mock.calls[1][1]).toMatchObject({ method: "PATCH" });
  });

  // API error on save
  it("shows error toast when PATCH returns a non-ok response", async () => {
    const user = userEvent.setup();
    mockGetProfile({ firstName: "Jane", lastName: "Smith", headline: "" });
    mockPatchProfile(false, "Something went wrong. Please try again.");

    render(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Jane")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("Something went wrong. Please try again.");
    });
  });

  // Client-side validation — missing first name
  it("shows validation error when first name is cleared before saving", async () => {
    const user = userEvent.setup();
    mockGetProfile({ firstName: "Jane", lastName: "Smith", headline: "" });

    render(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Jane")).toBeInTheDocument();
    });

    await user.clear(screen.getByPlaceholderText("First name"));
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.getByText("First name is required")).toBeInTheDocument();
    });

    // PATCH should not be called when client validation fails
    expect(mockFetch).toHaveBeenCalledTimes(1); // only the initial GET
  });

  // Network failure on save
  it("shows error toast when fetch throws (network error)", async () => {
    const user = userEvent.setup();
    mockGetProfile({ firstName: "Jane", lastName: "Smith", headline: "" });
    mockFetch.mockRejectedValueOnce(new Error("Network error"));

    render(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Jane")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(
        "Unable to reach the server. Please check your connection and try again."
      );
    });
  });

  // GET failure is non-fatal — form still renders with empty defaults
  it("renders empty form when initial profile fetch fails", async () => {
    mockGetProfile(null, false);

    render(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /save changes/i })).toBeInTheDocument();
    });

    expect(screen.getByPlaceholderText("First name")).toHaveValue("");
    expect(screen.getByPlaceholderText("Last name")).toHaveValue("");
  });
});
