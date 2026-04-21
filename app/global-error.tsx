"use client";

import { useEffect } from "react";

/**
 * Global error boundary — replaces the root layout when it crashes.
 * Must include its own <html> and <body> tags.
 */
export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error("[global-error]", error.digest ?? error.message, error);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center font-sans antialiased">
        <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
        <p className="max-w-sm text-sm opacity-70">
          A critical error occurred. Please try refreshing the page.
          {error.digest && (
            <span className="mt-1 block font-mono text-xs opacity-60">
              Error ID: {error.digest}
            </span>
          )}
        </p>
        <button
          onClick={() => unstable_retry()}
          style={{
            padding: "8px 16px",
            borderRadius: "6px",
            background: "#111",
            color: "#fff",
            fontSize: "14px",
            cursor: "pointer",
            border: "none",
          }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
