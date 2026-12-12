import { Request } from 'express';
import { RoleKey } from '@prisma/client';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: RoleKey;
}
export type AuthedRequest = Request & { user: AuthUser };
