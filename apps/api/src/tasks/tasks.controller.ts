import { Body, Controller, Delete, Get, Module, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { TasksService } from './tasks.service';
import { AdminOnly, CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/auth.types';
import { ZodPipe } from '../common/zod.pipe';
import { PrismaService } from '../prisma/prisma.service';

const date = z.string().date();
const taskSchema = z.object({
  title: z.string().trim().min(1).max(200), description: z.string().max(10000).nullish(), categoryId: z.string().uuid().nullish(), projectId: z.string().uuid().nullish(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(), startDate: date.nullish(), dueDate: date.nullish(), estimatedMinutes: z.number().int().positive().max(100000).nullish(),
  parentId: z.string().uuid().nullish(), assigneeIds: z.array(z.string().uuid()).optional(), isTeamShared: z.boolean().optional(),
  recurrence: z.object({ frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM']), interval: z.number().int().min(1).max(365).optional(), daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(), dayOfMonth: z.number().int().min(1).max(31).nullish(), endsOn: date.nullish() }).optional(),
});
const updateSchema = taskSchema.omit({ assigneeIds: true, recurrence: true, parentId: true }).partial().extend({ status: z.enum(['ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD', 'CANCELLED']).optional(), accept: z.boolean().optional() }).strict();
const progressSchema = z.object({ status: z.enum(['ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD', 'CANCELLED']).optional(), progress: z.number().int().min(0).max(100).optional() });
const timeSchema = z.object({ workDate: date, minutes: z.number().int().min(1).max(1440), description: z.string().max(2000).optional() });
const extSchema = z.object({ proposedDate: date, reason: z.string().trim().min(3).max(2000) });
const decideSchema = z.object({ approve: z.boolean(), note: z.string().max(2000).optional() });
const commentSchema = z.object({ body: z.string().trim().min(1).max(5000), parentId: z.string().uuid().optional() });
const uuid = new ParseUUIDPipe();

@Controller()
export class TasksController {
  constructor(private tasks: TasksService, private prisma: PrismaService) {}

  @Get('task-categories') categories() { return this.prisma.taskCategory.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }); }
  @AdminOnly() @Post('task-categories') addCategory(@Body(new ZodPipe(z.object({ name: z.string().trim().min(1).max(80) }))) b: { name: string }) { return this.prisma.taskCategory.create({ data: b }); }
  @AdminOnly() @Patch('task-categories/:id') editCategory(@Param('id', uuid) id: string, @Body(new ZodPipe(z.object({ name: z.string().trim().min(1).optional(), isActive: z.boolean().optional() }))) b: object) { return this.prisma.taskCategory.update({ where: { id }, data: b }); }

  @Get('tasks') list(@CurrentUser() u: AuthUser, @Query() q: Record<string, string>) { return this.tasks.list(u, q); }
  @AdminOnly() @Get('tasks/recurring') recurring() { return this.tasks.listRecurring(); }
  @Post('tasks') create(@CurrentUser() u: AuthUser, @Body(new ZodPipe(taskSchema)) b: z.infer<typeof taskSchema>) { return this.tasks.create(u, b); }
  @Get('tasks/:id') detail(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string) { return this.tasks.detail(u, id); }
  @AdminOnly() @Patch('tasks/:id') update(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(updateSchema)) b: z.infer<typeof updateSchema>) { return this.tasks.update(u, id, b); }
  @AdminOnly() @Put('tasks/:id/assignees') assignees(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(z.object({ userIds: z.array(z.string().uuid()) }))) b: { userIds: string[] }) { return this.tasks.setAssignees(u, id, b.userIds); }
  @Patch('tasks/:id/my-progress') progress(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(progressSchema)) b: z.infer<typeof progressSchema>) { return this.tasks.setMyProgress(u, id, b); }
  @Post('tasks/:id/time') time(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(timeSchema)) b: z.infer<typeof timeSchema>) { return this.tasks.logTime(u, id, b); }
  @Post('tasks/:id/extensions') ext(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(extSchema)) b: z.infer<typeof extSchema>) { return this.tasks.requestExtension(u, id, b); }
  @AdminOnly() @Get('extensions') extList(@Query('status') s?: string) { return this.tasks.listExtensions(s); }
  @AdminOnly() @Post('extensions/:id/decide') decide(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(decideSchema)) b: z.infer<typeof decideSchema>) { return this.tasks.decideExtension(u, id, b); }
  @Post('tasks/:id/comments') comment(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(commentSchema)) b: z.infer<typeof commentSchema>) { return this.tasks.addComment(u, id, b); }
  @Patch('comments/:id') editC(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(z.object({ body: z.string().trim().min(1).max(5000) }))) b: { body: string }) { return this.tasks.editComment(u, id, b.body); }
  @Delete('comments/:id') delC(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string) { return this.tasks.deleteComment(u, id); }
  @Get('my/time') async myTime(@CurrentUser() u: AuthUser) { return this.prisma.timeEntry.findMany({ where: { userId: u.id }, include: { task: { select: { id: true, title: true } } }, orderBy: { workDate: 'desc' }, take: 100 }); }
}

@Module({ controllers: [TasksController], providers: [TasksService], exports: [TasksService] })
export class TasksModule {}
