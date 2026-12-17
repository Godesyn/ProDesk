import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { makeTestDb } from '../test/db.js';
import type { DB } from '../db/index.js';
import type { Context } from '../trpc/context.js';
import { marketingSignups } from '../db/schema.js';

// The limiter needs Redis; these tests are about what gets stored and returned.
vi.mock('../lib/rate-limit.js', async (original) => ({
  ...(await original<typeof import('../lib/rate-limit.js')>()),
  assertRateLimits: async () => {},
}));

const { marketingRouter } = await import('./marketing.js');

let db: DB;
let close: () => Promise<void>;
let caller: ReturnType<typeof marketingRouter.createCaller>;

beforeAll(async () => {
  ({ db, close } = await makeTestDb());
  caller = marketingRouter.createCaller({
    db,
    auth: null,
    user: null,
    tenant: null,
    clientOrigin: 'http://localhost:5174',
    ip: '127.0.0.1',
  } as Context);
}, 120_000);
afterAll(() => close());

describe('landing page lists', () => {
  it('stores an address once per list, lowercased, keeping the app they chose', async () => {
    await caller.joinList({ email: ' Simon@Example.com ', list: 'apps', app: 'verdict' });
    await caller.joinList({ email: 'simon@example.com', list: 'apps' });
    await caller.joinList({ email: 'simon@example.com', list: 'news' });

    const rows = await db.select().from(marketingSignups);
    expect(rows.map((r) => [r.email, r.list, r.app]).sort()).toEqual([
      ['simon@example.com', 'apps', 'verdict'],
      ['simon@example.com', 'news', null],
    ]);
  });

  it('refuses something that is not an email', async () => {
    await expect(caller.joinList({ email: 'nope', list: 'news' })).rejects.toThrow();
  });
});

describe('landing page prices', () => {
  it('answers null rather than a made-up number when no price is set up', async () => {
    expect(await caller.prices()).toEqual({
      addeyLiveCode: null,
      addeyLiveCampaign: null,
      sigkittPerson: null,
    });
  });
});
