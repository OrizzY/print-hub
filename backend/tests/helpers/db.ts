import bcrypt from 'bcryptjs';
import { prisma } from '../../src/config/prisma';
import { MerchantStatus, ProductStatus, UserRole } from '../../src/constants/enums';
import { signAuthToken } from '../../src/middlewares/auth';
import { clearRevokedTokens } from '../../src/utils/tokenBlacklist';

export async function resetDatabase(): Promise<void> {
  clearRevokedTokens();
  await prisma.orderStatusHistory.deleteMany();
  await prisma.review.deleteMany();
  await prisma.payoutRequest.deleteMany();
  await prisma.escrowTransaction.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.document.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();
  await prisma.merchant.deleteMany();
  await prisma.user.deleteMany();
}

export async function createUserWithToken(params: {
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  password?: string;
}) {
  const hashedPassword = await bcrypt.hash(params.password ?? 'password123', 6);
  const user = await prisma.user.create({
    data: {
      name: params.name,
      email: params.email,
      password: hashedPassword,
      phone: params.phone ?? '08123456789',
      role: params.role,
      walletBalance: params.role === UserRole.customer ? 200000 : 0,
    },
  });

  const token = signAuthToken({
    userId: user.id,
    email: user.email,
    role: user.role as UserRole,
  });

  return { user, token };
}

export async function createMerchantUser(params: {
  name: string;
  email: string;
  storeName: string;
  address?: string;
  status?: MerchantStatus;
  isOpen?: boolean;
}) {
  const { user, token } = await createUserWithToken({
    name: params.name,
    email: params.email,
    role: UserRole.merchant,
  });

  const merchant = await prisma.merchant.create({
    data: {
      userId: user.id,
      storeName: params.storeName,
      address: params.address ?? 'Jl. Kampus No. 1',
      phone: '081300001111',
      operatingHours: '08.00-20.00',
      bankName: 'BCA',
      bankAccountNumber: '1234567890',
      bankAccountName: params.storeName,
      isOpen: params.isOpen ?? true,
      status: params.status ?? MerchantStatus.active,
    },
  });

  return { user, merchant, token };
}

export async function createCategory(name = 'Print Dokumen', slug = 'print-dokumen') {
  return prisma.category.create({
    data: {
      name,
      slug,
      description: `Kategori ${name}`,
    },
  });
}

export async function createProduct(params: {
  merchantId: number;
  categoryId: number;
  name: string;
  price?: number;
  status?: ProductStatus;
}) {
  return prisma.product.create({
    data: {
      merchantId: params.merchantId,
      categoryId: params.categoryId,
      name: params.name,
      description: `Layanan ${params.name}`,
      price: params.price ?? 500,
      estDuration: '30 menit',
      requiresDocument: true,
      status: params.status ?? ProductStatus.active,
    },
  });
}
