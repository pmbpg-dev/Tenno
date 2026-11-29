import { PrismaClient, PlanType, Role } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  // Plans: limits live in data, so changing them never requires a code change.
  const plans = [
    { type: PlanType.TRIAL, durationDays: 90, maxActiveProducts: 8 },
    { type: PlanType.ONE_MONTH, durationDays: 30, maxActiveProducts: 25 },
    { type: PlanType.SIX_MONTHS, durationDays: 180, maxActiveProducts: 25 },
    { type: PlanType.TWELVE_MONTHS, durationDays: 365, maxActiveProducts: 25 },
  ];
  for (const p of plans) {
    await prisma.plan.upsert({ where: { type: p.type }, update: p, create: p });
  }

  const categories = [
    { name: 'مردانه', slug: 'men', displayOrder: 1 },
    { name: 'زنانه', slug: 'women', displayOrder: 2 },
    { name: 'کفش', slug: 'shoes', displayOrder: 3 },
    { name: 'اکسسوری', slug: 'accessories', displayOrder: 4 },
    { name: 'ورزشی', slug: 'sportswear', displayOrder: 5 },
  ];
  for (const c of categories) {
    await prisma.category.upsert({ where: { slug: c.slug }, update: {}, create: c });
  }

  // Default featured collections (Men, Women, Shoes, Accessories, Sportswear). Admins can edit/reorder/disable them.
  const collections = [
    { slug: 'men', title: 'مردانه', category: 'men' },
    { slug: 'women', title: 'زنانه', category: 'women' },
    { slug: 'shoes', title: 'کفش', category: 'shoes' },
    { slug: 'accessories', title: 'اکسسوری', category: 'accessories' },
    { slug: 'sportswear', title: 'ورزشی', category: 'sportswear' },
  ];
  for (const [i, c] of collections.entries()) {
    const category = await prisma.category.findUnique({ where: { slug: c.category } });
    await prisma.featuredCollection.upsert({
      where: { slug: c.slug },
      update: {},
      create: { slug: c.slug, title: c.title, categoryId: category?.id, displayOrder: i },
    });
  }

  const phone = process.env.SEED_ADMIN_PHONE ?? '09120000000';
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password || password.length < 12) {
    throw new Error('Set SEED_ADMIN_PASSWORD (min 12 chars) to create the admin account');
  }
  await prisma.user.upsert({
    where: { phone },
    update: {},
    create: {
      name: 'TENNO Admin',
      phone,
      passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
      role: Role.ADMIN,
    },
  });
  console.log('Seed complete: plans, categories, collections, admin');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
