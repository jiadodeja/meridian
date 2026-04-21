/**
 * Typed application error classes.
 *
 * Throw these from anywhere inside a route handler — `withHandler` (lib/api.ts)
 * catches them and converts them to the correct HTTP response automatically.
 *
 * Usage:
 *   import { NotFoundError, ValidationError } from "@/lib/errors";
 *
 *   throw new NotFoundError("Job not found");
 *   throw new ValidationError("Validation failed", parsed.error.flatten().fieldErrors);
 */

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly code: string
  ) {
    super(message);
    this.name = "AppError";
    // Restore prototype chain (needed when transpiling to ES5).
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class BadRequestError extends AppError {
  constructor(message = "Bad request") {
    super(400, message, "BAD_REQUEST");
    this.name = "BadRequestError";
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Unauthorized") {
    super(401, message, "UNAUTHORIZED");
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Forbidden") {
    super(403, message, "FORBIDDEN");
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Not found") {
    super(404, message, "NOT_FOUND");
    this.name = "NotFoundError";
  }
}

/**
 * Validation error (422). Optionally carries per-field error lists (matching
 * the shape returned by Zod's `flatten().fieldErrors`).
 */
export class ValidationError extends AppError {
  constructor(
    message = "Validation failed",
    public readonly fields?: Record<string, string[] | undefined>
  ) {
    super(422, message, "VALIDATION_ERROR");
    this.name = "ValidationError";
  }
}

export class InternalError extends AppError {
  constructor(message = "An unexpected error occurred.") {
    super(500, message, "INTERNAL_ERROR");
    this.name = "InternalError";
  }
}
