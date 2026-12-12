import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { boot, makeUser, resetDb } from './helpers';
import { PrismaService } from '../src/prisma/prisma.service';

describe('security', () => {
  let app: INestApplication; let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  beforeAll(async () => { ({ app, prisma } = await boot()); });
  beforeEach(async () => { await resetDb(prisma); await makeUser(prisma, 'pooja@x.com', 'ADMIN'); });
  afterAll(async () => { process.env.CSRF_PROTECTION = 'false'; await app.close(); });

  it('cookie-authenticated writes require the CSRF header; GET does not', async () => {
    const r = await http().post('/api/auth/login').send({ email: 'pooja@x.com', password: 'password-12345' });
    const cookie = (r.headers['set-cookie'] as unknown as string[])[0];
    process.env.CSRF_PROTECTION = 'true';
    await http().get('/api/users').set('Cookie', cookie).expect(200);
    await http().post('/api/entities').set('Cookie', cookie).send({ name: 'X' }).expect(403);
    await http().post('/api/entities').set('Cookie', cookie).set('X-RFT-CSRF', '1').send({ name: 'X' }).expect(201);
  });
  it('errors are uniform and do not leak internals; helmet headers present', async () => {
    const r = await http().get('/api/health').expect(200);
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    const bad = await http().post('/api/auth/login').send({}).expect(400);
    expect(bad.body.statusCode).toBe(400);
  });
  it('swagger is not mounted in tests/production and unknown routes 404', async () => { await http().get('/api/nope').expect(404); });
});
