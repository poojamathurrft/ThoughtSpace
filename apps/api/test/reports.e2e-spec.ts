import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { boot, makeUser, resetDb } from './helpers';
import { PrismaService } from '../src/prisma/prisma.service';

describe('reports & historical records', () => {
  let app: INestApplication; let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  const ck: Record<string, string> = {}; const as = (k: string) => ({ Cookie: ck[k] });
  const login = async (e: string) => { const r = await http().post('/api/auth/login').send({ email: e, password: 'password-12345' }); ck[e] = (r.headers['set-cookie'] as unknown as string[])[0]; };
  let a: any;
  beforeAll(async () => { ({ app, prisma } = await boot()); });
  beforeEach(async () => {
    await resetDb(prisma); await makeUser(prisma, 'pooja@x.com', 'ADMIN'); a = await makeUser(prisma, 'a@x.com', 'INTERN');
    await prisma.internProfile.create({ data: { userId: a.id, startDate: new Date('2026-01-01') } });
    for (const e of ['pooja@x.com', 'a@x.com']) await login(e);
  });
  afterAll(async () => { await app.close(); });
  const bin = (res: request.Response, cb: (b: Buffer) => void) => cb(res.body as Buffer);
  const parse = (res: any, cb: any) => { const c: Buffer[] = []; res.on('data', (d: Buffer) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); };

  it('reports are admin only', async () => {
    await http().get('/api/reports/monthly?month=2026-01').set(as('a@x.com')).expect(403);
    await http().get(`/api/reports/intern/${a.id}`).set(as('a@x.com')).expect(403);
    await http().get(`/api/reports/internship/${a.id}`).set(as('a@x.com')).expect(403);
  });

  it('monthly + individual JSON, xlsx and pdf exports; private notes never leak', async () => {
    const t = (await http().post('/api/tasks').set(as('pooja@x.com')).send({ title: 'Menu board', assigneeIds: [a.id] })).body;
    await http().post(`/api/tasks/${t.id}/time`).set(as('a@x.com')).send({ workDate: new Date().toISOString().slice(0, 10), minutes: 120 });
    await http().post('/api/admin-notes').set(as('pooja@x.com')).send({ internId: a.id, body: 'TOP-SECRET-NOTE' });
    const m = await http().get('/api/reports/monthly').set(as('pooja@x.com')).expect(200);
    expect(m.body.doc.sections.find((s: any) => s.heading === 'Time per project').rows[0][1]).toBe(2);
    const i = await http().get(`/api/reports/intern/${a.id}`).set(as('pooja@x.com')).expect(200);
    expect(JSON.stringify(i.body)).not.toContain('TOP-SECRET-NOTE');
    const x = await http().get(`/api/reports/intern/${a.id}?format=xlsx`).set(as('pooja@x.com')).buffer(true).parse(parse).expect(200);
    expect(x.headers['content-type']).toContain('spreadsheetml'); bin(x, (b) => expect(b.slice(0, 2).toString()).toBe('PK'));
    const p = await http().get(`/api/reports/intern/${a.id}?format=pdf`).set(as('pooja@x.com')).buffer(true).parse(parse).expect(200);
    bin(p, (b) => expect(b.slice(0, 4).toString()).toBe('%PDF'));
  });

  it('internship completion report with editable final assessment', async () => {
    await http().put(`/api/reports/internship/${a.id}/final-assessment`).set(as('pooja@x.com')).send({ text: 'Wonderful growth.' }).expect(200);
    const r = await http().get(`/api/reports/internship/${a.id}`).set(as('pooja@x.com')).expect(200);
    expect(r.body.doc.text.find((t: any) => t.heading.includes('final')).body).toBe('Wonderful growth.');
  });

  it('deactivated intern keeps history, cannot log in; admin still reads their data', async () => {
    const adm = await prisma.user.findUniqueOrThrow({ where: { email: 'pooja@x.com' } });
    await prisma.pointTransaction.create({ data: { internId: a.id, amount: 5, type: 'AWARD', reason: 'keep', createdById: adm.id } });
    await http().post(`/api/users/${a.id}/deactivate`).set(as('pooja@x.com')).expect(201);
    await http().get('/api/tasks').set(as('a@x.com')).expect(401);
    const l = await http().get(`/api/points/ledger/${a.id}`).set(as('pooja@x.com')).expect(200);
    expect(l.body).toHaveLength(1);
    expect((await http().post('/api/auth/login').send({ email: 'a@x.com', password: 'password-12345' })).status).toBe(401);
  });
});
