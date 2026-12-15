import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  BarChart3,
  Check,
  Download,
  Lock,
  MessageCircle,
  Package,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../firebase';
import {
  adminDeleteProduct,
  adminFetchAllCustomers,
  adminSeedCatalogAndSalesHistory,
  adminSendMonthlyReportWhatsapp,
  adminUpdateOrderStatus,
  adminUpsertProduct,
  saveStoreSettings,
} from '../services/bakeryService';
import {
  formatRupiah,
  getOrderMonth,
  getOrderStatusLabel,
  sanitizeId,
} from '../lib/validation';
import type {
  BakeryOrder,
  BakeryProduct,
  CustomerProfile,
  OrderStatus,
  ProductCategory,
  StoreSettings,
  WhatsappLogEntry,
} from '../types/bakery';

interface AdminDashboardViewProps {
  user: User | null;
  products: BakeryProduct[];
  hasPersistedProducts: boolean;
  storeSettings: StoreSettings;
  onSignIn: () => Promise<void>;
  onSettingsUpdated: () => Promise<void>;
}

type AdminTab = 'analytics' | 'orders' | 'inventory' | 'reports';

const CATEGORIES: ProductCategory[] = [
  'Roti Artisan',
  'Kue Tart & Cake',
  'Pastry & Viennoiserie',
  'Hampers',
];

const NEXT_STATUS_ACTION: Partial<
  Record<OrderStatus, { next: OrderStatus; label: string }>
> = {
  pending_payment: { next: 'confirmed', label: 'Konfirmasi Bayar' },
  confirmed: { next: 'baking', label: 'Mulai Panggang' },
  baking: { next: 'ready', label: 'Siap Ambil/Kirim' },
  ready: { next: 'delivering', label: 'Kirim Kurir' },
  delivering: { next: 'completed', label: 'Selesaikan' },
};

