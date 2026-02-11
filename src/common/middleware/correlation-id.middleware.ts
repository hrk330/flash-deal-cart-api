import { Request, Response, NextFunction } from "express";
import { randomUUID } from "crypto";

declare global {
  namespace Express {
    interface Request {
      correlationId?: string;
    }
  }
}

/**
 * Attaches a correlation ID to each request for error logging (Phase 6.2).
 */
export function correlationIdMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  req.correlationId =
    (req.headers["x-correlation-id"] as string) || randomUUID();
  next();
}
