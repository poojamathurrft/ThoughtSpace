import { BadRequestException, Body, Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AdminOnly, CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/auth.types';
import { ZodPipe } from '../common/zod.pipe';
import { day, isAdmin } from '../common/util';

const uuid = new ParseUUIDPipe();
const schema = z.object({ typeId: z.string().uuid().nullish(), startDate: z.string().date(), endDate: z.string().date(), reason: z.string().max(1000).nullish(), notes: z.string().max(2000).nullish() })
  .refine((d) => d.endDate >= d.startDate, { message: 'End date must be on or after start date', path: ['endDate'] });

@Controller('leave')
export class LeaveController {
  constructor(private prisma: PrismaService, private audit: AuditService, private notify: NotificationsService) {}
  @Get('types') types() { return this.prisma.leaveType.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }); }
  @AdminOnly() @Post('types') addType(@Body(new ZodPipe(z.object({ name: z.string().trim().min(1) }))) b: { name: string }) { return this.prisma.leaveType.create({ data: b }); }

  @Post() async create(@CurrentUser() u: AuthUser, @Body(new ZodPipe(schema)) b: z.infer<typeof schema>) {
    const s = day(b.startDate), e = day(b.endDate);
    const overlap = await this.prisma.leaveRequest.findFirst({ where: { userId: u.id, status: { in: ['PENDING', 'APPROVED'] }, startDate: { lte: e }, endDate: { gte: s } } });
    if (overlap) throw new BadRequestException('You already have leave that overlaps these dates');
    const l = await this.prisma.leaveRequest.create({ data: { userId: u.id, typeId: b.typeId ?? undefined, startDate: s, endDate: e, reason: b.reason, notes: b.notes } });
    await this.notify.notifyAdmins('leave.requested', `${u.name} requested leave`, `${b.startDate} → ${b.endDate}`, '/leave');
    return l;
  }
  @Get() list(@CurrentUser() u: AuthUser) {
    return this.prisma.leaveRequest.findMany({ where: isAdmin(u) ? {} : { userId: u.id }, include: { type: true, user: { select: { name: true } } }, orderBy: { startDate: 'desc' }, take: 300 });
  }
  @AdminOnly() @Post(':id/decide') async decide(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(z.object({ approve: z.boolean(), comment: z.string().max(1000).optional() }))) b: { approve: boolean; comment?: string }) {
    const r = await this.prisma.leaveRequest.updateMany({ where: { id, status: 'PENDING' }, data: { status: b.approve ? 'APPROVED' : 'REJECTED', adminComment: b.comment, deciderId: u.id, decidedAt: new Date() } });
    if (r.count !== 1) throw new BadRequestException('Request is not pending');
    const l = await this.prisma.leaveRequest.findUniqueOrThrow({ where: { id } });
    await this.notify.notify(l.userId, 'leave.decided', `Leave ${b.approve ? 'approved' : 'declined'}`, b.comment, '/leave');
    await this.audit.log(u.id, b.approve ? 'leave.approve' : 'leave.reject', 'LeaveRequest', id);
    return l;
  }
  @Post(':id/cancel') async cancel(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string) {
    const r = await this.prisma.leaveRequest.updateMany({ where: { id, userId: u.id, status: { in: ['PENDING', 'APPROVED'] } }, data: { status: 'CANCELLED' } });
    if (r.count !== 1) throw new NotFoundException(); return { ok: true };
  }
}

@Module({ controllers: [LeaveController] })
export class LeaveModule {}
