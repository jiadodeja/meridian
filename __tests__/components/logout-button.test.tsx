import { render, screen } from "@testing-library/react";
import LogoutButton from "@/components/logout-button";

jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: jest.fn(),
  }),
}));

describe("LogoutButton", () => {
  it("renders the sign out button", () => {
    render(<LogoutButton />);
    expect(screen.getByText("Sign out")).toBeInTheDocument();
  });
});