export function AdminDashboardView({
  user,
  products,
  hasPersistedProducts,
  storeSettings,
  onSignIn,
  onSettingsUpdated,
}: AdminDashboardViewProps) {
  const isAdminUser = Boolean(
    user && user.email === ADMIN_EMAIL && user.emailVerified,
  );

  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');
  const [orders, setOrders] = useState<BakeryOrder[]>([]);
  const [waLogs, setWaLogs] = useState<WhatsappLogEntry[]>([]);
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [orderFilter, setOrderFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>(getOrderMonth(new Date()));
  const [busyMessage, setBusyMessage] = useState<string>('');
  const [lastWaAction, setLastWaAction] = useState<{
    waUrl: string;
    label: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Product modal state
  const [editingProduct, setEditingProduct] = useState<BakeryProduct | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [prodForm, setProdForm] = useState({
    id: '',
    name: '',
    category: 'Roti Artisan' as ProductCategory,
    description: '',
    price: 65000,
    stock: 10,
    soldCount: 0,
    unitLabel: 'Loaf 600g',
    imageUrl: '/src/assets/images/product_sourdough_country_1797325183595.jpg',
    visualType: 'photo' as 'photo' | 'hamper_svg',
    badgeText: '',
    isFeatured: true,
    isAvailable: true,
  });

  // Store settings form
  const [settingsForm, setSettingsForm] = useState(storeSettings);
  useEffect(() => {
    setSettingsForm(storeSettings);
  }, [storeSettings]);

  useEffect(() => {
    if (!isAdminUser) return;

    const ordersQ = query(
      collection(db, 'orders'),
      orderBy('createdAt', 'desc'),
      limit(60),
    );
    const unsubOrders = onSnapshot(
      ordersQ,
      (snap) => {
        setOrders(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<BakeryOrder, 'id'>),
            id: d.id,
          })),
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      },
    );

    const logsQ = query(
      collection(db, 'whatsappLogs'),
      orderBy('createdAt', 'desc'),
      limit(40),
    );
    const unsubLogs = onSnapshot(
      logsQ,
      (snap) => {
        setWaLogs(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<WhatsappLogEntry, 'id'>),
            id: d.id,
          })),
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'whatsappLogs');
      },
    );

    adminFetchAllCustomers()
      .then(setCustomers)
      .catch(() => {
        // Handled cleanly if list is empty
      });

    return () => {
      unsubOrders();
      unsubLogs();
    };
  }, [isAdminUser]);

  // Analytics Computations
  const validOrders = useMemo(
    () => orders.filter((o) => o.orderStatus !== 'cancelled'),
    [orders],
  );

  const monthlySeries = useMemo(() => {
    const map = new Map<string, { month: string; revenue: number; count: number }>();
    for (const ord of validOrders) {
      const m = ord.orderMonth || getOrderMonth(new Date());
      const cur = map.get(m) || { month: m, revenue: 0, count: 0 };
      cur.revenue += ord.totalAmount;
      cur.count += 1;
      map.set(m, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6);
  }, [validOrders]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>([getOrderMonth(new Date())]);
    for (const o of orders) {
      if (o.orderMonth) set.add(o.orderMonth);
    }
    return Array.from(set).sort().reverse();
  }, [orders]);

  const monthOrders = useMemo(
    () => validOrders.filter((o) => o.orderMonth === selectedMonth),
    [validOrders, selectedMonth],
  );

  const monthReport = useMemo(() => {
    const totalRevenue = monthOrders.reduce((s, o) => s + o.totalAmount, 0);
    const totalDiscounts = monthOrders.reduce((s, o) => s + o.discountAmount, 0);
    const completedOrders = monthOrders.filter((o) => o.orderStatus === 'completed').length;
    const qrisCount = monthOrders.filter((o) => o.paymentMethod === 'qris').length;
    const transferCount = monthOrders.filter((o) => o.paymentMethod === 'bank_transfer').length;

    const itemTally = new Map<string, number>();
    for (const ord of monthOrders) {
      for (const it of ord.items) {
        itemTally.set(it.name, (itemTally.get(it.name) || 0) + it.quantity);
      }
    }
    let topProductName = 'Belum ada transaksi';
    let maxQty = 0;
    for (const [name, qty] of itemTally.entries()) {
      if (qty > maxQty) {
        maxQty = qty;
        topProductName = `${name} (${qty} terjual)`;
      }
    }

    return {
      totalRevenue,
      totalDiscounts,
      totalOrders: monthOrders.length,
      completedOrders,
      qrisCount,
      transferCount,
      topProductName,
    };
  }, [monthOrders]);

  const totalRevenueAll = validOrders.reduce((s, o) => s + o.totalAmount, 0);
  const avgOrderValue = validOrders.length > 0 ? totalRevenueAll / validOrders.length : 0;
  const totalUnitsSold = products.reduce((s, p) => s + p.soldCount, 0);
  const lowStockCount = products.filter((p) => p.stock <= 5).length;

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (orderFilter === 'active') {
        return !['completed', 'cancelled'].includes(o.orderStatus);
      }
      if (orderFilter === 'completed') {
        return o.orderStatus === 'completed';
      }
      return true;
    });
  }, [orders, orderFilter]);

  if (!user || !isAdminUser) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-[#E5E0D8] rounded-2xl p-8 sm:p-12 text-center space-y-5">
          <Lock className="w-10 h-10 text-[#3E2723] mx-auto" strokeWidth={1.5} />
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-medium text-[#1C1917]">
              Dasbor Admin Karsa Bakehouse
            </h1>
            <p className="text-sm sm:text-base text-[#686259] max-w-lg mx-auto">
              {user
                ? `Anda masuk sebagai ${user.email}. Pengelolaan stok kue, analitik performa, dan laporan penjualan hanya tersedia untuk akun pemilik toko (${ADMIN_EMAIL}).`
                : `Masuk menggunakan akun pemilik toko (${ADMIN_EMAIL}) untuk mengelola stok produk, memproses pesanan secara langsung, dan mengirim laporan penjualan bulanan via WhatsApp.`}
            </p>
          </div>
          {!user && (
            <button
              type="button"
              onClick={onSignIn}
              className="px-6 py-3 bg-[#3E2723] text-[#FAF9F6] text-sm font-medium rounded-lg hover:bg-[#2A1A17] cursor-pointer"
            >
              Masuk sebagai Admin dengan Google
            </button>
          )}
        </div>
      </section>
    );
  }

  const handleSeedDatabase = async () => {
    setBusyMessage('Menyinkronkan katalog produk dan data penjualan 6 bulan...');
    setErrorMsg('');
    try {
      await adminSeedCatalogAndSalesHistory(user.uid);
      setBusyMessage('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyinkronkan data awal.');
      setBusyMessage('');
    }
  };

  const handleAdvanceStatus = async (order: BakeryOrder, nextStatus: OrderStatus) => {
    setBusyMessage(`Memperbarui status ${order.orderNumber} & mengirim WhatsApp...`);
    setErrorMsg('');
    try {
      const res = await adminUpdateOrderStatus(order, nextStatus);
      setLastWaAction({
        waUrl: res.waUrl,
        label: `WhatsApp pembaruan status untuk ${order.customerName} (${order.orderNumber}) siap dibuka`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui status pesanan.');
    } finally {
      setBusyMessage('');
    }
  };

  const handleQuickStockDelta = async (product: BakeryProduct, delta: number) => {
    const nextStock = Math.max(0, product.stock + delta);
    try {
      await adminUpsertProduct(
        {
          ...product,
          stock: nextStock,
        },
        !product.persistedInDb,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengubah stok.');
    }
  };

  const openNewProductModal = () => {
    setIsNewProduct(true);
    setEditingProduct({
      id: '',
      name: '',
      category: 'Roti Artisan',
      description: '',
      price: 65000,
      stock: 10,
      soldCount: 0,
      unitLabel: 'Loaf 600g',
      imageUrl: '/src/assets/images/product_sourdough_country_1797325183595.jpg',
      visualType: 'photo',
      badgeText: 'Baru',
      isFeatured: true,
      isAvailable: true,
    });
    setProdForm({
      id: '',
      name: '',
      category: 'Roti Artisan',
      description: '',
      price: 65000,
      stock: 10,
      soldCount: 0,
      unitLabel: 'Loaf 600g',
      imageUrl: '/src/assets/images/product_sourdough_country_1797325183595.jpg',
      visualType: 'photo',
      badgeText: 'Baru',
      isFeatured: true,
      isAvailable: true,
    });
  };

  const openEditProductModal = (product: BakeryProduct) => {
    setIsNewProduct(!product.persistedInDb);
    setEditingProduct(product);
    setProdForm({
      id: product.id,
      name: product.name,
      category: product.category,
      description: product.description,
      price: product.price,
      stock: product.stock,
      soldCount: product.soldCount,
      unitLabel: product.unitLabel,
      imageUrl: product.imageUrl,
      visualType: product.visualType,
      badgeText: product.badgeText,
      isFeatured: product.isFeatured,
      isAvailable: product.isAvailable,
    });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyMessage('Menyimpan perubahan produk...');
    setErrorMsg('');
    try {
      await adminUpsertProduct(
        {
          ...prodForm,
          id: prodForm.id || sanitizeId(prodForm.name),
          price: Number(prodForm.price),
          stock: Number(prodForm.stock),
          soldCount: Number(prodForm.soldCount),
        },
        isNewProduct,
      );
      setEditingProduct(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan produk.');
    } finally {
      setBusyMessage('');
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    try {
      await adminDeleteProduct(productId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus produk.');
    }
  };

  const handleSendMonthlyWhatsapp = async () => {
    setBusyMessage('Mengirim ringkasan laporan bulanan ke WhatsApp pemilik...');
    setErrorMsg('');
    try {
      const res = await adminSendMonthlyReportWhatsapp({
        adminUid: user.uid,
        ownerWhatsapp: settingsForm.ownerWhatsapp,
        monthLabel: selectedMonth,
        totalRevenue: monthReport.totalRevenue,
        totalOrders: monthReport.totalOrders,
        completedOrders: monthReport.completedOrders,
        qrisCount: monthReport.qrisCount,
        transferCount: monthReport.transferCount,
        topProductName: monthReport.topProductName,
        totalDiscounts: monthReport.totalDiscounts,
      });
      setLastWaAction({
        waUrl: res.waUrl,
        label: `Laporan penjualan periode ${selectedMonth} telah dikirim ke log WhatsApp`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim laporan WhatsApp.');
    } finally {
      setBusyMessage('');
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Nomor Pesanan',
      'Bulan',
      'Pelanggan',
      'WhatsApp',
      'Metode Bayar',
      'Status Pesanan',
      'Subtotal',
      'Diskon',
      'Total Bayar',
    ];
    const rows = monthOrders.map((o) => [
      o.orderNumber,
      o.orderMonth,
      `"${o.customerName.replace(/"/g, '""')}"`,
      o.whatsappNumber,
      o.paymentMethod,
      o.orderStatus,
      o.subtotal,
      o.discountAmount,
      o.totalAmount,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-penjualan-karsa-${selectedMonth}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyMessage('Menyimpan konfigurasi pembayaran & WhatsApp...');
    setErrorMsg('');
    try {
      await saveStoreSettings(settingsForm);
      await onSettingsUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan toko.');
    } finally {
      setBusyMessage('');
    }
  };

  const maxChartRevenue = Math.max(1, ...monthlySeries.map((m) => m.revenue));

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Admin Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E5E0D8] pb-6">
        <div className="space-y-1">
          <p className="text-xs text-[#686259]">Konsol Operasional · {user.email}</p>
          <h1 className="text-2xl sm:text-3xl font-medium text-[#1C1917]">
            Dasbor Manajemen Toko &amp; Analitik
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(!hasPersistedProducts || orders.length === 0) && (
            <button
              type="button"
              onClick={handleSeedDatabase}
              className="px-4 py-2 bg-[#3E2723] text-[#FAF9F6] text-xs font-medium rounded-lg inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Muat Katalog &amp; Sampel Penjualan Awal</span>
            </button>
          )}
          <div className="flex items-center gap-1 p-1 bg-[#F2EFE9] rounded-xl overflow-x-auto">
            {(
              [
                { id: 'analytics', label: 'Analitik' },
                { id: 'orders', label: `Pesanan (${orders.length})` },
                { id: 'inventory', label: `Stok Kue (${products.length})` },
                { id: 'reports', label: 'Laporan & WA' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#686259] hover:text-[#1C1917]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Notices */}
      {busyMessage && (
        <div className="p-3.5 bg-[#F2EFE9] border border-[#D8D0C5] text-xs text-[#1C1917] rounded-xl">
          {busyMessage}
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] rounded-xl">
          {errorMsg}
        </div>
      )}
      {lastWaAction && (
        <div className="p-4 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-[#1E5631]">
            <Check className="w-4 h-4 shrink-0" />
            <span>{lastWaAction.label}</span>
          </div>
          <a
            href={lastWaAction.waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 bg-[#1E5631] text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Buka WhatsApp</span>
          </a>
        </div>
      )}

      {/* TAB 1: ANALITIK PERFORMA */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-1.5">
              <p className="text-xs text-[#686259]">Total Pendapatan Kumulatif</p>
              <p className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-[#1C1917]">
                {formatRupiah(totalRevenueAll)}
              </p>
              <p className="text-xs text-[#1E5631] tabular-nums">
                {validOrders.length} transaksi valid
              </p>
            </div>
            <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-1.5">
              <p className="text-xs text-[#686259]">Rata-Rata Nilai Pesanan</p>
              <p className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-[#1C1917]">
                {formatRupiah(avgOrderValue)}
              </p>
              <p className="text-xs text-[#686259]">Per transaksi checkout</p>
            </div>
            <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-1.5">
              <p className="text-xs text-[#686259]">Total Kue &amp; Roti Terjual</p>
              <p className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-[#1C1917]">
                {totalUnitsSold}
              </p>
              <p className="text-xs text-[#686259]">
                {lowStockCount > 0 ? `${lowStockCount} produk stok menipis` : 'Semua stok aman'}
              </p>
            </div>
            <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-1.5">
              <p className="text-xs text-[#686259]">Anggota Loyalitas</p>
              <p className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-[#1C1917]">
                {customers.length}
              </p>
              <p className="text-xs text-[#686259]">Terdaftar aktif</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Monthly Revenue Bar Chart */}
            <div className="lg:col-span-2 bg-white border border-[#E5E0D8] rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[#1C1917]">
                    Tren Penjualan Bulanan
                  </h2>
                  <p className="text-xs text-[#686259]">
                    Klik batang bulan untuk membuka laporan terperinci
                  </p>
                </div>
                <BarChart3 className="w-5 h-5 text-[#686259]" />
              </div>

              {monthlySeries.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <p className="text-sm text-[#686259]">
                    Belum ada transaksi penjualan tersimpan di Firestore.
                  </p>
                  <button
                    type="button"
                    onClick={handleSeedDatabase}
                    className="px-4 py-2 bg-[#3E2723] text-[#FAF9F6] text-xs font-medium rounded-lg cursor-pointer"
                  >
                    Muat Sampel Penjualan 6 Bulan
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-4 items-end h-56 pt-4">
                  {monthlySeries.map((m) => {
                    const heightPct = Math.max(12, Math.round((m.revenue / maxChartRevenue) * 100));
                    return (
                      <button
                        key={m.month}
                        type="button"
                        onClick={() => {
                          setSelectedMonth(m.month);
                          setActiveTab('reports');
                        }}
                        className="flex flex-col items-center justify-end h-full gap-2 group cursor-pointer"
                      >
                        <span className="text-[11px] font-mono tabular-nums text-[#686259] group-hover:text-[#1C1917]">
                          {formatRupiah(m.revenue)}
                        </span>
                        <div className="w-full max-w-[52px] flex-1 flex items-end bg-[#F2EFE9] rounded-lg overflow-hidden">
                          <div
                            className="w-full bg-[#3E2723] group-hover:bg-[#2A1A17] transition-all rounded-t-md"
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="text-xs font-mono text-[#1C1917]">{m.month}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Top Products + Payment Split */}
            <div className="bg-white border border-[#E5E0D8] rounded-2xl p-6 space-y-5">
              <h2 className="text-base font-semibold text-[#1C1917]">Produk Paling Diminati</h2>
              <div className="space-y-3">
                {[...products]
                  .sort((a, b) => b.soldCount - a.soldCount)
                  .slice(0, 5)
                  .map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 py-2 border-b border-[#EFECE5] last:border-0"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#1C1917] truncate">{p.name}</p>
                        <p className="text-xs text-[#686259] tabular-nums">
                          Stok sisa: {p.stock}
                        </p>
                      </div>
                      <span className="text-xs font-mono font-semibold tabular-nums text-[#3E2723] shrink-0">
                        {p.soldCount} terjual
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MANAJEMEN PESANAN LIVE */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#F2EFE9] rounded-lg">
              {(
                [
                  { id: 'all', label: 'Semua Pesanan' },
                  { id: 'active', label: 'Perlu Diproses' },
                  { id: 'completed', label: 'Selesai' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOrderFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    orderFilter === f.id ? 'bg-white text-[#1C1917]' : 'text-[#686259]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-[#686259]">
              Perubahan status otomatis mengirim pembaruan WhatsApp ke pelanggan.
            </p>
          </div>

          <div className="bg-white border border-[#E5E0D8] rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-[#E5E0D8] text-xs text-[#686259]">
                  <th className="py-3.5 px-4 font-medium">No. Pesanan</th>
                  <th className="py-3.5 px-4 font-medium">Pelanggan &amp; WA</th>
                  <th className="py-3.5 px-4 font-medium">Metode</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-4 font-medium text-right">Total</th>
                  <th className="py-3.5 px-4 font-medium text-right">Aksi Dapur</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE5] text-sm">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#686259]">
                      Belum ada pesanan pada filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((ord) => {
                    const action = NEXT_STATUS_ACTION[ord.orderStatus];
                    return (
                      <tr key={ord.id} className="hover:bg-[#FAF9F6]">
                        <td className="py-3.5 px-4 font-mono text-xs text-[#1C1917]">
                          {ord.orderNumber}
                          <div className="text-[11px] text-[#686259] font-sans">
                            {ord.items.map((i) => `${i.name} (${i.quantity})`).join(', ')}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-[#1C1917]">{ord.customerName}</p>
                          <p className="text-xs font-mono text-[#686259]">{ord.whatsappNumber}</p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#686259]">
                          {ord.paymentMethod === 'qris' ? 'QRIS' : 'Transfer Bank'} ·{' '}
                          {ord.paymentStatus === 'paid' ? 'Lunas' : 'Menunggu'}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-[#1C1917]">
                          {getOrderStatusLabel(ord.orderStatus)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#1C1917]">
                          {formatRupiah(ord.totalAmount)}
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                          {action && (
                            <button
                              type="button"
                              onClick={() => handleAdvanceStatus(ord, action.next)}
                              className="px-3 py-1.5 bg-[#3E2723] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2A1A17] cursor-pointer"
                            >
                              {action.label}
                            </button>
                          )}
                          {ord.orderStatus === 'pending_payment' && (
                            <button
                              type="button"
                              onClick={() => handleAdvanceStatus(ord, 'cancelled')}
                              className="px-2.5 py-1.5 border border-[#D8D0C5] text-xs rounded-lg text-[#B91C1C] cursor-pointer"
                            >
                              Batal
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: MANAJEMEN STOK & PRODUK */}
      {activeTab === 'inventory' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#686259]">
              Kelola ketersediaan stok harian, harga jual, dan etalase roti &amp; kue.
            </p>
            <button
              type="button"
              onClick={openNewProductModal}
              className="px-4 py-2.5 bg-[#3E2723] text-[#FAF9F6] text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Produk Baru</span>
            </button>
          </div>

          <div className="bg-white border border-[#E5E0D8] rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-[#E5E0D8] text-xs text-[#686259]">
                  <th className="py-3.5 px-4 font-medium">Produk</th>
                  <th className="py-3.5 px-4 font-medium">Kategori</th>
                  <th className="py-3.5 px-4 font-medium text-right">Harga</th>
                  <th className="py-3.5 px-4 font-medium text-center">Stok Harian</th>
                  <th className="py-3.5 px-4 font-medium text-right">Terjual</th>
                  <th className="py-3.5 px-4 font-medium text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE5] text-sm">
                {products.map((prod) => (
                  <tr key={prod.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-[#1C1917]">{prod.name}</p>
                      <p className="text-xs text-[#686259]">
                        {prod.unitLabel} · {prod.isAvailable ? 'Tampil di Etalase' : 'Disembunyikan'}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#686259]">{prod.category}</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#1C1917]">
                      {formatRupiah(prod.price)}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuickStockDelta(prod, -1)}
                          className="w-7 h-7 border border-[#D8D0C5] rounded-md text-xs hover:bg-[#F2EFE9] cursor-pointer"
                        >
                          -
                        </button>
                        <span
                          className={`w-10 text-center font-mono tabular-nums text-xs font-semibold ${
                            prod.stock <= 5 ? 'text-[#B45309]' : 'text-[#1C1917]'
                          }`}
                        >
                          {prod.stock}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQuickStockDelta(prod, 1)}
                          className="w-7 h-7 border border-[#D8D0C5] rounded-md text-xs hover:bg-[#F2EFE9] cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#686259]">
                      {prod.soldCount}
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditProductModal(prod)}
                        className="px-3 py-1.5 border border-[#D8D0C5] text-xs font-medium rounded-lg hover:bg-[#F2EFE9] cursor-pointer"
                      >
                        Ubah
                      </button>
                      {prod.persistedInDb && (
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(prod.id)}
                          aria-label={`Hapus ${prod.name}`}
                          className="p-1.5 text-[#8A8378] hover:text-[#B91C1C] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: LAPORAN BULANAN & NOTIFIKASI WHATSAPP */}
      {activeTab === 'reports' && (
        <div className="space-y-8">
          {/* Monthly Report Controls */}
          <div className="bg-white border border-[#E5E0D8] rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-[#1C1917]">
                  Laporan Penjualan Bulanan &amp; Dispatch WhatsApp
                </h2>
                <p className="text-xs text-[#686259]">
                  Rekapitulasi transaksi bulanan lengkap dengan ekspor CSV dan pengiriman WhatsApp
                  otomatis ke pemilik toko.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  aria-label="Pilih bulan laporan"
                  className="px-3.5 py-2 border border-[#D8D0C5] rounded-lg text-xs font-mono bg-white"
                >
                  {availableMonths.map((m) => (
                    <option key={m} value={m}>
                      Periode {m}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-4 py-2 border border-[#D8D0C5] text-xs font-medium rounded-lg inline-flex items-center gap-1.5 hover:bg-[#F2EFE9] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleSendMonthlyWhatsapp}
                  className="px-4 py-2 bg-[#3E2723] text-[#FAF9F6] text-xs font-medium rounded-lg inline-flex items-center gap-1.5 hover:bg-[#2A1A17] cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Kirim Laporan ke WhatsApp</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#FAF9F6] border border-[#EFECE5] rounded-xl p-4">
                <p className="text-xs text-[#686259]">Pendapatan Periode {selectedMonth}</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-[#1C1917] mt-1">
                  {formatRupiah(monthReport.totalRevenue)}
                </p>
              </div>
              <div className="bg-[#FAF9F6] border border-[#EFECE5] rounded-xl p-4">
                <p className="text-xs text-[#686259]">Transaksi (Selesai)</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-[#1C1917] mt-1">
                  {monthReport.totalOrders} ({monthReport.completedOrders})
                </p>
              </div>
              <div className="bg-[#FAF9F6] border border-[#EFECE5] rounded-xl p-4">
                <p className="text-xs text-[#686259]">QRIS / Transfer Bank</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-[#1C1917] mt-1">
                  {monthReport.qrisCount} / {monthReport.transferCount}
                </p>
              </div>
              <div className="bg-[#FAF9F6] border border-[#EFECE5] rounded-xl p-4">
                <p className="text-xs text-[#686259]">Produk Terlaris</p>
                <p className="text-sm font-medium text-[#1C1917] mt-1 truncate">
                  {monthReport.topProductName}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Store Payment & WhatsApp Settings */}
            <form
              onSubmit={handleSaveSettings}
              className="bg-white border border-[#E5E0D8] rounded-2xl p-6 space-y-4"
            >
              <h3 className="text-base font-semibold text-[#1C1917]">
                Konfigurasi Pembayaran &amp; WhatsApp
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs text-[#686259] mb-1">
                    WhatsApp Pemilik (Laporan Bulanan)
                  </label>
                  <input
                    type="tel"
                    required
                    value={settingsForm.ownerWhatsapp}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, ownerWhatsapp: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-[#D8D0C5] rounded-lg text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#686259] mb-1">Diskon Ulang Tahun (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    required
                    value={settingsForm.birthdayDiscountPercent}
                    onChange={(e) =>
                      setSettingsForm((s) => ({
                        ...s,
                        birthdayDiscountPercent: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 border border-[#D8D0C5] rounded-lg text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#686259] mb-1">Nama Bank Transfer</label>
                  <input
                    type="text"
                    required
                    value={settingsForm.bankName}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, bankName: e.target.value }))}
                    className="w-full px-3 py-2 border border-[#D8D0C5] rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#686259] mb-1">Nomor Rekening</label>
                  <input
                    type="text"
                    required
                    value={settingsForm.bankAccountNumber}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, bankAccountNumber: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-[#D8D0C5] rounded-lg text-xs font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-[#686259] mb-1">Merchant ID QRIS</label>
                  <input
                    type="text"
                    required
                    value={settingsForm.qrisMerchantId}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, qrisMerchantId: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-[#D8D0C5] rounded-lg text-xs font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#3E2723] text-[#FAF9F6] text-xs font-medium rounded-lg cursor-pointer"
              >
                Simpan Pengaturan Toko
              </button>
            </form>

            {/* WhatsApp Dispatch Logs */}
            <div className="bg-white border border-[#E5E0D8] rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#1C1917]">
                  Riwayat Notifikasi WhatsApp Otomatis
                </h3>
                <Package className="w-4 h-4 text-[#686259]" />
              </div>

              {waLogs.length === 0 ? (
                <p className="text-xs text-[#686259] py-8 text-center">
                  Belum ada log notifikasi WhatsApp terkirim. Log akan muncul otomatis saat pesanan
                  dikonfirmasi atau laporan dikirim.
                </p>
              ) : (
                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  {waLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-3 bg-[#FAF9F6] border border-[#EFECE5] rounded-xl space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#1C1917]">
                          {log.recipientName} ({log.recipientPhone})
                        </span>
                        <span className="text-[#1E5631] font-mono">{log.messageType}</span>
                      </div>
                      <p className="text-xs text-[#686259] line-clamp-2">{log.messageBody}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Product Add/Edit Modal */}
      {editingProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveProduct}
            className="bg-white border border-[#E5E0D8] rounded-2xl max-w-lg w-full p-6 sm:p-8 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#1C1917]">
                {isNewProduct ? 'Tambah Produk Baru' : 'Ubah Produk & Stok'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="p-1.5 text-[#686259] hover:text-[#1C1917] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#686259] mb-1">Nama Kue / Roti</label>
                <input
                  type="text"
                  required
                  value={prodForm.name}
                  onChange={(e) => setProdForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 border border-[#D8D0C5] rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#686259] mb-1">Kategori</label>
                <select
                  value={prodForm.category}
                  onChange={(e) =>
                    setProdForm((f) => ({ ...f, category: e.target.value as ProductCategory }))
                  }
                  className="w-full px-3 py-2 border border-[#D8D0C5] rounded-lg text-sm bg-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#686259] mb-1">Satuan / Ukuran</label>
                <input
                  type="text"
                  required
                  value={prodForm.unitLabel}
                  onChange={(e) => setProdForm((f) => ({ ...f, unitLabel: e.target.value }))}
                  className="w-full px-3 py-2 border border-[#D8D0C5] rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#686259] mb-1">Harga (Rp)</label>
                <input
                  type="number"
                  min={1000}
                  required
                  value={prodForm.price}
                  onChange={(e) => setProdForm((f) => ({ ...f, price: Number(e.target.value) }))}
                  className="w-full px-3 py-2 border border-[#D8D0C5] rounded-lg text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#686259] mb-1">Stok Tersedia</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={prodForm.stock}
                  onChange={(e) => setProdForm((f) => ({ ...f, stock: Number(e.target.value) }))}
                  className="w-full px-3 py-2 border border-[#D8D0C5] rounded-lg text-sm font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#686259] mb-1">Deskripsi</label>
                <textarea
                  rows={2}
                  required
                  value={prodForm.description}
                  onChange={(e) => setProdForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2 border border-[#D8D0C5] rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#686259] mb-1">Label Sorotan</label>
                <input
                  type="text"
                  value={prodForm.badgeText}
                  onChange={(e) => setProdForm((f) => ({ ...f, badgeText: e.target.value }))}
                  className="w-full px-3 py-2 border border-[#D8D0C5] rounded-lg text-sm"
                />
              </div>

              <div className="flex items-center gap-2 pt-5">
                <input
                  id="prod-avail"
                  type="checkbox"
                  checked={prodForm.isAvailable}
                  onChange={(e) => setProdForm((f) => ({ ...f, isAvailable: e.target.checked }))}
                  className="w-4 h-4 accent-[#3E2723]"
                />
                <label htmlFor="prod-avail" className="text-xs font-medium text-[#1C1917]">
                  Tampilkan di Etalase Pelanggan
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2 border border-[#D8D0C5] text-xs font-medium rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[#3E2723] text-[#FAF9F6] text-xs font-medium rounded-lg cursor-pointer"
              >
                Simpan Produk
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
