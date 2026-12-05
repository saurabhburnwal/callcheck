import { describe, expect, it } from 'vitest';
import { clientIp, createRateLimiter } from '@/lib/rate-limit';

describe('createRateLimiter', () => {
  it('blocks after the limit and resets after the window', () => {
    let time = 0;
    const check = createRateLimiter({ limit: 2, windowMs: 1000, now: () => time });
    expect(check('a').allowed).toBe(true);
    expect(check('a').allowed).toBe(true);
    const blocked = check('a');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(1);
    expect(check('b').allowed).toBe(true);
    time = 1000;
    expect(check('a').allowed).toBe(true);
  });
});

describe('clientIp', () => {
  it('uses the first x-forwarded-for address', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }))).toBe('1.2.3.4');
    expect(clientIp(new Headers())).toBe('unknown');
  });
});
