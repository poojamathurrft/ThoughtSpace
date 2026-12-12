import { Body, Controller, Get, Module, Param, ParseUUIDPipe, Patch, Post, Delete, NotFoundException, ForbiddenException } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AdminOnly, CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/auth.types';
import { ZodPipe } from '../common/zod.pipe';
import { day, dayOrNull, isAdmin } from '../common/util';

const projectSchema = z.object({
  name: z.string().trim().min(1).max(160), description: z.string().max(5000).nullish(),
  status: z.enum(['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED']).optional(),
  startDate: z.string().date().nullish(), endDate: z.string().date().nullish(), entityId: z.string().uuid().nullish(),
  memberIds: z.array(z.string().uuid()).optional(),
});
type ProjectDto = z.infer<typeof projectSchema>;
const include = { entity: true, owner: { select: { id: true, name: true } }, members: { where: { leftAt: null }, include: { user: { select: { id: true, name: true } } } }, _count: { select: { tasks: true } } };

@Controller()
export class ProjectsController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  private async visible(u: AuthUser, id: string) {
    const p = await this.prisma.project.findUnique({ where: { id }, include });
    if (!p) throw new NotFoundException();
    if (!isAdmin(u) && !p.members.some((m) => m.userId === u.id)) throw new ForbiddenException();
    return p;
  }

  @Get('projects') list(@CurrentUser() u: AuthUser) {
    return this.prisma.project.findMany({ where: { archivedAt: null, ...(isAdmin(u) ? {} : { members: { some: { userId: u.id, leftAt: null } } }) }, include, orderBy: { createdAt: 'desc' } });
  }
  @Get('projects/:id') get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.visible(u, id); }

  @AdminOnly() @Post('projects') async create(@CurrentUser() u: AuthUser, @Body(new ZodPipe(projectSchema)) b: ProjectDto) {
    const p = await this.prisma.project.create({ data: {
      name: b.name, description: b.description, status: b.status, entityId: b.entityId ?? undefined, ownerId: u.id,
      startDate: dayOrNull(b.startDate) ?? undefined, endDate: dayOrNull(b.endDate) ?? undefined,
      members: { create: (b.memberIds ?? []).map((userId) => ({ userId })) },
    }, include });
    await this.audit.log(u.id, 'project.create', 'Project', p.id);
    return p;
  }
  @AdminOnly() @Patch('projects/:id') async update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(projectSchema.partial())) b: Partial<ProjectDto>) {
    const { memberIds: _m, startDate, endDate, ...rest } = b;
    const p = await this.prisma.project.update({ where: { id }, data: { ...rest, startDate: dayOrNull(startDate), endDate: dayOrNull(endDate), ...(b.status === 'ARCHIVED' && { archivedAt: new Date() }) }, include });
    await this.audit.log(u.id, 'project.update', 'Project', id);
    return p;
  }
  @AdminOnly() @Post('projects/:id/members/:userId') async addMember(@Param('id', ParseUUIDPipe) id: string, @Param('userId', ParseUUIDPipe) userId: string) {
    await this.prisma.projectMember.upsert({ where: { projectId_userId: { projectId: id, userId } }, update: { leftAt: null }, create: { projectId: id, userId } });
    return this.prisma.project.findUnique({ where: { id }, include });
  }
  @AdminOnly() @Delete('projects/:id/members/:userId') async removeMember(@Param('id', ParseUUIDPipe) id: string, @Param('userId', ParseUUIDPipe) userId: string) {
    await this.prisma.projectMember.updateMany({ where: { projectId: id, userId }, data: { leftAt: new Date() } }); // history retained
    return this.prisma.project.findUnique({ where: { id }, include });
  }

  @Get('entities') entities() { return this.prisma.businessEntity.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }); }
  @AdminOnly() @Post('entities') createEntity(@Body(new ZodPipe(z.object({ name: z.string().trim().min(1), description: z.string().optional() }))) b: { name: string; description?: string }) { return this.prisma.businessEntity.create({ data: b }); }
}
void day;

@Module({ controllers: [ProjectsController] })
export class ProjectsModule {}
