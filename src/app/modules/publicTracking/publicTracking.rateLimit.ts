import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import ApiError from "../../errors/ApiErrors";
import { PublicTrackingMessages } from "./publicTracking.constant";

// ---------------------------------------------------------------------------
// Abuse protection for the public tracking lookup (no login, so it must be limited):
//  - at most TRACKING_RATE_LIMIT requests per TRACKING_RATE_WINDOW_SECONDS per IP
//  - at most TRACKING_MAX_NOT_FOUND searches without a result per 10 minutes per IP
//    (stops people trying numbers one after another)
// Counters live in memory, which is right for ONE server process. With several
// instances (or a restart-proof limit) use a shared store such as Redis, or
// express-rate-limit with a Redis store, in front of this route.
// Behind a proxy / Docker reverse proxy set  app.set("trust proxy", 1)  so req.ip
// is the visitor and not the proxy.
// ---------------------------------------------------------------------------

type Entry = { count: number; resetAt: number };

const hits = new Map<string, Entry>();
const misses = new Map<string, Entry>();

const WINDOW_MS = Number(process.env.TRACKING_RATE_WINDOW_SECONDS || 60) * 1000;
const MAX_HITS = Number(process.env.TRACKING_RATE_LIMIT || 30);
const MAX_MISSES = Number(process.env.TRACKING_MAX_NOT_FOUND || 10);
const MISS_WINDOW_MS = 10 * 60 * 1000;

// forget finished windows so the maps do not grow forever
setInterval(() => {
  const now = Date.now();

  for (const store of [hits, misses]) {
    for (const [key, entry] of store) {
      if (entry.resetAt <= now) store.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

const ipOf = (req: Request) => req.ip || req.socket.remoteAddress || "unknown";

const bump = (store: Map<string, Entry>, key: string, windowMs: number) => {
  const now = Date.now();
  const current = store.get(key);

  if (!current || current.resetAt <= now) {
    const fresh = { count: 1, resetAt: now + windowMs };
    store.set(key, fresh);
    return fresh;
  }

  current.count += 1;
  return current;
};

const reject = (res: Response, next: NextFunction, resetAt: number, message: string) => {
  const retryAfter = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));

  res.setHeader("Retry-After", String(retryAfter));

  return next(new ApiError(httpStatus.TOO_MANY_REQUESTS, message));
};

export const trackingRateLimit = (req: Request, res: Response, next: NextFunction) => {
  const ip = ipOf(req);

  const missed = misses.get(ip);

  if (missed && missed.resetAt > Date.now() && missed.count >= MAX_MISSES) {
    return reject(res, next, missed.resetAt, PublicTrackingMessages.TOO_MANY_MISSES);
  }

  const entry = bump(hits, ip, WINDOW_MS);

  res.setHeader("X-RateLimit-Limit", String(MAX_HITS));
  res.setHeader("X-RateLimit-Remaining", String(Math.max(0, MAX_HITS - entry.count)));

  if (entry.count > MAX_HITS) {
    return reject(res, next, entry.resetAt, PublicTrackingMessages.TOO_MANY_REQUESTS);
  }

  return next();
};

// called when a search finds nothing
export const recordTrackingMiss = (req: Request) => {
  bump(misses, ipOf(req), MISS_WINDOW_MS);
};
