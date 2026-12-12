import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { z } from 'zod';
import { AuthService } from './auth.service';
import { CurrentUser, Public } from '../common/decorators';
import { AuthUser } from '../common/auth.types';
import { AUTH_COOKIE } from '../common/guards';
import { ZodPipe } from '../common/zod.pipe';
import { Env } from '../config/env';

export const passwordSchema = z.string().min(10, 'At least 10 characters').max(128);
const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1).max(128) });
const tokenPwSchema = z.object({ token: z.string().min(20).max(200), password: passwordSchema });
const forgotSchema = z.object({ email: z.string().email() });

// Configurable via AUTH_RATE_LIMIT (requests/min/IP, default 10).
const AUTH_LIMIT = { default: { limit: () => Number(process.env.AUTH_RATE_LIMIT ?? 10), ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService, private cfg: ConfigService<Env, true>) {}

  private cookieOpts() {
    return {
      httpOnly: true,
      secure: this.cfg.get('COOKIE_SECURE', { infer: true }) === 'true',
      sameSite: this.cfg.get('COOKIE_SAMESITE', { infer: true }),
      path: '/',
      maxAge: 7 * 864e5,
    } as const;
  }

  @Public() @Throttle(AUTH_LIMIT) @Post('login') @HttpCode(200)
  async login(@Body(new ZodPipe(loginSchema)) body: z.infer<typeof loginSchema>, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { token, user } = await this.auth.login(body.email, body.password, req.ip);
    res.cookie(AUTH_COOKIE, token, this.cookieOpts());
    return { user };
  }

  @Post('logout') @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    const opts: Record<string, unknown> = { ...this.cookieOpts() };
    delete opts.maxAge;
    res.clearCookie(AUTH_COOKIE, opts);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) { return { user }; }

  @Public() @Throttle(AUTH_LIMIT) @Post('accept-invite') @HttpCode(204)
  async acceptInvite(@Body(new ZodPipe(tokenPwSchema)) b: z.infer<typeof tokenPwSchema>) {
    await this.auth.setPasswordWithToken(b.token, 'INVITE', b.password);
  }

  @Public() @Throttle(AUTH_LIMIT) @Post('forgot-password') @HttpCode(204)
  async forgot(@Body(new ZodPipe(forgotSchema)) b: z.infer<typeof forgotSchema>) { await this.auth.forgotPassword(b.email); }

  @Public() @Throttle(AUTH_LIMIT) @Post('reset-password') @HttpCode(204)
  async reset(@Body(new ZodPipe(tokenPwSchema)) b: z.infer<typeof tokenPwSchema>) {
    await this.auth.setPasswordWithToken(b.token, 'PASSWORD_RESET', b.password);
  }
}
