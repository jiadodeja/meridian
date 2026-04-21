"use client";

import { useEffect } from "react";

/**
 * Dashboard-level error boundary.
 * Renders inside the existing dashboard layout (sidebar stays visible).
 */
export default function DashboardError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error("[dashboard/error]", error.digest ?? error.message, error);
  }, [error]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h2 className="text-xl font-semibold tracking-tight">Something went wrong</h2>
      <p className="text-muted-foreground max-w-sm text-sm">
        This page encountered an error. You can try again or navigate to another section.
        {error.digest && (
          <span className="mt-1 block font-mono text-xs opacity-60">Error ID: {error.digest}</span>
        )}
      </p>
      <button
        onClick={() => unstable_retry()}
        className="ring-offset-background focus-visible:ring-ring bg-primary text-primary-foreground hover:bg-primary/90 inline-flex h-9 items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
      >
        Try again
      </button>
    </div>
  );
}
