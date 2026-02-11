import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_SCOPE_KEY = 'rateLimitScope';

/**
 * Marks a route as rate-limited with the given scope (e.g. 'reserve', 'checkout').
 * Used by RateLimitGuard (Phase 7.2).
 */
export const RateLimitScope = (scope: string) =>
  SetMetadata(RATE_LIMIT_SCOPE_KEY, scope);
