import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_PRODUCTS,
  DEFAULT_STORE_SETTINGS,
  HISTORICAL_SAMPLE_ORDERS,
} from '../data/defaultCatalog';
import {
  buildMonthlyReportWhatsappMessage,
  buildOrderWhatsappMessage,
  buildWaDeepLink,
  computeTier,
  generateOrderNumber,
  getOrderMonth,
  getOrderStatusLabel,
  normalizePhoneInput,
  sanitizeId,
  VALIDATION_LIMITS,
} from '../lib/validation';
import type {
  BakeryOrder,
  BakeryProduct,
  CartItem,
  CustomerProfile,
  DeliveryMethod,
  OrderStatus,
  PaymentMethod,
  StoreSettings,
  WhatsappLogEntry,
} from '../types/bakery';

export async function dispatchWhatsappApi(
  phone: string,
  message: string,
  type: WhatsappLogEntry['messageType'],
): Promise<{ waUrl: string; mode: string }> {
  const fallbackWaUrl = buildWaDeepLink(phone, message);
  try {
    const res = await fetch('/api/whatsapp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, message, type }),
    });
    if (!res.ok) {
      return { waUrl: fallbackWaUrl, mode: 'wa_deeplink' };
    }
    const data = (await res.json()) as { waUrl?: string; mode?: string };
    return {
      waUrl: data.waUrl || fallbackWaUrl,
      mode: data.mode || 'wa_deeplink',
    };
  } catch {
    return { waUrl: fallbackWaUrl, mode: 'wa_deeplink' };
  }
}

