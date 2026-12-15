import type { BakeryOrder, LoyaltyTier, OrderStatus } from '../types/bakery';

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const VALIDATION_LIMITS = {
  idPattern: /^[a-zA-Z0-9_\-]+$/,
  whatsappPattern: /^\+?[0-9]{8,16}$/,
  optionalWhatsappPattern: /^(\+?[0-9]{8,16})?$/,
  birthDatePattern: /^([0-9]{4}-[0-9]{2}-[0-9]{2})?$/,
  orderNumberPattern: /^KRS-[0-9]{8}-[0-9A-Z]{3,8}$/,
  orderMonthPattern: /^[0-9]{4}-[0-9]{2}$/,
  productNameMax: 120,
  productDescMax: 600,
  unitLabelMax: 40,
  badgeTextMax: 40,
  customerNameMax: 100,
  addressMax: 400,
  notesMax: 300,
  paymentRefMax: 100,
  waMessageMax: 2000,
  maxItemsPerOrder: 30,
};

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function sanitizeId(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_\-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
}

export function normalizePhoneInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9+]/g, '');
  if (cleaned.startsWith('0')) {
    return '+62' + cleaned.slice(1);
  }
  if (cleaned.startsWith('62')) {
    return '+' + cleaned;
  }
  return cleaned;
}

export function isValidWhatsapp(phone: string): boolean {
  return VALIDATION_LIMITS.whatsappPattern.test(phone.trim());
}

export function computeTier(totalSpent: number): LoyaltyTier {
  if (totalSpent >= 3_000_000) return 'Platinum';
  if (totalSpent >= 1_000_000) return 'Gold';
  return 'Silver';
}

export function isBirthdayDiscountAvailable(
  birthDate: string,
  birthdayDiscountUsedYear: number,
  now: Date = new Date(),
): boolean {
  if (!birthDate || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(birthDate)) {
    return false;
  }
  const birthMonth = Number(birthDate.slice(5, 7));
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();
  return birthMonth === currentMonth && birthdayDiscountUsedYear !== currentYear;
}

export function generateOrderNumber(now: Date = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const suffix = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `KRS-${yyyy}${mm}${dd}-${suffix}`;
}

export function getOrderMonth(now: Date = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

export function getOrderStatusLabel(status: OrderStatus): string {
  const map: Record<OrderStatus, string> = {
    pending_payment: 'Menunggu Pembayaran',
    confirmed: 'Pesanan Dikonfirmasi',
    baking: 'Sedang Dipanggang',
    ready: 'Siap Diambil / Dikirim',
    delivering: 'Dalam Pengiriman',
    completed: 'Selesai',
    cancelled: 'Dibatalkan',
  };
  return map[status];
}

export function buildOrderWhatsappMessage(order: BakeryOrder, statusLabel: string): string {
  const itemLines = order.items
    .map((item) => `- ${item.name} x${item.quantity} (${formatRupiah(item.subtotal)})`)
    .join('\n');

  const lines = [
    `*KARSA BAKEHOUSE — Notifikasi Pesanan*`,
    `Halo ${order.customerName},`,
    ``,
    `No. Pesanan: *${order.orderNumber}*`,
    `Status: *${statusLabel}*`,
    `Metode Bayar: ${order.paymentMethod === 'qris' ? 'QRIS' : 'Transfer Bank'} (${order.paymentStatus === 'paid' ? 'Lunas' : 'Menunggu'})`,
    ``,
    `*Rincian Kue:*`,
    itemLines,
    ``,
    order.discountAmount > 0 ? `Diskon & Poin: -${formatRupiah(order.discountAmount)}` : null,
    `Ongkos Kirim: ${order.deliveryFee === 0 ? 'Gratis' : formatRupiah(order.deliveryFee)}`,
    `*Total Bayar: ${formatRupiah(order.totalAmount)}*`,
    `Poin Reward Didapat: +${order.pointsEarned} poin`,
    ``,
    `Pantau status pemanggangan secara real-time di aplikasi Karsa Bakehouse.`,
    `Terima kasih telah memesan roti & kue segar bersama kami.`,
  ].filter((line): line is string => line !== null);

  return lines.join('\n').slice(0, VALIDATION_LIMITS.waMessageMax);
}

export function buildMonthlyReportWhatsappMessage(params: {
  monthLabel: string;
  totalRevenue: number;
  totalOrders: number;
  completedOrders: number;
  qrisCount: number;
  transferCount: number;
  topProductName: string;
  totalDiscounts: number;
}): string {
  const lines = [
    `*LAPORAN PENJUALAN BULANAN — KARSA BAKEHOUSE*`,
    `Periode: *${params.monthLabel}*`,
    ``,
    `Total Pendapatan: *${formatRupiah(params.totalRevenue)}*`,
    `Total Pesanan: ${params.totalOrders} (${params.completedOrders} selesai)`,
    `Metode QRIS: ${params.qrisCount} transaksi`,
    `Transfer Bank: ${params.transferCount} transaksi`,
    `Total Diskon & Poin: ${formatRupiah(params.totalDiscounts)}`,
    `Produk Terlaris: *${params.topProductName}*`,
    ``,
    `Laporan otomatis dikirim dari Dasbor Admin Karsa Bakehouse.`,
  ];
  return lines.join('\n').slice(0, VALIDATION_LIMITS.waMessageMax);
}

export function buildWaDeepLink(phone: string, message: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  const normalized = digits.startsWith('0') ? '62' + digits.slice(1) : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
