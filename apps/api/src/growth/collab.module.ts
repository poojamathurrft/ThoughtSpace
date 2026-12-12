import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AdminOnly, CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/auth.types';
import { ZodPipe } from '../common/zod.pipe';
import { dayOrNull, isAdmin } from '../common/util';

const uuid = new ParseUUIDPipe();
const ideaSchema = z.object({ title: z.string().trim().min(1).max(200), description: z.string().trim().min(1).max(10000), projectId: z.string().uuid().nullish(), activityId: z.string().uuid().nullish() });
const ideaAdmin = z.object({ status: z.enum(['SUBMITTED', 'UNDER_CONSIDERATION', 'ACCEPTED', 'REJECTED', 'IMPLEMENTED']).optional(), implementationNotes: z.string().max(10000).nullish() });
const fbSchema = z.object({
  internId: z.string().uuid(), type: z.enum(['DEVELOPMENTAL', 'FORMAL_EVALUATION']).default('DEVELOPMENTAL'), category: z.string().max(80).nullish(), feedbackDate: z.string().date(),
  strengths: z.string().max(5000).nullish(), improvements: z.string().max(5000).nullish(), comments: z.string().max(10000).nullish(), nextSteps: z.string().max(5000).nullish(),
  taskId: z.string().uuid().nullish(), projectId: z.string().uuid().nullish(), activityId: z.string().uuid().nullish(), publish: z.boolean().optional(),
});

@Controller()
export class CollabController {
  constructor(private prisma: PrismaService, private audit: AuditService, private notify: NotificationsService) {}

