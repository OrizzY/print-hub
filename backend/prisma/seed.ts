import { prisma } from '../src/config/prisma';
import { seedDemoData } from '../src/utils/seedDemo';

seedDemoData()
  .catch((err) => {
    console.error('Gagal seeding database:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
