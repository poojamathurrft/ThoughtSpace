import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
/** Resets the e2e database to a known state: Pooja (admin) + Asha (intern). */
export async function seed() {
  const prisma = new PrismaClient();
  await prisma.$executeRawUnsafe(`DO $$ DECLARE r record; BEGIN FOR r IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename NOT IN ('_prisma_migrations') LOOP EXECUTE 'ALTER TABLE "' || r.tablename || '" DISABLE TRIGGER USER'; END LOOP; END $$;`);
  await prisma.$executeRawUnsafe(`TRUNCATE "User","AuditLog","Notification","Project","Task","LeaveRequest","PointTransaction" CASCADE`);
  await prisma.$executeRawUnsafe(`DO $$ DECLARE r record; BEGIN FOR r IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename NOT IN ('_prisma_migrations') LOOP EXECUTE 'ALTER TABLE "' || r.tablename || '" ENABLE TRIGGER USER'; END LOOP; END $$;`);
  const hash = await argon2.hash('password-12345');
  const [admin, intern] = await Promise.all(['ADMIN', 'INTERN'].map((k) => prisma.role.findUniqueOrThrow({ where: { key: k as any } })));
  await prisma.user.create({ data: { email: 'pooja@example.com', name: 'Pooja', roleId: admin.id, passwordHash: hash } });
  await prisma.user.create({ data: { email: 'asha@example.com', name: 'Asha Rao', roleId: intern.id, passwordHash: hash, internProfile: { create: { startDate: new Date() } } } });
  await prisma.$disconnect();
}
