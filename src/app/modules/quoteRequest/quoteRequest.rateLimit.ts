import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import ApiError from "../../errors/ApiErrors";

// ---------------------------------------------------------------------------
// The public quote form has no login, so it is limited per IP:
// at most QUOTE_RATE_LIMIT submissions per QUOTE_RATE_WINDOW_MINUTES (default 5 / 15 min).
// Counters live in memory (right for one server process). With several instances,
// use express-rate-limit with a Redis store in front of this route instead.
// Behind a proxy set  app.set("trust proxy", 1)  so req.ip is the visitor.
// ---------------------------------------------------------------------------

type Entry = { count: number; resetAt: number };

const hits = new Map<string, Entry>();

const WINDOW_MS =
  Number(process.env.QUOTE_RATE_WINDOW_MINUTES || 15) * 60 * 1000;
const MAX_HITS = Number(process.env.QUOTE_RATE_LIMIT || 5);

setInterval(
  () => {
    const now = Date.now();
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  },
  5 * 60 * 1000,
).unref();

export const quoteRateLimit = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const current = hits.get(ip);

  if (!current || current.resetAt <= now) {
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return next();
  }

  current.count += 1;

  if (current.count > MAX_HITS) {
    const retryAfter = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    res.setHeader("Retry-After", String(retryAfter));

    return next(
      new ApiError(
        httpStatus.TOO_MANY_REQUESTS,
        "Too many requests. Please wait a few minutes and try again.",
      ),
    );
  }

  return next();
};
