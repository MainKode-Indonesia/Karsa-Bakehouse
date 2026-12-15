import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { formatRupiah } from '../lib/validation';
import type { CartItem } from '../types/bakery';
import { ProductVisual } from './ProductVisual';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onRemoveItem: (productId: string) => void;
  onProceedToCheckout: () => void;
}

const FREE_DELIVERY_THRESHOLD = 250_000;

export function CartDrawer({
  isOpen,
  items,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onProceedToCheckout,
}: CartDrawerProps) {
  if (!isOpen) return null;

  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const remainingForFreeShipping = Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal);
  const progressPct = Math.min(100, Math.round((subtotal / FREE_DELIVERY_THRESHOLD) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-label="Keranjang Belanja"
    >
      <div className="w-full max-w-md bg-[#FAF9F6] h-full flex flex-col border-l border-[#E5E0D8]">
        {/* Header */}
        <div className="px-6 py-5 bg-white border-b border-[#E5E0D8] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#3E2723]" />
            <h2 className="text-lg font-medium text-[#1C1917]">
              Keranjang Belanja ({totalCount})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup keranjang"
            className="p-2 text-[#686259] hover:text-[#1C1917] rounded-lg hover:bg-[#F2EFE9] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free Delivery Progress */}
        {items.length > 0 && (
          <div className="px-6 py-3.5 bg-[#F2EFE9] border-b border-[#E5E0D8] space-y-2">
            <p className="text-xs text-[#1C1917]">
              {remainingForFreeShipping === 0
                ? 'Selamat, pesanan Anda memenuhi syarat Gratis Ongkir Kurir.'
                : `Tambah ${formatRupiah(remainingForFreeShipping)} lagi untuk Gratis Ongkir Kurir.`}
            </p>
            <div className="h-1.5 bg-[#E5E0D8] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#3E2723] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Item List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-12">
              <ShoppingBag className="w-10 h-10 text-[#8A8378]" strokeWidth={1.4} />
              <div className="space-y-1">
                <p className="text-base font-medium text-[#1C1917]">Keranjang masih kosong</p>
                <p className="text-sm text-[#686259]">
                  Pilih roti sourdough, croissant, atau kue tart favorit Anda dari etalase.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 bg-[#3E2723] text-[#FAF9F6] text-xs font-medium rounded-lg cursor-pointer"
              >
                Jelajahi Katalog
              </button>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.product.id}
                className="bg-white border border-[#E5E0D8] rounded-xl p-4 flex gap-4"
              >
                <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#F2EFE9] shrink-0">
                  <ProductVisual product={item.product} />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#1C1917] truncate">
                        {item.product.name}
                      </h3>
                      <p className="text-xs text-[#686259]">{item.product.unitLabel}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.product.id)}
                      aria-label={`Hapus ${item.product.name}`}
                      className="p-1 text-[#8A8378] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center border border-[#D8D0C5] rounded-lg">
                      <button
                        type="button"
                        onClick={() => onUpdateQuantity(item.product.id, item.quantity - 1)}
                        aria-label="Kurangi jumlah item"
                        className="p-1.5 text-[#1C1917] hover:bg-[#F2EFE9] cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2.5 text-xs font-mono tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={item.quantity >= item.product.stock}
                        onClick={() => onUpdateQuantity(item.product.id, item.quantity + 1)}
                        aria-label="Tambah jumlah item"
                        className="p-1.5 text-[#1C1917] hover:bg-[#F2EFE9] disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="text-sm font-semibold font-mono tabular-nums text-[#1C1917]">
                      {formatRupiah(item.product.price * item.quantity)}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="p-6 bg-white border-t border-[#E5E0D8] space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#686259]">Subtotal Produk</span>
              <span className="text-lg font-semibold font-mono tabular-nums text-[#1C1917]">
                {formatRupiah(subtotal)}
              </span>
            </div>
            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full py-3.5 px-6 bg-[#3E2723] text-[#FAF9F6] text-sm font-medium rounded-lg hover:bg-[#2A1A17] transition-colors cursor-pointer"
            >
              Lanjut ke Pembayaran
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
