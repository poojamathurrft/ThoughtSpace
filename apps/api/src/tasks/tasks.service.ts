import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, TaskStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/auth.types';
import { day, dayOrNull, isAdmin, iso, today } from '../common/util';
import { occurrencesBetween } from './recurrence';

export interface CreateTaskDto {
  title: string; description?: string | null; categoryId?: string | null; projectId?: string | null; priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  startDate?: string | null; dueDate?: string | null; estimatedMinutes?: number | null; parentId?: string | null; assigneeIds?: string[]; isTeamShared?: boolean;
  recurrence?: { frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM'; interval?: number; daysOfWeek?: number[]; dayOfMonth?: number | null; endsOn?: string | null };
}

const taskInclude = {
  category: true, project: { select: { id: true, name: true } },
  assignments: { include: { user: { select: { id: true, name: true } } } },
  _count: { select: { subtasks: true, comments: true } },
} satisfies Prisma.TaskInclude;

@Injectable()
export class TasksService {
  constructor(private prisma: PrismaService, private notify: NotificationsService, private audit: AuditService) {}

  private async assertActiveUsers(ids: string[]) {
    if (!ids.length) return;
    const n = await this.prisma.user.count({ where: { id: { in: ids }, isActive: true } });
    if (n !== new Set(ids).size) throw new BadRequestException('Unknown or inactive assignee');
  }

  async create(actor: AuthUser, d: CreateTaskDto) {
    const admin = isAdmin(actor);
    let assigneeIds = d.assigneeIds ?? [];
    let isProposed = false;
    if (!admin) {
      if (d.dueDate || d.recurrence || d.assigneeIds?.some((i) => i !== actor.id)) throw new ForbiddenException('Only the administrator sets deadlines, recurrence and assignees');
      assigneeIds = [actor.id];
      if (d.parentId) {
        const mine = await this.prisma.taskAssignment.findUnique({ where: { taskId_userId: { taskId: d.parentId, userId: actor.id } } });
        if (!mine) throw new ForbiddenException('You can only add subtasks to tasks assigned to you');
      } else isProposed = true;
    }
    await this.assertActiveUsers(assigneeIds);
    if (d.parentId && !(await this.prisma.task.findUnique({ where: { id: d.parentId } }))) throw new BadRequestException('Parent task not found');

    const task = await this.prisma.$transaction(async (tx) => {
      const rule = admin && d.recurrence ? await tx.recurrenceRule.create({ data: {
        frequency: d.recurrence.frequency, interval: d.recurrence.interval ?? 1, daysOfWeek: d.recurrence.daysOfWeek ?? [], dayOfMonth: d.recurrence.dayOfMonth ?? null,
        startsOn: day(d.startDate ?? d.dueDate ?? iso(today())), endsOn: dayOrNull(d.recurrence.endsOn) ?? null } }) : null;
      return tx.task.create({ data: {
        title: d.title, description: d.description, categoryId: d.categoryId ?? undefined, projectId: d.projectId ?? undefined, priority: d.priority,
        startDate: dayOrNull(d.startDate) ?? undefined, dueDate: dayOrNull(d.dueDate) ?? undefined, estimatedMinutes: d.estimatedMinutes ?? undefined,
        parentId: d.parentId ?? undefined, isProposed, isTeamShared: d.isTeamShared ?? false, createdById: actor.id, recurrenceRuleId: rule?.id,
        assignments: { create: assigneeIds.map((userId) => ({ userId })) },
        history: { create: { toStatus: 'ASSIGNED', changedById: actor.id } },
      }, include: taskInclude });
    });
    if (admin) for (const uid of assigneeIds) await this.notify.notify(uid, 'task.assigned', `New task: ${task.title}`, task.dueDate ? `Due ${iso(task.dueDate)}` : undefined, `/tasks/${task.id}`);
    else if (isProposed) await this.notify.notifyAdmins('task.proposed', `${actor.name} proposed a task`, task.title, `/tasks/${task.id}`);
    await this.audit.log(actor.id, 'task.create', 'Task', task.id);
    return task;
  }

