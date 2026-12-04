import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import {
  QUOTE_FILTERABLE_FIELDS,
  QuoteRequestMessages,
} from "./quoteRequest.constant";
import { QuoteRequestServices } from "./quoteRequest.services";

const actorOf = (req: Request) => ({ id: req.user.id, role: req.user.role });

// behind a proxy (Render, Nginx ...) set app.set("trust proxy", 1) so req.ip is the real client
const clientIp = (req: Request) =>
  req.ip || req.socket?.remoteAddress || undefined;

// ===============================
// PUBLIC: website form
// ===============================

const create = catchAsync(async (req: Request, res: Response) => {
  const result = await QuoteRequestServices.create(req.body, {
    ip: clientIp(req),
    userAgent: req.get("user-agent") || undefined,
  });

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: result.message,
    data: { quoteNumber: result.quoteNumber },
  });
});

// ===============================
// STAFF
// ===============================

const getAll = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, [...QUOTE_FILTERABLE_FIELDS]);
  const options = pick(req.query, ["page", "limit", "sortBy", "sortOrder"]);

  const result = await QuoteRequestServices.getAll(
    params,
    options,
    actorOf(req),
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: QuoteRequestMessages.RETRIEVED_ALL,
    meta: result.meta,
    data: result.data,
  });
});

const getStats = catchAsync(async (_req: Request, res: Response) => {
  const result = await QuoteRequestServices.getStats();

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: QuoteRequestMessages.STATS,
    data: result,
  });
});

const getById = catchAsync(async (req: Request, res: Response) => {
  const result = await QuoteRequestServices.getById(getParam(req.params.id));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: QuoteRequestMessages.RETRIEVED,
    data: result,
  });
});

const update = catchAsync(async (req: Request, res: Response) => {
  const result = await QuoteRequestServices.update(
    getParam(req.params.id),
    req.body,
    actorOf(req),
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: QuoteRequestMessages.UPDATED,
    data: result,
  });
});

const convertToCustomer = catchAsync(async (req: Request, res: Response) => {
  const result = await QuoteRequestServices.convertToCustomer(
    getParam(req.params.id),
    req.body,
    actorOf(req),
  );

  sendResponse(res, {
    statusCode: result.created ? httpStatus.CREATED : httpStatus.OK,
    success: true,
    message: result.created
      ? QuoteRequestMessages.CONVERTED
      : QuoteRequestMessages.LINKED,
    data: result,
  });
});

const remove = catchAsync(async (req: Request, res: Response) => {
  const result = await QuoteRequestServices.remove(
    getParam(req.params.id),
    actorOf(req),
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: QuoteRequestMessages.DELETED,
    data: result,
  });
});

export const QuoteRequestControllers = {
  create,
  getAll,
  getStats,
  getById,
  update,
  convertToCustomer,
  remove,
};
