import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';

/** Uniform error shape; never leaks stack traces or SQL. 5xx are logged. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private log = new Logger('Errors');
  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse(); const req = host.switchToHttp().getRequest();
    let status = HttpStatus.INTERNAL_SERVER_ERROR; let body: Record<string, unknown> = { message: 'Internal server error' };
    if (e instanceof HttpException) { status = e.getStatus(); const r = e.getResponse(); body = typeof r === 'string' ? { message: r } : (r as Record<string, unknown>); }
    else if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2002') { status = 409; body = { message: 'Already exists' }; }
      else if (e.code === 'P2025') { status = 404; body = { message: 'Not found' }; }
      else if (e.code === 'P2003') { status = 400; body = { message: 'Related record not found' }; }
    }
    if (status >= 500) this.log.error(`${req.method} ${req.url} → ${status}: ${(e as Error)?.stack ?? e}`);
    res.status(status).json({ statusCode: status, ...body });
  }
}
