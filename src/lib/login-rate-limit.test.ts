import { describe, expect, it } from 'vitest';
import { MAX_FAILURES, WINDOW_MS, clearFailures, isLockedOut, recordFailure } from './login-rate-limit';

describe('login rate limit', () => {
  it('locks on the fifth failure and not before', () => {
    const ip = 'a';
    for (let i = 0; i < MAX_FAILURES - 1; i++) recordFailure(ip, 1000 + i);
    expect(isLockedOut(ip, 2000)).toBe(false);
    recordFailure(ip, 2000);
    expect(isLockedOut(ip, 2001)).toBe(true);
    expect(isLockedOut('someone-else', 2001)).toBe(false);
  });

  it('unlocks once the window has passed', () => {
    const ip = 'b';
    for (let i = 0; i < MAX_FAILURES; i++) recordFailure(ip, 1000);
    expect(isLockedOut(ip, 1000 + WINDOW_MS - 1)).toBe(true);
    expect(isLockedOut(ip, 1000 + WINDOW_MS)).toBe(false);
  });

  it('clearFailures resets the count', () => {
    const ip = 'c';
    for (let i = 0; i < MAX_FAILURES; i++) recordFailure(ip, 1000);
    clearFailures(ip);
    expect(isLockedOut(ip, 1001)).toBe(false);
  });
});
