import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AuthUser } from './auth.types';

export const isAdmin = (u: AuthUser) => u.role === 'ADMIN';
export const requireAdmin = (u: AuthUser) => { if (!isAdmin(u)) throw new ForbiddenException(); };
/** 'YYYY-MM-DD' -> Date at UTC midnight (matches @db.Date). */
export const day = (s: string) => new Date(`${s}T00:00:00.000Z`);
export const dayOrNull = (s?: string | null) => (s ? day(s) : s === null ? null : undefined);
export const today = () => day(new Date().toISOString().slice(0, 10));
export const iso = (d: Date) => d.toISOString().slice(0, 10);
export const bad = (m: string): never => { throw new BadRequestException(m); };
export const dateStr = (z: any) => z.string().date();
