import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { RoleKey } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { IS_PUBLIC, ROLES } from './decorators';

export const AUTH_COOKIE = 'rft_session';

/** Global guard: verifies cookie/bearer JWT, then re-checks the user row on EVERY request
 *  so deactivation / role change / password change take effect immediately. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private jwt: JwtService, private prisma: PrismaService, private reflector: Reflector) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()])) return true;
    const req = ctx.switchToHttp().getRequest();
    const bearer = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : undefined;
    const token: string | undefined = req.cookies?.[AUTH_COOKIE] ?? bearer;
    if (!token) throw new UnauthorizedException();
    // CSRF defence for cookie auth: state-changing requests need a custom header, which browsers
    // only allow cross-origin after a CORS preflight (blocked by the origin allowlist).
    if (req.cookies?.[AUTH_COOKIE] && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && process.env.CSRF_PROTECTION !== 'false' && req.headers['x-rft-csrf'] !== '1') throw new ForbiddenException('Missing CSRF header');
    let payload: { sub: string; tv: number };
    try { payload = await this.jwt.verifyAsync(token); } catch { throw new UnauthorizedException(); }
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, include: { role: true } });
    if (!user || !user.isActive || user.tokenVersion !== payload.tv) throw new UnauthorizedException();
    req.user = { id: user.id, email: user.email, name: user.name, role: user.role.key };
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}
  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<RoleKey[]>(ROLES, [ctx.getHandler(), ctx.getClass()]);
    if (!roles?.length) return true;
    const user = ctx.switchToHttp().getRequest().user;
    if (!user || !roles.includes(user.role)) throw new ForbiddenException('Insufficient permissions');
    return true;
  }
}
