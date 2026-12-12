import { BadRequestException, Body, Controller, ForbiddenException, Get, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AdminOnly, CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/auth.types';
import { ZodPipe } from '../common/zod.pipe';
import { dayOrNull, isAdmin } from '../common/util';

const uuid = new ParseUUIDPipe();
const date = z.string().date();
const dimSchema = z.object({ name: z.string().trim().min(1).max(100), description: z.string().max(2000).nullish(), expectations: z.string().max(2000).nullish(), isActive: z.boolean().optional() });
const skillSchema = z.object({ name: z.string().trim().min(1).max(100), dimensionId: z.string().uuid().nullish(), description: z.string().max(2000).nullish(), expectations: z.string().max(2000).nullish(), criteria: z.string().max(2000).nullish(), isActive: z.boolean().optional() });
const goalSchema = z.object({ title: z.string().trim().min(1).max(200), description: z.string().max(3000).nullish(), skillId: z.string().uuid().nullish(), targetDate: date.nullish(), userId: z.string().uuid().optional() });
const goalPatch = z.object({ title: z.string().trim().min(1).max(200).optional(), description: z.string().max(3000).nullish(), status: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'DROPPED']).optional(), progress: z.number().int().min(0).max(100).optional(), targetDate: date.nullish() });
const actSchema = z.object({ title: z.string().trim().min(1).max(200), description: z.string().max(3000).nullish(), categoryId: z.string().uuid().nullish(), activityDate: date.nullish(), location: z.string().max(200).nullish(), projectId: z.string().uuid().nullish(), goalId: z.string().uuid().nullish(), notes: z.string().max(5000).nullish(), status: z.enum(['PROPOSED', 'PLANNED', 'COMPLETED', 'CANCELLED']).optional(), userId: z.string().uuid().optional() });
const assessSchema = z.object({
  internId: z.string().uuid(), periodStart: date, periodEnd: date, strengths: z.string().max(5000).nullish(), weaknesses: z.string().max(5000).nullish(), skillsDeveloping: z.string().max(5000).nullish(),
  skillsImproved: z.string().max(5000).nullish(), improvementAreas: z.string().max(5000).nullish(), nextSteps: z.string().max(5000).nullish(), publish: z.boolean().optional(),
  scores: z.array(z.object({ skillId: z.string().uuid(), level: z.number().int().min(0), comment: z.string().max(1000).nullish() })).default([]),
});

@Controller()
export class GrowthController {
  constructor(private prisma: PrismaService, private audit: AuditService, private notify: NotificationsService) {}

  private async scaleMax() { return Number((await this.prisma.appSetting.findUnique({ where: { key: 'growth.scaleMax' } }))?.value ?? 5); }
  private owner(u: AuthUser, userId?: string) { const id = userId ?? u.id; if (id !== u.id && !isAdmin(u)) throw new ForbiddenException(); return id; }

