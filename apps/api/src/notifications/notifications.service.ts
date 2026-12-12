import { Controller, Get, Global, Injectable, Module, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/auth.types';

@Injectable()
export class NotificationsService {
  constructor(private prisma: PrismaService, private mail: MailService) {}

  /** In-app notification + email. Idempotent per (user, dedupeKey). Never throws into callers. */
  async notify(userId: string, type: string, title: string, body?: string, link?: string, dedupeKey?: string) {
    try {
      const user = await this.prisma.user.findUnique({ where: { id: userId } });
      if (!user?.isActive) return null;
      if (dedupeKey && await this.prisma.notification.findUnique({ where: { userId_dedupeKey: { userId, dedupeKey } } })) return null;
      const n = await this.prisma.notification.create({ data: { userId, type, title, body, link, dedupeKey } });
      const r = await this.mail.send(user.email, title, `<p>${esc(title)}</p>${body ? `<p>${esc(body)}</p>` : ''}`);
      await this.prisma.notification.update({ where: { id: n.id }, data: { emailStatus: r === 'sent' ? 'SENT' : r === 'skipped' ? 'SKIPPED' : 'FAILED', emailSentAt: r === 'sent' ? new Date() : null } });
      return n;
    } catch { return null; }
  }
  async notifyAdmins(type: string, title: string, body?: string, link?: string, dedupeKey?: string) {
    const admins = await this.prisma.user.findMany({ where: { isActive: true, role: { key: 'ADMIN' } }, select: { id: true } });
    await Promise.all(admins.map((a) => this.notify(a.id, type, title, body, link, dedupeKey)));
  }
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

@Controller('notifications')
export class NotificationsController {
  constructor(private prisma: PrismaService) {}
  @Get() list(@CurrentUser() u: AuthUser) {
    return this.prisma.notification.findMany({ where: { userId: u.id }, orderBy: { createdAt: 'desc' }, take: 100, select: { id: true, type: true, title: true, body: true, link: true, readAt: true, createdAt: true } });
  }
  @Get('unread-count') async unread(@CurrentUser() u: AuthUser) { return { count: await this.prisma.notification.count({ where: { userId: u.id, readAt: null } }) }; }
  @Post('read-all') async readAll(@CurrentUser() u: AuthUser) { await this.prisma.notification.updateMany({ where: { userId: u.id, readAt: null }, data: { readAt: new Date() } }); return { ok: true }; }
  @Post(':id/read') async read(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.prisma.notification.updateMany({ where: { id, userId: u.id, readAt: null }, data: { readAt: new Date() } }); return { ok: true };
  }
}

@Global()
@Module({ controllers: [NotificationsController], providers: [NotificationsService], exports: [NotificationsService] })
export class NotificationsModule {}
