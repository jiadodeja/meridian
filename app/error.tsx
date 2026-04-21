"use client";

import { useEffect } from "react";

export default function ErrorPage({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    // In production, error.message is replaced with a generic string for Server
    // Component errors; error.digest is the opaque ID to match server-side logs.
    console.error("[app/error]", error.digest ?? error.message, error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="text-muted-foreground max-w-sm text-sm">
        An unexpected error occurred. If this keeps happening please refresh the page or contact
        support.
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
