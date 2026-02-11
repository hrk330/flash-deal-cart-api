import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../../modules/reservation/constants/redis-tokens.const';
import { RATE_LIMIT_SCOPE_KEY } from '../decorators/rate-limit-scope.decorator';

const RATE_LIMIT_PREFIX = 'flash_deal:ratelimit:';

const DEFAULT_MAX_REQUESTS = 10;
const DEFAULT_WINDOW_SEC = 60;

/**
 * Phase 7.2 — Rate limit: Redis INCR + TTL per scope and identifier (userId or IP).
 * Returns 429 Too Many Requests when exceeded.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    @Inject(REDIS_CLIENT)
    private readonly redis: Redis,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const scope = this.reflector.get<string | undefined>(
      RATE_LIMIT_SCOPE_KEY,
      context.getHandler(),
    );
    if (!scope) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const identifier =
      (request.body as Record<string, unknown>)?.userId != null
        ? String((request.body as Record<string, unknown>).userId)
        : (request.ip ?? request.socket?.remoteAddress ?? 'unknown');

    const key = `${RATE_LIMIT_PREFIX}${scope}:${identifier}`;
    const count = await this.redis.incr(key);
    if (count === 1) {
      await this.redis.expire(key, DEFAULT_WINDOW_SEC);
    }
    if (count > DEFAULT_MAX_REQUESTS) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Too many requests. Please try again later.',
          error: 'Too Many Requests',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}
