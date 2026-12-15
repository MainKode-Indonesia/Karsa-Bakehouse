import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Award, LayoutDashboard, ShoppingBag, Store, Truck } from 'lucide-react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { LoyaltyView } from './components/LoyaltyView';
import { OrderTrackingView } from './components/OrderTrackingView';
import { StorefrontView } from './components/StorefrontView';
import { DEFAULT_PRODUCTS, DEFAULT_STORE_SETTINGS } from './data/defaultCatalog';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  ensureCustomerProfile,
  fetchStoreSettings,
} from './services/bakeryService';
import type {
  ActivePage,
  BakeryProduct,
  CartItem,
  CustomerProfile,
  StoreSettings,
} from './types/bakery';

const CART_STORAGE_KEY = 'karsa_bakehouse_cart_v1';

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>('storefront');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);

  const [dbProducts, setDbProducts] = useState<BakeryProduct[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as CartItem[];
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string>('');

  // Persist cart to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  // Auth listener
  const refreshProfile = useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setProfile(null);
      return;
    }
    const cust = await ensureCustomerProfile(currentUser);
    setProfile(cust);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          await refreshProfile(nextUser);
        } catch {
          // surfaced via ErrorBoundary if fatal
        }
      } else {
        setProfile(null);
      }
    });
    return unsub;
  }, [refreshProfile]);

  // Public products listener + store settings
  useEffect(() => {
    const prodQ = query(
      collection(db, 'products'),
      orderBy('name', 'asc'),
      limit(50),
    );
    const unsubProducts = onSnapshot(
      prodQ,
      (snap) => {
        const list = snap.docs.map((d) => ({
          ...(d.data() as Omit<BakeryProduct, 'id' | 'persistedInDb'>),
          id: d.id,
          persistedInDb: true,
        }));
        setDbProducts(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'products');
      },
    );

    fetchStoreSettings().then(setStoreSettings);
    return unsubProducts;
  }, []);

  const products = useMemo(
    () => (dbProducts.length > 0 ? dbProducts : DEFAULT_PRODUCTS),
    [dbProducts],
  );

  // Sync cart item stock & price with live products
  useEffect(() => {
    if (products.length === 0) return;
    setCart((prev) =>
      prev
        .map((c) => {
          const fresh = products.find((p) => p.id === c.product.id);
          if (!fresh) return c;
          return {
            product: fresh,
            quantity: Math.min(c.quantity, Math.max(1, fresh.stock)),
          };
        })
        .filter((c) => c.product.stock > 0),
    );
  }, [products]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2600);
  };

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Berhasil masuk dengan Google.');
    } catch (error) {
      if (error instanceof Error && !error.message.includes('popup-closed-by-user')) {
        showToast('Gagal masuk. Pastikan pop-up diizinkan browser.');
      }
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setProfile(null);
    showToast('Anda telah keluar dari akun.');
  };

  const handleAddToCart = (product: BakeryProduct, quantity: number) => {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        const nextQty = Math.min(product.stock, existing.quantity + quantity);
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, product, quantity: nextQty } : i,
        );
      }
      return [...prev, { product, quantity: Math.min(product.stock, quantity) }];
    });
    showToast(`${product.name} ditambahkan ke keranjang.`);
  };

  const handleUpdateCartQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) =>
        i.product.id === productId
          ? { ...i, quantity: Math.min(i.product.stock, quantity) }
          : i,
      ),
    );
  };

  const handleRemoveCartItem = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#1C1917] pb-16 md:pb-0">
      {/* Strict 3-Zone Single-Row Top Bar */}
      <header className="sticky top-0 z-40 bg-[#FAF9F6]/95 backdrop-blur-xs border-b border-[#E5E0D8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActivePage('storefront')}
            className="font-display text-xl font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Karsa Bakehouse
          </button>

          {/* Zone 2: 4 Single-Line Text Navigation Links */}
          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#686259]"
            aria-label="Navigasi utama"
          >
            {(
              [
                { id: 'storefront', label: 'Katalog' },
                { id: 'tracking', label: 'Lacak Pesanan' },
                { id: 'loyalty', label: 'Loyalitas' },
                { id: 'admin', label: 'Dasbor Admin' },
              ] as const
            ).map((item) => {
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActivePage(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-[#1C1917] border-[#3E2723]'
                      : 'border-transparent hover:text-[#1C1917]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action Button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="px-4 py-2 bg-[#3E2723] text-[#FAF9F6] text-xs sm:text-sm font-medium rounded-lg hover:bg-[#2A1A17] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="tabular-nums">Keranjang ({totalCartCount})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {!authReady ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
            <div className="h-64 bg-white border border-[#E5E0D8] rounded-2xl animate-pulse" />
          </div>
        ) : (
          <>
            {activePage === 'storefront' && (
              <StorefrontView
                products={products}
                onAddToCart={handleAddToCart}
                onNavigateTracking={() => setActivePage('tracking')}
                onNavigateLoyalty={() => setActivePage('loyalty')}
              />
            )}

            {activePage === 'tracking' && (
              <OrderTrackingView
                user={user}
                highlightedOrderId={highlightedOrderId}
                onSignIn={handleSignIn}
                onGoToStorefront={() => setActivePage('storefront')}
              />
            )}

            {activePage === 'loyalty' && (
              <LoyaltyView
                user={user}
                profile={profile}
                storeSettings={storeSettings}
                onSignIn={handleSignIn}
                onProfileUpdated={() => refreshProfile(user)}
                onGoToStorefront={() => setActivePage('storefront')}
              />
            )}

            {activePage === 'admin' && (
              <AdminDashboardView
                user={user}
                products={products}
                hasPersistedProducts={dbProducts.length > 0}
                storeSettings={storeSettings}
                onSignIn={handleSignIn}
                onSettingsUpdated={async () => {
                  const s = await fetchStoreSettings();
                  setStoreSettings(s);
                }}
              />
            )}
          </>
        )}
      </main>

      {/* Quiet Editorial Footer with Account Status & Sign In/Out */}
      <footer className="border-t border-[#E5E0D8] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#686259]">
          <div className="space-y-1">
            <p className="font-medium text-[#1C1917]">
              Karsa Bakehouse · Jl. Senopati No. 18, Jakarta Selatan
            </p>
            <p>Buka setiap hari 06.00–20.00 WIB · Pembayaran QRIS &amp; Transfer Bank</p>
          </div>

          <div className="flex items-center gap-4">
            {user ? (
              <>
                <span>
                  Masuk sebagai <strong className="text-[#1C1917]">{user.email}</strong>
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="underline hover:text-[#1C1917] cursor-pointer"
                >
                  Keluar
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="underline hover:text-[#1C1917] cursor-pointer"
              >
                Masuk dengan Google
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation (compact 56px, under 15% mobile height) */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white border-t border-[#E5E0D8] grid grid-cols-4"
        aria-label="Navigasi seluler"
      >
        {(
          [
            { id: 'storefront', label: 'Katalog', icon: Store },
            { id: 'tracking', label: 'Lacak', icon: Truck },
            { id: 'loyalty', label: 'Poin', icon: Award },
            { id: 'admin', label: 'Admin', icon: LayoutDashboard },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActivePage(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
                active ? 'text-[#3E2723]' : 'text-[#686259]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-16 md:bottom-6 right-4 sm:right-6 z-50 px-4 py-3 bg-[#1C1917] text-[#FAF9F6] text-xs font-medium rounded-xl shadow-md"
        >
          {toastMsg}
        </div>
      )}

      {/* Cart Drawer */}
      <CartDrawer
        isOpen={cartOpen}
        items={cart}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveCartItem}
        onProceedToCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      {/* Checkout & Payment Modal */}
      <CheckoutModal
        isOpen={checkoutOpen}
        user={user}
        profile={profile}
        cart={cart}
        storeSettings={storeSettings}
        onClose={() => setCheckoutOpen(false)}
        onSignIn={handleSignIn}
        onClearCart={() => setCart([])}
        onProfileUpdated={() => refreshProfile(user)}
        onOrderCompleted={(orderId) => {
          setHighlightedOrderId(orderId);
          setActivePage('tracking');
        }}
      />
    </div>
  );
}
