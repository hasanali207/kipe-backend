import { UserRole } from "@prisma/client";

// =====================================================================
// ROLES — one place to see who may do what.
//
// OWNER          Company owner. Everything, incl. owner accounts and data purge.
// ADMIN          Manager. Everything except managing owner accounts.
// BRANCH_STAFF   Counter + warehouse agent. Books, scans, moves, delivers and
//                takes payments for the shipments of their own branch.
// DELIVERY_STAFF Driver. Only the deliveries assigned to them (+ scan).
// ACCOUNTANT     Finance. Charges, invoices, payments and reports for every
//                branch; may read shipments and customers but not change them.
// CUSTOMER       Portal login. Their own shipments, invoices and payments.
//
// The backend route `auth(...)` is what protects the data.
// The frontend file app/(WithdashBoardLayOut)/roleAccess.ts only hides pages
// and must follow this list.
// =====================================================================

export const ALL_ROLES: UserRole[] = [
  UserRole.OWNER,
  UserRole.ADMIN,
  UserRole.BRANCH_STAFF,
  UserRole.DELIVERY_STAFF,
  UserRole.ACCOUNTANT,
  UserRole.CUSTOMER,
];

/** Every login that works for the company (not customers). */
export const STAFF: UserRole[] = [
  UserRole.OWNER,
  UserRole.ADMIN,
  UserRole.BRANCH_STAFF,
  UserRole.DELIVERY_STAFF,
  UserRole.ACCOUNTANT,
];

/** Owner + admin: settings, users, website, deletes. */
export const MANAGERS: UserRole[] = [UserRole.OWNER, UserRole.ADMIN];

/** People who run day-to-day operations (book, scan, move, deliver). */
export const OPERATIONS: UserRole[] = [
  UserRole.OWNER,
  UserRole.ADMIN,
  UserRole.BRANCH_STAFF,
];

/** People who handle money: charges, invoices, payments. */
export const FINANCE: UserRole[] = [
  UserRole.OWNER,
  UserRole.ADMIN,
  UserRole.BRANCH_STAFF,
  UserRole.ACCOUNTANT,
];

/** Sales side: website quote requests (read + follow up). */
export const SALES: UserRole[] = [
  UserRole.OWNER,
  UserRole.ADMIN,
  UserRole.BRANCH_STAFF,
  UserRole.ACCOUNTANT,
];

/** Roles that work inside one branch and need a branchId. */
export const BRANCH_ROLES: UserRole[] = [
  UserRole.BRANCH_STAFF,
  UserRole.DELIVERY_STAFF,
];

/** Roles that see every branch (no branch filter on shipments). */
export const ALL_BRANCHES: UserRole[] = [
  UserRole.OWNER,
  UserRole.ADMIN,
  UserRole.ACCOUNTANT,
];
