import { BadRequestException, Body, Controller, ForbiddenException, Get, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AdminOnly, CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/auth.types';
import { ZodPipe } from '../common/zod.pipe';
import { isAdmin } from '../common/util';

type Tx = Prisma.TransactionClient;

@Injectable()
export class PointsService {
  constructor(private prisma: PrismaService, private audit: AuditService, private notify: NotificationsService) {}

  /** Serialises all balance-changing operations per user (prevents double-spend races). */
  private async lock(tx: Tx, userId: string) { await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`; }
  private async balanceIn(tx: Tx, userId: string) { return (await tx.pointTransaction.aggregate({ where: { internId: userId }, _sum: { amount: true } }))._sum.amount ?? 0; }
  balance(userId: string) { return this.balanceIn(this.prisma, userId); }
  /** Lifetime = sum of AWARD transactions only (not reduced by deductions/redemptions). Used for achievements. */
  private async lifetimeIn(tx: Tx, userId: string) { return (await tx.pointTransaction.aggregate({ where: { internId: userId, type: 'AWARD' }, _sum: { amount: true } }))._sum.amount ?? 0; }

  async award(actor: AuthUser, d: { internId: string; amount: number; reason: string; categoryId?: string; description?: string; taskId?: string; projectId?: string; ideaId?: string; activityId?: string }) {
    const target = await this.prisma.user.findUnique({ where: { id: d.internId }, include: { role: true } });
    if (!target || !target.isActive || target.role.key === 'ADMIN') throw new BadRequestException('Points can only go to active team members');
    const tx = await this.prisma.$transaction(async (t) => {
      await this.lock(t, d.internId);
      return t.pointTransaction.create({ data: { ...d, type: d.amount > 0 ? 'AWARD' : 'DEDUCTION', createdById: actor.id } });
    });
    await this.audit.log(actor.id, d.amount > 0 ? 'points.award' : 'points.deduct', 'PointTransaction', tx.id, { amount: d.amount });
    await this.notify.notify(d.internId, 'points.changed', `${d.amount > 0 ? '+' : ''}${d.amount} points`, d.reason, '/points');
    await this.evaluateAchievements(d.internId);
    return tx;
  }

  async reverse(actor: AuthUser, id: string, reason: string) {
    const orig = await this.prisma.pointTransaction.findUnique({ where: { id } });
    if (!orig) throw new NotFoundException();
    if (orig.type === 'REVERSAL' || orig.type === 'REDEMPTION') throw new BadRequestException('This transaction type cannot be reversed here');
    try {
      const rev = await this.prisma.$transaction(async (t) => { await this.lock(t, orig.internId); return t.pointTransaction.create({ data: { internId: orig.internId, amount: -orig.amount, type: 'REVERSAL', reason, reversesId: id, createdById: actor.id } }); });
      await this.audit.log(actor.id, 'points.reverse', 'PointTransaction', rev.id, { reverses: id });
      return rev;
    } catch (e: any) { if (e?.code === 'P2002') throw new BadRequestException('Already reversed'); throw e; }
  }

  ledger(actor: AuthUser, internId: string) {
    if (!isAdmin(actor) && actor.id !== internId) throw new ForbiddenException();
    return this.prisma.pointTransaction.findMany({ where: { internId }, include: { category: true, createdBy: { select: { name: true } }, task: { select: { id: true, title: true } }, idea: { select: { id: true, title: true } } }, orderBy: { createdAt: 'desc' }, take: 200 });
  }

  async wallet(userId: string) {
    const [balance, recent, redemptions, achievements, rewards, lifetime] = await Promise.all([
      this.balance(userId),
      this.prisma.pointTransaction.findMany({ where: { internId: userId }, orderBy: { createdAt: 'desc' }, take: 20, include: { category: true } }),
      this.prisma.rewardRedemption.findMany({ where: { userId }, include: { reward: true }, orderBy: { createdAt: 'desc' } }),
      this.prisma.userAchievement.findMany({ where: { userId }, include: { reward: true }, orderBy: { unlockedAt: 'desc' } }),
      this.prisma.reward.findMany({ where: { isAvailable: true }, orderBy: { createdAt: 'asc' } }),
      this.lifetimeIn(this.prisma, userId),
    ]);
    return { balance, lifetime, recent, redemptions, achievements, rewards };
  }

  async leaderboard() {
    const interns = await this.prisma.user.findMany({ where: { isActive: true, role: { key: 'INTERN' } }, select: { id: true, name: true } });
    const since = new Date(Date.now() - 30 * 864e5);
    const rows = await Promise.all(interns.map(async (u) => ({
      id: u.id, name: u.name, balance: await this.balance(u.id),
      recent: (await this.prisma.pointTransaction.aggregate({ where: { internId: u.id, createdAt: { gte: since } }, _sum: { amount: true } }))._sum.amount ?? 0,
    })));
    const costs = (await this.prisma.reward.findMany({ where: { isAvailable: true, kind: 'REDEEMABLE', pointCost: { not: null } }, select: { name: true, pointCost: true }, orderBy: { pointCost: 'asc' } }));
    return rows.sort((a, b) => b.balance - a.balance).map((r) => { const next = costs.find((c) => c.pointCost! > r.balance); return { ...r, nextReward: next ? { name: next.name, cost: next.pointCost } : null }; });
  }

  async redeem(actor: AuthUser, rewardId: string) {
    const reward = await this.prisma.reward.findUnique({ where: { id: rewardId } });
    if (!reward || !reward.isAvailable || reward.kind !== 'REDEEMABLE' || !reward.pointCost) throw new NotFoundException();
    const red = await this.prisma.$transaction(async (t) => {
      await this.lock(t, actor.id);
      if (await this.balanceIn(t, actor.id) < reward.pointCost!) throw new BadRequestException('Not enough points');
      const r = await t.rewardRedemption.create({ data: { rewardId, userId: actor.id, pointsSpent: reward.pointCost! } });
      await t.pointTransaction.create({ data: { internId: actor.id, amount: -reward.pointCost!, type: 'REDEMPTION', reason: `Redeemed: ${reward.name}`, redemptionId: r.id, createdById: actor.id } });
      return r;
    });
    await this.notify.notifyAdmins('reward.redeemed', `${actor.name} redeemed ${reward.name}`, undefined, '/points');
    return red;
  }

  async decideRedemption(actor: AuthUser, id: string, d: { status: 'FULFILLED' | 'CANCELLED'; note?: string }) {
    const r = await this.prisma.rewardRedemption.findUnique({ where: { id }, include: { reward: true } });
    if (!r) throw new NotFoundException();
    if (r.status !== 'REQUESTED') throw new BadRequestException('Already decided');
    await this.prisma.$transaction(async (t) => {
      await this.lock(t, r.userId);
      await t.rewardRedemption.update({ where: { id }, data: { status: d.status, note: d.note, fulfilledAt: d.status === 'FULFILLED' ? new Date() : null } });
      if (d.status === 'CANCELLED') { // refund through the ledger; original row is never touched
        const orig = await t.pointTransaction.findFirstOrThrow({ where: { redemptionId: id, type: 'REDEMPTION' } });
        await t.pointTransaction.create({ data: { internId: r.userId, amount: r.pointsSpent, type: 'REVERSAL', reason: `Refund: ${r.reward.name}`, reversesId: orig.id, redemptionId: id, createdById: actor.id } });
      }
    });
    await this.notify.notify(r.userId, 'reward.decided', `Reward ${d.status === 'FULFILLED' ? 'ready' : 'cancelled'}: ${r.reward.name}`, d.note, '/points');
    await this.audit.log(actor.id, `redemption.${d.status.toLowerCase()}`, 'RewardRedemption', id);
    return { ok: true };
  }

  /** Unlock achievements whose threshold (lifetime awarded points) is reached. Deducts only when Pooja configured deductOnUnlock. */
  async evaluateAchievements(userId: string) {
    const lifetime = await this.lifetimeIn(this.prisma, userId);
    const due = await this.prisma.reward.findMany({ where: { kind: 'ACHIEVEMENT', isAvailable: true, threshold: { lte: lifetime }, unlocks: { none: { userId } } } });
    for (const r of due) {
      try {
        await this.prisma.$transaction(async (t) => {
          await t.userAchievement.create({ data: { rewardId: r.id, userId } });
          if (r.deductOnUnlock && r.pointCost) { await this.lock(t, userId); await t.pointTransaction.create({ data: { internId: userId, amount: -r.pointCost, type: 'REDEMPTION', reason: `Achievement cost: ${r.name}`, createdById: userId } }); }
        });
        await this.notify.notify(userId, 'achievement.unlocked', `Achievement unlocked: ${r.name}`, r.description ?? undefined, '/points');
      } catch (e: any) { if (e?.code !== 'P2002') throw e; }
    }
  }
}

const rewardSchema = z.object({
  kind: z.enum(['REDEEMABLE', 'ACHIEVEMENT']), name: z.string().trim().min(1).max(120), description: z.string().max(1000).nullish(),
  pointCost: z.number().int().positive().nullish(), threshold: z.number().int().positive().nullish(), deductOnUnlock: z.boolean().optional(), conditions: z.string().max(1000).nullish(), isAvailable: z.boolean().optional(),
}).refine((r) => (r.kind === 'REDEEMABLE' ? !!r.pointCost : !!r.threshold), { message: 'Redeemable rewards need pointCost; achievements need threshold' });
const awardSchema = z.object({
  internId: z.string().uuid(), amount: z.number().int().min(-10000).max(10000).refine((n) => n !== 0, 'Amount cannot be zero'), reason: z.string().trim().min(2).max(300),
  categoryId: z.string().uuid().optional(), description: z.string().max(2000).optional(), taskId: z.string().uuid().optional(), projectId: z.string().uuid().optional(), ideaId: z.string().uuid().optional(), activityId: z.string().uuid().optional(),
});
const uuid = new ParseUUIDPipe();

@Controller()
export class PointsController {
  constructor(private points: PointsService, private prisma: PrismaService) {}
  @AdminOnly() @Post('points') award(@CurrentUser() u: AuthUser, @Body(new ZodPipe(awardSchema)) b: z.infer<typeof awardSchema>) { return this.points.award(u, b); }
  @AdminOnly() @Post('points/:id/reverse') reverse(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(z.object({ reason: z.string().trim().min(2).max(300) }))) b: { reason: string }) { return this.points.reverse(u, id, b.reason); }
  @Get('points/wallet') wallet(@CurrentUser() u: AuthUser, @Query('userId') userId?: string) { if (userId && userId !== u.id && !isAdmin(u)) throw new ForbiddenException(); return this.points.wallet(userId ?? u.id); }
  @Get('points/ledger/:internId') ledger(@CurrentUser() u: AuthUser, @Param('internId', uuid) id: string) { return this.points.ledger(u, id); }
  @Get('points/leaderboard') board() { return this.points.leaderboard(); }
  @Get('point-categories') cats() { return this.prisma.pointCategory.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }); }
  @AdminOnly() @Post('point-categories') addCat(@Body(new ZodPipe(z.object({ name: z.string().trim().min(1).max(80) }))) b: { name: string }) { return this.prisma.pointCategory.create({ data: b }); }

  @Get('rewards') rewards(@CurrentUser() u: AuthUser) { return this.prisma.reward.findMany({ where: isAdmin(u) ? {} : { isAvailable: true }, orderBy: { createdAt: 'asc' } }); }
  @AdminOnly() @Post('rewards') addReward(@Body(new ZodPipe(rewardSchema)) b: z.infer<typeof rewardSchema>) { return this.prisma.reward.create({ data: b as any }); }
  @AdminOnly() @Patch('rewards/:id') editReward(@Param('id', uuid) id: string, @Body(new ZodPipe(z.object({ name: z.string().optional(), description: z.string().nullish(), pointCost: z.number().int().positive().nullish(), threshold: z.number().int().positive().nullish(), isAvailable: z.boolean().optional(), conditions: z.string().nullish(), deductOnUnlock: z.boolean().optional() }))) b: object) { return this.prisma.reward.update({ where: { id }, data: b }); }
  @Post('rewards/:id/redeem') redeem(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string) { return this.points.redeem(u, id); }
  @AdminOnly() @Get('redemptions') redemptions(@Query('status') status?: string) { return this.prisma.rewardRedemption.findMany({ where: status ? { status: status as any } : {}, include: { reward: true, user: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, take: 100 }); }
  @AdminOnly() @Post('redemptions/:id/decide') decide(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(z.object({ status: z.enum(['FULFILLED', 'CANCELLED']), note: z.string().max(500).optional() }))) b: { status: 'FULFILLED' | 'CANCELLED'; note?: string }) { return this.points.decideRedemption(u, id, b); }
}

@Module({ controllers: [PointsController], providers: [PointsService], exports: [PointsService] })
export class PointsModule {}
