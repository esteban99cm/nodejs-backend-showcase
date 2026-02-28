/**
 * ─── Custom Error Hierarchy ─────────────────────────────────────────────────
 *
 * DECISION: Custom error classes with semantic HTTP status codes.
 *
 * WHY?
 *   - **Throw anywhere, handle once**: Services/repos throw typed errors;
 *     the global error handler catches them and formats the response.
 *   - **isOperational flag**: Distinguishes expected errors (bad input, not found)
 *     from programming bugs. Non-operational errors trigger alerts.
 *   - **No status codes in business logic**: Services throw `NotFoundError`,
 *     not `res.status(404)`. This keeps the service layer framework-agnostic.
 *
 * STATUS CODE GUIDE (for code reviewers):
 *   400 — Bad input (malformed JSON, wrong types)
 *   401 — Missing or invalid credentials
 *   403 — Valid credentials but insufficient permissions
 *   404 — Resource doesn't exist
 *   409 — Conflict (duplicate email, state mismatch)
 *   422 — Schema valid but business rule violation
 *   429 — Rate limited
 *   500 — Our fault — log everything, alert on-call
 * ─────────────────────────────────────────────────────────────────────────────
 */

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;

  constructor(message: string, statusCode = 500, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;

    // Maintain proper prototype chain (required for instanceof checks)
    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  public readonly errors: Array<{ field: string; message: string }> | undefined;

  constructor(
    message: string,
    errors?: Array<{ field: string; message: string }>,
  ) {
    super(message, 400);
    this.errors = errors;
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(message, 403);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message = 'Too many requests') {
    super(message, 429);
  }
}
