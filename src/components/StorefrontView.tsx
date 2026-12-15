import { useMemo, useState } from 'react';
import { Minus, Plus, Search, ShoppingBag, X } from 'lucide-react';
import { HERO_IMAGE_PATH } from '../data/defaultCatalog';
import { formatRupiah } from '../lib/validation';
import type { BakeryProduct, ProductCategory } from '../types/bakery';
import { ProductVisual } from './ProductVisual';

interface StorefrontViewProps {
  products: BakeryProduct[];
  onAddToCart: (product: BakeryProduct, quantity: number) => void;
  onNavigateTracking: () => void;
  onNavigateLoyalty: () => void;
}

const CATEGORIES: Array<'Semua' | ProductCategory> = [
  'Semua',
  'Roti Artisan',
  'Kue Tart & Cake',
  'Pastry & Viennoiserie',
  'Hampers',
];

export function StorefrontView({
  products,
  onAddToCart,
  onNavigateTracking,
  onNavigateLoyalty,
}: StorefrontViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'Semua' | ProductCategory>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeProduct, setActiveProduct] = useState<BakeryProduct | null>(null);
  const [modalQty, setModalQty] = useState(1);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((item) => {
      if (!item.isAvailable) return false;
      const matchesCat = selectedCategory === 'Semua' || item.category === selectedCategory;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [products, selectedCategory, searchQuery]);

  const openModal = (product: BakeryProduct) => {
    setActiveProduct(product);
    setModalQty(1);
  };

  const scrollToCatalog = () => {
    const el = document.getElementById('katalog-produk');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="space-y-16 pb-16">
      {/* Split-Screen Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 lg:pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch border border-[#E5E0D8] bg-white rounded-2xl overflow-hidden">
          <div className="lg:col-span-5 p-8 sm:p-10 lg:p-12 flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <p className="text-xs font-medium tracking-wider text-[#686259]">
                Jakarta Selatan · Panggang Segar Setiap 06.00 WIB
              </p>
              <h1
                className="text-3xl sm:text-4xl lg:text-[2.75rem] leading-[1.12] font-medium text-[#1C1917]"
                style={{ textWrap: 'balance' }}
              >
                Roti fermentasi alami &amp; kue perayaan buatan tangan.
              </h1>
              <p className="text-[15px] leading-relaxed text-[#686259] max-w-md">
                Diproduksi dalam batch terbatas menggunakan mentega Isigny Prancis, tepung gandum
                organik, dan ragi liar. Pesan online dengan pembayaran QRIS instan dan pantau proses
                pemanggangan secara langsung.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={scrollToCatalog}
                className="px-6 py-3 bg-[#3E2723] text-[#FAF9F6] text-sm font-medium rounded-lg hover:bg-[#2A1A17] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Pesan Sekarang
              </button>
              <button
                type="button"
                onClick={onNavigateLoyalty}
                className="px-5 py-3 border border-[#D8D0C5] text-[#1C1917] text-sm font-medium rounded-lg hover:bg-[#F2EFE9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Diskon Ulang Tahun 15%
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 min-h-[280px] sm:min-h-[360px] lg:min-h-[460px] bg-[#F2EFE9]">
            {heroImgFailed ? (
              <div className="w-full h-full flex items-center justify-center p-10 text-center bg-gradient-to-br from-[#F2EFE9] to-[#E5E0D8]">
                <span className="font-display text-2xl text-[#3E2723]">Karsa Bakehouse</span>
              </div>
            ) : (
              <img
                src={HERO_IMAGE_PATH}
                alt="Meja pajangan Karsa Bakehouse dengan croissant, sourdough, dan kue stroberi segar"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full lg:h-full object-cover"
              />
            )}
          </div>
        </div>

        {/* Full-Width 4-Column Store Highlights Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
          <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-1">
            <p className="text-xs text-[#686259]">Fermentasi Ragi Liar</p>
            <p className="text-lg font-semibold text-[#1C1917] tabular-nums">24 Jam Penuh</p>
          </div>
          <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-1">
            <p className="text-xs text-[#686259]">Pembayaran Digital</p>
            <p className="text-lg font-semibold text-[#1C1917]">QRIS &amp; Transfer Bank</p>
          </div>
          <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-1">
            <p className="text-xs text-[#686259]">Konfirmasi Otomatis</p>
            <p className="text-lg font-semibold text-[#1C1917]">Notifikasi WhatsApp</p>
          </div>
          <button
            type="button"
            onClick={onNavigateTracking}
            className="bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-1 text-left hover:border-[#3E2723] transition-colors cursor-pointer"
          >
            <p className="text-xs text-[#686259]">Status Oven &amp; Kurir</p>
            <p className="text-lg font-semibold text-[#3E2723]">Lacak Real-Time &rarr;</p>
          </button>
        </div>
      </section>

      {/* Catalog Section */}
      <section id="katalog-produk" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[#E5E0D8] pb-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#686259]">Etalase Harian</p>
            <h2 className="text-2xl sm:text-3xl font-medium text-[#1C1917]">
              Koleksi Roti &amp; Kue Segar
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#686259] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari sourdough, croissant, tart..."
                aria-label="Cari produk kue dan roti"
                className="w-full sm:w-64 pl-10 pr-4 py-2.5 bg-white border border-[#D8D0C5] rounded-lg text-sm text-[#1C1917] placeholder:text-[#8A8378] focus:outline-none focus:border-[#3E2723]"
              />
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div
          className="flex items-center gap-1.5 p-1 bg-[#F2EFE9] rounded-xl overflow-x-auto"
          role="tablist"
          aria-label="Filter kategori produk"
        >
          {CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(category)}
                className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#686259] hover:text-[#1C1917]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>

        {/* 3-Column Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white border border-[#E5E0D8] rounded-2xl p-12 text-center space-y-3">
            <p className="text-base font-medium text-[#1C1917]">Produk tidak ditemukan</p>
            <p className="text-sm text-[#686259]">
              Ubah kata kunci pencarian atau pilih kategori lain untuk melihat koleksi kue kami.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('Semua');
                setSearchQuery('');
              }}
              className="mt-2 px-4 py-2 bg-[#3E2723] text-[#FAF9F6] text-xs font-medium rounded-lg cursor-pointer"
            >
              Tampilkan Semua Produk
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {filteredProducts.map((product) => {
              const outOfStock = product.stock <= 0;
              const lowStock = product.stock > 0 && product.stock <= 5;
              return (
                <article
                  key={product.id}
                  className="group bg-white border border-[#E5E0D8] rounded-2xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <button
                    type="button"
                    onClick={() => openModal(product)}
                    className="aspect-[4/3] w-full bg-[#F2EFE9] overflow-hidden text-left cursor-pointer"
                  >
                    <ProductVisual
                      product={product}
                      className="transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </button>

                  <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#686259]">
                        <span className="truncate">
                          {product.category} · {product.unitLabel}
                        </span>
                        {product.badgeText && (
                          <span className="text-[#3E2723] font-medium whitespace-nowrap shrink-0">
                            {product.badgeText}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => openModal(product)}
                        className="text-left block w-full cursor-pointer"
                      >
                        <h3 className="text-lg font-semibold text-[#1C1917] group-hover:text-[#3E2723] transition-colors">
                          {product.name}
                        </h3>
                      </button>

                      <p className="text-sm text-[#686259] line-clamp-2 leading-relaxed">
                        {product.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[#EFECE5] flex items-center justify-between gap-3">
                      <div>
                        <p className="text-base font-semibold text-[#1C1917] font-mono tabular-nums">
                          {formatRupiah(product.price)}
                        </p>
                        <p
                          className={`text-xs tabular-nums ${
                            outOfStock
                              ? 'text-[#B91C1C]'
                              : lowStock
                                ? 'text-[#B45309]'
                                : 'text-[#1E5631]'
                          }`}
                        >
                          {outOfStock
                            ? 'Stok habis'
                            : lowStock
                              ? `Tersisa ${product.stock}`
                              : `Stok ${product.stock}`}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={outOfStock}
                        onClick={() => onAddToCart(product, 1)}
                        className={`px-4 py-2.5 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                          outOfStock
                            ? 'bg-[#E5E0D8] text-[#8A8378] cursor-not-allowed'
                            : 'bg-[#3E2723] text-[#FAF9F6] hover:bg-[#2A1A17] cursor-pointer'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Craftsmanship & Loyalty Story Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#F2EFE9] border border-[#E5E0D8] rounded-2xl p-8 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-3 gap-8 items-center">
          <div className="lg:col-span-2 space-y-3">
            <p className="text-xs font-medium text-[#686259]">Program Loyalitas Anggota</p>
            <h2 className="text-2xl sm:text-3xl font-medium text-[#1C1917]">
              Kumpulkan poin di setiap pembelian dan nikmati diskon ulang tahun 15%.
            </h2>
            <p className="text-sm sm:text-base text-[#686259] max-w-2xl leading-relaxed">
              Setiap transaksi Rp 10.000 otomatis menghasilkan 1 poin reward yang dapat ditukar
              langsung saat checkout. Anggota baru langsung menerima 100 poin sambutan senilai
              Rp 10.000.
            </p>
          </div>
          <div className="flex lg:justify-end">
            <button
              type="button"
              onClick={onNavigateLoyalty}
              className="px-6 py-3 bg-[#3E2723] text-[#FAF9F6] text-sm font-medium rounded-lg hover:bg-[#2A1A17] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lihat Poin &amp; Hadiah Saya
            </button>
          </div>
        </div>
      </section>

      {/* Product Detail Modal */}
      {activeProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdp-title"
        >
          <div className="bg-white border border-[#E5E0D8] rounded-2xl max-w-2xl w-full overflow-hidden grid grid-cols-1 sm:grid-cols-2">
            <div className="aspect-[4/3] sm:aspect-auto bg-[#F2EFE9]">
              <ProductVisual product={activeProduct} />
            </div>
            <div className="p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-xs text-[#686259]">
                    {activeProduct.category} · {activeProduct.unitLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveProduct(null)}
                    aria-label="Tutup detail produk"
                    className="p-1.5 text-[#686259] hover:text-[#1C1917] rounded-lg hover:bg-[#F2EFE9] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <h3 id="pdp-title" className="text-2xl font-medium text-[#1C1917]">
                  {activeProduct.name}
                </h3>
                <p className="text-lg font-semibold font-mono tabular-nums text-[#3E2723]">
                  {formatRupiah(activeProduct.price)}
                </p>
                <p className="text-sm text-[#686259] leading-relaxed">
                  {activeProduct.description}
                </p>
                <p className="text-xs text-[#686259] tabular-nums">
                  Stok tersedia: {activeProduct.stock} · Terjual {activeProduct.soldCount} kali
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-[#EFECE5]">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#1C1917]">Jumlah</span>
                  <div className="inline-flex items-center border border-[#D8D0C5] rounded-lg">
                    <button
                      type="button"
                      onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                      aria-label="Kurangi jumlah"
                      className="p-2 text-[#1C1917] hover:bg-[#F2EFE9] cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="px-4 text-sm font-mono tabular-nums">{modalQty}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setModalQty((q) => Math.min(Math.max(1, activeProduct.stock), q + 1))
                      }
                      aria-label="Tambah jumlah"
                      className="p-2 text-[#1C1917] hover:bg-[#F2EFE9] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={activeProduct.stock <= 0}
                  onClick={() => {
                    onAddToCart(activeProduct, modalQty);
                    setActiveProduct(null);
                  }}
                  className="w-full py-3 px-5 bg-[#3E2723] text-[#FAF9F6] text-sm font-medium rounded-lg hover:bg-[#2A1A17] transition-colors inline-flex items-center justify-center gap-2 disabled:bg-[#E5E0D8] disabled:text-[#8A8378] cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>
                    {activeProduct.stock <= 0
                      ? 'Stok Habis'
                      : `Tambah ke Keranjang · ${formatRupiah(activeProduct.price * modalQty)}`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
