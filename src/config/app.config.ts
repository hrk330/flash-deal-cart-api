import { registerAs } from '@nestjs/config';

export default registerAs('app', () => ({
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  reservationTtlSeconds: parseInt(
    process.env.RESERVATION_TTL_SECONDS || '600',
    10,
  ),
}));
