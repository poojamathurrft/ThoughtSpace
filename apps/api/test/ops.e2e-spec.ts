import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { boot, makeUser, resetDb } from './helpers';
import { PrismaService } from '../src/prisma/prisma.service';

describe('reimbursements, leave, calendar, comms', () => {
  let app: INestApplication; let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  const ck: Record<string, string> = {}; const as = (k: string) => ({ Cookie: ck[k] });
  const login = async (e: string) => { const r = await http().post('/api/auth/login').send({ email: e, password: 'password-12345' }); ck[e] = (r.headers['set-cookie'] as unknown as string[])[0]; };
  let a: any, b: any;
  const exp = (key: string, over: object = {}) => ({ title: 'Printing', amountPaise: 25050, expenseDate: '2026-01-05', receiptKey: key, ...over });
  beforeAll(async () => { ({ app, prisma } = await boot()); });
  beforeEach(async () => { await resetDb(prisma); await makeUser(prisma, 'pooja@x.com', 'ADMIN'); a = await makeUser(prisma, 'a@x.com', 'INTERN'); b = await makeUser(prisma, 'b@x.com', 'INTERN'); for (const e of ['pooja@x.com', 'a@x.com', 'b@x.com']) await login(e); });
  afterAll(async () => { await app.close(); });

  it('reimbursement: receipt mandatory + must be own key; integer paise only', async () => {
    await http().post('/api/reimbursements').set(as('a@x.com')).send({ title: 'x', amountPaise: 100, expenseDate: '2026-01-05' }).expect(400);
    await http().post('/api/reimbursements').set(as('a@x.com')).send(exp(`receipt/${b.id}/f.pdf`)).expect(400);
    await http().post('/api/reimbursements').set(as('a@x.com')).send(exp(`receipt/${a.id}/f.pdf`, { amountPaise: 250.5 })).expect(400);
    await http().post('/api/reimbursements').set(as('a@x.com')).send(exp(`receipt/${a.id}/f.pdf`, { amountPaise: 0 })).expect(400);
    const r = await http().post('/api/reimbursements').set(as('a@x.com')).send(exp(`receipt/${a.id}/f.pdf`)).expect(201);
    expect(r.body.requestedPaise).toBe(25050);
  });

  it('full workflow: review → approve → outstanding until paid; UPI needs reference; no overpay; isolation', async () => {
    const r = (await http().post('/api/reimbursements').set(as('a@x.com')).send(exp(`receipt/${a.id}/f.pdf`)).expect(201)).body;
    await http().get(`/api/reimbursements/${r.id}`).set(as('b@x.com')).expect(404);
    expect((await http().get('/api/reimbursements').set(as('b@x.com'))).body).toHaveLength(0);
    await http().post(`/api/reimbursements/${r.id}/decide`).set(as('a@x.com')).send({ approve: true }).expect(403);
    await http().post(`/api/reimbursements/${r.id}/pay`).set(as('pooja@x.com')).send({ method: 'CASH', paidOn: '2026-01-06' }).expect(400); // not approved yet
    await http().post(`/api/reimbursements/${r.id}/review`).set(as('pooja@x.com')).expect(201);
    await http().post(`/api/reimbursements/${r.id}/decide`).set(as('pooja@x.com')).send({ approve: false }).expect(400); // reject needs note
    await http().post(`/api/reimbursements/${r.id}/decide`).set(as('pooja@x.com')).send({ approve: true }).expect(201);
    let s = (await http().get('/api/reimbursements/summary').set(as('pooja@x.com'))).body;
    expect(s.outstandingPaise).toBe(25050);
    await http().post(`/api/reimbursements/${r.id}/pay`).set(as('pooja@x.com')).send({ method: 'UPI', paidOn: '2026-01-06' }).expect(400);
    await http().post(`/api/reimbursements/${r.id}/pay`).set(as('pooja@x.com')).send({ method: 'CASH', paidOn: '2026-01-06', amountPaise: 99999 }).expect(400);
    await http().post(`/api/reimbursements/${r.id}/pay`).set(as('pooja@x.com')).send({ method: 'UPI', reference: 'UPI123', paidOn: '2026-01-06' }).expect(201);
    const d = (await http().get(`/api/reimbursements/${r.id}`).set(as('a@x.com')).expect(200)).body;
    expect(d.status).toBe('PAID'); expect(d.paidPaise).toBe(25050); expect(d.approvedPaise).toBe(25050);
    await http().post(`/api/reimbursements/${r.id}/pay`).set(as('pooja@x.com')).send({ method: 'CASH', paidOn: '2026-01-07' }).expect(400);
    s = (await http().get('/api/reimbursements/summary').set(as('pooja@x.com'))).body;
    expect(s.outstandingPaise).toBe(0); expect(s.paid.paise).toBe(25050);
  });

  it('concurrent payments cannot exceed approved amount', async () => {
    const r = (await http().post('/api/reimbursements').set(as('a@x.com')).send(exp(`receipt/${a.id}/f.pdf`)).expect(201)).body;
    await http().post(`/api/reimbursements/${r.id}/decide`).set(as('pooja@x.com')).send({ approve: true }).expect(201);
    const res = await Promise.all([1, 2, 3].map(() => http().post(`/api/reimbursements/${r.id}/pay`).set(as('pooja@x.com')).send({ method: 'CASH', paidOn: '2026-01-06' })));
    expect(res.filter((x) => x.status === 201)).toHaveLength(1);
    expect(await prisma.reimbursementPayment.count({ where: { requestId: r.id } })).toBe(1);
  });

  it('leave: overlap blocked, approval shows on shared calendar, intern cannot approve', async () => {
    const l = (await http().post('/api/leave').set(as('a@x.com')).send({ startDate: '2026-02-10', endDate: '2026-02-12', reason: 'trip' }).expect(201)).body;
    await http().post('/api/leave').set(as('a@x.com')).send({ startDate: '2026-02-12', endDate: '2026-02-14' }).expect(400);
    await http().post('/api/leave').set(as('a@x.com')).send({ startDate: '2026-02-20', endDate: '2026-02-19' }).expect(400);
    await http().post('/api/leave').set(as('b@x.com')).send({ startDate: '2026-02-12', endDate: '2026-02-12' }).expect(201); // other user fine
    let cal = (await http().get('/api/calendar?from=2026-02-01&to=2026-02-28').set(as('b@x.com'))).body;
    expect(cal.items.filter((i: any) => i.type === 'leave' && i.title.includes('a@x'.split('@')[0]))).toHaveLength(0); // pending not shown
    await http().post(`/api/leave/${l.id}/decide`).set(as('a@x.com')).send({ approve: true }).expect(403);
    await http().post(`/api/leave/${l.id}/decide`).set(as('pooja@x.com')).send({ approve: true }).expect(201);
    cal = (await http().get('/api/calendar?from=2026-02-01&to=2026-02-28').set(as('b@x.com'))).body;
    expect(cal.items.some((i: any) => i.type === 'leave' && i.start === '2026-02-10')).toBe(true);
  });

  it('announcements notify everyone; knowledge admin-only items hidden; links only http(s)', async () => {
    await http().post('/api/announcements').set(as('a@x.com')).send({ title: 't', body: 'b' }).expect(403);
    await http().post('/api/announcements').set(as('pooja@x.com')).send({ title: 'Closed Monday', body: 'Holiday' }).expect(201);
    expect(await prisma.notification.count({ where: { type: 'announcement' } })).toBe(2);
    await http().post('/api/knowledge').set(as('pooja@x.com')).send({ title: 'Internal SOP', url: 'https://example.com/sop', adminOnly: true }).expect(201);
    await http().post('/api/knowledge').set(as('a@x.com')).send({ title: 'Good read', url: 'https://example.com/r', adminOnly: true }).expect(201); // intern cannot make adminOnly
    await http().post('/api/knowledge').set(as('a@x.com')).send({ title: 'bad', url: 'javascript:alert(1)' }).expect(400);
    const list = (await http().get('/api/knowledge').set(as('b@x.com'))).body;
    expect(list.map((r: any) => r.title)).toEqual(['Good read']);
    expect((await http().get('/api/knowledge?q=sop').set(as('pooja@x.com'))).body).toHaveLength(1);
  });

  it('dashboards return real role-specific numbers', async () => {
    const t = (await http().post('/api/tasks').set(as('pooja@x.com')).send({ title: 'T', assigneeIds: [a.id], dueDate: '2020-01-01' }).expect(201)).body;
    await http().post('/api/points').set(as('pooja@x.com')).send({ internId: a.id, amount: 12, reason: 'nice' });
    const ad = (await http().get('/api/dashboard').set(as('pooja@x.com')).expect(200)).body;
    expect(ad.role).toBe('ADMIN'); expect(ad.team).toBe(2); expect(ad.tasks.overdue).toBe(1);
    const iv = (await http().get('/api/dashboard').set(as('a@x.com')).expect(200)).body;
    expect(iv.tasks.overdue).toBe(1); expect(iv.points.balance).toBe(12);
    expect((await http().get('/api/dashboard').set(as('b@x.com'))).body.tasks.assigned).toBe(0);
    await http().patch(`/api/tasks/${t.id}/my-progress`).set(as('a@x.com')).send({ status: 'IN_PROGRESS' });
  });

  it('settings and audit logs are admin only', async () => {
    await http().get('/api/settings').set(as('a@x.com')).expect(403);
    await http().get('/api/audit-logs').set(as('a@x.com')).expect(403);
    await http().put('/api/settings/review.intervalDays').set(as('pooja@x.com')).send({ value: 7 }).expect(200);
    await http().put('/api/settings/evil').set(as('pooja@x.com')).send({ value: 7 }).expect(400);
  });

  it('file upload URLs reject disallowed types/sizes', async () => {
    await http().post('/api/files/upload-url').set(as('a@x.com')).send({ purpose: 'receipt', filename: 'x.exe', mime: 'application/x-msdownload', size: 100 }).expect(400);
    await http().post('/api/files/upload-url').set(as('a@x.com')).send({ purpose: 'receipt', filename: 'x.pdf', mime: 'application/pdf', size: 99 * 1024 * 1024 }).expect(400);
    await http().post('/api/files/upload-url').set(as('a@x.com')).send({ purpose: 'receipt', filename: 'x.pdf', mime: 'application/pdf', size: 1000 }).expect(503); // R2 not configured in tests
  });
});
