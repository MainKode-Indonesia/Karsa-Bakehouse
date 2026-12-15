import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { Check, Clock, MessageCircle, PackageCheck, Truck } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  cancelPendingOrder,
  confirmOrderPaymentAndNotify,
} from '../services/bakeryService';
import {
  buildOrderWhatsappMessage,
  buildWaDeepLink,
  formatRupiah,
  getOrderStatusLabel,
} from '../lib/validation';
import type { BakeryOrder, OrderStatus, WhatsappLogEntry } from '../types/bakery';

interface OrderTrackingViewProps {
  user: User | null;
  highlightedOrderId: string | null;
  onSignIn: () => Promise<void>;
  onGoToStorefront: () => void;
}

const TRACKING_STEPS: Array<{ key: OrderStatus; label: string }> = [
  { key: 'confirmed', label: 'Dikonfirmasi' },
  { key: 'baking', label: 'Dipanggang' },
  { key: 'ready', label: 'Siap' },
  { key: 'delivering', label: 'Dikirim' },
  { key: 'completed', label: 'Selesai' },
];

function getStepIndex(status: OrderStatus): number {
  const idx = TRACKING_STEPS.findIndex((s) => s.key === status);
  return idx;
}

export function OrderTrackingView({
  user,
  highlightedOrderId,
  onSignIn,
  onGoToStorefront,
}: OrderTrackingViewProps) {
  const [orders, setOrders] = useState<BakeryOrder[]>([]);
  const [waLogs, setWaLogs] = useState<WhatsappLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string>('');

  useEffect(() => {
    if (!user) {
      setOrders([]);
      setWaLogs([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const ordersQ = query(
      collection(db, 'orders'),
      where('customerId', '==', user.uid),
      limit(50),
    );

    const unsubOrders = onSnapshot(
      ordersQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            ...(d.data() as Omit<BakeryOrder, 'id'>),
            id: d.id,
          }))
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setOrders(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'orders');
      },
    );

    const logsQ = query(
      collection(db, 'whatsappLogs'),
      where('customerId', '==', user.uid),
      limit(50),
    );

    const unsubLogs = onSnapshot(
      logsQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            ...(d.data() as Omit<WhatsappLogEntry, 'id'>),
            id: d.id,
          }))
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setWaLogs(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'whatsappLogs');
      },
    );

    return () => {
      unsubOrders();
      unsubLogs();
    };
  }, [user]);

  if (!user) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-[#E5E0D8] rounded-2xl p-8 sm:p-12 text-center space-y-5">
          <Truck className="w-10 h-10 text-[#3E2723] mx-auto" strokeWidth={1.5} />
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-medium text-[#1C1917]">
              Lacak Pesanan Real-Time
            </h1>
            <p className="text-sm sm:text-base text-[#686259] max-w-lg mx-auto">
              Masuk dengan akun Google Anda untuk melihat status pemanggangan langsung, riwayat
              pembayaran QRIS/Transfer Bank, serta notifikasi WhatsApp otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="px-6 py-3 bg-[#3E2723] text-[#FAF9F6] text-sm font-medium rounded-lg hover:bg-[#2A1A17] cursor-pointer"
          >
            Masuk dengan Google
          </button>
        </div>
      </section>
    );
  }

  const handleCompletePayment = async (order: BakeryOrder) => {
    setBusyOrderId(order.id);
    setActionNotice('');
    try {
      await confirmOrderPaymentAndNotify({
        order,
        paymentReference: `PAY-${order.orderNumber.slice(-4)}`,
      });
      setActionNotice(
        `Pembayaran pesanan ${order.orderNumber} dikonfirmasi dan nota WhatsApp otomatis tercatat.`,
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    setBusyOrderId(orderId);
    try {
      await cancelPendingOrder(orderId);
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#686259]">Pemantauan Langsung Dapur &amp; Kurir</p>
          <h1 className="text-3xl font-medium text-[#1C1917]">Status Pesanan Anda</h1>
        </div>
        <button
          type="button"
          onClick={onGoToStorefront}
          className="px-4 py-2 border border-[#D8D0C5] text-xs font-medium rounded-lg text-[#1C1917] hover:bg-[#F2EFE9] self-start sm:self-auto cursor-pointer"
        >
          Pesan Lagi
        </button>
      </div>

      {actionNotice && (
        <div className="p-4 bg-[#ECFDF5] border border-[#A7F3D0] text-[#1E5631] text-sm rounded-xl">
          {actionNotice}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-44 bg-white border border-[#E5E0D8] rounded-2xl animate-pulse"
            />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#E5E0D8] rounded-2xl p-12 text-center space-y-4">
          <PackageCheck className="w-10 h-10 text-[#8A8378] mx-auto" strokeWidth={1.4} />
          <div className="space-y-1">
            <h2 className="text-lg font-medium text-[#1C1917]">Belum ada pesanan</h2>
            <p className="text-sm text-[#686259]">
              Pesanan roti dan kue Anda akan tampil di sini secara real-time setelah checkout.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToStorefront}
            className="px-5 py-2.5 bg-[#3E2723] text-[#FAF9F6] text-xs font-medium rounded-lg cursor-pointer"
          >
            Lihat Katalog Kue
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map((order) => {
            const activeStepIdx = getStepIndex(order.orderStatus);
            const isHighlighted = highlightedOrderId === order.id;
            const orderLogs = waLogs.filter((l) => l.orderId === order.id);
            const waText = buildOrderWhatsappMessage(
              order,
              getOrderStatusLabel(order.orderStatus),
            );
            const waHref = buildWaDeepLink(order.whatsappNumber, waText);

            return (
              <article
                key={order.id}
                className={`bg-white border rounded-2xl p-6 sm:p-8 space-y-6 ${
                  isHighlighted ? 'border-[#3E2723]' : 'border-[#E5E0D8]'
                }`}
              >
                {/* Order Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-[#EFECE5]">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3 text-xs text-[#686259]">
                      <span className="font-mono font-medium text-[#1C1917]">
                        {order.orderNumber}
                      </span>
                      <span>·</span>
                      <span>{order.paymentMethod === 'qris' ? 'QRIS' : 'Transfer Bank'}</span>
                      <span>·</span>
                      <span>
                        {order.deliveryMethod === 'pickup' ? 'Ambil di Toko' : 'Antar Kurir'}
                      </span>
                    </div>
                    <h2 className="text-lg font-semibold text-[#1C1917]">
                      {getOrderStatusLabel(order.orderStatus)}
                    </h2>
                  </div>

                  <div className="sm:text-right">
                    <p className="text-lg font-semibold font-mono tabular-nums text-[#1C1917]">
                      {formatRupiah(order.totalAmount)}
                    </p>
                    <p className="text-xs text-[#686259] tabular-nums">
                      +{order.pointsEarned} poin reward
                    </p>
                  </div>
                </div>

                {/* Real-time 5-Stage Progress Stepper */}
                {order.orderStatus === 'cancelled' ? (
                  <div className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-sm text-[#991B1B]">
                    Pesanan ini telah dibatalkan.
                  </div>
                ) : order.orderStatus === 'pending_payment' ? (
                  <div className="p-4 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <Clock className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
                      <div className="text-xs sm:text-sm text-[#78350F]">
                        <p className="font-medium">Menunggu konfirmasi pembayaran digital</p>
                        <p className="text-[#92400E] mt-0.5">
                          Selesaikan pembayaran melalui{' '}
                          {order.paymentMethod === 'qris' ? 'QRIS' : 'Transfer Bank'} agar dapur
                          mulai memanggang pesanan Anda.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyOrderId === order.id}
                        onClick={() => handleCancelOrder(order.id)}
                        className="px-3.5 py-2 border border-[#D8D0C5] bg-white text-xs font-medium rounded-lg text-[#1C1917] cursor-pointer"
                      >
                        Batalkan
                      </button>
                      <button
                        type="button"
                        disabled={busyOrderId === order.id}
                        onClick={() => handleCompletePayment(order)}
                        className="px-4 py-2 bg-[#3E2723] text-[#FAF9F6] text-xs font-medium rounded-lg cursor-pointer"
                      >
                        {busyOrderId === order.id ? 'Memproses...' : 'Konfirmasi Sudah Bayar'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {TRACKING_STEPS.map((st, idx) => {
                      const done = activeStepIdx >= idx;
                      const current = activeStepIdx === idx;
                      return (
                        <div
                          key={st.key}
                          className={`p-3 rounded-xl border ${
                            current
                              ? 'border-[#3E2723] bg-[#F2EFE9]'
                              : done
                                ? 'border-[#D8D0C5] bg-white'
                                : 'border-[#EFECE5] bg-[#FAF9F6] opacity-60'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-[11px] font-mono tabular-nums text-[#686259]">
                              0{idx + 1}
                            </span>
                            {done && <Check className="w-3.5 h-3.5 text-[#1E5631]" />}
                          </div>
                          <p className="text-xs font-medium text-[#1C1917]">{st.label}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Items & Delivery + WhatsApp Logs */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold text-[#686259]">Item Pesanan</p>
                    <ul className="space-y-1.5 text-sm">
                      {order.items.map((it, idx) => (
                        <li
                          key={`${it.productId}-${idx}`}
                          className="flex justify-between text-[#1C1917]"
                        >
                          <span>
                            {it.name} × {it.quantity}
                          </span>
                          <span className="font-mono tabular-nums">{formatRupiah(it.subtotal)}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="text-xs text-[#686259] pt-2">
                      Alamat: {order.deliveryAddress}
                    </p>
                    {order.notes && (
                      <p className="text-xs text-[#686259]">Catatan: {order.notes}</p>
                    )}
                  </div>

                  <div className="bg-[#FAF9F6] border border-[#EFECE5] rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1C1917]">
                        Notifikasi WhatsApp Otomatis
                      </span>
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E5631] hover:underline"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Buka Chat WA</span>
                      </a>
                    </div>
                    {orderLogs.length === 0 ? (
                      <p className="text-xs text-[#686259]">
                        Nota WhatsApp otomatis akan terkirim ke {order.whatsappNumber} setelah
                        pembayaran dikonfirmasi.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {orderLogs.slice(0, 2).map((log) => (
                          <div
                            key={log.id}
                            className="text-xs text-[#686259] border-t border-[#E5E0D8] pt-2"
                          >
                            <p className="text-[#1C1917] font-medium">
                              Terkirim ke {log.recipientPhone} ({log.messageType})
                            </p>
                            <p className="line-clamp-2 mt-0.5">{log.messageBody}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
