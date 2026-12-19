import { describe, expect, it } from 'vitest';
import {
  SESSION_MAX_AGE_S,
  createSessionToken,
  passwordMatches,
  safeNextPath,
  verifySessionToken,
} from './session';

const env = { password: 'correct horse', secret: 's'.repeat(40) };
const NOW = 1_800_000_000_000;

describe('session tokens', () => {
  it('round-trips a fresh token', async () => {
    const token = await createSessionToken(env, NOW);
    expect(token).toMatch(/^\d+\.[0-9a-f]{64}$/);
    expect(await verifySessionToken(token, env, NOW + 1000)).toBe(true);
  });

  it('rejects a token past its expiry', async () => {
    const token = await createSessionToken(env, NOW);
    expect(await verifySessionToken(token, env, NOW + SESSION_MAX_AGE_S * 1000 + 1)).toBe(false);
  });

  it('rejects a token whose expiry was edited', async () => {
    const token = (await createSessionToken(env, NOW))!;
    const [exp, sig] = token.split('.');
    expect(await verifySessionToken(`${Number(exp) + 1}.${sig}`, env, NOW)).toBe(false);
  });

  it('rejects a token issued under a different password', async () => {
    const token = await createSessionToken(env, NOW);
    expect(await verifySessionToken(token, { ...env, password: 'changed' }, NOW)).toBe(false);
  });

  it('fails closed when env is incomplete', async () => {
    const token = await createSessionToken(env, NOW);
    for (const bad of [{}, { password: 'x' }, { secret: 'y' }, { password: '', secret: '' }]) {
      expect(await createSessionToken(bad, NOW)).toBeNull();
      expect(await verifySessionToken(token, bad, NOW)).toBe(false);
    }
  });

  it('rejects garbage', async () => {
    for (const bad of [undefined, null, '', 'abc', '.', '123.', '.abc', 'NaN.abc', '1e99.zz', 'a.b.c']) {
      expect(await verifySessionToken(bad, env, NOW)).toBe(false);
    }
  });
});

describe('passwordMatches', () => {
  it('accepts only the exact password', async () => {
    expect(await passwordMatches('correct horse', env)).toBe(true);
    expect(await passwordMatches('correct hors', env)).toBe(false);
    expect(await passwordMatches('', env)).toBe(false);
  });

  it('is false when env is incomplete, even for an empty candidate', async () => {
    expect(await passwordMatches('', {})).toBe(false);
    expect(await passwordMatches('', { password: '', secret: 'x' })).toBe(false);
    expect(await passwordMatches('x', { password: 'x' })).toBe(false);
  });
});

describe('safeNextPath', () => {
  it('keeps same-site paths', () => {
    expect(safeNextPath('/runs/1?x=1')).toBe('/runs/1?x=1');
  });

  it('rejects control characters and whitespace that URL parsing would strip', () => {
    for (const bad of ['/\t/evil.com', '/\n/evil.com', '/\r/evil.com', '/\t\n/evil.com', '/ /evil.com', '/a\u0000b', '/\u2028/evil.com']) {
      expect(safeNextPath(bad)).toBe('/');
    }
  });

  it('falls back to / for anything that could leave the site', () => {
    for (const bad of ['//evil.com', 'https://evil.com', '/\\evil.com', 'runs', '', null, undefined, '/login', '/login?next=/x']) {
      expect(safeNextPath(bad)).toBe('/');
    }
  });
});
