import { NextFunction, Request, Response } from "express";
import { ZodType } from "zod";

/**
 * Validates { body, query, params, cookies } against a zod schema.
 * On success the parsed (cleaned / defaulted) body replaces req.body.
 * On failure the ZodError goes to the global error handler.
 */
const validateRequest =
  (schema: ZodType) =>
  async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const parsed: any = await schema.parseAsync({
        body: req.body,
        query: req.query,
        params: req.params,
        cookies: req.cookies,
      });

      if (parsed?.body !== undefined) {
        req.body = parsed.body;
      }

      next();
    } catch (error) {
      next(error);
    }
  };

export default validateRequest;
