import {
  Injectable,
  ConflictException,
  NotFoundException,
  Inject,
} from '@nestjs/common';
import { ErrorMessages } from '../../common/constants/error-messages.const';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import Redis from 'ioredis';
import { Product } from '../product/entities/product.entity';
import { RESERVATION_STORE, REDIS_CLIENT } from './constants/redis-tokens.const';
import { RedisKeys } from './constants/redis-keys.const';
import type { IReservationStore } from './interfaces/reservation-store.interface';
import type { ReservationItem } from './interfaces/reservation-store.interface';
import { ReserveCartDto } from './dto/reserve-cart.dto';
import { ReservedCartResponseDto, ReservedItemResponseDto } from './dto/reserved-cart-response.dto';
import { CancelReservationResponseDto } from './dto/cancel-reservation-response.dto';

const LOCK_TTL_SECONDS = 10;
const LOCK_RETRY_MS = 50;
const LOCK_RETRIES = 20;

/**
 * Phase 6.1 — Reserve: Per-product Redis lock serializes "read reserved + check + write reserved + user reservation"
 * so parallel requests cannot oversell. Rollback on any failure.
 * Phase 7.1 — Multi-SKU with rollback: If any item fails (insufficient stock or not found), all items already
 * reserved in this request are released (decrement reserved); outcome is all-or-nothing.
 */
@Injectable()
export class ReservationService {
  constructor(
    @Inject(RESERVATION_STORE)
    private readonly store: IReservationStore,
    @Inject(REDIS_CLIENT)
    private readonly redis: Redis,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    private readonly config: ConfigService,
  ) {}

  async reserve(dto: ReserveCartDto): Promise<ReservedCartResponseDto> {
    const appConfig = this.config.get<{ reservationTtlSeconds?: number }>('app');
    const ttlSeconds = appConfig?.reservationTtlSeconds ?? 600;

    // 1. Clear any existing reservation for this user (release reserved counts)
    await this.releaseUserReservation(dto.userId);

    // 2. Load all products and validate
    const productIds = [...new Set(dto.items.map((i) => i.productId))];
    const products = await this.productRepository.find({
      where: { id: In(productIds) },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    for (const item of dto.items) {
      const product = productMap.get(item.productId);
      if (!product) {
        throw new NotFoundException(ErrorMessages.PRODUCT_NOT_FOUND);
      }
      if (item.quantity < 1) {
        throw new ConflictException('Quantity must be at least 1');
      }
    }

    // 3. Sort by productId to avoid deadlock when acquiring locks
    const sortedItems = [...dto.items].sort((a, b) =>
      a.productId.localeCompare(b.productId),
    );

    const reservedInThisRequest: ReservationItem[] = [];

    try {
      for (const item of sortedItems) {
        const product = productMap.get(item.productId)!;
        await this.acquireLock(item.productId);

        try {
          const reserved = await this.store.getReservedByProduct(item.productId);
          const available = product.totalStock - reserved;
          if (available < item.quantity) {
            throw new ConflictException(
              `${ErrorMessages.INSUFFICIENT_STOCK} for product ${item.productId}. Available: ${available}, requested: ${item.quantity}`,
            );
          }
          await this.store.incrementReserved(item.productId, item.quantity);
          reservedInThisRequest.push({
            productId: item.productId,
            quantity: item.quantity,
          });
        } finally {
          await this.releaseLock(item.productId);
        }
      }

      // 4. Persist user reservation with TTL (replaces any previous for this user)
      await this.store.setUserReservation(dto.userId, reservedInThisRequest, ttlSeconds);

      const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
      return {
        items: reservedInThisRequest.map(
          (i): ReservedItemResponseDto => ({ productId: i.productId, quantity: i.quantity }),
        ),
        expiresAt,
      };
    } catch (err) {
      // Rollback: decrement reserved for everything we incremented
      for (const item of reservedInThisRequest) {
        await this.store.decrementReserved(item.productId, item.quantity);
      }
      throw err;
    }
  }

  /** Cancel user's reservation (release reserved stock). Idempotent if already expired. */
  async cancel(userId: string): Promise<CancelReservationResponseDto> {
    await this.releaseUserReservation(userId);
    return { cancelled: true, message: 'Reservation cancelled. Stock has been released.' };
  }

  /** Release user's current reservation (decrement reserved counts, delete user key). */
  private async releaseUserReservation(userId: string): Promise<void> {
    const current = await this.store.getUserReservation(userId);
    if (Object.keys(current).length === 0) return;

    for (const [productId, quantity] of Object.entries(current)) {
      await this.store.decrementReserved(productId, quantity);
    }
    await this.store.deleteUserReservation(userId);
  }

  private async acquireLock(productId: string): Promise<void> {
    const key = RedisKeys.productLock(productId);
    for (let i = 0; i < LOCK_RETRIES; i++) {
      const ok = await this.redis.set(key, '1', 'EX', LOCK_TTL_SECONDS, 'NX');
      if (ok === 'OK') return;
      await this.sleep(LOCK_RETRY_MS);
    }
    throw new ConflictException(
      `Could not acquire lock for product ${productId}. Please retry.`,
    );
  }

  private async releaseLock(productId: string): Promise<void> {
    await this.redis.del(RedisKeys.productLock(productId));
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
