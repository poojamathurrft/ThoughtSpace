import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/setup';
import { PrismaService } from '../src/prisma/prisma.service';


export async function boot(): Promise<{ app: INestApplication; prisma: PrismaService }> {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = mod.createNestApplication();
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

export async function resetDb(prisma: PrismaService) {
  await prisma.$executeRawUnsafe(`
    DO $$ DECLARE r record; BEGIN
      FOR r IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename NOT IN ('Role','_prisma_migrations') LOOP
        EXECUTE 'ALTER TABLE "' || r.tablename || '" DISABLE TRIGGER USER';
        EXECUTE 'TRUNCATE "' || r.tablename || '" CASCADE';
        EXECUTE 'ALTER TABLE "' || r.tablename || '" ENABLE TRIGGER USER';
      END LOOP; END $$;`);
}

export async function makeUser(prisma: PrismaService, email: string, role: 'ADMIN' | 'INTERN', password = 'password-12345') {
  const r = await prisma.role.findUniqueOrThrow({ where: { key: role } });
  return prisma.user.create({ data: { email, name: email.split('@')[0], roleId: r.id, passwordHash: await argon2.hash(password) } });
}
