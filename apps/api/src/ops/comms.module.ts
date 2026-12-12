import { BadRequestException, Body, Controller, Delete, Get, Module, NotFoundException, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { StorageService, ownsKey } from '../storage/storage.module';
import { AdminOnly, CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/auth.types';
import { ZodPipe } from '../common/zod.pipe';
import { day, isAdmin, iso, today } from '../common/util';

const uuid = new ParseUUIDPipe();

@Controller()
export class CommsController {
  constructor(private prisma: PrismaService, private audit: AuditService, private notify: NotificationsService, private storage: StorageService) {}

  // ───── calendar: deadlines, approved leave, events, milestones ─────
  @Get('calendar') async calendar(@CurrentUser() u: AuthUser, @Query('from') from: string, @Query('to') to: string) {
    const parsed = z.object({ from: z.string().date(), to: z.string().date() }).safeParse({ from, to });
    if (!parsed.success) throw new BadRequestException('from and to (YYYY-MM-DD) are required');
    const f = day(from), t = day(to);
    if (t.getTime() - f.getTime() > 93 * 864e5) throw new BadRequestException('Range too large');
    const taskWhere: Prisma.TaskWhereInput = { archivedAt: null, recurrenceRuleId: null, status: { not: 'CANCELLED' }, dueDate: { gte: f, lte: t }, ...(isAdmin(u) ? {} : { OR: [{ assignments: { some: { userId: u.id } } }, { isTeamShared: true, isProposed: false }] }) };
    const [tasks, leave, events] = await Promise.all([
      this.prisma.task.findMany({ where: taskWhere, select: { id: true, title: true, dueDate: true, status: true, assignments: { select: { user: { select: { name: true } } } } } }),
      this.prisma.leaveRequest.findMany({ where: { status: 'APPROVED', startDate: { lte: t }, endDate: { gte: f } }, include: { user: { select: { name: true } } } }),
      this.prisma.calendarEvent.findMany({ where: { startsAt: { gte: f, lte: new Date(t.getTime() + 864e5) } }, orderBy: { startsAt: 'asc' } }),
    ]);
    return {
      items: [
        ...tasks.map((x) => ({ type: 'task', id: x.id, title: x.title, start: iso(x.dueDate!), end: iso(x.dueDate!), status: x.status, who: x.assignments.map((a) => a.user.name) })),
        ...leave.map((x) => ({ type: 'leave', id: x.id, title: `${x.user.name} on leave`, start: iso(x.startDate), end: iso(x.endDate) })),
        ...events.map((x) => ({ type: x.kind === 'MILESTONE' ? 'milestone' : 'event', id: x.id, title: x.title, start: iso(x.startsAt), end: iso(x.endsAt ?? x.startsAt) })),
      ],
    };
  }
  @AdminOnly() @Post('calendar/events') addEvent(@CurrentUser() u: AuthUser, @Body(new ZodPipe(z.object({ title: z.string().trim().min(1).max(200), description: z.string().max(2000).optional(), date: z.string().date(), endDate: z.string().date().optional(), kind: z.enum(['EVENT', 'MILESTONE', 'MEETING']).default('EVENT'), projectId: z.string().uuid().optional() }))) b: any) {
    return this.prisma.calendarEvent.create({ data: { title: b.title, description: b.description, kind: b.kind, projectId: b.projectId, startsAt: day(b.date), endsAt: b.endDate ? day(b.endDate) : undefined, createdById: u.id } });
  }
  @AdminOnly() @Delete('calendar/events/:id') async delEvent(@Param('id', uuid) id: string) { await this.prisma.calendarEvent.delete({ where: { id } }); return { ok: true }; }

  // ───── announcements ─────
  @Get('announcements') announcements() { return this.prisma.announcement.findMany({ where: { archivedAt: null }, include: { author: { select: { name: true } } }, orderBy: [{ isImportant: 'desc' }, { publishedAt: 'desc' }], take: 50 }); }
  @AdminOnly() @Post('announcements') async announce(@CurrentUser() u: AuthUser, @Body(new ZodPipe(z.object({ title: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(10000), isImportant: z.boolean().optional() }))) b: { title: string; body: string; isImportant?: boolean }) {
    const a = await this.prisma.announcement.create({ data: { ...b, authorId: u.id } });
    const users = await this.prisma.user.findMany({ where: { isActive: true, id: { not: u.id } }, select: { id: true } });
    await Promise.all(users.map((x) => this.notify.notify(x.id, 'announcement', b.title, b.body.slice(0, 200), '/', `ann:${a.id}`)));
    return a;
  }
  @AdminOnly() @Post('announcements/:id/archive') async archive(@Param('id', uuid) id: string) { await this.prisma.announcement.update({ where: { id }, data: { archivedAt: new Date() } }); return { ok: true }; }

  // ───── knowledge repository ─────
  @Get('knowledge/categories') kcats() { return this.prisma.knowledgeCategory.findMany({ orderBy: { name: 'asc' } }); }
  @AdminOnly() @Post('knowledge/categories') addKcat(@Body(new ZodPipe(z.object({ name: z.string().trim().min(1) }))) b: { name: string }) { return this.prisma.knowledgeCategory.create({ data: b }); }
  @Get('knowledge') knowledge(@CurrentUser() u: AuthUser, @Query('q') q?: string, @Query('categoryId') categoryId?: string, @Query('projectId') projectId?: string) {
    return this.prisma.knowledgeResource.findMany({
      where: { archivedAt: null, ...(isAdmin(u) ? {} : { adminOnly: false }), ...(categoryId && { categoryId }), ...(projectId && { projectId }), ...(q && { OR: [{ title: { contains: q, mode: 'insensitive' } }, { description: { contains: q, mode: 'insensitive' } }] }) },
      select: { id: true, title: true, description: true, kind: true, url: true, fileName: true, fileMime: true, fileSize: true, adminOnly: true, createdAt: true, category: true, project: { select: { name: true } }, uploadedBy: { select: { name: true } } },
      orderBy: { createdAt: 'desc' }, take: 200,
    });
  }
  @Post('knowledge') async addResource(@CurrentUser() u: AuthUser, @Body(new ZodPipe(z.object({
    title: z.string().trim().min(1).max(200), description: z.string().max(3000).nullish(), categoryId: z.string().uuid().nullish(), projectId: z.string().uuid().nullish(),
    url: z.string().url().max(2000).optional(), fileKey: z.string().optional(), fileName: z.string().max(200).optional(), fileMime: z.string().max(100).optional(), fileSize: z.number().int().positive().optional(), adminOnly: z.boolean().optional(),
  }).refine((d) => !!d.url !== !!d.fileKey, { message: 'Provide either a link or an uploaded file' }))) b: any) {
    if (b.fileKey && !ownsKey(b.fileKey, 'knowledge', u.id)) throw new BadRequestException('Invalid file');
    if (b.url && !/^https?:\/\//i.test(b.url)) throw new BadRequestException('Only http(s) links');
    return this.prisma.knowledgeResource.create({ data: { ...b, kind: b.url ? 'LINK' : 'FILE', adminOnly: isAdmin(u) ? b.adminOnly ?? false : false, uploadedById: u.id } });
  }
  @Get('knowledge/:id/download') async download(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string) {
    const r = await this.prisma.knowledgeResource.findUnique({ where: { id } });
    if (!r || r.archivedAt || (r.adminOnly && !isAdmin(u)) || !r.fileKey) throw new NotFoundException();
    return { url: await this.storage.presignDownload(r.fileKey) };
  }
  @Delete('knowledge/:id') async removeResource(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string) {
    const r = await this.prisma.knowledgeResource.findUnique({ where: { id } });
    if (!r || (!isAdmin(u) && r.uploadedById !== u.id)) throw new NotFoundException();
    await this.prisma.knowledgeResource.update({ where: { id }, data: { archivedAt: new Date() } }); return { ok: true };
  }

  // ───── settings & audit (admin) ─────
  @AdminOnly() @Get('settings') async settings() { return Object.fromEntries((await this.prisma.appSetting.findMany()).map((s) => [s.key, s.value])); }
  @AdminOnly() @Put('settings/:key') async setSetting(@CurrentUser() u: AuthUser, @Param('key') key: string, @Body(new ZodPipe(z.object({ value: z.number().int().min(1).max(365) }))) b: { value: number }) {
    if (!['growth.scaleMax', 'review.intervalDays', 'deadline.reminderDays'].includes(key)) throw new BadRequestException('Unknown setting');
    await this.audit.log(u.id, 'settings.update', 'AppSetting', key, { value: b.value });
    return this.prisma.appSetting.upsert({ where: { key }, update: { value: b.value }, create: { key, value: b.value } });
  }
  @AdminOnly() @Get('audit-logs') audits(@Query('entityType') entityType?: string) { return this.prisma.auditLog.findMany({ where: entityType ? { entityType } : {}, include: { actor: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, take: 200 }); }

  // ───── dashboards ─────
  @Get('dashboard') async dashboard(@CurrentUser() u: AuthUser) {
    const now = today(); const soon = new Date(now.getTime() + 7 * 864e5); const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const base: Prisma.TaskWhereInput = { archivedAt: null, recurrenceRuleId: null, parentId: null };
    if (!isAdmin(u)) {
      const mine: Prisma.TaskWhereInput = { ...base, assignments: { some: { userId: u.id, status: { not: 'CANCELLED' } } } };
      const [assigned, inProgress, completed, overdue, upcoming, minutes, announcements, feedback, goals, balance, recent, achievements] = await Promise.all([
        this.prisma.taskAssignment.count({ where: { userId: u.id, status: 'ASSIGNED' } }),
        this.prisma.taskAssignment.count({ where: { userId: u.id, status: 'IN_PROGRESS' } }),
        this.prisma.taskAssignment.count({ where: { userId: u.id, status: 'COMPLETED' } }),
        this.prisma.task.count({ where: { ...mine, dueDate: { lt: now }, assignments: { some: { userId: u.id, status: { in: ['ASSIGNED', 'IN_PROGRESS'] } } } } }),
        this.prisma.task.findMany({ where: { ...mine, dueDate: { gte: now, lte: soon }, assignments: { some: { userId: u.id, status: { in: ['ASSIGNED', 'IN_PROGRESS'] } } } }, select: { id: true, title: true, dueDate: true, priority: true }, orderBy: { dueDate: 'asc' }, take: 8 }),
        this.prisma.timeEntry.aggregate({ where: { userId: u.id }, _sum: { minutes: true } }),
        this.prisma.announcement.findMany({ where: { archivedAt: null }, orderBy: { publishedAt: 'desc' }, take: 3, select: { id: true, title: true, body: true, publishedAt: true } }),
        this.prisma.feedbackEntry.findMany({ where: { internId: u.id, visibility: 'PUBLISHED' }, orderBy: { feedbackDate: 'desc' }, take: 3, select: { id: true, feedbackDate: true, strengths: true, category: true } }),
        this.prisma.learningGoal.findMany({ where: { userId: u.id, status: { in: ['NOT_STARTED', 'IN_PROGRESS'] } }, take: 5, select: { id: true, title: true, progress: true } }),
        this.prisma.pointTransaction.aggregate({ where: { internId: u.id }, _sum: { amount: true } }),
        this.prisma.pointTransaction.findMany({ where: { internId: u.id }, orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, amount: true, reason: true, createdAt: true } }),
        this.prisma.userAchievement.count({ where: { userId: u.id } }),
      ]);
      return { role: 'INTERN', tasks: { assigned, inProgress, completed, overdue }, upcoming, minutesLogged: minutes._sum.minutes ?? 0, announcements, feedback, goals, points: { balance: balance._sum.amount ?? 0, recent, achievements } };
    }
    const [team, assigned, inProgress, completed, overdue, approaching, pendingLeave, pendingReimb, outstanding, pendingExt, ideas, activity, monthDone, time, recentIdeas] = await Promise.all([
      this.prisma.user.count({ where: { isActive: true, role: { key: { not: 'ADMIN' } } } }),
      this.prisma.task.count({ where: { ...base, status: 'ASSIGNED' } }),
      this.prisma.task.count({ where: { ...base, status: 'IN_PROGRESS' } }),
      this.prisma.task.count({ where: { ...base, status: 'COMPLETED' } }),
      this.prisma.task.count({ where: { ...base, dueDate: { lt: now }, status: { in: ['ASSIGNED', 'IN_PROGRESS'] } } }),
      this.prisma.task.findMany({ where: { ...base, dueDate: { gte: now, lte: soon }, status: { in: ['ASSIGNED', 'IN_PROGRESS'] } }, select: { id: true, title: true, dueDate: true }, orderBy: { dueDate: 'asc' }, take: 8 }),
      this.prisma.leaveRequest.count({ where: { status: 'PENDING' } }),
      this.prisma.reimbursementRequest.count({ where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } } }),
      this.prisma.reimbursementRequest.aggregate({ where: { status: 'APPROVED' }, _sum: { approvedPaise: true, paidPaise: true } }),
      this.prisma.deadlineExtensionRequest.count({ where: { status: 'PENDING' } }),
      this.prisma.idea.count({ where: { status: 'SUBMITTED' } }),
      this.prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 8, select: { id: true, action: true, createdAt: true, actor: { select: { name: true } } } }),
      this.prisma.taskAssignment.count({ where: { status: 'COMPLETED', completedAt: { gte: monthStart } } }),
      this.prisma.timeEntry.groupBy({ by: ['projectId'], _sum: { minutes: true }, where: { workDate: { gte: monthStart } } }),
      this.prisma.idea.findMany({ orderBy: { createdAt: 'desc' }, take: 4, select: { id: true, title: true, status: true, creator: { select: { name: true } } } }),
    ]);
    const projects = await this.prisma.project.findMany({ where: { id: { in: time.map((t) => t.projectId).filter(Boolean) as string[] } }, select: { id: true, name: true } });
    return {
      role: 'ADMIN', team, tasks: { assigned, inProgress, completed, overdue }, approaching,
      approvals: { leave: pendingLeave, reimbursements: pendingReimb, extensions: pendingExt, ideas },
      outstandingPaise: (outstanding._sum.approvedPaise ?? 0) - (outstanding._sum.paidPaise ?? 0), activity, completedThisMonth: monthDone, recentIdeas,
      timeByProject: time.map((t) => ({ project: projects.find((p) => p.id === t.projectId)?.name ?? 'No project', minutes: t._sum.minutes ?? 0 })),
    };
  }
}
@Module({ controllers: [CommsController] })
export class CommsModule {}
