import { Module, Global } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { RateLimitGuard } from '../../common/guards/rate-limit.guard';
import { REDIS_CLIENT, RESERVATION_STORE } from './constants/redis-tokens.const';
import { RedisReservationStore } from './providers/redis-reservation.store';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: REDIS_CLIENT,
      useFactory: (config: ConfigService) => {
        const url = config.get<string>('redis.url');
        if (url) {
          return new Redis(url, { maxRetriesPerRequest: null });
        }
        const host = config.get<string>('redis.host', 'localhost');
        const port = config.get<number>('redis.port', 6379);
        return new Redis({ host, port, maxRetriesPerRequest: null });
      },
      inject: [ConfigService],
    },
    RedisReservationStore,
    {
      provide: RESERVATION_STORE,
      useExisting: RedisReservationStore,
    },
    RateLimitGuard,
  ],
  exports: [REDIS_CLIENT, RESERVATION_STORE, RedisReservationStore, RateLimitGuard],
})
export class ReservationStoreModule {}