  // dimensions & skills (configurable by Pooja)
  @Get('growth/dimensions') dims() { return this.prisma.growthDimension.findMany({ where: { isActive: true }, include: { skills: { where: { isActive: true } } }, orderBy: { sortOrder: 'asc' } }); }
  @AdminOnly() @Post('growth/dimensions') addDim(@Body(new ZodPipe(dimSchema)) b: z.infer<typeof dimSchema>) { return this.prisma.growthDimension.create({ data: b as any }); }
  @AdminOnly() @Patch('growth/dimensions/:id') editDim(@Param('id', uuid) id: string, @Body(new ZodPipe(dimSchema.partial())) b: object) { return this.prisma.growthDimension.update({ where: { id }, data: b }); }
  @Get('growth/skills') skills() { return this.prisma.skill.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }); }
  @AdminOnly() @Post('growth/skills') addSkill(@Body(new ZodPipe(skillSchema)) b: z.infer<typeof skillSchema>) { return this.prisma.skill.create({ data: b as any }); }
  @AdminOnly() @Patch('growth/skills/:id') editSkill(@Param('id', uuid) id: string, @Body(new ZodPipe(skillSchema.partial())) b: object) { return this.prisma.skill.update({ where: { id }, data: b }); }
  @Get('growth/settings') async settings() { return { scaleMax: await this.scaleMax() }; }

  // goals
  @Get('goals') goals(@CurrentUser() u: AuthUser, @Query('userId') userId?: string) {
    return this.prisma.learningGoal.findMany({ where: isAdmin(u) && !userId ? {} : { userId: this.owner(u, userId) }, include: { skill: true, user: { select: { name: true } } }, orderBy: { createdAt: 'desc' } });
  }
  @Post('goals') async addGoal(@CurrentUser() u: AuthUser, @Body(new ZodPipe(goalSchema)) b: z.infer<typeof goalSchema>) {
    const userId = this.owner(u, b.userId);
    const { userId: _u, targetDate, ...rest } = b;
    const g = await this.prisma.learningGoal.create({ data: { ...rest, userId, targetDate: dayOrNull(targetDate) ?? undefined, recommendedById: isAdmin(u) && userId !== u.id ? u.id : undefined } });
    if (userId !== u.id) await this.notify.notify(userId, 'goal.recommended', `New learning goal: ${g.title}`, undefined, '/learning');
    return g;
  }
  @Patch('goals/:id') async editGoal(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(goalPatch)) b: z.infer<typeof goalPatch>) {
    const g = await this.prisma.learningGoal.findUnique({ where: { id } }); if (!g) throw new NotFoundException(); this.owner(u, g.userId);
    const { targetDate, ...rest } = b;
    return this.prisma.learningGoal.update({ where: { id }, data: { ...rest, targetDate: dayOrNull(targetDate) } });
  }

  // activities
  @Get('activity-categories') acats() { return this.prisma.activityCategory.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }); }
  @AdminOnly() @Post('activity-categories') addAcat(@Body(new ZodPipe(z.object({ name: z.string().trim().min(1) }))) b: { name: string }) { return this.prisma.activityCategory.create({ data: b }); }
  @Get('activities') activities(@CurrentUser() u: AuthUser, @Query('userId') userId?: string) {
    return this.prisma.learningActivity.findMany({ where: isAdmin(u) && !userId ? {} : { userId: this.owner(u, userId) }, include: { category: true, project: { select: { name: true } }, user: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, take: 200 });
  }
  @Post('activities') async addAct(@CurrentUser() u: AuthUser, @Body(new ZodPipe(actSchema)) b: z.infer<typeof actSchema>) {
    const userId = this.owner(u, b.userId); const assigned = isAdmin(u) && userId !== u.id;
    const { userId: _u, activityDate, ...rest } = b;
    const a = await this.prisma.learningActivity.create({ data: { ...rest, userId, activityDate: dayOrNull(activityDate) ?? undefined, assignedById: assigned ? u.id : undefined, status: rest.status ?? (assigned ? 'PLANNED' : 'PROPOSED') } });
    if (assigned) await this.notify.notify(userId, 'activity.assigned', `Learning activity: ${a.title}`, undefined, '/growth');
    return a;
  }
  @Patch('activities/:id') async editAct(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(actSchema.omit({ userId: true }).partial())) b: Partial<z.infer<typeof actSchema>>) {
    const a = await this.prisma.learningActivity.findUnique({ where: { id } }); if (!a) throw new NotFoundException(); this.owner(u, a.userId);
    const { activityDate, ...rest } = b;
    return this.prisma.learningActivity.update({ where: { id }, data: { ...rest, activityDate: dayOrNull(activityDate) } });
  }

  // assessments: drafts editable by admin, PUBLISHED are immutable (new review = new row)
  @AdminOnly() @Post('assessments') async createAssessment(@CurrentUser() u: AuthUser, @Body(new ZodPipe(assessSchema)) b: z.infer<typeof assessSchema>) {
    const max = await this.scaleMax();
    if (b.scores.some((s) => s.level > max)) throw new BadRequestException(`Level must be 0–${max}`);
    if (new Set(b.scores.map((s) => s.skillId)).size !== b.scores.length) throw new BadRequestException('Duplicate skill');
    const { scores, publish, periodStart, periodEnd, ...rest } = b;
    const a = await this.prisma.growthAssessment.create({ data: { ...rest, periodStart: dayOrNull(periodStart)!, periodEnd: dayOrNull(periodEnd)!, authorId: u.id, status: publish ? 'PUBLISHED' : 'DRAFT', publishedAt: publish ? new Date() : null, scores: { create: scores } }, include: { scores: true } });
    if (publish) await this.notify.notify(b.internId, 'assessment.published', 'Your growth review is ready', undefined, '/growth');
    await this.audit.log(u.id, 'assessment.create', 'GrowthAssessment', a.id);
    return a;
  }
  @AdminOnly() @Post('assessments/:id/publish') async publish(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string) {
    const a = await this.prisma.growthAssessment.findUnique({ where: { id } }); if (!a) throw new NotFoundException();
    if (a.status === 'PUBLISHED') throw new BadRequestException('Already published');
    await this.prisma.growthAssessment.update({ where: { id }, data: { status: 'PUBLISHED', publishedAt: new Date() } });
    await this.notify.notify(a.internId, 'assessment.published', 'Your growth review is ready', undefined, '/growth');
    await this.audit.log(u.id, 'assessment.publish', 'GrowthAssessment', id);
    return { ok: true };
  }
  @AdminOnly() @Patch('assessments/:id') async editDraft(@Param('id', uuid) id: string, @Body(new ZodPipe(assessSchema.omit({ internId: true, publish: true, scores: true }).partial())) b: Record<string, any>) {
    const a = await this.prisma.growthAssessment.findUnique({ where: { id } }); if (!a) throw new NotFoundException();
    if (a.status === 'PUBLISHED') throw new BadRequestException('Published assessments are immutable');
    const { periodStart, periodEnd, ...rest } = b;
    return this.prisma.growthAssessment.update({ where: { id }, data: { ...rest, periodStart: dayOrNull(periodStart) ?? undefined, periodEnd: dayOrNull(periodEnd) ?? undefined } });
  }
  @Get('assessments') list(@CurrentUser() u: AuthUser, @Query('internId') internId?: string) {
    const id = this.owner(u, internId);
    return this.prisma.growthAssessment.findMany({ where: { ...(isAdmin(u) && !internId ? {} : { internId: id }), ...(isAdmin(u) ? {} : { status: 'PUBLISHED' }) }, include: { scores: { include: { skill: true } }, intern: { select: { name: true } } }, orderBy: { periodEnd: 'desc' } });
  }
  /** Per-skill level history from PUBLISHED assessments + goal/activity counts. No synthetic score. */
  @Get('growth/progress/:internId') async progress(@CurrentUser() u: AuthUser, @Param('internId', uuid) internId: string) {
    this.owner(u, internId);
    const [as, goals, acts] = await Promise.all([
      this.prisma.growthAssessment.findMany({ where: { internId, status: 'PUBLISHED' }, include: { scores: { include: { skill: true } } }, orderBy: { periodEnd: 'asc' } }),
      this.prisma.learningGoal.groupBy({ by: ['status'], where: { userId: internId }, _count: true }),
      this.prisma.learningActivity.groupBy({ by: ['status'], where: { userId: internId }, _count: true }),
    ]);
    const skills = new Map<string, { skillId: string; name: string; history: { date: string; level: number }[] }>();
    for (const a of as) for (const s of a.scores) { const e = skills.get(s.skillId) ?? { skillId: s.skillId, name: s.skill.name, history: [] }; e.history.push({ date: a.periodEnd.toISOString().slice(0, 10), level: s.level }); skills.set(s.skillId, e); }
    return { skills: [...skills.values()], latest: as.at(-1) ?? null, goals: goals.map((g) => ({ status: g.status, count: g._count })), activities: acts.map((g) => ({ status: g.status, count: g._count })), scaleMax: await this.scaleMax() };
  }
}

@Module({ controllers: [GrowthController] })
export class GrowthModule {}