  // ───── ideas ─────
  @Get('ideas') ideas(@Query('status') status?: string) {
    return this.prisma.idea.findMany({ where: status ? { status: status as any } : {}, include: { creator: { select: { id: true, name: true } }, project: { select: { name: true } }, contributors: { include: { user: { select: { id: true, name: true } } } }, _count: { select: { comments: true } } }, orderBy: { createdAt: 'desc' }, take: 200 });
  }
  @Get('ideas/:id') async idea(@Param('id', uuid) id: string) {
    const i = await this.prisma.idea.findUnique({ where: { id }, include: { creator: { select: { id: true, name: true } }, project: { select: { name: true } }, contributors: { include: { user: { select: { id: true, name: true } } } }, comments: { include: { author: { select: { id: true, name: true } } }, orderBy: { createdAt: 'asc' } }, pointTx: { select: { id: true, amount: true, internId: true } } } });
    if (!i) throw new NotFoundException(); return i;
  }
  @Post('ideas') async addIdea(@CurrentUser() u: AuthUser, @Body(new ZodPipe(ideaSchema)) b: z.infer<typeof ideaSchema>) {
    const i = await this.prisma.idea.create({ data: { ...b, creatorId: u.id, contributors: { create: { userId: u.id } } } });
    if (!isAdmin(u)) await this.notify.notifyAdmins('idea.submitted', `${u.name} shared an idea`, i.title, `/ideas/${i.id}`);
    return i;
  }
  @Patch('ideas/:id') async editIdea(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(ideaSchema.partial().merge(ideaAdmin))) b: Record<string, any>) {
    const i = await this.prisma.idea.findUnique({ where: { id } }); if (!i) throw new NotFoundException();
    const { status, implementationNotes, ...content } = b;
    if (!isAdmin(u) && (status !== undefined || implementationNotes !== undefined)) throw new ForbiddenException('Only the administrator reviews ideas');
    if (!isAdmin(u) && i.creatorId !== u.id) throw new ForbiddenException();
    const r = await this.prisma.idea.update({ where: { id }, data: { ...content, status, implementationNotes } });
    if (status && status !== i.status) { await this.notify.notify(i.creatorId, 'idea.status', `Your idea is now ${status.replace('_', ' ').toLowerCase()}`, i.title, `/ideas/${id}`); await this.audit.log(u.id, 'idea.status', 'Idea', id, { status }); }
    return r;
  }
  @Post('ideas/:id/comments') async comment(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(z.object({ body: z.string().trim().min(1).max(5000), parentId: z.string().uuid().optional() }))) b: { body: string; parentId?: string }) {
    const i = await this.prisma.idea.findUnique({ where: { id } }); if (!i) throw new NotFoundException();
    const c = await this.prisma.ideaComment.create({ data: { ideaId: id, authorId: u.id, ...b }, include: { author: { select: { id: true, name: true } } } });
    if (i.creatorId !== u.id) await this.notify.notify(i.creatorId, 'idea.comment', `${u.name} commented on your idea`, i.title, `/ideas/${id}`);
    return c;
  }
  @AdminOnly() @Post('ideas/:id/contributors/:userId') addContrib(@Param('id', uuid) id: string, @Param('userId', uuid) userId: string) {
    return this.prisma.ideaContributor.upsert({ where: { ideaId_userId: { ideaId: id, userId } }, update: {}, create: { ideaId: id, userId } });
  }
  @AdminOnly() @Delete('ideas/:id/contributors/:userId') async rmContrib(@Param('id', uuid) id: string, @Param('userId', uuid) userId: string) { await this.prisma.ideaContributor.deleteMany({ where: { ideaId: id, userId } }); return { ok: true }; }

  // ───── feedback ─────
  @AdminOnly() @Post('feedback') async addFb(@CurrentUser() u: AuthUser, @Body(new ZodPipe(fbSchema)) b: z.infer<typeof fbSchema>) {
    const { publish, feedbackDate, ...rest } = b;
    const f = await this.prisma.feedbackEntry.create({ data: { ...rest, feedbackDate: dayOrNull(feedbackDate)!, authorId: u.id, visibility: publish ? 'PUBLISHED' : 'DRAFT', publishedAt: publish ? new Date() : null } });
    if (publish) await this.notify.notify(b.internId, 'feedback.published', 'New feedback from Pooja', undefined, '/feedback');
    return f;
  }
  @AdminOnly() @Patch('feedback/:id') async editFb(@Param('id', uuid) id: string, @Body(new ZodPipe(fbSchema.omit({ internId: true, publish: true }).partial())) b: Record<string, any>) {
    const f = await this.prisma.feedbackEntry.findUnique({ where: { id } }); if (!f) throw new NotFoundException();
    if (f.visibility === 'PUBLISHED') throw new BadRequestException('Published feedback cannot be edited');
    const { feedbackDate, ...rest } = b;
    return this.prisma.feedbackEntry.update({ where: { id }, data: { ...rest, feedbackDate: dayOrNull(feedbackDate) ?? undefined } });
  }
  @AdminOnly() @Post('feedback/:id/publish') async pubFb(@Param('id', uuid) id: string) {
    const f = await this.prisma.feedbackEntry.findUnique({ where: { id } }); if (!f) throw new NotFoundException();
    if (f.visibility === 'PUBLISHED') throw new BadRequestException('Already published');
    await this.prisma.feedbackEntry.update({ where: { id }, data: { visibility: 'PUBLISHED', publishedAt: new Date() } });
    await this.notify.notify(f.internId, 'feedback.published', 'New feedback from Pooja', undefined, '/feedback');
    return { ok: true };
  }
  /** Interns only ever receive PUBLISHED feedback addressed to them. */
  @Get('feedback') list(@CurrentUser() u: AuthUser, @Query('internId') internId?: string) {
    if (!isAdmin(u) && internId && internId !== u.id) throw new ForbiddenException();
    return this.prisma.feedbackEntry.findMany({
      where: isAdmin(u) ? (internId ? { internId } : {}) : { internId: u.id, visibility: 'PUBLISHED' },
      include: { responses: { include: { author: { select: { name: true } } }, orderBy: { createdAt: 'asc' } }, intern: { select: { name: true } } }, orderBy: { feedbackDate: 'desc' }, take: 200,
    });
  }
  @Post('feedback/:id/responses') async respond(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(z.object({ body: z.string().trim().min(1).max(5000) }))) b: { body: string }) {
    const f = await this.prisma.feedbackEntry.findUnique({ where: { id } });
    if (!f || (!isAdmin(u) && (f.internId !== u.id || f.visibility !== 'PUBLISHED'))) throw new NotFoundException();
    const r = await this.prisma.feedbackResponse.create({ data: { feedbackId: id, authorId: u.id, body: b.body } });
    if (!isAdmin(u)) await this.notify.notifyAdmins('feedback.response', `${u.name} responded to feedback`, undefined, '/feedback');
    return r;
  }
  @AdminOnly() @Get('feedback/trends/:internId') async trends(@Param('internId', uuid) internId: string) {
    const rows = await this.prisma.feedbackEntry.findMany({ where: { internId, visibility: 'PUBLISHED' }, select: { feedbackDate: true, category: true, type: true }, orderBy: { feedbackDate: 'asc' } });
    const byMonth: Record<string, number> = {}; for (const r of rows) { const k = r.feedbackDate.toISOString().slice(0, 7); byMonth[k] = (byMonth[k] ?? 0) + 1; }
    return { byMonth: Object.entries(byMonth).map(([month, count]) => ({ month, count })) };
  }

  // ───── private admin notes: NEVER reachable by non-admins ─────
  @AdminOnly() @Get('admin-notes') notes(@Query('internId', uuid) internId: string) { return this.prisma.privateAdminNote.findMany({ where: { internId }, orderBy: { createdAt: 'desc' } }); }
  @AdminOnly() @Post('admin-notes') addNote(@CurrentUser() u: AuthUser, @Body(new ZodPipe(z.object({ internId: z.string().uuid(), body: z.string().trim().min(1).max(10000) }))) b: { internId: string; body: string }) { return this.prisma.privateAdminNote.create({ data: { ...b, authorId: u.id } }); }
}

@Module({ controllers: [CollabController] })
export class CollabModule {}
