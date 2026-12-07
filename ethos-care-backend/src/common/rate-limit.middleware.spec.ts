import { HttpException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import {
  AuthRateLimitMiddleware,
  RateLimitMiddleware,
} from './rate-limit.middleware';

describe('API rate limits', () => {
  const next = jest.fn() as jest.MockedFunction<NextFunction>;
  const setHeader = jest.fn();
  const response = { setHeader } as unknown as Response;
  const req = (method = 'GET', ip = '192.0.2.1') =>
    ({ method, ip, socket: { remoteAddress: ip } }) as Request;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-07T10:00:00Z'));
    jest.clearAllMocks();
  });
  afterEach(() => jest.useRealTimers());

  it('allows normal browsing beyond the former 30-request cap', () => {
    const middleware = new RateLimitMiddleware();
    expect(() => {
      for (let i = 0; i < 100; i++) middleware.use(req(), response, next);
    }).not.toThrow();
    expect(next).toHaveBeenCalledTimes(100);
  });

  it('keeps reading and decisions in separate budgets', () => {
    const middleware = new RateLimitMiddleware();
    for (let i = 0; i < 300; i++) middleware.use(req(), response, next);
    expect(() => middleware.use(req('POST'), response, next)).not.toThrow();
    expect(() => middleware.use(req(), response, next)).toThrow(HttpException);
  });

  it('blocks excessive writes and returns the remaining wait', () => {
    const middleware = new RateLimitMiddleware();
    for (let i = 0; i < 60; i++) middleware.use(req('POST'), response, next);
    jest.advanceTimersByTime(15_000);
    expect(() => middleware.use(req('PATCH'), response, next)).toThrow(
      HttpException,
    );
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '45');
    expect(next).toHaveBeenCalledTimes(60);
  });

  it('resets exactly at the end of the window', () => {
    const middleware = new AuthRateLimitMiddleware();
    for (let i = 0; i < 5; i++) middleware.use(req('POST'), response, next);
    jest.advanceTimersByTime(60_000);
    expect(() => middleware.use(req('POST'), response, next)).not.toThrow();
  });

  it('does not count CORS preflight requests', () => {
    const middleware = new RateLimitMiddleware();
    expect(() => {
      for (let i = 0; i < 301; i++)
        middleware.use(req('OPTIONS'), response, next);
      middleware.use(req(), response, next);
    }).not.toThrow();
  });

  it('keeps different IPs independent and still limits logins to five', () => {
    const middleware = new AuthRateLimitMiddleware();
    for (let i = 0; i < 5; i++) middleware.use(req('POST'), response, next);
    expect(() =>
      middleware.use(req('POST', '192.0.2.2'), response, next),
    ).not.toThrow();
    expect(() => middleware.use(req('POST'), response, next)).toThrow(
      HttpException,
    );
  });

  it.each(['192.0.2.1', '[2001:db8::1]'])(
    'keeps changing ports on %s in the same budget',
    (host) => {
      const middleware = new AuthRateLimitMiddleware();
      for (let i = 0; i < 5; i++)
        middleware.use(req('POST', `${host}:${1000 + i}`), response, next);
      expect(() =>
        middleware.use(req('POST', `${host}:2000`), response, next),
      ).toThrow(HttpException);
    },
  );

  it('does not trust a forwarded header inside the limiter', () => {
    const middleware = new AuthRateLimitMiddleware();
    for (let i = 0; i < 5; i++) middleware.use(req('POST'), response, next);
    const forged = req('POST');
    forged.headers = { 'x-forwarded-for': '192.0.2.2' };
    expect(() => middleware.use(forged, response, next)).toThrow(HttpException);
  });
});
