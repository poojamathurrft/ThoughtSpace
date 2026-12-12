import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { RoleKey } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { AuditService } from '../audit/audit.service';

const select = {
  id: true, email: true, name: true, phone: true, isActive: true, deactivatedAt: true, lastLoginAt: true, createdAt: true,
  role: { select: { key: true, name: true } },
  internProfile: { select: { startDate: true, endDate: true, college: true, bio: true, upiId: true } },
} as const;

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService, private auth: AuthService, private audit: AuditService) {}

  list(includeInactive: boolean) {
    return this.prisma.user.findMany({ where: includeInactive ? {} : { isActive: true }, select, orderBy: { name: 'asc' } });
  }

  async get(id: string) {
    const u = await this.prisma.user.findUnique({ where: { id }, select });
    if (!u) throw new NotFoundException('User not found');
    return u;
  }

  async create(actorId: string, d: { email: string; name: string; role: RoleKey; phone?: string; startDate?: string; college?: string }) {
    const email = d.email.toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) throw new ConflictException('Email already in use');
    const role = await this.prisma.role.findUniqueOrThrow({ where: { key: d.role } });
    const user = await this.prisma.user.create({
      data: {
        email, name: d.name, phone: d.phone, roleId: role.id,
        ...(d.role === 'INTERN' && {
          internProfile: { create: { startDate: new Date(d.startDate ?? new Date().toISOString().slice(0, 10)), college: d.college } },
        }),
      },
      select,
    });
    await this.audit.log(actorId, 'user.create', 'User', user.id, { role: d.role });
    const mail = await this.auth.sendInvite(user.id);
    return { user, inviteEmail: mail };
  }

  async update(actorId: string, id: string, d: { name?: string; phone?: string | null; college?: string | null; upiId?: string | null; endDate?: string | null }) {
    await this.get(id);
    const { college, upiId, endDate, ...base } = d;
    const hasProfile = college !== undefined || upiId !== undefined || endDate !== undefined;
    await this.prisma.user.update({
      where: { id },
      data: {
        ...base,
        ...(hasProfile && {
          internProfile: { update: { college, upiId, endDate: endDate === undefined ? undefined : endDate ? new Date(endDate) : null } },
        }),
      },
    });
    await this.audit.log(actorId, 'user.update', 'User', id, { fields: Object.keys(d) });
    return this.get(id);
  }

  /** Deactivation keeps all history; bumps tokenVersion so existing sessions die immediately. */
  async setActive(actorId: string, id: string, active: boolean) {
    if (!active && actorId === id) throw new BadRequestException('You cannot deactivate yourself');
    const target = await this.get(id);
    if (!active && target.role.key === 'ADMIN' && (await this.prisma.user.count({ where: { isActive: true, role: { key: 'ADMIN' }, id: { not: id } } })) === 0) throw new BadRequestException('Keep at least one active administrator');
    await this.prisma.user.update({
      where: { id },
      data: active
        ? { isActive: true, deactivatedAt: null }
        : { isActive: false, deactivatedAt: new Date(), tokenVersion: { increment: 1 } },
    });
    await this.audit.log(actorId, active ? 'user.reactivate' : 'user.deactivate', 'User', id);
    return this.get(id);
  }

  /** Permanent delete, only for accounts with no real records (tasks, points, money, feedback...). Anything else must stay deactivated. */
  async remove(actorId: string, id: string) {
    if (actorId === id) throw new BadRequestException('You cannot delete yourself');
    const target = await this.get(id);
    if (target.role.key === 'ADMIN' && (await this.prisma.user.count({ where: { isActive: true, role: { key: 'ADMIN' }, id: { not: id } } })) === 0) throw new BadRequestException('Keep at least one active administrator');
    try {
      await this.prisma.$transaction([
        this.prisma.notification.deleteMany({ where: { userId: id } }),
        this.prisma.authToken.deleteMany({ where: { userId: id } }),
        this.prisma.auditLog.deleteMany({ where: { actorId: id } }),
        this.prisma.internProfile.deleteMany({ where: { userId: id } }),
        this.prisma.user.delete({ where: { id } }),
      ]);
    } catch (e) {
      if ((e as { code?: string }).code === 'P2003' || (e as { code?: string }).code === 'P2014') throw new ConflictException('This account has history (tasks, points, payments or feedback), so it can only be deactivated');
      throw e;
    }
    await this.audit.log(actorId, 'user.delete', 'User', id, { email: target.email });
    return { deleted: true };
  }

  /** Shareable invite (new account) or password-reset (existing) link, for when email is not available. Never for administrators. */
  async accessLink(actorId: string, id: string) {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id }, include: { role: true } });
    if (u.role.key === 'ADMIN') throw new BadRequestException('Links cannot be created for administrator accounts');
    if (!u.isActive) throw new BadRequestException('Reactivate this account first');
    const kind = u.passwordHash ? 'PASSWORD_RESET' : 'INVITE';
    const link = await this.auth.accessLink(id, kind);
    await this.audit.log(actorId, 'user.access_link', 'User', id, { kind });
    return { kind, ...link };
  }

  async resendInvite(actorId: string, id: string) {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id } });
    if (u.passwordHash) throw new BadRequestException('User already set a password');
    await this.audit.log(actorId, 'user.resend_invite', 'User', id);
    return { inviteEmail: await this.auth.sendInvite(id) };
  }
}
