// In-memory failed-login limiter. The web app runs as one long-lived container
// on Coolify, so process memory is enough; a restart simply clears the counts.

export const MAX_FAILURES = 5;
export const WINDOW_MS = 10 * 60 * 1000;

const failures = new Map<string, number[]>();

function recent(ip: string, now: number): number[] {
  const kept = (failures.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (kept.length) failures.set(ip, kept);
  else failures.delete(ip);
  return kept;
}

export function isLockedOut(ip: string, now: number = Date.now()): boolean {
  return recent(ip, now).length >= MAX_FAILURES;
}

export function recordFailure(ip: string, now: number = Date.now()): void {
  failures.set(ip, [...recent(ip, now), now]);
  // Bound memory if someone sprays from many addresses.
  if (failures.size > 10_000) {
    for (const key of Array.from(failures.keys())) recent(key, now);
  }
}

export function clearFailures(ip: string): void {
  failures.delete(ip);
}
