/**
 * Redis key design for Flash Deal reservation (Phase 1.2).
 *
 * 1. User reservation (per user, temporary lock with TTL):
 *    Key:   reservation:user:{userId}
 *    Type:  Hash (field = productId, value = quantity)
 *    TTL:   600 seconds (10 minutes); refresh on cart activity for sliding window.
 *    Used to know what and how much each user has reserved.
 *
 * 2. Reserved quantity per product (aggregate across all users):
 *    Key:   reserved:product:{productId}
 *    Type:  String (integer value)
 *    TTL:   None; updated when reservations are added, removed, or expired.
 *    Used for availableStock = totalStock - reservedStock.
 *
 * Alternative (per user+product with TTL): reservation:user:{userId}:product:{productId} = quantity, TTL 600.
 * This implementation uses the hash-per-user approach above.
 */

const PREFIX = 'flash_deal:';

export const RedisKeys = {
  /** User reservation: hash of productId -> quantity. TTL 600s. */
  userReservation: (userId: string) => `${PREFIX}reservation:user:${userId}`,

  /** Total reserved quantity for a product (integer string). No TTL. */
  productReserved: (productId: string) => `${PREFIX}reserved:product:${productId}`,

  /** Lock key for per-product atomic reserve (SET NX EX). */
  productLock: (productId: string) => `${PREFIX}reservation:lock:product:${productId}`,
} as const;
