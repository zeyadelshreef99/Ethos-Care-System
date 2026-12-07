import {
  Injectable,
  NestMiddleware,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response, NextFunction } from 'express';
import { isIP } from 'node:net';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

class FixedWindowLimiter {
  private readonly store = new Map<string, RateLimitEntry>();
  private readonly windowMs = 60_000;
  private nextCleanupAt = 0;

  protected consume(
    req: Request,
    res: Response,
    next: NextFunction,
    bucket: string,
    limit: number,
    message: string,
  ) {
    if (req.method === 'OPTIONS') return next();
    // Express resolves the client IP using the trusted proxy configuration.
    // Never use arbitrary forwarded headers directly as rate-limit keys.
    const address = req.ip || req.socket.remoteAddress || 'unknown';
    // Azure can append an ephemeral source port. It must not create a new budget.
    const withPort = /^(?:\[([^\]]+)\]|(\d{1,3}(?:\.\d{1,3}){3})):\d+$/.exec(
      address,
    );
    const host = withPort?.[1] ?? withPort?.[2];
    const ip = !isIP(address) && host && isIP(host) ? host : address;
    const key = `${bucket}:${ip}`;
    const now = Date.now();

    if (now >= this.nextCleanupAt) {
      for (const [storedKey, entry] of this.store) {
        if (now >= entry.resetAt) this.store.delete(storedKey);
      }
      this.nextCleanupAt = now + this.windowMs;
    }

    let entry = this.store.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + this.windowMs };
      this.store.set(key, entry);
    }

    if (entry.count >= limit) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((entry.resetAt - now) / 1000),
      );
      res.setHeader('Retry-After', String(retryAfterSeconds));
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message,
          retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    entry.count++;
    next();
  }
}

@Injectable()
export class RateLimitMiddleware
  extends FixedWindowLimiter
  implements NestMiddleware
{
  use(req: Request, res: Response, next: NextFunction) {
    const read = req.method === 'GET' || req.method === 'HEAD';
    // Browsing must not exhaust the budget needed to save or decide a case.
    this.consume(
      req,
      res,
      next,
      read ? 'read' : 'write',
      read ? 300 : 60,
      'تم تجاوز الحد المسموح من الطلبات. الرجاء المحاولة لاحقاً.',
    );
  }
}

/** Five login attempts per minute per client IP, independent of browsing. */
@Injectable()
export class AuthRateLimitMiddleware
  extends FixedWindowLimiter
  implements NestMiddleware
{
  use(req: Request, res: Response, next: NextFunction) {
    this.consume(
      req,
      res,
      next,
      'login',
      5,
      'تم تجاوز الحد المسموح من محاولات الدخول. الرجاء المحاولة بعد دقيقة.',
    );
  }
}
