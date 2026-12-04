export const PublicTrackingMessages = {
  RETRIEVED: "Shipment found",
  CONFIG: "Tracking page settings retrieved successfully",
  NOT_FOUND: "No shipment was found with this number. Check it and try again",
  INVALID_NUMBER: "Enter a valid tracking number (letters, numbers and dashes)",
  TOO_MANY_REQUESTS: "Too many requests. Please wait a moment and try again",
  TOO_MANY_MISSES: "Too many searches without a result. Please wait a few minutes and try again",
} as const;
