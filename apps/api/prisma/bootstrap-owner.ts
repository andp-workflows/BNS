import * as bcrypt from 'bcrypt';
import { PrismaClient, UserRole } from '@prisma/client';

import { assertNotLiveDb } from '../src/common/db-guard';

const prisma = new PrismaClient();

async function main() {
  assertNotLiveDb('bootstrap-owner');
  const fullName = process.env.BOOTSTRAP_OWNER_NAME?.trim();
  const email = process.env.BOOTSTRAP_OWNER_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_OWNER_PASSWORD;

  if (!fullName || !email || !password) {
    throw new Error(
      'BOOTSTRAP_OWNER_NAME, BOOTSTRAP_OWNER_EMAIL and BOOTSTRAP_OWNER_PASSWORD are required',
    );
  }

  if (password.length < 8 || password.length > 72) {
    throw new Error('BOOTSTRAP_OWNER_PASSWORD must be 8 to 72 characters');
  }

  const existingOwner = await prisma.user.findFirst({
    where: { role: UserRole.ADMIN },
    select: { id: true },
  });

  if (existingOwner) {
    console.error('An Owner already exists; no changes were made.');
    process.exitCode = 1;
    return;
  }

  await prisma.user.create({
    data: {
      fullName,
      email,
      password: await bcrypt.hash(password, 10),
      role: UserRole.ADMIN,
    },
  });

  console.log(`Created Owner account for ${email}.`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
