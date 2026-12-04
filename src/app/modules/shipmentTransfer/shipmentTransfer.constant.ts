import { ShipmentStatus } from "@prisma/client";
import { TERMINAL_STATUSES } from "../shipment/shipment.constant";

// Query params accepted by GET /transfers (besides pagination options)
export const TRANSFER_FILTERABLE_FIELDS = [
  "searchTerm",
  "shipmentId",
  "fromBranchId",
  "toBranchId",
  "status",
  "direction",
  "from",
  "to",
] as const;

export const TRANSFER_SORTABLE_FIELDS = [
  "dispatchedAt",
  "receivedAt",
  "createdAt",
  "status",
];

// Only these can still be corrected while the transfer is on the way
export const TRANSFER_UPDATABLE_FIELDS = ["reference", "notes"] as const;

// Optional text columns: empty string is stored as null
export const TRANSFER_NULLABLE_FIELDS: readonly string[] = ["reference", "notes"];

// A shipment in one of these statuses cannot be sent to another branch
export const TRANSFER_BLOCKED_STATUSES: ShipmentStatus[] = [
  ...TERMINAL_STATUSES,
  ShipmentStatus.ON_HOLD,
  ShipmentStatus.OUT_FOR_DELIVERY,
  ShipmentStatus.FAILED_DELIVERY,
];

export const TransferMessages = {
  CREATED: "Shipment dispatched successfully",
  RETRIEVED_ALL: "Transfers retrieved successfully",
  RETRIEVED: "Transfer retrieved successfully",
  UPDATED: "Transfer updated successfully",
  RECEIVED: "Shipment received successfully",
  CANCELLED: "Transfer cancelled successfully",
  DELETED: "Transfer deleted successfully",
  NOT_FOUND: "Transfer not found",
  SHIPMENT_NOT_FOUND: "Shipment not found",
  BRANCH_NOT_FOUND: "Branch not found",
  BRANCH_INACTIVE: "This branch is inactive",
  NOT_BOOKED: "Only a booked or confirmed shipment can be transferred",
  STATUS_BLOCKED:
    "A shipment that is finished, on hold, failed or out for delivery cannot be transferred",
  ALREADY_OPEN: "This shipment already has a transfer on its way. Receive or cancel it first",
  NO_CURRENT_BRANCH:
    "The shipment is not at a branch yet. Choose the branch it is leaving from",
  WRONG_FROM_BRANCH: "The shipment is currently at a different branch",
  SAME_BRANCH: "The destination must be a different branch",
  NOT_YOUR_BRANCH_DISPATCH: "You can only dispatch shipments from your own branch",
  NOT_YOUR_BRANCH_RECEIVE: "Only the receiving branch can receive this transfer",
  NOT_YOUR_BRANCH_CANCEL: "Only the sending branch can cancel this transfer",
  ONLY_ON_THE_WAY: "Only a transfer that is on the way can be changed",
  ONLY_CANCELLED_DELETE: "Only a cancelled transfer can be deleted",
  FUTURE_TIME: "Time cannot be in the future",
} as const;
