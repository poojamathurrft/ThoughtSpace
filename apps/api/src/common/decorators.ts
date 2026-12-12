import { SetMetadata, createParamDecorator, ExecutionContext } from '@nestjs/common';
import { RoleKey } from '@prisma/client';
import { AuthUser } from './auth.types';

export const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);
export const ROLES = 'roles';
export const Roles = (...roles: RoleKey[]) => SetMetadata(ROLES, roles);
export const AdminOnly = () => Roles(RoleKey.ADMIN);
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser =>
  ctx.switchToHttp().getRequest().user);
