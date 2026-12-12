import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { UsersService } from './users.service';
import { AdminOnly, CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/auth.types';
import { ZodPipe } from '../common/zod.pipe';

const createSchema = z.object({
  email: z.string().email(), name: z.string().trim().min(1).max(120),
  role: z.enum(['INTERN', 'EMPLOYEE', 'FREELANCER', 'COLLABORATOR', 'ADMIN']).default('INTERN'),
  phone: z.string().max(30).optional(), startDate: z.string().date().optional(), college: z.string().max(200).optional(),
});
const updateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(), phone: z.string().max(30).nullable().optional(),
  college: z.string().max(200).nullable().optional(), upiId: z.string().max(100).nullable().optional(),
  endDate: z.string().date().nullable().optional(),
}).strict();

@Controller('users')
export class UsersController {
  constructor(private users: UsersService) {}

  // Admin-only: roster contains contact details.
  @AdminOnly() @Get()
  list(@Query('includeInactive') inc?: string) { return this.users.list(inc === 'true'); }

  @AdminOnly() @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) { return this.users.get(id); }

  @AdminOnly() @Post()
  create(@CurrentUser() a: AuthUser, @Body(new ZodPipe(createSchema)) b: z.infer<typeof createSchema>) { return this.users.create(a.id, b); }

  @AdminOnly() @Patch(':id')
  update(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(updateSchema)) b: z.infer<typeof updateSchema>) {
    return this.users.update(a.id, id, b);
  }

  @AdminOnly() @Post(':id/deactivate')
  deactivate(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.users.setActive(a.id, id, false); }

  @AdminOnly() @Post(':id/access-link')
  accessLink(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.users.accessLink(a.id, id); }

  @AdminOnly() @Delete(':id')
  remove(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.users.remove(a.id, id); }

  @AdminOnly() @Post(':id/reactivate')
  reactivate(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.users.setActive(a.id, id, true); }

  @AdminOnly() @Post(':id/resend-invite')
  resend(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.users.resendInvite(a.id, id); }
}

