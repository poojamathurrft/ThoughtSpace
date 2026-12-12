/* Creates (or promotes) the initial administrator.
   Usage: ADMIN_EMAIL=pooja@example.com ADMIN_NAME=Pooja ADMIN_PASSWORD='...' npm run seed:admin */
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

async function main() {
  const { ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_NAME || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 10) throw new Error('Set ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD (>=10 chars)');
  const prisma = new PrismaClient();
  const role = await prisma.role.findUniqueOrThrow({ where: { key: 'ADMIN' } });
  const passwordHash = await argon2.hash(ADMIN_PASSWORD, { type: argon2.argon2id });
  const u = await prisma.user.upsert({
    where: { email: ADMIN_EMAIL.toLowerCase() },
    update: { roleId: role.id, passwordHash, isActive: true },
    create: { email: ADMIN_EMAIL.toLowerCase(), name: ADMIN_NAME, roleId: role.id, passwordHash },
  });
  console.log('Admin ready:', u.email);
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e.message); process.exit(1); });
