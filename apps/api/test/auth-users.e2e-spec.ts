import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { boot, makeUser, resetDb } from './helpers';
import { PrismaService } from '../src/prisma/prisma.service';
import { AuthService } from '../src/auth/auth.service';

describe('auth + users', () => {
  let app: INestApplication; let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  const login = async (email: string, password = 'password-12345') => {
    const r = await http().post('/api/auth/login').send({ email, password });
    return { r, cookie: (r.headers['set-cookie'] as unknown as string[] | undefined)?.[0] };
  };

  beforeAll(async () => { ({ app, prisma } = await boot()); });
  beforeEach(async () => { await resetDb(prisma); });
  afterAll(async () => { await app.close(); });

  it('rejects unauthenticated access', async () => {
    await http().get('/api/auth/me').expect(401);
    await http().get('/api/users').expect(401);
  });

  it('logs in with cookie, rejects bad password', async () => {
    await makeUser(prisma, 'pooja@x.com', 'ADMIN');
    await login('pooja@x.com', 'wrong-password').then(({ r }) => expect(r.status).toBe(401));
    const { r, cookie } = await login('pooja@x.com');
    expect(r.status).toBe(200);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(r.body.user.role).toBe('ADMIN');
    await http().get('/api/auth/me').set('Cookie', cookie!).expect(200);
  });

  it('interns cannot reach admin user endpoints', async () => {
    await makeUser(prisma, 'i@x.com', 'INTERN');
    const { cookie } = await login('i@x.com');
    await http().get('/api/users').set('Cookie', cookie!).expect(403);
    await http().post('/api/users').set('Cookie', cookie!).send({ email: 'n@x.com', name: 'N' }).expect(403);
  });

  it('admin creates intern, intern accepts invite and logs in; token is single-use', async () => {
    await makeUser(prisma, 'pooja@x.com', 'ADMIN');
    const { cookie } = await login('pooja@x.com');
    const c = await http().post('/api/users').set('Cookie', cookie!).send({ email: 'New@X.com', name: 'New Intern', role: 'INTERN' }).expect(201);
    expect(c.body.user.internProfile).toBeTruthy();
    const u = await prisma.user.findUniqueOrThrow({ where: { email: 'new@x.com' } });
    const raw = await app.get(AuthService).issueToken(u.id, 'INVITE');
    await http().post('/api/auth/accept-invite').send({ token: raw, password: 'short' }).expect(400);
    await http().post('/api/auth/accept-invite').send({ token: raw, password: 'a-good-password-1' }).expect(204);
    await http().post('/api/auth/accept-invite').send({ token: raw, password: 'another-password-1' }).expect(400);
    const l = await login('new@x.com', 'a-good-password-1');
    expect(l.r.status).toBe(200);
  });

  it('deactivation blocks login and kills live sessions but keeps data', async () => {
    const admin = await makeUser(prisma, 'pooja@x.com', 'ADMIN');
    const intern = await makeUser(prisma, 'i@x.com', 'INTERN');
    const a = await login('pooja@x.com'); const i = await login('i@x.com');
    await http().post(`/api/users/${intern.id}/deactivate`).set('Cookie', a.cookie!).expect(201);
    await http().get('/api/auth/me').set('Cookie', i.cookie!).expect(401);
    expect((await login('i@x.com')).r.status).toBe(401);
    expect(await prisma.user.count({ where: { id: intern.id } })).toBe(1);
    await http().post(`/api/users/${admin.id}/deactivate`).set('Cookie', a.cookie!).expect(400);
    await http().post(`/api/users/${intern.id}/reactivate`).set('Cookie', a.cookie!).expect(201);
    expect((await login('i@x.com')).r.status).toBe(200);
    expect(await prisma.auditLog.count({ where: { action: 'user.deactivate' } })).toBe(1);
  });

  it('delete removes an empty duplicate admin but refuses accounts with history, self and the last admin', async () => {
    const pooja = await makeUser(prisma, 'pooja@x.com', 'ADMIN');
    const dup = await makeUser(prisma, 'info@x.com', 'ADMIN');
    const intern = await makeUser(prisma, 'i@x.com', 'INTERN');
    const a = await login('pooja@x.com'); await login('info@x.com');
    await http().delete(`/api/users/${pooja.id}`).set('Cookie', a.cookie!).expect(400);
    await prisma.pointTransaction.create({ data: { internId: intern.id, createdById: pooja.id, amount: 5, type: 'AWARD', reason: 'x' } });
    await http().delete(`/api/users/${intern.id}`).set('Cookie', a.cookie!).expect(409);
    expect(await prisma.user.count({ where: { id: intern.id } })).toBe(1);
    await http().delete(`/api/users/${dup.id}`).set('Cookie', a.cookie!).expect(200);
    expect(await prisma.user.count({ where: { id: dup.id } })).toBe(0);
    await http().delete(`/api/users/${pooja.id}`).set('Cookie', a.cookie!).expect(400);
    expect(await prisma.auditLog.count({ where: { action: 'user.delete' } })).toBe(1);
  });

  it('admin can create shareable invite and reset links; never for admins or inactive users', async () => {
    const pooja = await makeUser(prisma, 'pooja@x.com', 'ADMIN');
    const a = await login('pooja@x.com');
    const created = await http().post('/api/users').set('Cookie', a.cookie!).set('X-RFT-CSRF', '1').send({ email: 'kid@x.com', name: 'Kid', role: 'INTERN' }).expect(201);
    const id = created.body.user.id;
    const inv = await http().post(`/api/users/${id}/access-link`).set('Cookie', a.cookie!).expect(201);
    expect(inv.body.kind).toBe('INVITE');
    const token = new URL(inv.body.url).searchParams.get('token')!;
    await http().post('/api/auth/accept-invite').send({ token, password: 'brand-new-pass-1' }).expect(204);
    await http().post('/api/auth/accept-invite').send({ token, password: 'brand-new-pass-2' }).expect(400);
    const rst = await http().post(`/api/users/${id}/access-link`).set('Cookie', a.cookie!).expect(201);
    expect(rst.body.kind).toBe('PASSWORD_RESET');
    expect(rst.body.expiresInHours).toBe(1);
    const rt = new URL(rst.body.url).searchParams.get('token')!;
    await http().post('/api/auth/reset-password').send({ token: rt, password: 'another-new-pass-3' }).expect(204);
    expect((await login('kid@x.com', 'another-new-pass-3')).r.status).toBe(200);
    await http().post(`/api/users/${pooja.id}/access-link`).set('Cookie', a.cookie!).expect(400);
    const kid = await login('kid@x.com', 'another-new-pass-3');
    await http().post(`/api/users/${id}/access-link`).set('Cookie', kid.cookie!).expect(403);
    await http().post(`/api/users/${id}/deactivate`).set('Cookie', a.cookie!).expect(201);
    await http().post(`/api/users/${id}/access-link`).set('Cookie', a.cookie!).expect(400);
    expect(await prisma.auditLog.count({ where: { action: 'user.access_link' } })).toBe(2);
  });

  it('password reset flow does not enumerate and invalidates old sessions', async () => {
    const u = await makeUser(prisma, 'i@x.com', 'INTERN');
    const old = await login('i@x.com');
    await http().post('/api/auth/forgot-password').send({ email: 'nobody@x.com' }).expect(204);
    await http().post('/api/auth/forgot-password').send({ email: 'i@x.com' }).expect(204);
    const raw = await app.get(AuthService).issueToken(u.id, 'PASSWORD_RESET');
    await http().post('/api/auth/reset-password').send({ token: raw, password: 'brand-new-password' }).expect(204);
    await http().get('/api/auth/me').set('Cookie', old.cookie!).expect(401);
    expect((await login('i@x.com', 'brand-new-password')).r.status).toBe(200);
  });

  it('point ledger and payments are append-only at DB level', async () => {
    const admin = await makeUser(prisma, 'pooja@x.com', 'ADMIN');
    const intern = await makeUser(prisma, 'i@x.com', 'INTERN');
    const tx = await prisma.pointTransaction.create({ data: { internId: intern.id, amount: 5, type: 'AWARD', reason: 'good', createdById: admin.id } });
    await expect(prisma.pointTransaction.update({ where: { id: tx.id }, data: { amount: 50 } })).rejects.toThrow(/append-only/);
    await expect(prisma.pointTransaction.delete({ where: { id: tx.id } })).rejects.toThrow(/append-only/);
  });

  it('login is rate limited', async () => {
    process.env.AUTH_RATE_LIMIT = '10';
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await http().post('/api/auth/login').send({ email: 'a@x.com', password: 'x' })).status;
    expect(last).toBe(429);
    process.env.AUTH_RATE_LIMIT = '1000';
  });
});
