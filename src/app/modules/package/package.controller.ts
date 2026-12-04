import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import { PACKAGE_FILTERABLE_FIELDS, PackageMessages } from "./package.constant";
import { PackageServices } from "./package.services";

const actorOf = (req: Request) => ({ id: req.user.id, role: req.user.role });

// ===============================
// CREATE PACKAGE(S)
// ===============================

const createPackages = catchAsync(async (req: Request, res: Response) => {
  const result = await PackageServices.createPackages(req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: PackageMessages.CREATED,
    data: result,
  });
});

// ===============================
// GET ALL PACKAGES
// ===============================

const getAllPackages = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, [...PACKAGE_FILTERABLE_FIELDS]);
  const options = pick(req.query, ["page", "limit", "sortBy", "sortOrder"]);

  const result = await PackageServices.getAllPackages(
    params,
    options,
    actorOf(req),
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: PackageMessages.RETRIEVED_ALL,
    meta: result.meta,
    data: result.data,
  });
});

// ===============================
// GET PACKAGE BY ID
// ===============================

const getPackageById = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await PackageServices.getPackageById(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: PackageMessages.RETRIEVED,
    data: result,
  });
});

// ===============================
// LOOKUP PACKAGE BY BARCODE
// ===============================

const lookupPackage = catchAsync(async (req: Request, res: Response) => {
  const code = getParam(req.params.code);
  const result = await PackageServices.lookupPackage(code, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: PackageMessages.LOOKUP,
    data: result,
  });
});

// ===============================
// UPDATE PACKAGE
// ===============================

const updatePackage = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await PackageServices.updatePackage(
    id,
    req.body,
    actorOf(req),
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: PackageMessages.UPDATED,
    data: result,
  });
});

// ===============================
// MOVE PACKAGE (warehouse location)
// ===============================

const movePackage = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await PackageServices.movePackage(id, req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: PackageMessages.MOVED,
    data: result,
  });
});

// ===============================
// RECORD PACKAGE EXCEPTION
// ===============================

const recordPackageException = catchAsync(
  async (req: Request, res: Response) => {
    const id = getParam(req.params.id);
    const result = await PackageServices.recordPackageException(
      id,
      req.body,
      actorOf(req),
    );

    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: PackageMessages.EXCEPTION_RECORDED,
      data: result,
    });
  },
);

// ===============================
// DELETE PACKAGE
// ===============================

const deletePackage = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await PackageServices.deletePackage(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: PackageMessages.DELETED,
    data: result,
  });
});

export const PackageControllers = {
  createPackages,
  getAllPackages,
  getPackageById,
  lookupPackage,
  updatePackage,
  movePackage,
  recordPackageException,
  deletePackage,
};
