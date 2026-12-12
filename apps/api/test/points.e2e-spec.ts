import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { boot, makeUser, resetDb } from './helpers';
import { PrismaService } from '../src/prisma/prisma.service';

describe('points & rewards', () => {
  let app: INestApplication; let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  const ck: Record<string, string> = {}; const as = (k: string) => ({ Cookie: ck[k] });
  const login = async (e: string) => { const r = await http().post('/api/auth/login').send({ email: e, password: 'password-12345' }); ck[e] = (r.headers['set-cookie'] as unknown as string[])[0]; };
  let a: any, b: any;
  beforeAll(async () => { ({ app, prisma } = await boot()); });
  beforeEach(async () => { await resetDb(prisma); await makeUser(prisma, 'pooja@x.com', 'ADMIN'); a = await makeUser(prisma, 'a@x.com', 'INTERN'); b = await makeUser(prisma, 'b@x.com', 'INTERN'); for (const e of ['pooja@x.com', 'a@x.com', 'b@x.com']) await login(e); });
  afterAll(async () => { await app.close(); });

  it('only admin can award/deduct; reason required; balance from ledger', async () => {
    await http().post('/api/points').set(as('a@x.com')).send({ internId: a.id, amount: 100, reason: 'self' }).expect(403);
    await http().post('/api/points').set(as('pooja@x.com')).send({ internId: a.id, amount: -5 }).expect(400);
    await http().post('/api/points').set(as('pooja@x.com')).send({ internId: a.id, amount: 0, reason: 'zero' }).expect(400);
    await http().post('/api/points').set(as('pooja@x.com')).send({ internId: a.id, amount: 50, reason: 'Great idea' }).expect(201);
    await http().post('/api/points').set(as('pooja@x.com')).send({ internId: a.id, amount: -10, reason: 'Missed deadline' }).expect(201);
    const w = await http().get('/api/points/wallet').set(as('a@x.com')).expect(200);
    expect(w.body.balance).toBe(40);
    expect(w.body.recent.map((t: any) => t.type)).toEqual(['DEDUCTION', 'AWARD']);
    await http().get(`/api/points/ledger/${a.id}`).set(as('b@x.com')).expect(403);
    await http().get(`/api/points/wallet?userId=${a.id}`).set(as('b@x.com')).expect(403);
  });

  it('reversal is a new row, once only', async () => {
    const tx = await http().post('/api/points').set(as('pooja@x.com')).send({ internId: a.id, amount: 20, reason: 'oops' });
    await http().post(`/api/points/${tx.body.id}/reverse`).set(as('pooja@x.com')).send({ reason: 'mistake' }).expect(201);
    await http().post(`/api/points/${tx.body.id}/reverse`).set(as('pooja@x.com')).send({ reason: 'again' }).expect(400);
    expect((await http().get('/api/points/wallet').set(as('a@x.com'))).body.balance).toBe(0);
    expect(await prisma.pointTransaction.count({ where: { internId: a.id } })).toBe(2);
  });

  it('redemption: needs balance, concurrent redemptions cannot overspend, cancel refunds via ledger', async () => {
    const r = await http().post('/api/rewards').set(as('pooja@x.com')).send({ kind: 'REDEEMABLE', name: 'Free coffee', pointCost: 30 }).expect(201);
    await http().post(`/api/rewards/${r.body.id}/redeem`).set(as('a@x.com')).expect(400);
    await http().post('/api/points').set(as('pooja@x.com')).send({ internId: a.id, amount: 50, reason: 'good' });
    const res = await Promise.all([1, 2, 3].map(() => http().post(`/api/rewards/${r.body.id}/redeem`).set(as('a@x.com'))));
    expect(res.filter((x) => x.status === 201)).toHaveLength(1);
    expect((await http().get('/api/points/wallet').set(as('a@x.com'))).body.balance).toBe(20);
    const red = res.find((x) => x.status === 201)!.body;
    await http().post(`/api/redemptions/${red.id}/decide`).set(as('a@x.com')).send({ status: 'CANCELLED' }).expect(403);
    await http().post(`/api/redemptions/${red.id}/decide`).set(as('pooja@x.com')).send({ status: 'CANCELLED' }).expect(201);
    expect((await http().get('/api/points/wallet').set(as('a@x.com'))).body.balance).toBe(50);
  });

  it('achievements unlock at threshold without deducting points', async () => {
    await http().post('/api/rewards').set(as('pooja@x.com')).send({ kind: 'ACHIEVEMENT', name: 'Bright spark', threshold: 40 }).expect(201);
    await http().post('/api/points').set(as('pooja@x.com')).send({ internId: a.id, amount: 25, reason: 'aa' });
    expect((await http().get('/api/points/wallet').set(as('a@x.com'))).body.achievements).toHaveLength(0);
    await http().post('/api/points').set(as('pooja@x.com')).send({ internId: a.id, amount: 25, reason: 'bb' });
    const w = (await http().get('/api/points/wallet').set(as('a@x.com'))).body;
    expect(w.achievements).toHaveLength(1); expect(w.balance).toBe(50);
  });

  it('leaderboard lists interns with balance only', async () => {
    await http().post('/api/points').set(as('pooja@x.com')).send({ internId: b.id, amount: 10, reason: 'xx' });
    const l = await http().get('/api/points/leaderboard').set(as('a@x.com')).expect(200);
    expect(l.body.map((r: any) => r.name)).toEqual(['b', 'a']);
  });
});
