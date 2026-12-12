import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { boot, makeUser, resetDb } from './helpers';
import { PrismaService } from '../src/prisma/prisma.service';

describe('projects + tasks', () => {
  let app: INestApplication; let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  const cookies: Record<string, string> = {};
  const as = (k: string) => ({ Cookie: cookies[k] });
  const login = async (email: string) => { const r = await http().post('/api/auth/login').send({ email, password: 'password-12345' }); cookies[email] = (r.headers['set-cookie'] as unknown as string[])[0]; return email; };
  let admin: any, a: any, b: any, c: any;

  beforeAll(async () => { ({ app, prisma } = await boot()); });
  beforeEach(async () => {
    await resetDb(prisma);
    admin = await makeUser(prisma, 'pooja@x.com', 'ADMIN'); a = await makeUser(prisma, 'a@x.com', 'INTERN'); b = await makeUser(prisma, 'b@x.com', 'INTERN'); c = await makeUser(prisma, 'c@x.com', 'INTERN');
    for (const e of ['pooja@x.com', 'a@x.com', 'b@x.com', 'c@x.com']) await login(e);
  });
  afterAll(async () => { await app.close(); });

  it('multi-assignee task keeps independent progress and time', async () => {
    const p = await http().post('/api/projects').set(as('pooja@x.com')).send({ name: 'Cafe', memberIds: [a.id] }).expect(201);
    const t = await http().post('/api/tasks').set(as('pooja@x.com')).send({ title: 'Menu', projectId: p.body.id, dueDate: '2030-01-10', assigneeIds: [a.id, b.id] }).expect(201);
    await http().patch(`/api/tasks/${t.body.id}/my-progress`).set(as('a@x.com')).send({ status: 'COMPLETED' }).expect(200);
    let d = await http().get(`/api/tasks/${t.body.id}`).set(as('pooja@x.com')).expect(200);
    expect(d.body.status).toBe('IN_PROGRESS');
    expect(d.body.assignments.find((x: any) => x.userId === b.id).status).toBe('ASSIGNED');
    await http().patch(`/api/tasks/${t.body.id}/my-progress`).set(as('b@x.com')).send({ status: 'COMPLETED' }).expect(200);
    d = await http().get(`/api/tasks/${t.body.id}`).set(as('pooja@x.com'));
    expect(d.body.status).toBe('COMPLETED');
    await http().post(`/api/tasks/${t.body.id}/time`).set(as('a@x.com')).send({ workDate: '2026-01-02', minutes: 90, description: 'drafting' }).expect(201);
    await http().post(`/api/tasks/${t.body.id}/time`).set(as('c@x.com')).send({ workDate: '2026-01-02', minutes: 30 }).expect(403);
    d = await http().get(`/api/tasks/${t.body.id}`).set(as('b@x.com'));
    expect(d.body.timeEntries).toHaveLength(0); // b cannot see a's time
  });

  it('interns cannot see unrelated tasks; cannot set deadlines/assignees; proposals flagged', async () => {
    const t = await http().post('/api/tasks').set(as('pooja@x.com')).send({ title: 'Private', assigneeIds: [a.id] }).expect(201);
    await http().get(`/api/tasks/${t.body.id}`).set(as('b@x.com')).expect(404);
    await http().post('/api/tasks').set(as('b@x.com')).send({ title: 'x', dueDate: '2030-01-01' }).expect(403);
    await http().post('/api/tasks').set(as('b@x.com')).send({ title: 'x', assigneeIds: [a.id] }).expect(403);
    const prop = await http().post('/api/tasks').set(as('b@x.com')).send({ title: 'Idea task' }).expect(201);
    expect(prop.body.isProposed).toBe(true);
    await http().patch(`/api/tasks/${t.body.id}`).set(as('a@x.com')).send({ dueDate: '2030-02-02' }).expect(403);
    const shared = await http().post('/api/tasks').set(as('pooja@x.com')).send({ title: 'Team', isTeamShared: true, assigneeIds: [a.id] }).expect(201);
    await http().get(`/api/tasks/${shared.body.id}`).set(as('c@x.com')).expect(200);
    const team = await http().get('/api/tasks?scope=team').set(as('c@x.com')).expect(200);
    expect(team.body.map((x: any) => x.title)).toEqual(['Team']);
  });

  it('extension request flow: only admin decides; approval moves deadline', async () => {
    const t = await http().post('/api/tasks').set(as('pooja@x.com')).send({ title: 'T', dueDate: '2030-01-10', assigneeIds: [a.id] }).expect(201);
    await http().post(`/api/tasks/${t.body.id}/extensions`).set(as('a@x.com')).send({ proposedDate: '2030-01-05', reason: 'need time' }).expect(400);
    const r = await http().post(`/api/tasks/${t.body.id}/extensions`).set(as('a@x.com')).send({ proposedDate: '2030-01-15', reason: 'need time' }).expect(201);
    await http().post(`/api/tasks/${t.body.id}/extensions`).set(as('a@x.com')).send({ proposedDate: '2030-01-16', reason: 'again' }).expect(400);
    await http().post(`/api/extensions/${r.body.id}/decide`).set(as('a@x.com')).send({ approve: true }).expect(403);
    await http().post(`/api/extensions/${r.body.id}/decide`).set(as('pooja@x.com')).send({ approve: true }).expect(201);
    const d = await http().get(`/api/tasks/${t.body.id}`).set(as('a@x.com'));
    expect(d.body.dueDate).toMatch(/^2030-01-15/);
    expect(await prisma.notification.count({ where: { userId: a.id, type: 'extension.decided' } })).toBe(1);
  });

  it('recurring generation is idempotent and protected', async () => {
    await http().post('/api/jobs/daily').expect(401);
    await http().post('/api/jobs/daily').set('x-cron-secret', 'wrong-secret-wrong-secre').expect(401);
    const start = new Date().toISOString().slice(0, 10);
    await http().post('/api/tasks').set(as('pooja@x.com')).send({ title: 'Open cafe', startDate: start, assigneeIds: [a.id], recurrence: { frequency: 'DAILY' } }).expect(201);
    const r1 = await http().post('/api/jobs/daily').set('x-cron-secret', 'test-cron-secret-1234567890').expect(200);
    expect(r1.body.recurring.result.created).toBe(8);
    const count = await prisma.task.count({ where: { generatedFromId: { not: null } } });
    await http().post('/api/jobs/daily').set('x-cron-secret', 'test-cron-secret-1234567890').expect(200);
    await prisma.jobRun.deleteMany(); // simulate a lost job ledger: unique constraint must still prevent duplicates
    await http().post('/api/jobs/daily').set('x-cron-secret', 'test-cron-secret-1234567890').expect(200);
    expect(await prisma.task.count({ where: { generatedFromId: { not: null } } })).toBe(count);
    const mine = await http().get('/api/tasks').set(as('a@x.com'));
    expect(mine.body.length).toBe(count); // templates are hidden
  });

  it('deadline reminders are deduped', async () => {
    const soon = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    await http().post('/api/tasks').set(as('pooja@x.com')).send({ title: 'Soon', dueDate: soon, assigneeIds: [a.id] }).expect(201);
    await http().post('/api/jobs/daily').set('x-cron-secret', 'test-cron-secret-1234567890');
    await prisma.jobRun.deleteMany();
    await http().post('/api/jobs/daily').set('x-cron-secret', 'test-cron-secret-1234567890');
    expect(await prisma.notification.count({ where: { userId: a.id, type: 'task.due_soon' } })).toBe(1);
  });

  it('comments: edit history retained, only author edits', async () => {
    const t = await http().post('/api/tasks').set(as('pooja@x.com')).send({ title: 'T', assigneeIds: [a.id], isTeamShared: true }).expect(201);
    const cm = await http().post(`/api/tasks/${t.body.id}/comments`).set(as('a@x.com')).send({ body: 'first' }).expect(201);
    await http().patch(`/api/comments/${cm.body.id}`).set(as('b@x.com')).send({ body: 'hax' }).expect(403);
    await http().patch(`/api/comments/${cm.body.id}`).set(as('a@x.com')).send({ body: 'second' }).expect(200);
    expect(await prisma.taskCommentEdit.count({ where: { commentId: cm.body.id } })).toBe(1);
  });
});
