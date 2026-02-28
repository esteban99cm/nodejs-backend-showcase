/**
 * ─── API Response Helpers ───────────────────────────────────────────────────
 *
 * DECISION: Standardized response envelope across ALL endpoints.
 *
 * WHY?
 *   - Frontend can rely on a consistent shape: `{ status, data?, message?, errors? }`
 *   - Pagination metadata is always in the same place
 *   - Error responses always have the same structure
 *   - Makes API documentation predictable
 *
 * BACKWARD COMPATIBILITY:
 *   When adding fields to the envelope, never remove existing ones.
 *   Adding new optional fields is always safe (additive change).
 * ─────────────────────────────────────────────────────────────────────────────
 */

import type { Response } from 'express';

export class ApiResponse {
  static success<T>(
    res: Response,
    data: T,
    message?: string,
    statusCode = 200,
  ): void {
    res.status(statusCode).json({
      status: 'success' as const,
      ...(message ? { message } : {}),
      data,
    });
  }

  static created<T>(
    res: Response,
    data: T,
    message = 'Resource created successfully',
  ): void {
    ApiResponse.success(res, data, message, 201);
  }

  static noContent(res: Response): void {
    res.status(204).send();
  }

  static paginated<T>(
    res: Response,
    data: T[],
    page: number,
    limit: number,
    total: number,
  ): void {
    res.status(200).json({
      status: 'success' as const,
      data,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
        hasNext: page * limit < total,
        hasPrev: page > 1,
      },
    });
  }
}
