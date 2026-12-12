import { Controller, Headers, HttpCode, Module, Post, UnauthorizedException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';
import { Public } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { TasksModule } from '../tasks/tasks.controller';
import { TasksService } from '../tasks/tasks.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Env } from '../config/env';
import { iso, today } from '../common/util';

@Injectable()
export class JobsService {
  constructor(private prisma: PrismaService, private tasks: TasksService, private notify: NotificationsService) {}

  /** Run `fn` at most once per (job, periodKey). Failed runs may be retried; succeeded ones are skipped. */
  async once<T>(job: string, periodKey: string, fn: () => Promise<T>): Promise<{ skipped: boolean; result?: T }> {
    try { await this.prisma.jobRun.create({ data: { job, periodKey } }); }
    catch (e: any) {
      if (e?.code !== 'P2002') throw e;
      const claimed = await this.prisma.jobRun.updateMany({ where: { job, periodKey, status: 'FAILED' }, data: { status: 'RUNNING', startedAt: new Date() } });
      if (claimed.count !== 1) return { skipped: true };
    }
    try {
      const result = await fn();
      await this.prisma.jobRun.updateMany({ where: { job, periodKey }, data: { status: 'SUCCEEDED', finishedAt: new Date(), detail: result as any } });
      return { skipped: false, result };
    } catch (e) {
      await this.prisma.jobRun.updateMany({ where: { job, periodKey }, data: { status: 'FAILED', finishedAt: new Date(), detail: { error: (e as Error).message } } });
      throw e;
    }
  }

  recurring() { return this.once('recurring-tasks', iso(today()), () => this.tasks.generateRecurring()); }
  async deadlines() {
    const days = Number((await this.prisma.appSetting.findUnique({ where: { key: 'deadline.reminderDays' } }))?.value ?? 2);
    return this.once('deadline-reminders', iso(today()), () => this.tasks.sendDeadlineReminders(today(), days));
  }

  /** Biweekly review reminder to admins: period key = ISO date of the current review window start. */
  async reviewReminders() {
    const days = Number((await this.prisma.appSetting.findUnique({ where: { key: 'review.intervalDays' } }))?.value ?? 14);
    const epoch = Math.floor(today().getTime() / 864e5 / days);
    return this.once('review-reminders', String(epoch), async () => {
      const interns = await this.prisma.user.findMany({ where: { isActive: true, role: { key: 'INTERN' } }, select: { id: true, name: true } });
      const since = new Date(Date.now() - days * 864e5);
      const due: string[] = [];
      for (const i of interns) {
        const recent = await this.prisma.growthAssessment.count({ where: { internId: i.id, createdAt: { gte: since } } });
        if (!recent) due.push(i.name);
      }
      if (due.length) await this.notify.notifyAdmins('review.due', 'Growth reviews due', due.join(', '), '/growth', `review:${epoch}`);
      return { due: due.length };
    });
  }

  /** Monthly report ready notice (previous month). Reports are generated on demand; this just prompts Pooja. */
  async monthlyReport() {
    const d = today(); const prev = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)); const key = iso(prev).slice(0, 7);
    return this.once('monthly-report', key, async () => { await this.notify.notifyAdmins('report.monthly', `Monthly report for ${key} is ready`, undefined, `/reports?month=${key}`, `monthly:${key}`); return { month: key }; });
  }
}

@Controller('jobs')
export class JobsController {
  constructor(private jobs: JobsService, private cfg: ConfigService<Env, true>) {}
  private auth(secret?: string) {
    const expected = this.cfg.get('CRON_SECRET', { infer: true });
    if (!expected || !secret) throw new UnauthorizedException();
    const a = Buffer.from(secret); const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new UnauthorizedException();
  }
  @Public() @Post('daily') @HttpCode(200)
  async daily(@Headers('x-cron-secret') s?: string) {
    this.auth(s);
    // Each step is independent: one failure never blocks the others.
    const out: Record<string, unknown> = {};
    for (const [k, fn] of Object.entries({ recurring: () => this.jobs.recurring(), deadlines: () => this.jobs.deadlines(), reviews: () => this.jobs.reviewReminders(), monthly: () => this.jobs.monthlyReport() })) {
      try { out[k] = await fn(); } catch (e) { out[k] = { error: (e as Error).message }; }
    }
    return out;
  }
}

@Module({ imports: [TasksModule], controllers: [JobsController], providers: [JobsService] })
export class JobsModule {}
