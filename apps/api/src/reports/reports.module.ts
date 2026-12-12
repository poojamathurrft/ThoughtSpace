import { BadRequestException, Body, Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Put, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AdminOnly, CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/auth.types';
import { ZodPipe } from '../common/zod.pipe';
import { day, iso } from '../common/util';

type Table = { heading: string; columns: string[]; rows: (string | number)[][] };
export interface ReportDoc { title: string; subtitle?: string; sections: Table[]; text?: { heading: string; body: string }[] }
const uuid = new ParseUUIDPipe();
const hrs = (m: number) => Math.round((m / 60) * 10) / 10;
const inr = (p: number) => (p / 100).toFixed(2);

const range = z.object({ from: z.string().date().optional(), to: z.string().date().optional(), month: z.string().regex(/^\d{4}-\d{2}$/).optional(), projectId: z.string().uuid().optional(), format: z.enum(['json', 'xlsx', 'pdf']).default('json') });
function window(q: z.infer<typeof range>) {
  if (q.month) { const [y, m] = q.month.split('-').map(Number); return { from: new Date(Date.UTC(y, m - 1, 1)), to: new Date(Date.UTC(y, m, 0)) }; }
  const to = q.to ? day(q.to) : day(iso(new Date())); const from = q.from ? day(q.from) : new Date(to.getTime() - 30 * 864e5);
  if (from > to) throw new BadRequestException('from must be before to');
  return { from, to };
}

@Controller('reports')
export class ReportsController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  private async send(res: Response, doc: ReportDoc, format: string, json: unknown) {
    if (format === 'json') return res.json({ ...(json as object), doc });
    const name = doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (format === 'xlsx') {
      const wb = new ExcelJS.Workbook();
      const summary = wb.addWorksheet('Summary'); summary.addRow([doc.title]).font = { bold: true, size: 14 }; if (doc.subtitle) summary.addRow([doc.subtitle]);
      for (const t of doc.text ?? []) { summary.addRow([]); summary.addRow([t.heading]).font = { bold: true }; summary.addRow([t.body]); }
      for (const t of doc.sections) { const ws = wb.addWorksheet(t.heading.slice(0, 31)); ws.addRow(t.columns).font = { bold: true }; t.rows.forEach((r) => ws.addRow(r)); ws.columns.forEach((c) => { c.width = 22; }); }
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); res.setHeader('Content-Disposition', `attachment; filename="${name}.xlsx"`);
      await wb.xlsx.write(res); return res.end();
    }
    const pdf = new PDFDocument({ margin: 48 }); res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', `attachment; filename="${name}.pdf"`); pdf.pipe(res);
    pdf.fontSize(20).text(doc.title); if (doc.subtitle) pdf.fontSize(10).fillColor('#555').text(doc.subtitle).fillColor('#000');
    for (const t of doc.text ?? []) { pdf.moveDown().fontSize(13).text(t.heading).fontSize(10).text(t.body || '—'); }
    for (const t of doc.sections) {
      pdf.moveDown().fontSize(13).text(t.heading); pdf.fontSize(9).fillColor('#555').text(t.columns.join('  |  ')).fillColor('#000');
      if (!t.rows.length) pdf.text('No data'); for (const r of t.rows) pdf.text(r.join('  |  '));
    }
    pdf.end();
  }

  @AdminOnly() @Get('monthly') async monthly(@CurrentUser() u: AuthUser, @Query(new ZodPipe(range)) q: z.infer<typeof range>, @Res() res: Response) {
    const { from, to } = window(q); const pf = q.projectId ? { projectId: q.projectId } : {};
    const taskIn = { archivedAt: null, recurrenceRuleId: null, ...pf };
    const [assigned, completed, overdue, time, pts, reimb, leave, acts, perIntern] = await Promise.all([
      this.prisma.taskAssignment.count({ where: { createdAt: { gte: from, lte: new Date(to.getTime() + 864e5) }, task: taskIn } }),
      this.prisma.taskAssignment.count({ where: { completedAt: { gte: from, lte: new Date(to.getTime() + 864e5) }, task: taskIn } }),
      this.prisma.task.count({ where: { ...taskIn, dueDate: { lt: to }, status: { in: ['ASSIGNED', 'IN_PROGRESS'] } } }),
      this.prisma.timeEntry.groupBy({ by: ['projectId'], where: { workDate: { gte: from, lte: to }, ...pf }, _sum: { minutes: true } }),
      this.prisma.pointTransaction.groupBy({ by: ['type'], where: { createdAt: { gte: from, lte: new Date(to.getTime() + 864e5) } }, _sum: { amount: true }, _count: true }),
      this.prisma.reimbursementRequest.groupBy({ by: ['status'], where: { expenseDate: { gte: from, lte: to }, ...pf }, _sum: { requestedPaise: true, paidPaise: true }, _count: true }),
      this.prisma.leaveRequest.groupBy({ by: ['status'], where: { startDate: { lte: to }, endDate: { gte: from } }, _count: true }),
      this.prisma.learningActivity.groupBy({ by: ['status'], where: { activityDate: { gte: from, lte: to } }, _count: true }),
      this.prisma.timeEntry.groupBy({ by: ['userId'], where: { workDate: { gte: from, lte: to }, ...pf }, _sum: { minutes: true } }),
    ]);
    const projects = await this.prisma.project.findMany({ select: { id: true, name: true } });
    const users = await this.prisma.user.findMany({ select: { id: true, name: true } });
    const pn = (id: string | null) => projects.find((p) => p.id === id)?.name ?? 'No project';
    const doc: ReportDoc = {
      title: `Monthly report ${q.month ?? iso(from) + ' to ' + iso(to)}`, subtitle: 'Individual figures are descriptive, not a ranking.',
      sections: [
        { heading: 'Tasks', columns: ['Metric', 'Count'], rows: [['Assignments created', assigned], ['Assignments completed', completed], ['Currently overdue', overdue]] },
        { heading: 'Time per project', columns: ['Project', 'Hours'], rows: time.map((t) => [pn(t.projectId), hrs(t._sum.minutes ?? 0)]) },
        { heading: 'Time per intern', columns: ['Intern (A–Z)', 'Hours'], rows: perIntern.map((t) => [users.find((x) => x.id === t.userId)?.name ?? '?', hrs(t._sum.minutes ?? 0)]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))) },
        { heading: 'Points', columns: ['Type', 'Transactions', 'Total'], rows: pts.map((p) => [p.type, p._count, p._sum.amount ?? 0]) },
        { heading: 'Reimbursements', columns: ['Status', 'Count', 'Requested (₹)', 'Paid (₹)'], rows: reimb.map((r) => [r.status, r._count, inr(r._sum.requestedPaise ?? 0), inr(r._sum.paidPaise ?? 0)]) },
        { heading: 'Leave', columns: ['Status', 'Requests'], rows: leave.map((l) => [l.status, l._count]) },
        { heading: 'Learning activities', columns: ['Status', 'Count'], rows: acts.map((a) => [a.status, a._count]) },
      ],
    };
    await this.audit.log(u.id, 'report.monthly', 'Report', undefined, { format: q.format });
    return this.send(res, doc, q.format, { range: { from: iso(from), to: iso(to) } });
  }

  private async internData(internId: string, from: Date, to: Date, projectId?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: internId }, include: { internProfile: true, role: true } });
    if (!user) throw new NotFoundException();
    const end = new Date(to.getTime() + 864e5); const pf = projectId ? { projectId } : {};
    const [tasks, time, points, assessments, acts, feedback, reimb, leave] = await Promise.all([
      this.prisma.taskAssignment.findMany({ where: { userId: internId, task: { archivedAt: null, ...pf }, OR: [{ createdAt: { gte: from, lte: end } }, { completedAt: { gte: from, lte: end } }] }, include: { task: { select: { title: true, dueDate: true, project: { select: { name: true } } } } } }),
      this.prisma.timeEntry.findMany({ where: { userId: internId, workDate: { gte: from, lte: to }, ...pf }, include: { project: { select: { name: true } } } }),
      this.prisma.pointTransaction.findMany({ where: { internId, createdAt: { gte: from, lte: end } }, orderBy: { createdAt: 'asc' } }),
      this.prisma.growthAssessment.findMany({ where: { internId, status: 'PUBLISHED', periodEnd: { gte: from, lte: to } }, include: { scores: { include: { skill: true } } }, orderBy: { periodEnd: 'asc' } }),
      this.prisma.learningActivity.findMany({ where: { userId: internId, activityDate: { gte: from, lte: to } }, include: { category: true } }),
      this.prisma.feedbackEntry.findMany({ where: { internId, visibility: 'PUBLISHED', feedbackDate: { gte: from, lte: to } }, orderBy: { feedbackDate: 'asc' } }),
      this.prisma.reimbursementRequest.findMany({ where: { requesterId: internId, expenseDate: { gte: from, lte: to }, ...pf } }),
      this.prisma.leaveRequest.findMany({ where: { userId: internId, startDate: { lte: to }, endDate: { gte: from } } }),
    ]);
    return { user, tasks, time, points, assessments, acts, feedback, reimb, leave };
  }

  // Private admin notes are never included in any report.
  @AdminOnly() @Get('intern/:id') async individual(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Query(new ZodPipe(range)) q: z.infer<typeof range>, @Res() res: Response) {
    const { from, to } = window(q); const d = await this.internData(id, from, to, q.projectId);
    const byProject = new Map<string, number>(); d.time.forEach((t) => byProject.set(t.project?.name ?? 'No project', (byProject.get(t.project?.name ?? 'No project') ?? 0) + t.minutes));
    const doc: ReportDoc = {
      title: `${d.user.name} — individual report`, subtitle: `${iso(from)} to ${iso(to)}`,
      sections: [
        { heading: 'Tasks', columns: ['Task', 'Project', 'Status', 'Progress %'], rows: d.tasks.map((t) => [t.task.title, t.task.project?.name ?? '', t.status, t.progress]) },
        { heading: 'Time by project', columns: ['Project', 'Hours'], rows: [...byProject].map(([p, m]) => [p, hrs(m)]) },
        { heading: 'Points ledger', columns: ['Date', 'Type', 'Amount', 'Reason'], rows: d.points.map((p) => [iso(p.createdAt), p.type, p.amount, p.reason]) },
        { heading: 'Growth reviews', columns: ['Period end', 'Skill', 'Level'], rows: d.assessments.flatMap((a) => a.scores.map((s) => [iso(a.periodEnd), s.skill.name, s.level])) },
        { heading: 'Learning activities', columns: ['Date', 'Title', 'Category', 'Status'], rows: d.acts.map((a) => [a.activityDate ? iso(a.activityDate) : '', a.title, a.category?.name ?? '', a.status]) },
        { heading: 'Published feedback', columns: ['Date', 'Type', 'Category'], rows: d.feedback.map((f) => [iso(f.feedbackDate), f.type, f.category ?? '']) },
        { heading: 'Reimbursements', columns: ['Date', 'Title', 'Amount (₹)', 'Status'], rows: d.reimb.map((r) => [iso(r.expenseDate), r.title, inr(r.requestedPaise), r.status]) },
        { heading: 'Leave', columns: ['From', 'To', 'Status'], rows: d.leave.map((l) => [iso(l.startDate), iso(l.endDate), l.status]) },
      ],
    };
    await this.audit.log(u.id, 'report.intern', 'User', id, { format: q.format });
    return this.send(res, doc, q.format, {});
  }

  /** Internship completion report. Pooja edits `finalAssessment` first, then exports. */
  @AdminOnly() @Get('internship/:id') async completion(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Query('format') format: string = 'json', @Res() res: Response) {
    const user = await this.prisma.user.findUnique({ where: { id }, include: { internProfile: true } });
    if (!user?.internProfile) throw new NotFoundException('Not an intern');
    const start = user.internProfile.startDate; const end = user.internProfile.endDate ?? day(iso(new Date()));
    const d = await this.internData(id, start, end);
    const doneTasks = d.tasks.filter((t) => t.status === 'COMPLETED');
    const projects = [...new Set(d.tasks.map((t) => t.task.project?.name).filter(Boolean) as string[])];
    const last = d.assessments.at(-1);
    const points = d.points.reduce((s, p) => s + p.amount, 0);
    const achievements = await this.prisma.userAchievement.findMany({ where: { userId: id }, include: { reward: true } });
    const doc: ReportDoc = {
      title: `Internship completion — ${user.name}`, subtitle: `${iso(start)} to ${iso(end)} (${Math.round((end.getTime() - start.getTime()) / 864e5)} days)`,
      text: [
        { heading: 'Strengths (latest review)', body: last?.strengths ?? '' }, { heading: 'Areas for improvement (latest review)', body: last?.improvementAreas ?? last?.weaknesses ?? '' },
        { heading: "Pooja's final assessment", body: user.internProfile.finalAssessment ?? '(not yet written)' },
      ],
      sections: [
        { heading: 'Summary', columns: ['Metric', 'Value'], rows: [['Projects worked on', projects.join(', ')], ['Tasks completed', doneTasks.length], ['Hours logged', hrs(d.time.reduce((s, t) => s + t.minutes, 0))], ['Net points', points], ['Achievements', achievements.map((a) => a.reward.name).join(', ')]] },
        { heading: 'Skills developed', columns: ['Skill', 'First level', 'Latest level'], rows: skillRows(d.assessments) },
        { heading: 'Learning activities', columns: ['Date', 'Title', 'Status'], rows: d.acts.map((a) => [a.activityDate ? iso(a.activityDate) : '', a.title, a.status]) },
        { heading: 'Feedback history', columns: ['Date', 'Type', 'Category'], rows: d.feedback.map((f) => [iso(f.feedbackDate), f.type, f.category ?? '']) },
      ],
    };
    await this.audit.log(u.id, 'report.internship', 'User', id, { format });
    return this.send(res, doc, ['xlsx', 'pdf'].includes(format) ? format : 'json', {});
  }
  @AdminOnly() @Put('internship/:id/final-assessment') async finalAssessment(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body(new ZodPipe(z.object({ text: z.string().max(10000) }))) b: { text: string }) {
    await this.prisma.internProfile.update({ where: { userId: id }, data: { finalAssessment: b.text } });
    await this.audit.log(u.id, 'report.final_assessment', 'User', id); return { ok: true };
  }
}

function skillRows(as: { periodEnd: Date; scores: { skillId: string; level: number; skill: { name: string } }[] }[]): (string | number)[][] {
  const m = new Map<string, { name: string; first: number; last: number }>();
  for (const a of as) for (const s of a.scores) { const e = m.get(s.skillId); if (!e) m.set(s.skillId, { name: s.skill.name, first: s.level, last: s.level }); else e.last = s.level; }
  return [...m.values()].map((e) => [e.name, e.first, e.last]);
}

@Module({ controllers: [ReportsController] })
export class ReportsModule {}
