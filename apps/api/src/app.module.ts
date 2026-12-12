import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { validateEnv } from './config/env';
import { PrismaModule } from './prisma/prisma.module';
import { AuditModule } from './audit/audit.service';
import { MailModule } from './mail/mail.service';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { NotificationsModule } from './notifications/notifications.service';
import { ProjectsModule } from './projects/projects.module';
import { TasksModule } from './tasks/tasks.controller';
import { JobsModule } from './jobs/jobs.module';
import { PointsModule } from './points/points.module';
import { GrowthModule } from './growth/growth.module';
import { CollabModule } from './growth/collab.module';
import { StorageModule } from './storage/storage.module';
import { ReimbursementsModule } from './ops/reimbursements.module';
import { LeaveModule } from './ops/leave.module';
import { CommsModule } from './ops/comms.module';
import { ReportsModule } from './reports/reports.module';
import { HealthController } from './health/health.controller';
import { AuthGuard, RolesGuard } from './common/guards';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    PrismaModule, AuditModule, MailModule, AuthModule, UsersModule, NotificationsModule, ProjectsModule, TasksModule, PointsModule, GrowthModule, StorageModule, ReimbursementsModule, LeaveModule, CommsModule, ReportsModule, CollabModule, JobsModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
