import { BadRequestException, Body, Controller, ForbiddenException, Get, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { StorageService, ownsKey } from '../storage/storage.module';
import { AdminOnly, CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/auth.types';
import { ZodPipe } from '../common/zod.pipe';
import { day, isAdmin } from '../common/util';

const uuid = new ParseUUIDPipe();
const createSchema = z.object({
  title: z.string().trim().min(1).max(200), categoryId: z.string().uuid().nullish(), projectId: z.string().uuid().nullish(),
  amountPaise: z.number().int().positive().max(100_000_000), expenseDate: z.string().date(), description: z.string().max(2000).nullish(),
  receiptKey: z.string().min(1), receiptName: z.string().max(200).optional(), receiptMime: z.string().max(100).optional(),
});
const decideSchema = z.object({ approve: z.boolean(), note: z.string().max(2000).optional() }).refine((d) => d.approve || !!d.note?.trim(), { message: 'A note is required when rejecting', path: ['note'] });
const paySchema = z.object({ method: z.enum(['CASH', 'UPI']), reference: z.string().max(100).optional(), paidOn: z.string().date(), amountPaise: z.number().int().positive().optional() })
  .refine((d) => d.method !== 'UPI' || !!d.reference?.trim(), { message: 'UPI reference is required', path: ['reference'] });

const include = { requester: { select: { id: true, name: true } }, category: true, project: { select: { id: true, name: true } }, payments: { orderBy: { createdAt: 'asc' as const } } } satisfies Prisma.ReimbursementRequestInclude;

@Controller('reimbursements')
export class ReimbursementsController {
  constructor(private prisma: PrismaService, private audit: AuditService, private notify: NotificationsService, private storage: StorageService) {}

  @Get('categories') cats() { return this.prisma.expenseCategory.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }); }
  @AdminOnly() @Post('categories') addCat(@Body(new ZodPipe(z.object({ name: z.string().trim().min(1) }))) b: { name: string }) { return this.prisma.expenseCategory.create({ data: b }); }

  @Post() async create(@CurrentUser() u: AuthUser, @Body(new ZodPipe(createSchema)) b: z.infer<typeof createSchema>) {
    if (!ownsKey(b.receiptKey, 'receipt', u.id)) throw new BadRequestException('Invalid receipt');
    if (this.storage.enabled && !(await this.storage.exists(b.receiptKey))) throw new BadRequestException('Receipt file was not uploaded');
    const { amountPaise, expenseDate, ...rest } = b;
    const r = await this.prisma.reimbursementRequest.create({ data: { ...rest, requestedPaise: amountPaise, expenseDate: day(expenseDate), requesterId: u.id }, include });
    await this.notify.notifyAdmins('reimbursement.submitted', `${u.name} submitted an expense`, `${b.title} — ₹${(amountPaise / 100).toFixed(2)}`, '/reimbursements');
    return r;
  }

  /** Interns see only their own; admin sees all. */
  @Get() list(@CurrentUser() u: AuthUser, @Query('status') status?: string, @Query('requesterId') requesterId?: string) {
    return this.prisma.reimbursementRequest.findMany({
      where: { ...(isAdmin(u) ? (requesterId ? { requesterId } : {}) : { requesterId: u.id }), ...(status ? { status: status as any } : {}) },
      include, orderBy: { createdAt: 'desc' }, take: 300,
    });
  }
  @AdminOnly() @Get('summary') async summary() {
    const [byStatus, byProject, rows] = await Promise.all([
      this.prisma.reimbursementRequest.groupBy({ by: ['status'], _sum: { requestedPaise: true, approvedPaise: true, paidPaise: true }, _count: true }),
      this.prisma.reimbursementRequest.groupBy({ by: ['projectId'], _sum: { requestedPaise: true }, where: { status: { in: ['APPROVED', 'PAID'] } } }),
      this.prisma.reimbursementRequest.findMany({ where: { status: { in: ['APPROVED', 'PAID'] } }, select: { expenseDate: true, approvedPaise: true } }),
    ]);
    const monthly: Record<string, number> = {};
    for (const r of rows) { const k = r.expenseDate.toISOString().slice(0, 7); monthly[k] = (monthly[k] ?? 0) + (r.approvedPaise ?? 0); }
    const g = (s: string) => byStatus.find((x) => x.status === s);
    const outstanding = (g('APPROVED')?._sum.approvedPaise ?? 0) - (g('APPROVED')?._sum.paidPaise ?? 0);
    return {
      pending: { count: (g('SUBMITTED')?._count ?? 0) + (g('UNDER_REVIEW')?._count ?? 0), paise: (g('SUBMITTED')?._sum.requestedPaise ?? 0) + (g('UNDER_REVIEW')?._sum.requestedPaise ?? 0) },
      approved: { count: g('APPROVED')?._count ?? 0, paise: g('APPROVED')?._sum.approvedPaise ?? 0 },
      outstandingPaise: outstanding,
      paid: { count: g('PAID')?._count ?? 0, paise: g('PAID')?._sum.paidPaise ?? 0 },
      monthly: Object.entries(monthly).sort().map(([month, paise]) => ({ month, paise })),
      byProject: byProject.map((p) => ({ projectId: p.projectId, paise: p._sum.requestedPaise ?? 0 })),
    };
  }
  @Get(':id') async get(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string) {
    const r = await this.prisma.reimbursementRequest.findUnique({ where: { id }, include });
    if (!r || (!isAdmin(u) && r.requesterId !== u.id)) throw new NotFoundException();
    return { ...r, receiptUrl: this.storage.enabled ? await this.storage.presignDownload(r.receiptKey) : null };
  }

  @AdminOnly() @Post(':id/review') async review(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string) {
    const r = await this.prisma.reimbursementRequest.updateMany({ where: { id, status: 'SUBMITTED' }, data: { status: 'UNDER_REVIEW' } });
    if (r.count !== 1) throw new BadRequestException('Only submitted requests can be moved to review');
    await this.audit.log(u.id, 'reimbursement.review', 'ReimbursementRequest', id); return { ok: true };
  }

  /** No partial approval: approvedPaise === requestedPaise. Admin cannot approve their own request. */
  @AdminOnly() @Post(':id/decide') async decide(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(decideSchema)) b: z.infer<typeof decideSchema>) {
    const cur = await this.prisma.reimbursementRequest.findUnique({ where: { id } }); if (!cur) throw new NotFoundException();
    if (cur.requesterId === u.id) throw new ForbiddenException('You cannot approve your own request');
    const r = await this.prisma.reimbursementRequest.updateMany({ where: { id, status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } }, data: { status: b.approve ? 'APPROVED' : 'REJECTED', approvedPaise: b.approve ? cur.requestedPaise : null, adminNote: b.note, deciderId: u.id, decidedAt: new Date() } });
    if (r.count !== 1) throw new BadRequestException('Request is not awaiting a decision');
    await this.audit.log(u.id, b.approve ? 'reimbursement.approve' : 'reimbursement.reject', 'ReimbursementRequest', id, { paise: cur.requestedPaise });
    await this.notify.notify(cur.requesterId, 'reimbursement.decided', `Expense ${b.approve ? 'approved' : 'declined'}: ${cur.title}`, b.note, '/reimbursements');
    return { ok: true };
  }

  @AdminOnly() @Post(':id/pay') async pay(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(paySchema)) b: z.infer<typeof paySchema>) {
    const out = await this.prisma.$transaction(async (t) => {
      await t.$queryRaw`SELECT id FROM "ReimbursementRequest" WHERE id = ${id}::uuid FOR UPDATE`;
      const r = await t.reimbursementRequest.findUnique({ where: { id } });
      if (!r) throw new NotFoundException();
      if (r.status !== 'APPROVED' || !r.approvedPaise) throw new BadRequestException('Only approved requests can be paid');
      const remaining = r.approvedPaise - r.paidPaise;
      const amount = b.amountPaise ?? remaining;
      if (amount > remaining) throw new BadRequestException('Payment exceeds the outstanding amount');
      await t.reimbursementPayment.create({ data: { requestId: id, amountPaise: amount, method: b.method, reference: b.reference, paidOn: day(b.paidOn), recordedById: u.id } });
      const paid = r.paidPaise + amount;
      return t.reimbursementRequest.update({ where: { id }, data: { paidPaise: paid, status: paid >= r.approvedPaise ? 'PAID' : 'APPROVED' } });
    });
    await this.audit.log(u.id, 'reimbursement.pay', 'ReimbursementRequest', id, { method: b.method });
    await this.notify.notify(out.requesterId, 'reimbursement.paid', `Payment recorded: ${out.title}`, `${b.method}${b.reference ? ' · ' + b.reference : ''}`, '/reimbursements');
    return out;
  }
}

@Module({ controllers: [ReimbursementsController] })
export class ReimbursementsModule {}
