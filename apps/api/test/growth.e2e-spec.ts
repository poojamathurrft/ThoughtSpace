import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { boot, makeUser, resetDb } from './helpers';
import { PrismaService } from '../src/prisma/prisma.service';

describe('growth, ideas, feedback', () => {
  let app: INestApplication; let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  const ck: Record<string, string> = {}; const as = (k: string) => ({ Cookie: ck[k] });
  const login = async (e: string) => { const r = await http().post('/api/auth/login').send({ email: e, password: 'password-12345' }); ck[e] = (r.headers['set-cookie'] as unknown as string[])[0]; };
  let a: any, b: any;
  beforeAll(async () => { ({ app, prisma } = await boot()); });
  beforeEach(async () => { await resetDb(prisma); await makeUser(prisma, 'pooja@x.com', 'ADMIN'); a = await makeUser(prisma, 'a@x.com', 'INTERN'); b = await makeUser(prisma, 'b@x.com', 'INTERN'); for (const e of ['pooja@x.com', 'a@x.com', 'b@x.com']) await login(e); });
  afterAll(async () => { await app.close(); });

  it('private admin notes and draft feedback are invisible to interns', async () => {
    await http().post('/api/admin-notes').set(as('pooja@x.com')).send({ internId: a.id, body: 'secret' }).expect(201);
    await http().get(`/api/admin-notes?internId=${a.id}`).set(as('a@x.com')).expect(403);
    await http().post('/api/admin-notes').set(as('a@x.com')).send({ internId: a.id, body: 'x' }).expect(403);
    const f = await http().post('/api/feedback').set(as('pooja@x.com')).send({ internId: a.id, feedbackDate: '2026-01-05', strengths: 's', comments: 'draft' }).expect(201);
    expect((await http().get('/api/feedback').set(as('a@x.com'))).body).toHaveLength(0);
    await http().post(`/api/feedback/${f.body.id}/responses`).set(as('a@x.com')).send({ body: 'hi' }).expect(404);
    await http().post(`/api/feedback/${f.body.id}/publish`).set(as('pooja@x.com')).expect(201);
    const mine = await http().get('/api/feedback').set(as('a@x.com')).expect(200);
    expect(mine.body).toHaveLength(1);
    expect(JSON.stringify(mine.body)).not.toContain('secret');
    await http().get(`/api/feedback?internId=${a.id}`).set(as('b@x.com')).expect(403);
    expect((await http().get('/api/feedback').set(as('b@x.com'))).body).toHaveLength(0);
    await http().post(`/api/feedback/${f.body.id}/responses`).set(as('b@x.com')).send({ body: 'nosy' }).expect(404);
    await http().post(`/api/feedback/${f.body.id}/responses`).set(as('a@x.com')).send({ body: 'thanks' }).expect(201);
    await http().patch(`/api/feedback/${f.body.id}`).set(as('pooja@x.com')).send({ comments: 'rewrite' }).expect(400);
  });

  it('assessments: scale enforced, published immutable, history per skill, drafts hidden', async () => {
    const sk = await http().post('/api/growth/skills').set(as('pooja@x.com')).send({ name: 'Latte art' }).expect(201);
    await http().post('/api/growth/skills').set(as('a@x.com')).send({ name: 'x' }).expect(403);
    const base = { internId: a.id, periodStart: '2026-01-01', periodEnd: '2026-01-14', strengths: 'curious' };
    await http().post('/api/assessments').set(as('pooja@x.com')).send({ ...base, scores: [{ skillId: sk.body.id, level: 9 }] }).expect(400);
    const d = await http().post('/api/assessments').set(as('pooja@x.com')).send({ ...base, scores: [{ skillId: sk.body.id, level: 2 }] }).expect(201);
    expect((await http().get('/api/assessments').set(as('a@x.com'))).body).toHaveLength(0);
    await http().post(`/api/assessments/${d.body.id}/publish`).set(as('pooja@x.com')).expect(201);
    await http().patch(`/api/assessments/${d.body.id}`).set(as('pooja@x.com')).send({ strengths: 'changed' }).expect(400);
    await http().post('/api/assessments').set(as('pooja@x.com')).send({ ...base, periodStart: '2026-01-15', periodEnd: '2026-01-28', publish: true, scores: [{ skillId: sk.body.id, level: 4 }] }).expect(201);
    const p = await http().get(`/api/growth/progress/${a.id}`).set(as('a@x.com')).expect(200);
    expect(p.body.skills[0].history.map((h: any) => h.level)).toEqual([2, 4]);
    await http().get(`/api/growth/progress/${a.id}`).set(as('b@x.com')).expect(403);
  });

  it('ideas: shared view/comment, only admin changes status, points awarded manually', async () => {
    const i = await http().post('/api/ideas').set(as('a@x.com')).send({ title: 'Reading nook', description: 'Seen at another cafe' }).expect(201);
    await http().post(`/api/ideas/${i.body.id}/comments`).set(as('b@x.com')).send({ body: 'Love it' }).expect(201);
    expect((await http().get('/api/ideas').set(as('b@x.com'))).body).toHaveLength(1);
    await http().patch(`/api/ideas/${i.body.id}`).set(as('a@x.com')).send({ status: 'ACCEPTED' }).expect(403);
    await http().patch(`/api/ideas/${i.body.id}`).set(as('pooja@x.com')).send({ status: 'IMPLEMENTED', implementationNotes: 'done' }).expect(200);
    await http().post(`/api/ideas/${i.body.id}/contributors/${b.id}`).set(as('pooja@x.com')).expect(201);
    expect((await http().get('/api/points/wallet').set(as('a@x.com'))).body.balance).toBe(0); // no automatic points
    await http().post('/api/points').set(as('pooja@x.com')).send({ internId: a.id, amount: 15, reason: 'Idea implemented', ideaId: i.body.id }).expect(201);
    const d = await http().get(`/api/ideas/${i.body.id}`).set(as('b@x.com'));
    expect(d.body.pointTx).toHaveLength(1); expect(d.body.contributors).toHaveLength(2);
  });

  it('learning goals and activities are private to owner and admin', async () => {
    const g = await http().post('/api/goals').set(as('a@x.com')).send({ title: 'Learn espresso' }).expect(201);
    expect((await http().get('/api/goals').set(as('b@x.com'))).body).toHaveLength(0);
    await http().patch(`/api/goals/${g.body.id}`).set(as('b@x.com')).send({ progress: 100 }).expect(403);
    await http().patch(`/api/goals/${g.body.id}`).set(as('a@x.com')).send({ progress: 40, status: 'IN_PROGRESS' }).expect(200);
    await http().post('/api/activities').set(as('pooja@x.com')).send({ title: 'Visit Blue Tokai', userId: a.id }).expect(201);
    expect((await http().get('/api/activities').set(as('a@x.com'))).body[0].status).toBe('PLANNED');
    expect((await http().get('/api/activities').set(as('pooja@x.com'))).body).toHaveLength(1);
  });
});
