/**
 * Encapsulates all Redis reads/writes for reservations.
 * Used by the reservation service (Phase 3+); no business logic here, only data access.
 */
export interface ReservationItem {
  productId: string;
  quantity: number;
}

export interface IReservationStore {
  /** Get total reserved quantity for a product (0 if key missing). */
  getReservedByProduct(productId: string): Promise<number>;

  /** Set user's reservation (hash productId -> quantity) and set TTL. Replaces any existing reservation for this user. */
  setUserReservation(
    userId: string,
    items: ReservationItem[],
    ttlSeconds: number,
  ): Promise<void>;

  /** Get user's current reservation: productId -> quantity. Empty object if none or expired. */
  getUserReservation(userId: string): Promise<Record<string, number>>;

  /** Increment reserved quantity for a product (atomic). */
  incrementReserved(productId: string, quantity: number): Promise<void>;

  /** Decrement reserved quantity for a product (atomic). Caller must ensure quantity <= current reserved. */
  decrementReserved(productId: string, quantity: number): Promise<void>;

  /** Remove user's reservation entirely (e.g. on cancel or after checkout). */
  deleteUserReservation(userId: string): Promise<void>;
}
