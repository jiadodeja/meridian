/**
 * withHandler — route-handler wrapper for Next.js App Router.
 *
 * Wraps any API route handler to provide:
 *  - Structured request/response logging (method, path, status, duration ms)
 *  - Automatic conversion of thrown `AppError` subclasses to JSON responses
 *  - Catch-all for unexpected exceptions → 500 with a logged stack trace
 *
 * Usage:
 *   import { withHandler } from "@/lib/api";
 *
 *   // Simple handler (no route params)
 *   export const GET = withHandler(async () => { ... });
 *
 *   // Handler with dynamic params
 *   export const GET = withHandler(async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
 *     const { id } = await params;
 *     ...
 *   });
 *
 *   // Throw AppError subclasses anywhere inside — they're caught automatically:
 *   throw new NotFoundError("Job not found");
 */

import { NextRequest, NextResponse } from "next/server";
import { AppError, ValidationError } from "@/lib/errors";
import { logger } from "@/lib/logger";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function withHandler<H extends (...args: any[]) => Promise<NextResponse>>(handler: H): H {
  return (async (...args: Parameters<H>): Promise<NextResponse> => {
    // args[0] is always NextRequest in App Router route handlers.
    const req = args[0] as NextRequest | undefined;
    const method = req?.method ?? "UNKNOWN";
    const path = req?.url ? new URL(req.url).pathname : "unknown";
    const log = logger.child({ method, path });

    const start = Date.now();

    try {
      const response = await handler(...args);
      log.info("request completed", {
        status: response.status,
        duration: Date.now() - start,
      });
      return response;
    } catch (err) {
      const duration = Date.now() - start;

      if (err instanceof AppError) {
        // Known error: log at warn for client errors, error for server errors.
        if (err.statusCode >= 500) {
          log.error("request error", {
            status: err.statusCode,
            code: err.code,
            duration,
            err,
          });
        } else {
          log.warn("request rejected", {
            status: err.statusCode,
            code: err.code,
            msg: err.message,
            duration,
          });
        }

        const body: Record<string, unknown> = { error: err.message };
        if (err instanceof ValidationError && err.fields) {
          body.fields = err.fields;
        }
        return NextResponse.json(body, { status: err.statusCode });
      }

      // Unknown error: always log as error with full details.
      log.error("unhandled exception", { status: 500, duration, err });
      return NextResponse.json({ error: "An unexpected error occurred." }, { status: 500 });
    }
  }) as H;
}
