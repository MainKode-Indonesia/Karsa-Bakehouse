import type { Timestamp } from 'firebase/firestore';

export type ProductCategory =
  | 'Roti Artisan'
  | 'Kue Tart & Cake'
  | 'Pastry & Viennoiserie'
  | 'Hampers';

export type ProductVisualType = 'photo' | 'hamper_svg';

export interface BakeryProduct {
  id: string;
  name: string;
  category: ProductCategory;
  description: string;
  price: number;
  stock: number;
  soldCount: number;
  unitLabel: string;
  imageUrl: string;
  visualType: ProductVisualType;
  badgeText: string;
  isFeatured: boolean;
  isAvailable: boolean;
  persistedInDb?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type LoyaltyTier = 'Silver' | 'Gold' | 'Platinum';

export interface CustomerProfile {
  uid: string;
  displayName: string;
  email: string;
  whatsappNumber: string;
  birthDate: string;
  loyaltyPoints: number;
  totalSpent: number;
  ordersCount: number;
  tier: LoyaltyTier;
  birthdayDiscountUsedYear: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type DeliveryMethod = 'delivery' | 'pickup';
export type PaymentMethod = 'qris' | 'bank_transfer';
export type PaymentStatus = 'pending' | 'paid' | 'failed';
export type OrderStatus =
  | 'pending_payment'
  | 'confirmed'
  | 'baking'
  | 'ready'
  | 'delivering'
  | 'completed'
  | 'cancelled';

export interface OrderLineItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  subtotal: number;
}

export interface BakeryOrder {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  whatsappNumber: string;
  deliveryAddress: string;
  deliveryMethod: DeliveryMethod;
  items: OrderLineItem[];
  subtotal: number;
  discountAmount: number;
  birthdayDiscountApplied: boolean;
  pointsRedeemed: number;
  pointsEarned: number;
  deliveryFee: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  notes: string;
  whatsappNotifiedAt: string;
  orderMonth: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type WhatsappMessageType =
  | 'order_confirmation'
  | 'status_update'
  | 'birthday_promo'
  | 'monthly_report';

export interface WhatsappLogEntry {
  id: string;
  orderId: string;
  customerId: string;
  recipientName: string;
  recipientPhone: string;
  messageType: WhatsappMessageType;
  messageBody: string;
  deliveryStatus: 'queued' | 'sent' | 'opened_wa';
  createdAt?: Timestamp;
}

export interface StoreSettings {
  merchantName: string;
  ownerWhatsapp: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  qrisMerchantId: string;
  autoWhatsappEnabled: boolean;
  birthdayDiscountPercent: number;
  updatedAt?: Timestamp;
}

export interface CartItem {
  product: BakeryProduct;
  quantity: number;
}

export type ActivePage = 'storefront' | 'tracking' | 'loyalty' | 'admin';
