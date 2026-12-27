import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma';
import { MerchantStatus, ProductStatus, UserRole } from '../constants/enums';

export async function seedDemoData(): Promise<void> {
  console.log('Mulai seeding data demo PrintHub...');

  const defaultPassword = await bcrypt.hash('password123', 10);

  // 1. Akun Admin
  await prisma.user.upsert({
    where: { email: 'admin@printhub.id' },
    update: {},
    create: {
      name: 'Admin PrintHub',
      email: 'admin@printhub.id',
      password: defaultPassword,
      phone: '081200000001',
      role: UserRole.admin,
    },
  });

  // 2. Akun Customer Demo (dengan saldo virtual awal Rp 200.000 untuk simulasi Rekber)
  await prisma.user.upsert({
    where: { email: 'budi@student.ac.id' },
    update: { walletBalance: 200000 },
    create: {
      name: 'Budi Santoso',
      email: 'budi@student.ac.id',
      password: defaultPassword,
      phone: '081234567890',
      role: UserRole.customer,
      walletBalance: 200000,
    },
  });

  // 3. Kategori Layanan
  const categoriesData = [
    {
      name: 'Print Dokumen',
      slug: 'print-dokumen',
      description: 'Cetak dokumen hitam putih maupun berwarna ukuran A4/F4.',
    },
    {
      name: 'Jilid & Finishing',
      slug: 'jilid-finishing',
      description: 'Jilid spiral, softcover, hardcover, dan staples tengah.',
    },
    {
      name: 'Laminating',
      slug: 'laminating',
      description: 'Pelapisan plastik pelindung untuk dokumen penting.',
    },
    {
      name: 'Cetak Poster & Brosur',
      slug: 'cetak-poster-brosur',
      description: 'Cetak warna resolusi tinggi untuk poster, flyer, dan brosur.',
    },
  ];

  const categories = new Map<string, number>();
  for (const cat of categoriesData) {
    const saved = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, description: cat.description },
      create: cat,
    });
    categories.set(cat.slug, saved.id);
  }

  // 4. Merchant 1 (Active)
  const merchantUser1 = await prisma.user.upsert({
    where: { email: 'toko1@printhub.id' },
    update: {},
    create: {
      name: 'Pemilik Print Cepat Kampus',
      email: 'toko1@printhub.id',
      password: defaultPassword,
      phone: '081311112222',
      role: UserRole.merchant,
    },
  });

  const merchant1 = await prisma.merchant.upsert({
    where: { userId: merchantUser1.id },
    update: {
      bankName: 'BCA',
      bankAccountNumber: '1234567890',
      bankAccountName: 'Print Cepat Kampus',
    },
    create: {
      userId: merchantUser1.id,
      storeName: 'Print Cepat Kampus',
      address: 'Jl. Pendidikan No. 12, Dekat Gerbang Utama Kampus',
      phone: '081311112222',
      operatingHours: 'Senin–Sabtu 08.00–21.00',
      bankName: 'BCA',
      bankAccountNumber: '1234567890',
      bankAccountName: 'Print Cepat Kampus',
      isOpen: true,
      status: MerchantStatus.active,
    },
  });

  // 5. Merchant 2 (Active)
  const merchantUser2 = await prisma.user.upsert({
    where: { email: 'toko2@printhub.id' },
    update: {},
    create: {
      name: 'Pemilik Grafika Sejahtera',
      email: 'toko2@printhub.id',
      password: defaultPassword,
      phone: '081333334444',
      role: UserRole.merchant,
    },
  });

  const merchant2 = await prisma.merchant.upsert({
    where: { userId: merchantUser2.id },
    update: {
      bankName: 'Mandiri',
      bankAccountNumber: '1370009876543',
      bankAccountName: 'Grafika Sejahtera',
    },
    create: {
      userId: merchantUser2.id,
      storeName: 'Grafika Sejahtera Copy & Print',
      address: 'Jl. Merdeka Raya No. 45, Ruko Blok B',
      phone: '081333334444',
      operatingHours: 'Senin–Minggu 07.30–22.00',
      bankName: 'Mandiri',
      bankAccountNumber: '1370009876543',
      bankAccountName: 'Grafika Sejahtera',
      isOpen: true,
      status: MerchantStatus.active,
    },
  });

  // 6. Merchant 3 (Pending — untuk uji verifikasi Admin)
  const merchantUser3 = await prisma.user.upsert({
    where: { email: 'toko3@printhub.id' },
    update: {},
    create: {
      name: 'Pemilik Kopi & Cetak Baru',
      email: 'toko3@printhub.id',
      password: defaultPassword,
      phone: '081355556666',
      role: UserRole.merchant,
    },
  });

  await prisma.merchant.upsert({
    where: { userId: merchantUser3.id },
    update: {
      bankName: 'BNI',
      bankAccountNumber: '0987654321',
      bankAccountName: 'Cetak Kilat Baru',
    },
    create: {
      userId: merchantUser3.id,
      storeName: 'Cetak Kilat Baru',
      address: 'Jl. Cendrawasih No. 8',
      phone: '081355556666',
      operatingHours: 'Senin–Jumat 09.00–18.00',
      bankName: 'BNI',
      bankAccountNumber: '0987654321',
      bankAccountName: 'Cetak Kilat Baru',
      isOpen: true,
      status: MerchantStatus.pending,
    },
  });

  // 7. Produk Demo (hanya ditambahkan jika merchant belum memiliki produk)
  const existingProductsCount = await prisma.product.count();
  if (existingProductsCount === 0) {
    const printCatId = categories.get('print-dokumen')!;
    const jilidCatId = categories.get('jilid-finishing')!;
    const laminatingCatId = categories.get('laminating')!;
    const posterCatId = categories.get('cetak-poster-brosur')!;

    await prisma.product.createMany({
      data: [
        {
          merchantId: merchant1.id,
          categoryId: printCatId,
          name: 'Print Hitam Putih A4',
          description: 'Kertas HVS 75gsm tajam, cocok untuk makalah dan skripsi.',
          price: 500,
          estDuration: '15–30 menit',
          requiresDocument: true,
          status: ProductStatus.active,
        },
        {
          merchantId: merchant1.id,
          categoryId: printCatId,
          name: 'Print Berwarna A4',
          description: 'Cetak warna penuh pada HVS 80gsm untuk laporan & grafik.',
          price: 1500,
          estDuration: '20–40 menit',
          requiresDocument: true,
          status: ProductStatus.active,
        },
        {
          merchantId: merchant1.id,
          categoryId: jilidCatId,
          name: 'Print + Jilid Spiral Kawat',
          description: 'Cetak dokumen lengkap dengan cover mika & jilid spiral.',
          price: 12000,
          estDuration: '45 menit',
          requiresDocument: true,
          status: ProductStatus.active,
        },
        {
          merchantId: merchant2.id,
          categoryId: printCatId,
          name: 'Print Hitam Putih F4',
          description: 'Cetak dokumen ukuran Folio/F4 HVS 75gsm.',
          price: 600,
          estDuration: '20 menit',
          requiresDocument: true,
          status: ProductStatus.active,
        },
        {
          merchantId: merchant2.id,
          categoryId: laminatingCatId,
          name: 'Cetak & Laminating A4',
          description: 'Print warna A4 ditambah laminating glossy/doff.',
          price: 6000,
          estDuration: '30 menit',
          requiresDocument: true,
          status: ProductStatus.active,
        },
        {
          merchantId: merchant2.id,
          categoryId: posterCatId,
          name: 'Cetak Poster Art Paper A3',
          description: 'Poster warna full HD pada Art Paper 150gsm.',
          price: 8500,
          estDuration: '1 jam',
          requiresDocument: true,
          status: ProductStatus.active,
        },
      ],
    });
  }

  console.log('Seeding selesai! Akun demo (password: password123):');
  console.log('- Admin    : admin@printhub.id');
  console.log('- Customer : budi@student.ac.id');
  console.log('- Merchant : toko1@printhub.id (active), toko2@printhub.id (active), toko3@printhub.id (pending)');
}


export async function seedIfEmpty(): Promise<void> {
  if ((await prisma.user.count()) === 0) {
    await seedDemoData();
  }
}
