import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { MANAGERS, OPERATIONS, SALES } from "../rbac/roles";
import { QuoteRequestControllers } from "./quoteRequest.controller";
import { quoteRateLimit } from "./quoteRequest.rateLimit";
import {
  convertQuoteRequestSchema,
  createQuoteRequestSchema,
  listQuoteRequestsSchema,
  quoteRequestIdSchema,
  updateQuoteRequestSchema,
} from "./quoteRequest.validation";

const router = express.Router();

// Public: "Obtenez une cotation" form on the website
router.post(
  "/",
  quoteRateLimit,
  validateRequest(createQuoteRequestSchema),
  QuoteRequestControllers.create,
);

// Staff: numbers for the dashboard (declared before "/:id")
router.get("/stats", auth(...SALES), QuoteRequestControllers.getStats);

// Staff: list with search, filters and pagination
router.get(
  "/",
  auth(...SALES),
  validateRequest(listQuoteRequestsSchema),
  QuoteRequestControllers.getAll,
);

router.get(
  "/:id",
  auth(...SALES),
  validateRequest(quoteRequestIdSchema),
  QuoteRequestControllers.getById,
);

// Staff: status, price, notes, assignee
router.patch(
  "/:id",
  auth(...SALES),
  validateRequest(updateQuoteRequestSchema),
  QuoteRequestControllers.update,
);

// Operations: create the customer (or link an existing one)
router.post(
  "/:id/convert",
  auth(...OPERATIONS),
  validateRequest(convertQuoteRequestSchema),
  QuoteRequestControllers.convertToCustomer,
);

// Owner / admin: delete spam or test entries
router.delete(
  "/:id",
  auth(...MANAGERS),
  validateRequest(quoteRequestIdSchema),
  QuoteRequestControllers.remove,
);

export const QuoteRequestRoutes = router;
