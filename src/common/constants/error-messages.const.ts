/**
 * Consistent error messages for API responses (Phase 6.2).
 * Keeps statusCode/message/error shape and avoids exposing internal details.
 */
export const ErrorMessages = {
  PRODUCT_NOT_FOUND: "Product not found",
  INSUFFICIENT_STOCK: "Insufficient stock",
  NO_ACTIVE_RESERVATION:
    "No active reservation or cart expired. Please reserve again.",
  INTERNAL_ERROR: "Internal server error",
} as const;
