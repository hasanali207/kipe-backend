import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import ApiError from "../../errors/ApiErrors";
import { BRANCH_FILTERABLE_FIELDS, BranchMessages } from "./branch.constant";
import { BranchServices } from "./branch.services";

// ===============================
// CREATE BRANCH
// ===============================

const createBranch = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new ApiError(
      httpStatus.UNAUTHORIZED,
      "Authenticated user not found!",
    );
  }
  const result = await BranchServices.createBranch(req.body, {
    id: req.user.id,
    role: req.user.role,
  });

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: BranchMessages.CREATED,
    data: result,
  });
});

// ===============================
// GET ALL BRANCHES
// ===============================

const getAllBranches = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, [...BRANCH_FILTERABLE_FIELDS]);
  const options = pick(req.query, ["page", "limit", "sortBy", "sortOrder"]);

  const result = await BranchServices.getAllBranches(params, options);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: BranchMessages.RETRIEVED_ALL,
    meta: result.meta,
    data: result.data,
  });
});

// ===============================
// GET BRANCH BY ID
// ===============================

const getBranchById = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await BranchServices.getBranchById(id);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: BranchMessages.RETRIEVED,
    data: result,
  });
});

// ===============================
// UPDATE BRANCH
// ===============================

const updateBranch = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await BranchServices.updateBranch(id, req.body, {
    id: req.user.id,
    role: req.user.role,
  });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: BranchMessages.UPDATED,
    data: result,
  });
});

// ===============================
// DELETE BRANCH
// ===============================

const deleteBranch = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await BranchServices.deleteBranch(id, {
    id: req.user.id,
    role: req.user.role,
  });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: BranchMessages.DELETED,
    data: result,
  });
});

export const BranchControllers = {
  createBranch,
  getAllBranches,
  getBranchById,
  updateBranch,
  deleteBranch,
};
