import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../constants/redis-tokens.const';
import { RedisKeys } from '../constants/redis-keys.const';
import {
  IReservationStore,
  ReservationItem,
} from '../interfaces/reservation-store.interface';

@Injectable()
export class RedisReservationStore implements IReservationStore, OnModuleDestroy {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async onModuleDestroy() {
    this.redis.disconnect();
  }

  async getReservedByProduct(productId: string): Promise<number> {
    const key = RedisKeys.productReserved(productId);
    const value = await this.redis.get(key);
    return value ? parseInt(value, 10) : 0;
  }

  async setUserReservation(
    userId: string,
    items: ReservationItem[],
    ttlSeconds: number,
  ): Promise<void> {
    const key = RedisKeys.userReservation(userId);
    if (items.length === 0) {
      await this.redis.del(key);
      return;
    }
    const pipeline = this.redis.pipeline();
    pipeline.del(key);
    for (const item of items) {
      pipeline.hset(key, item.productId, String(item.quantity));
    }
    pipeline.expire(key, ttlSeconds);
    await pipeline.exec();
  }

  async getUserReservation(userId: string): Promise<Record<string, number>> {
    const key = RedisKeys.userReservation(userId);
    const hash = await this.redis.hgetall(key);
    if (!hash || Object.keys(hash).length === 0) {
      return {};
    }
    const result: Record<string, number> = {};
    for (const [productId, value] of Object.entries(hash)) {
      result[productId] = parseInt(value, 10);
    }
    return result;
  }

  async incrementReserved(productId: string, quantity: number): Promise<void> {
    const key = RedisKeys.productReserved(productId);
    await this.redis.incrby(key, quantity);
  }

  async decrementReserved(productId: string, quantity: number): Promise<void> {
    const key = RedisKeys.productReserved(productId);
    const newVal = await this.redis.incrby(key, -quantity);
    if (newVal <= 0) {
      await this.redis.del(key);
    }
  }

  async deleteUserReservation(userId: string): Promise<void> {
    const key = RedisKeys.userReservation(userId);
    await this.redis.del(key);
  }
}
