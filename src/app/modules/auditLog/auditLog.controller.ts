import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import { AUDIT_LOG_FILTERABLE_FIELDS, AuditLogMessages } from "./auditLog.constant";
import { AuditLogServices } from "./auditLog.services";

const getAllAuditLogs = catchAsync(async (req: Request, res: Response) => {
  const filters = pick(req.query, [...AUDIT_LOG_FILTERABLE_FIELDS]);
  const options = pick(req.query, ["page", "limit", "sortBy", "sortOrder"]);

  const result = await AuditLogServices.getAllAuditLogs(filters, options);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: AuditLogMessages.RETRIEVED_ALL,
    meta: result.meta,
    data: result.data,
  });
});

const getAuditLogById = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await AuditLogServices.getAuditLogById(id);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: AuditLogMessages.RETRIEVED,
    data: result,
  });
});

const getFacets = catchAsync(async (_req: Request, res: Response) => {
  const result = await AuditLogServices.getFacets();

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: AuditLogMessages.FACETS,
    data: result,
  });
});

// CSV download (not the usual JSON response)
const exportAuditLogs = catchAsync(async (req: Request, res: Response) => {
  const filters = pick(req.query, [...AUDIT_LOG_FILTERABLE_FIELDS]);
  const csv = await AuditLogServices.exportAuditLogs(filters);

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="audit-log-${new Date().toISOString().slice(0, 10)}.csv"`,
  );
  // BOM so Excel opens it as UTF-8
  res.status(httpStatus.OK).send(`\uFEFF${csv}`);
});

const purgeExpired = catchAsync(async (req: Request, res: Response) => {
  const result = await AuditLogServices.purgeExpired(req.body, {
    id: req.user.id,
    role: req.user.role,
  });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: result.dryRun ? AuditLogMessages.PURGE_PREVIEW : AuditLogMessages.PURGED,
    data: result,
  });
});

export const AuditLogControllers = {
  getAllAuditLogs,
  getAuditLogById,
  getFacets,
  exportAuditLogs,
  purgeExpired,
};
