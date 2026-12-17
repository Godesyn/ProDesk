import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { makeTestDb } from '../../test/db.js';
import type { DB } from '../../db/index.js';
import { checkEmailCode, issueEmailCode, liveEmailCode } from './email-code.js';

let db: DB;
let close: () => Promise<void>;
let userId: string;

beforeAll(async () => {
  ({ db, close } = await makeTestDb());
}, 120_000);
afterAll(() => close());
beforeEach(() => {
  userId = randomUUID();
});

const t0 = new Date('2026-12-17T09:00:00Z');
const after = (ms: number) => new Date(t0.getTime() + ms);
const SEC = 1000;
const MIN = 60 * SEC;

async function issue(now = t0, opts = {}) {
  const r = await issueEmailCode(db, userId, { now, ...opts });
  if (r.status !== 'issued') throw new Error(`expected a code, got ${r.status}`);
  return r.code;
}
/** A valid-looking code that is not `code`. */
const not = (code: string) => (code === '000000' ? '000001' : '000000');

describe('sign-up email code', () => {
  it('is 6 digits, works once, and then is gone', async () => {
    const code = await issue();
    expect(code).toMatch(/^\d{6}$/);
    expect(await checkEmailCode(db, userId, code, after(MIN))).toEqual({ status: 'ok' });
    expect(await checkEmailCode(db, userId, code, after(MIN))).toEqual({ status: 'expired' });
  });

  it('counts down the tries and cancels the code on the 5th wrong one', async () => {
    const code = await issue();
    for (const triesLeft of [4, 3, 2, 1]) {
      expect(await checkEmailCode(db, userId, not(code), after(SEC))).toEqual({
        status: 'wrong',
        triesLeft,
      });
    }
    expect(await checkEmailCode(db, userId, not(code), after(SEC))).toEqual({ status: 'expired' });
    // Even the right code is no use now.
    expect(await checkEmailCode(db, userId, code, after(SEC))).toEqual({ status: 'expired' });
  });

  it('still accepts the right code on the 5th try', async () => {
    const code = await issue();
    for (let i = 0; i < 4; i++) await checkEmailCode(db, userId, not(code), after(SEC));
    expect(await checkEmailCode(db, userId, code, after(SEC))).toEqual({ status: 'ok' });
  });

  it('gives a burst of parallel guesses no more than 5 tries', async () => {
    const code = await issue();
    const results = await Promise.all(
      Array.from({ length: 20 }, () => checkEmailCode(db, userId, not(code), after(SEC))),
    );
    expect(results.filter((r) => r.status === 'wrong')).toHaveLength(4);
    expect(await checkEmailCode(db, userId, code, after(SEC))).toEqual({ status: 'expired' });
  });

  it('expires after 10 minutes', async () => {
    const code = await issue();
    expect(await liveEmailCode(db, userId, after(9 * MIN))).toEqual({ resendInSec: 0 });
    expect(await liveEmailCode(db, userId, after(10 * MIN))).toBeNull();
    expect(await checkEmailCode(db, userId, code, after(10 * MIN))).toEqual({ status: 'expired' });
  });

  it('makes a resend wait 30 seconds, then replaces the old code', async () => {
    const first = await issue();
    expect(await issueEmailCode(db, userId, { now: after(10 * SEC) })).toEqual({
      status: 'wait',
      resendInSec: 20,
    });
    const second = await issue(after(30 * SEC));
    if (first !== second) {
      expect((await checkEmailCode(db, userId, first, after(31 * SEC))).status).toBe('wrong');
    }
    expect(await checkEmailCode(db, userId, second, after(31 * SEC))).toEqual({ status: 'ok' });
  });

  it('stops at 5 codes an hour, even when the 30-second wait is waived', async () => {
    for (let i = 0; i < 5; i++) await issue(after(i * MIN));
    expect(await issueEmailCode(db, userId, { now: after(5 * MIN) })).toEqual({
      status: 'limit',
      resendInSec: 55 * 60,
    });
    expect(
      (await issueEmailCode(db, userId, { now: after(5 * MIN), skipGap: true })).status,
    ).toBe('limit');
    await issue(after(60 * MIN));
  });

  it('lets only one of two simultaneous sends through', async () => {
    const both = await Promise.all([
      issueEmailCode(db, userId, { now: t0 }),
      issueEmailCode(db, userId, { now: t0 }),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual(['issued', 'wait']);
  });

  it('keeps one person’s code from working for another', async () => {
    const code = await issue();
    const other = randomUUID();
    await issueEmailCode(db, other, { now: t0 });
    expect((await checkEmailCode(db, other, code, after(SEC))).status).toBe('wrong');
    expect(await checkEmailCode(db, userId, code, after(SEC))).toEqual({ status: 'ok' });
  });
});