export async function ensureCustomerProfile(user: User): Promise<CustomerProfile> {
  const path = `customers/${user.uid}`;
  try {
    const ref = doc(db, 'customers', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as CustomerProfile;
    }

    const newProfile: Omit<CustomerProfile, 'createdAt' | 'updatedAt'> & {
      createdAt: ReturnType<typeof serverTimestamp>;
      updatedAt: ReturnType<typeof serverTimestamp>;
    } = {
      uid: user.uid,
      displayName: (user.displayName || user.email?.split('@')[0] || 'Pelanggan Karsa').slice(
        0,
        VALIDATION_LIMITS.customerNameMax,
      ),
      email: user.email || '',
      whatsappNumber: '',
      birthDate: '',
      loyaltyPoints: 100,
      totalSpent: 0,
      ordersCount: 0,
      tier: 'Silver',
      birthdayDiscountUsedYear: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, newProfile);
    const createdSnap = await getDoc(ref);
    return createdSnap.data() as CustomerProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateCustomerProfileDetails(
  uid: string,
  input: { displayName: string; whatsappNumber: string; birthDate: string },
): Promise<void> {
  const path = `customers/${uid}`;
  const cleanPhone = input.whatsappNumber.trim()
    ? normalizePhoneInput(input.whatsappNumber.trim())
    : '';
  try {
    await updateDoc(doc(db, 'customers', uid), {
      displayName: input.displayName.trim().slice(0, VALIDATION_LIMITS.customerNameMax),
      whatsappNumber: cleanPhone,
      birthDate: input.birthDate.trim(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchStoreSettings(): Promise<StoreSettings> {
  const path = 'storeSettings/config';
  try {
    const snap = await getDoc(doc(db, 'storeSettings', 'config'));
    if (snap.exists()) {
      return snap.data() as StoreSettings;
    }
    return DEFAULT_STORE_SETTINGS;
  } catch {
    return DEFAULT_STORE_SETTINGS;
  }
}

export async function saveStoreSettings(settings: Omit<StoreSettings, 'updatedAt'>): Promise<void> {
  const path = 'storeSettings/config';
  try {
    await setDoc(doc(db, 'storeSettings', 'config'), {
      ...settings,
      ownerWhatsapp: normalizePhoneInput(settings.ownerWhatsapp),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createCheckoutOrder(params: {
  user: User;
  profile: CustomerProfile;
  cart: CartItem[];
  customerName: string;
  whatsappNumber: string;
  deliveryMethod: DeliveryMethod;
  deliveryAddress: string;
  paymentMethod: PaymentMethod;
  notes: string;
  applyBirthdayDiscount: boolean;
  birthdayDiscountPercent: number;
  pointsToRedeem: number;
}): Promise<BakeryOrder> {
  const now = new Date();
  const orderId = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const orderNumber = generateOrderNumber(now);
  const cleanPhone = normalizePhoneInput(params.whatsappNumber.trim());

  const items = params.cart.slice(0, VALIDATION_LIMITS.maxItemsPerOrder).map((c) => ({
    productId: c.product.id,
    name: c.product.name.slice(0, VALIDATION_LIMITS.productNameMax),
    price: c.product.price,
    quantity: c.quantity,
    subtotal: c.product.price * c.quantity,
  }));

  const subtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
  const birthdayDiscount = params.applyBirthdayDiscount
    ? Math.round((subtotal * params.birthdayDiscountPercent) / 100)
    : 0;
  const maxRedeemablePoints = Math.min(params.pointsToRedeem, params.profile.loyaltyPoints);
  const pointsDiscount = Math.min(
    Math.floor(maxRedeemablePoints / 100) * 10000,
    Math.max(0, subtotal - birthdayDiscount),
  );
  const actualPointsRedeemed = Math.floor(pointsDiscount / 10000) * 100;
  const discountAmount = birthdayDiscount + pointsDiscount;

  const deliveryFee =
    params.deliveryMethod === 'pickup' ? 0 : subtotal - discountAmount >= 250_000 ? 0 : 15_000;
  const totalAmount = Math.max(0, subtotal - discountAmount + deliveryFee);
  const pointsEarned = Math.max(5, Math.floor(totalAmount / 10_000));

  const newTotalSpent = params.profile.totalSpent + totalAmount;
  const newLoyaltyPoints = Math.max(
    0,
    params.profile.loyaltyPoints - actualPointsRedeemed + pointsEarned,
  );
  const newTier = computeTier(newTotalSpent);

  const orderPayload = {
    orderNumber,
    customerId: params.user.uid,
    customerName: params.customerName.trim().slice(0, VALIDATION_LIMITS.customerNameMax),
    customerEmail: params.user.email || params.profile.email,
    whatsappNumber: cleanPhone,
    deliveryAddress:
      params.deliveryMethod === 'pickup'
        ? 'Ambil langsung di Outlet Karsa Bakehouse (Jl. Senopati No. 18, Jakarta)'
        : params.deliveryAddress.trim().slice(0, VALIDATION_LIMITS.addressMax),
    deliveryMethod: params.deliveryMethod,
    items,
    subtotal,
    discountAmount,
    birthdayDiscountApplied: params.applyBirthdayDiscount,
    pointsRedeemed: actualPointsRedeemed,
    pointsEarned,
    deliveryFee,
    totalAmount,
    paymentMethod: params.paymentMethod,
    paymentReference: '',
    paymentStatus: 'pending' as const,
    orderStatus: 'pending_payment' as const,
    notes: params.notes.trim().slice(0, VALIDATION_LIMITS.notesMax),
    whatsappNotifiedAt: '',
    orderMonth: getOrderMonth(now),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', orderId), orderPayload);

    batch.update(doc(db, 'customers', params.user.uid), {
      whatsappNumber: cleanPhone,
      loyaltyPoints: newLoyaltyPoints,
      totalSpent: newTotalSpent,
      ordersCount: params.profile.ordersCount + 1,
      tier: newTier,
      birthdayDiscountUsedYear: params.applyBirthdayDiscount
        ? now.getFullYear()
        : params.profile.birthdayDiscountUsedYear,
      updatedAt: serverTimestamp(),
    });

    for (const cartItem of params.cart) {
      if (cartItem.product.persistedInDb && cartItem.product.stock >= cartItem.quantity) {
        batch.update(doc(db, 'products', cartItem.product.id), {
          stock: cartItem.product.stock - cartItem.quantity,
          soldCount: cartItem.product.soldCount + cartItem.quantity,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();

    return {
      ...orderPayload,
      id: orderId,
      createdAt: undefined,
      updatedAt: undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }
}

export async function confirmOrderPaymentAndNotify(params: {
  order: BakeryOrder;
  paymentReference: string;
}): Promise<{ waUrl: string; messageBody: string; mode: string }> {
  const notifiedAt = new Date().toISOString();
  const updatedOrder: BakeryOrder = {
    ...params.order,
    paymentStatus: 'paid',
    orderStatus: 'confirmed',
    paymentReference: params.paymentReference.trim().slice(0, VALIDATION_LIMITS.paymentRefMax),
    whatsappNotifiedAt: notifiedAt,
  };

  const messageBody = buildOrderWhatsappMessage(updatedOrder, getOrderStatusLabel('confirmed'));
  const waDispatch = await dispatchWhatsappApi(
    updatedOrder.whatsappNumber,
    messageBody,
    'order_confirmation',
  );

  const logId = `wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'orders', params.order.id), {
      orderStatus: 'confirmed',
      paymentStatus: 'paid',
      paymentReference: updatedOrder.paymentReference,
      whatsappNotifiedAt: notifiedAt,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'whatsappLogs', logId), {
      orderId: params.order.id,
      customerId: params.order.customerId,
      recipientName: params.order.customerName,
      recipientPhone: params.order.whatsappNumber,
      messageType: 'order_confirmation',
      messageBody,
      deliveryStatus: 'sent',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { waUrl: waDispatch.waUrl, messageBody, mode: waDispatch.mode };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${params.order.id}`);
  }
}

export async function cancelPendingOrder(orderId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      orderStatus: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function adminUpdateOrderStatus(
  order: BakeryOrder,
  nextStatus: OrderStatus,
): Promise<{ waUrl: string; messageBody: string }> {
  const notifiedAt = new Date().toISOString();
  const nextOrder: BakeryOrder = {
    ...order,
    orderStatus: nextStatus,
    paymentStatus: nextStatus !== 'cancelled' && nextStatus !== 'pending_payment' ? 'paid' : order.paymentStatus,
    whatsappNotifiedAt: notifiedAt,
  };
  const messageBody = buildOrderWhatsappMessage(nextOrder, getOrderStatusLabel(nextStatus));
  const waDispatch = await dispatchWhatsappApi(
    order.whatsappNumber,
    messageBody,
    'status_update',
  );

  const logId = `wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'orders', order.id), {
      orderStatus: nextStatus,
      paymentStatus: nextOrder.paymentStatus,
      whatsappNotifiedAt: notifiedAt,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'whatsappLogs', logId), {
      orderId: order.id,
      customerId: order.customerId,
      recipientName: order.customerName,
      recipientPhone: order.whatsappNumber,
      messageType: 'status_update',
      messageBody,
      deliveryStatus: 'sent',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { waUrl: waDispatch.waUrl, messageBody };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function adminSendMonthlyReportWhatsapp(params: {
  adminUid: string;
  ownerWhatsapp: string;
  monthLabel: string;
  totalRevenue: number;
  totalOrders: number;
  completedOrders: number;
  qrisCount: number;
  transferCount: number;
  topProductName: string;
  totalDiscounts: number;
}): Promise<{ waUrl: string; messageBody: string }> {
  const messageBody = buildMonthlyReportWhatsappMessage(params);
  const waDispatch = await dispatchWhatsappApi(
    params.ownerWhatsapp,
    messageBody,
    'monthly_report',
  );
  const logId = `wa-rpt-${Date.now()}`;
  try {
    await setDoc(doc(db, 'whatsappLogs', logId), {
      orderId: `report-${params.monthLabel.replace(/[^a-zA-Z0-9_-]/g, '-')}`,
      customerId: params.adminUid,
      recipientName: 'Pemilik Karsa Bakehouse',
      recipientPhone: normalizePhoneInput(params.ownerWhatsapp),
      messageType: 'monthly_report',
      messageBody,
      deliveryStatus: 'sent',
      createdAt: serverTimestamp(),
    });
    return { waUrl: waDispatch.waUrl, messageBody };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `whatsappLogs/${logId}`);
  }
}

export async function adminUpsertProduct(
  product: Omit<BakeryProduct, 'createdAt' | 'updatedAt' | 'persistedInDb'>,
  isNew: boolean,
): Promise<void> {
  const cleanId = sanitizeId(product.id || product.name) || `prod-${Date.now()}`;
  const path = `products/${cleanId}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'products', cleanId), {
        ...product,
        id: cleanId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'products', cleanId), {
        name: product.name.trim().slice(0, VALIDATION_LIMITS.productNameMax),
        category: product.category,
        description: product.description.trim().slice(0, VALIDATION_LIMITS.productDescMax),
        price: Number(product.price),
        stock: Number(product.stock),
        soldCount: Number(product.soldCount),
        unitLabel: product.unitLabel.trim().slice(0, VALIDATION_LIMITS.unitLabelMax),
        imageUrl: product.imageUrl,
        visualType: product.visualType,
        badgeText: product.badgeText.trim().slice(0, VALIDATION_LIMITS.badgeTextMax),
        isFeatured: product.isFeatured,
        isAvailable: product.isAvailable,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function adminDeleteProduct(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminSeedCatalogAndSalesHistory(adminUid: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const prod of DEFAULT_PRODUCTS) {
      batch.set(doc(db, 'products', prod.id), {
        id: prod.id,
        name: prod.name,
        category: prod.category,
        description: prod.description,
        price: prod.price,
        stock: prod.stock,
        soldCount: prod.soldCount,
        unitLabel: prod.unitLabel,
        imageUrl: prod.imageUrl,
        visualType: prod.visualType,
        badgeText: prod.badgeText,
        isFeatured: prod.isFeatured,
        isAvailable: prod.isAvailable,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'storeSettings', 'config'), {
      ...DEFAULT_STORE_SETTINGS,
      updatedAt: serverTimestamp(),
    });

    for (const sample of HISTORICAL_SAMPLE_ORDERS) {
      batch.set(doc(db, 'orders', sample.id), {
        orderNumber: sample.orderNumber,
        customerId: adminUid,
        customerName: sample.customerName,
        customerEmail: sample.customerEmail,
        whatsappNumber: sample.whatsappNumber,
        deliveryAddress: sample.deliveryAddress,
        deliveryMethod: sample.deliveryMethod,
        items: sample.items,
        subtotal: sample.subtotal,
        discountAmount: sample.discountAmount,
        birthdayDiscountApplied: sample.birthdayDiscountApplied,
        pointsRedeemed: sample.pointsRedeemed,
        pointsEarned: sample.pointsEarned,
        deliveryFee: sample.deliveryFee,
        totalAmount: sample.totalAmount,
        paymentMethod: sample.paymentMethod,
        paymentReference: sample.paymentReference,
        paymentStatus: sample.paymentStatus,
        orderStatus: sample.orderStatus,
        notes: sample.notes,
        whatsappNotifiedAt: sample.whatsappNotifiedAt,
        orderMonth: sample.orderMonth,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products/seed');
  }
}

export async function adminFetchAllCustomers(): Promise<CustomerProfile[]> {
  const path = 'customers';
  try {
    const q = query(collection(db, 'customers'), orderBy('totalSpent', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CustomerProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
