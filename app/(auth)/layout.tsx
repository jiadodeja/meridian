import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    default: "Sign in",
    template: "%s | ATS for Candidates",
  },
};

interface AuthLayoutProps {
  children: React.ReactNode;
}

/**
 * Auth route group layout.
 * Centers the form card on the page with a clean, minimal background.
 * No sidebar — auth pages intentionally have no app chrome.
 */
export default function AuthLayout({ children }: AuthLayoutProps): React.JSX.Element {
  return (
    <div className="bg-muted/40 flex min-h-screen flex-col items-center justify-center p-4">
      {/* App wordmark above the card */}
      <div className="mb-8 flex flex-col items-center gap-2">
        <span className="text-foreground text-2xl font-bold tracking-tight">
          ATS for Candidates
        </span>
        <span className="text-muted-foreground text-sm">Your job search, organized.</span>
      </div>

      {children}
    </div>
  );
}
