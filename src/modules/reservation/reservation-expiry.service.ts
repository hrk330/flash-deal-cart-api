import { Injectable, Inject, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './constants/redis-tokens.const';
import { RedisKeys } from './constants/redis-keys.const';

const PREFIX = 'flash_deal:';
const USER_KEY_PATTERN = `${PREFIX}reservation:user:*`;
const RESERVED_KEY_PATTERN = `${PREFIX}reserved:product:*`;
const RECONCILE_INTERVAL_MS = 120_000; // 2 minutes (Phase 5.2: "every 1–2 minutes")

/**
 * Phase 6.1 — Cancel/Expiry: Reconciles reserved from current user hashes only; no double-decrement.
 * When a key expires (TTL), it disappears; we recompute reserved from remaining keys.
 */
@Injectable()
export class ReservationExpiryService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReservationExpiryService.name);
  private intervalId: ReturnType<typeof setInterval> | null = null;

  constructor(
    @Inject(REDIS_CLIENT)
    private readonly redis: Redis,
  ) {}

  onModuleInit(): void {
    this.intervalId = setInterval(
      () => this.reconcileReservedCounts().catch((err) => this.logger.warn('Reservation expiry job failed', err)),
      RECONCILE_INTERVAL_MS,
    );
    this.logger.log(`Reservation expiry job scheduled every ${RECONCILE_INTERVAL_MS / 1000}s`);
  }

  onModuleDestroy(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  async reconcileReservedCounts(): Promise<void> {
    const aggregated = new Map<string, number>();
    let cursor = '0';
    do {
      const [next, keys] = await this.redis.scan(
        cursor,
        'MATCH',
        USER_KEY_PATTERN,
        'COUNT',
        100,
      );
      cursor = next;
      for (const key of keys) {
        const hash = await this.redis.hgetall(key);
        for (const [productId, value] of Object.entries(hash)) {
          const qty = parseInt(value, 10) || 0;
          aggregated.set(productId, (aggregated.get(productId) ?? 0) + qty);
        }
      }
    } while (cursor !== '0');

    const productIdsFromReserved: string[] = [];
    cursor = '0';
    do {
      const [next, keys] = await this.redis.scan(
        cursor,
        'MATCH',
        RESERVED_KEY_PATTERN,
        'COUNT',
        100,
      );
      cursor = next;
      for (const key of keys) {
        const productId = key.replace(`${PREFIX}reserved:product:`, '');
        if (productId) productIdsFromReserved.push(productId);
      }
    } while (cursor !== '0');

    const allProductIds = new Set<string>([...aggregated.keys(), ...productIdsFromReserved]);
    for (const productId of allProductIds) {
      const value = aggregated.get(productId) ?? 0;
      const key = RedisKeys.productReserved(productId);
      if (value === 0) {
        await this.redis.del(key);
      } else {
        await this.redis.set(key, String(value));
      }
    }
  }
}
