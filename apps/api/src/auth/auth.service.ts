import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { AuditService } from '../audit/audit.service';
import { Env } from '../config/env';

export type TokenPurpose = 'INVITE' | 'PASSWORD_RESET';
const TTL_MS: Record<TokenPurpose, number> = { INVITE: 7 * 864e5, PASSWORD_RESET: 60 * 60e3 };
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

// Verified against a dummy hash to keep login timing similar for unknown emails.
const DUMMY_HASH_PROMISE = argon2.hash('dummy-password-for-timing');

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService, private jwt: JwtService, private mail: MailService,
    private audit: AuditService, private cfg: ConfigService<Env, true>,
  ) {}

  hashPassword(pw: string) { return argon2.hash(pw, { type: argon2.argon2id }); }

  async login(email: string, password: string, ip?: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() }, include: { role: true } });
    const ok = user?.passwordHash
      ? await argon2.verify(user.passwordHash, password)
      : (await argon2.verify(await DUMMY_HASH_PROMISE, password), false);
    if (!user || !ok || !user.isActive) throw new UnauthorizedException('Invalid credentials');
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.audit.log(user.id, 'auth.login', 'User', user.id, undefined, ip);
    return { token: await this.sign(user.id, user.tokenVersion), user: this.publicUser(user) };
  }

  sign(userId: string, tv: number) { return this.jwt.signAsync({ sub: userId, tv }); }

  publicUser(u: { id: string; email: string; name: string; role: { key: string } }) {
    return { id: u.id, email: u.email, name: u.name, role: u.role.key };
  }

  /** Creates a single-use token; previous unused tokens of same purpose are invalidated. */
  async issueToken(userId: string, purpose: TokenPurpose): Promise<string> {
    const raw = randomBytes(32).toString('hex');
    await this.prisma.$transaction([
      this.prisma.authToken.updateMany({ where: { userId, purpose, usedAt: null }, data: { usedAt: new Date() } }),
      this.prisma.authToken.create({ data: { userId, purpose, tokenHash: sha(raw), expiresAt: new Date(Date.now() + TTL_MS[purpose]) } }),
    ]);
    return raw;
  }

  private async consume(raw: string, purpose: TokenPurpose) {
    const t = await this.prisma.authToken.findUnique({ where: { tokenHash: sha(raw) } });
    if (!t || t.purpose !== purpose || t.usedAt || t.expiresAt < new Date()) throw new BadRequestException('Link is invalid or expired');
    // atomic single-use claim
    const claimed = await this.prisma.authToken.updateMany({ where: { id: t.id, usedAt: null }, data: { usedAt: new Date() } });
    if (claimed.count !== 1) throw new BadRequestException('Link is invalid or expired');
    return t.userId;
  }

  async setPasswordWithToken(raw: string, purpose: TokenPurpose, password: string) {
    const userId = await this.consume(raw, purpose);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.isActive) throw new BadRequestException('Link is invalid or expired');
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await this.hashPassword(password), tokenVersion: { increment: 1 } },
    });
    await this.audit.log(userId, purpose === 'INVITE' ? 'auth.accept_invite' : 'auth.reset_password', 'User', userId);
  }

  /** Admin-shared link (no email needed). The raw token is only returned here, never stored. */
  async accessLink(userId: string, purpose: 'INVITE' | 'PASSWORD_RESET') {
    const raw = await this.issueToken(userId, purpose);
    const path = purpose === 'INVITE' ? 'accept-invite' : 'reset-password';
    return { url: `${this.cfg.get('FRONTEND_URL', { infer: true })}/${path}?token=${raw}`, expiresInHours: TTL_MS[purpose] / 3_600_000 };
  }

  async sendInvite(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const raw = await this.issueToken(userId, 'INVITE');
    const url = `${this.cfg.get('FRONTEND_URL', { infer: true })}/accept-invite?token=${raw}`;
    return this.mail.send(user.email, 'You are invited to Room for Thought',
      `<p>Hi ${esc(user.name)},</p><p>Pooja invited you to Room for Thought. <a href="${url}">Set your password</a> (valid 7 days).</p>`);
  }

  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user || !user.isActive) return; // no enumeration
    const raw = await this.issueToken(user.id, 'PASSWORD_RESET');
    const url = `${this.cfg.get('FRONTEND_URL', { infer: true })}/reset-password?token=${raw}`;
    await this.mail.send(user.email, 'Reset your password',
      `<p>Hi ${esc(user.name)},</p><p><a href="${url}">Reset your password</a>. Link valid 1 hour. Ignore if not requested.</p>`);
  }
}

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