  /** Visibility: admin all; interns see tasks assigned to them, tasks they created, or team-shared accepted tasks. Templates hidden. */
  list(actor: AuthUser, q: { scope?: string; status?: string; projectId?: string; userId?: string; parentId?: string }) {
    const where: Prisma.TaskWhereInput = { archivedAt: null, recurrenceRuleId: null, parentId: q.parentId ?? null };
    if (q.status) where.status = q.status as TaskStatus;
    if (q.projectId) where.projectId = q.projectId;
    if (isAdmin(actor)) { if (q.userId) where.assignments = { some: { userId: q.userId } }; }
    else if (q.scope === 'team') { where.isTeamShared = true; where.isProposed = false; }
    else where.OR = [{ assignments: { some: { userId: actor.id } } }, { createdById: actor.id }];
    if (isAdmin(actor) && q.scope === 'proposed') where.isProposed = true;
    return this.prisma.task.findMany({ where, include: taskInclude, orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }], take: 300 });
  }

  listRecurring() { return this.prisma.task.findMany({ where: { recurrenceRuleId: { not: null }, archivedAt: null }, include: { ...taskInclude, recurrenceRule: true } }); }

  async getVisible(actor: AuthUser, id: string) {
    const t = await this.prisma.task.findUnique({ where: { id }, include: { ...taskInclude, recurrenceRule: true } });
    if (!t) throw new NotFoundException();
    if (!isAdmin(actor)) {
      const ok = t.assignments.some((a) => a.userId === actor.id) || t.createdById === actor.id || (t.isTeamShared && !t.isProposed);
      if (!ok) throw new NotFoundException(); // do not reveal existence
    }
    return t;
  }

  async detail(actor: AuthUser, id: string) {
    const t = await this.getVisible(actor, id);
    const admin = isAdmin(actor);
    const [subtasks, comments, history, extensions, time] = await Promise.all([
      this.prisma.task.findMany({ where: { parentId: id, archivedAt: null }, include: taskInclude, orderBy: { createdAt: 'asc' } }),
      this.prisma.taskComment.findMany({ where: { taskId: id, deletedAt: null }, include: { author: { select: { id: true, name: true } } }, orderBy: { createdAt: 'asc' } }),
      this.prisma.taskStatusHistory.findMany({ where: { taskId: id }, include: { changedBy: { select: { name: true } }, assignment: { select: { user: { select: { name: true } } } } }, orderBy: { createdAt: 'desc' } }),
      this.prisma.deadlineExtensionRequest.findMany({ where: { taskId: id, ...(admin ? {} : { requesterId: actor.id }) }, include: { requester: { select: { name: true } } }, orderBy: { createdAt: 'desc' } }),
      this.prisma.timeEntry.findMany({ where: { taskId: id, ...(admin ? {} : { userId: actor.id }) }, include: { user: { select: { name: true } } }, orderBy: { workDate: 'desc' } }),
    ]);
    return { ...t, subtasks, comments, history, extensions, timeEntries: time };
  }

  async update(actor: AuthUser, id: string, d: Partial<CreateTaskDto> & { status?: TaskStatus; accept?: boolean }) {
    const before = await this.prisma.task.findUnique({ where: { id } });
    if (!before) throw new NotFoundException();
    const { assigneeIds: _a, recurrence: _r, accept, startDate, dueDate, status, ...rest } = d;
    const t = await this.prisma.$transaction(async (tx) => {
      const u = await tx.task.update({ where: { id }, data: { ...rest, startDate: dayOrNull(startDate), dueDate: dayOrNull(dueDate), status, ...(accept && { isProposed: false }) }, include: taskInclude });
      if (status && status !== before.status) await tx.taskStatusHistory.create({ data: { taskId: id, fromStatus: before.status, toStatus: status, changedById: actor.id } });
      return u;
    });
    if (dueDate && before.dueDate && iso(before.dueDate) !== dueDate) for (const a of t.assignments) await this.notify.notify(a.userId, 'task.deadline_changed', `Deadline updated: ${t.title}`, `New due date ${dueDate}`, `/tasks/${id}`);
    await this.audit.log(actor.id, 'task.update', 'Task', id, { fields: Object.keys(d) });
    return t;
  }

  async setAssignees(actor: AuthUser, id: string, userIds: string[]) {
    await this.assertActiveUsers(userIds);
    const task = await this.prisma.task.findUniqueOrThrow({ where: { id } });
    const existing = await this.prisma.taskAssignment.findMany({ where: { taskId: id } });
    const have = new Set(existing.map((e) => e.userId));
    const add = userIds.filter((u) => !have.has(u));
    // Assignments with progress/time are never deleted (independent history); unassigned ones become CANCELLED.
    const drop = existing.filter((e) => !userIds.includes(e.userId) && e.status !== 'CANCELLED');
    await this.prisma.$transaction([
      ...add.map((userId) => this.prisma.taskAssignment.upsert({ where: { taskId_userId: { taskId: id, userId } }, update: { status: 'ASSIGNED' }, create: { taskId: id, userId } })),
      ...drop.map((e) => this.prisma.taskAssignment.update({ where: { id: e.id }, data: { status: 'CANCELLED' } })),
    ]);
    for (const uid of add) await this.notify.notify(uid, 'task.assigned', `New task: ${task.title}`, undefined, `/tasks/${id}`);
    await this.recompute(id);
    return this.getVisible(actor, id);
  }

  /** Assignee updates THEIR OWN progress/status. */
  async setMyProgress(actor: AuthUser, taskId: string, d: { status?: TaskStatus; progress?: number }) {
    const a = await this.prisma.taskAssignment.findUnique({ where: { taskId_userId: { taskId, userId: actor.id } }, include: { task: true } });
    if (!a || a.status === 'CANCELLED') throw new NotFoundException();
    if (a.task.status === 'CANCELLED') throw new BadRequestException('Task is cancelled');
    if (d.status === 'CANCELLED') throw new ForbiddenException();
    const status = d.status ?? a.status;
    let progress = d.progress ?? a.progress;
    if (status === 'COMPLETED') progress = 100;
    await this.prisma.$transaction(async (tx) => {
      await tx.taskAssignment.update({ where: { id: a.id }, data: {
        status, progress, startedAt: a.startedAt ?? (status === 'IN_PROGRESS' || status === 'COMPLETED' ? new Date() : undefined),
        completedAt: status === 'COMPLETED' ? (a.completedAt ?? new Date()) : null } });
      if (status !== a.status) await tx.taskStatusHistory.create({ data: { taskId, assignmentId: a.id, fromStatus: a.status, toStatus: status, changedById: actor.id } });
    });
    await this.recompute(taskId);
    return this.prisma.taskAssignment.findUniqueOrThrow({ where: { id: a.id } });
  }

  /** Task status derives from active assignments unless admin parked it (ON_HOLD / CANCELLED). */
  async recompute(taskId: string) {
    const t = await this.prisma.task.findUniqueOrThrow({ where: { id: taskId }, include: { assignments: true } });
    if (t.status === 'CANCELLED' || t.status === 'ON_HOLD') return;
    const live = t.assignments.filter((a) => a.status !== 'CANCELLED');
    if (!live.length) return;
    const next: TaskStatus = live.every((a) => a.status === 'COMPLETED') ? 'COMPLETED' : live.some((a) => a.status === 'IN_PROGRESS' || a.status === 'COMPLETED') ? 'IN_PROGRESS' : 'ASSIGNED';
    if (next !== t.status) await this.prisma.$transaction([
      this.prisma.task.update({ where: { id: taskId }, data: { status: next } }),
      this.prisma.taskStatusHistory.create({ data: { taskId, fromStatus: t.status, toStatus: next, changedById: t.createdById } }),
    ]);
  }

  async logTime(actor: AuthUser, taskId: string, d: { workDate: string; minutes: number; description?: string }) {
    const a = await this.prisma.taskAssignment.findUnique({ where: { taskId_userId: { taskId, userId: actor.id } }, include: { task: true } });
    if (!a || a.status === 'CANCELLED') throw new ForbiddenException('Time can only be logged on tasks assigned to you');
    if (day(d.workDate) > today()) throw new BadRequestException('Cannot log time in the future');
    return this.prisma.timeEntry.create({ data: { userId: actor.id, taskId, assignmentId: a.id, projectId: a.task.projectId, workDate: day(d.workDate), minutes: d.minutes, description: d.description } });
  }

  async requestExtension(actor: AuthUser, taskId: string, d: { proposedDate: string; reason: string }) {
    const a = await this.prisma.taskAssignment.findUnique({ where: { taskId_userId: { taskId, userId: actor.id } }, include: { task: true } });
    if (!a || a.status === 'CANCELLED') throw new ForbiddenException();
    if (!a.task.dueDate) throw new BadRequestException('Task has no deadline');
    if (day(d.proposedDate) <= a.task.dueDate) throw new BadRequestException('Proposed date must be after the current deadline');
    if (await this.prisma.deadlineExtensionRequest.findFirst({ where: { taskId, requesterId: actor.id, status: 'PENDING' } })) throw new BadRequestException('You already have a pending request');
    const r = await this.prisma.deadlineExtensionRequest.create({ data: { taskId, requesterId: actor.id, proposedDate: day(d.proposedDate), reason: d.reason } });
    await this.notify.notifyAdmins('extension.requested', `${actor.name} requested more time`, `${a.task.title} → ${d.proposedDate}`, `/tasks/${taskId}`);
    return r;
  }

  listExtensions(status?: string) {
    return this.prisma.deadlineExtensionRequest.findMany({ where: status ? { status: status as any } : {}, include: { task: { select: { id: true, title: true, dueDate: true } }, requester: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, take: 100 });
  }

  async decideExtension(actor: AuthUser, id: string, d: { approve: boolean; note?: string }) {
    const r = await this.prisma.deadlineExtensionRequest.findUniqueOrThrow({ where: { id }, include: { task: true } });
    if (r.status !== 'PENDING') throw new BadRequestException('Already decided');
    await this.prisma.$transaction([
      this.prisma.deadlineExtensionRequest.update({ where: { id }, data: { status: d.approve ? 'APPROVED' : 'REJECTED', deciderId: actor.id, decisionNote: d.note, decidedAt: new Date() } }),
      ...(d.approve ? [this.prisma.task.update({ where: { id: r.taskId }, data: { dueDate: r.proposedDate } })] : []),
    ]);
    await this.notify.notify(r.requesterId, 'extension.decided', `Extension ${d.approve ? 'approved' : 'declined'}: ${r.task.title}`, d.note, `/tasks/${r.taskId}`);
    await this.audit.log(actor.id, d.approve ? 'extension.approve' : 'extension.reject', 'DeadlineExtensionRequest', id);
    return { ok: true };
  }

  async addComment(actor: AuthUser, taskId: string, d: { body: string; parentId?: string }) {
    await this.getVisible(actor, taskId);
    if (d.parentId && !(await this.prisma.taskComment.findFirst({ where: { id: d.parentId, taskId } }))) throw new BadRequestException('Bad parent');
    return this.prisma.taskComment.create({ data: { taskId, authorId: actor.id, body: d.body, parentId: d.parentId }, include: { author: { select: { id: true, name: true } } } });
  }
  async editComment(actor: AuthUser, id: string, body: string) {
    const c = await this.prisma.taskComment.findUnique({ where: { id } });
    if (!c || c.deletedAt) throw new NotFoundException();
    if (c.authorId !== actor.id) throw new ForbiddenException();
    return this.prisma.$transaction(async (tx) => {
      await tx.taskCommentEdit.create({ data: { commentId: id, previousBody: c.body } });
      return tx.taskComment.update({ where: { id }, data: { body, editedAt: new Date() } });
    });
  }
  async deleteComment(actor: AuthUser, id: string) {
    const c = await this.prisma.taskComment.findUnique({ where: { id } });
    if (!c) throw new NotFoundException();
    if (c.authorId !== actor.id && !isAdmin(actor)) throw new ForbiddenException();
    await this.prisma.taskComment.update({ where: { id }, data: { deletedAt: new Date() } });
    return { ok: true };
  }

  // ───── scheduled processing ─────
  /** Idempotent: unique(generatedFromId, generatedFor) guarantees no duplicates even under concurrent calls. */
  async generateRecurring(now = today(), horizonDays = 7) {
    const templates = await this.prisma.task.findMany({ where: { recurrenceRuleId: { not: null }, archivedAt: null, recurrenceRule: { isActive: true } }, include: { recurrenceRule: true, assignments: true } });
    let created = 0;
    const to = new Date(now.getTime() + horizonDays * 864e5);
    for (const t of templates) {
      const rule = t.recurrenceRule!;
      const from = new Date(Math.max(rule.startsOn.getTime(), now.getTime() - 30 * 864e5));
      for (const d of occurrencesBetween(rule, from, to)) {
        try {
          await this.prisma.task.create({ data: {
            title: t.title, description: t.description, categoryId: t.categoryId, projectId: t.projectId, priority: t.priority, estimatedMinutes: t.estimatedMinutes,
            startDate: d, dueDate: d, createdById: t.createdById, isTeamShared: t.isTeamShared, generatedFromId: t.id, generatedFor: d,
            assignments: { create: t.assignments.filter((a) => a.status !== 'CANCELLED').map((a) => ({ userId: a.userId })) },
            history: { create: { toStatus: 'ASSIGNED', changedById: t.createdById } } } });
          created++;
        } catch (e: any) { if (e?.code !== 'P2002') throw e; }
      }
      await this.prisma.recurrenceRule.update({ where: { id: rule.id }, data: { lastGeneratedFor: to } });
    }
    return { templates: templates.length, created };
  }

  async sendDeadlineReminders(now = today(), daysAhead = 2) {
    const limit = new Date(now.getTime() + daysAhead * 864e5);
    const rows = await this.prisma.taskAssignment.findMany({ where: { status: { in: ['ASSIGNED', 'IN_PROGRESS'] }, task: { dueDate: { gte: now, lte: limit }, status: { notIn: ['CANCELLED', 'COMPLETED'] }, recurrenceRuleId: null } }, include: { task: true } });
    let sent = 0;
    for (const a of rows) { if (await this.notify.notify(a.userId, 'task.due_soon', `Due soon: ${a.task.title}`, `Due ${iso(a.task.dueDate!)}`, `/tasks/${a.taskId}`, `due:${a.taskId}:${iso(a.task.dueDate!)}`)) sent++; }
    return { sent };
  }
}
