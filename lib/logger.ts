/**
 * Structured server-side logger.
 *
 * Emits JSON lines to stdout/stderr so log aggregators (Vercel, Datadog, etc.)
 * can parse them. In development the output is the same format — pipe through
 * `jq` or any JSON pretty-printer if you want human-readable output.
 *
 * Usage:
 *   import { logger } from "@/lib/logger";
 *
 *   logger.info("job created", { jobId, userId });
 *   logger.error("db write failed", { err, userId });
 *
 *   // Bind context once, use throughout a handler:
 *   const log = logger.child({ route: "POST /api/jobs", userId });
 *   log.info("request started");
 *   log.error("unexpected failure", { err });
 */

type LogLevel = "debug" | "info" | "warn" | "error";

type LogContext = Record<string, unknown>;

// Allow LOG_LEVEL env override; default to "debug" in dev, "info" in prod.
const MIN_LEVEL =
  (process.env.LOG_LEVEL as LogLevel | undefined) ??
  (process.env.NODE_ENV === "production" ? "info" : "debug");

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

function serializeError(err: unknown): Record<string, unknown> {
  if (err instanceof Error) {
    return {
      name: err.name,
      message: err.message,
      // Omit stack in production to avoid leaking internals.
      ...(process.env.NODE_ENV !== "production" ? { stack: err.stack } : {}),
    };
  }
  return { raw: String(err) };
}

function emit(level: LogLevel, msg: string, ctx: LogContext): void {
  if (LEVEL_RANK[level] < LEVEL_RANK[MIN_LEVEL]) return;

  const entry: Record<string, unknown> = {
    level,
    msg,
    ts: new Date().toISOString(),
    ...ctx,
  };

  const line = JSON.stringify(entry);
  if (level === "error" || level === "warn") {
    console.error(line);
  } else {
    console.log(line);
  }
}

class Logger {
  private readonly boundCtx: LogContext;

  constructor(ctx: LogContext = {}) {
    this.boundCtx = ctx;
  }

  /** Return a new Logger with additional context merged in. */
  child(ctx: LogContext): Logger {
    return new Logger({ ...this.boundCtx, ...ctx });
  }

  debug(msg: string, ctx?: LogContext): void {
    emit("debug", msg, { ...this.boundCtx, ...ctx });
  }

  info(msg: string, ctx?: LogContext): void {
    emit("info", msg, { ...this.boundCtx, ...ctx });
  }

  warn(msg: string, ctx?: LogContext): void {
    emit("warn", msg, { ...this.boundCtx, ...ctx });
  }

  /**
   * Log an error. Pass `err` as a context key and it will be serialized
   * automatically — e.g. `log.error("failed", { err, userId })`.
   */
  error(msg: string, ctx?: LogContext & { err?: unknown }): void {
    const { err, ...rest } = ctx ?? {};
    emit("error", msg, {
      ...this.boundCtx,
      ...rest,
      ...(err !== undefined ? { err: serializeError(err) } : {}),
    });
  }
}

export const logger = new Logger();
export type { Logger };
