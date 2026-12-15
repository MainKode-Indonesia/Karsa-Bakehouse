import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Building2,
  Check,
  Copy,
  Gift,
  MessageCircle,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  confirmOrderPaymentAndNotify,
  createCheckoutOrder,
  updateCustomerProfileDetails,
} from '../services/bakeryService';
import {
  formatRupiah,
  isBirthdayDiscountAvailable,
  isValidWhatsapp,
  normalizePhoneInput,
  VALIDATION_LIMITS,
} from '../lib/validation';
import type {
  BakeryOrder,
  CartItem,
  CustomerProfile,
  DeliveryMethod,
  PaymentMethod,
  StoreSettings,
} from '../types/bakery';

interface CheckoutModalProps {
  isOpen: boolean;
  user: User | null;
  profile: CustomerProfile | null;
  cart: CartItem[];
  storeSettings: StoreSettings;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onOrderCompleted: (orderId: string) => void;
  onClearCart: () => void;
  onProfileUpdated: () => Promise<void>;
}

function DeterministicQrisSvg({ value }: { value: string }) {
  const cells = useMemo(() => {
    const size = 21;
    const grid: boolean[] = [];
    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const inTopLeft = r < 7 && c < 7;
        const inTopRight = r < 7 && c >= size - 7;
        const inBottomLeft = r >= size - 7 && c < 7;

        if (inTopLeft || inTopRight || inBottomLeft) {
          const lr = r >= size - 7 ? r - (size - 7) : r;
          const lc = c >= size - 7 ? c - (size - 7) : c;
          const border = lr === 0 || lr === 6 || lc === 0 || lc === 6;
          const inner = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
          grid.push(border || inner);
        } else {
          const seed = (hash ^ (r * 31 + c * 17)) >>> 0;
          grid.push((seed % 11) < 5);
        }
      }
    }
    return { size, grid };
  }, [value]);

  return (
    <svg
      viewBox={`0 0 ${cells.size} ${cells.size}`}
      className="w-44 h-44 bg-white p-2.5 border border-[#D8D0C5] rounded-xl mx-auto"
      role="img"
      aria-label="Kode Pembayaran QRIS"
    >
      {cells.grid.map((filled, idx) => {
        if (!filled) return null;
        const x = idx % cells.size;
        const y = Math.floor(idx / cells.size);
        return <rect key={idx} x={x} y={y} width={1} height={1} fill="#1C1917" />;
      })}
    </svg>
  );
}

export function CheckoutModal({
  isOpen,
  user,
  profile,
  cart,
  storeSettings,
  onClose,
  onSignIn,
  onOrderCompleted,
  onClearCart,
  onProfileUpdated,
}: CheckoutModalProps) {
  const [customerName, setCustomerName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [birthDateInput, setBirthDateInput] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('qris');
  const [notes, setNotes] = useState('');
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [applyBirthday, setApplyBirthday] = useState(false);

  const [step, setStep] = useState<'form' | 'payment' | 'confirmed'>('form');
  const [createdOrder, setCreatedOrder] = useState<BakeryOrder | null>(null);
  const [paymentRef, setPaymentRef] = useState('');
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [waResult, setWaResult] = useState<{ waUrl: string; messageBody: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (profile) {
      setCustomerName((prev) => prev || profile.displayName);
      setWhatsappNumber((prev) => prev || profile.whatsappNumber);
      setBirthDateInput((prev) => prev || profile.birthDate);
    } else if (user) {
      setCustomerName((prev) => prev || user.displayName || '');
    }
  }, [profile, user]);

  useEffect(() => {
    if (!isOpen) {
      setStep('form');
      setCreatedOrder(null);
      setPaymentRef('');
      setWaResult(null);
      setErrorMsg('');
    }
  }, [isOpen]);

  const birthdayEligible = useMemo(() => {
    if (!profile) return false;
    return isBirthdayDiscountAvailable(
      birthDateInput || profile.birthDate,
      profile.birthdayDiscountUsedYear,
    );
  }, [profile, birthDateInput]);

  useEffect(() => {
    setApplyBirthday(birthdayEligible);
  }, [birthdayEligible]);

  if (!isOpen) return null;

  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const birthdayDiscount = applyBirthday
    ? Math.round((subtotal * storeSettings.birthdayDiscountPercent) / 100)
    : 0;
  const maxPointStep = profile ? Math.floor(profile.loyaltyPoints / 100) * 100 : 0;
  const pointsDiscount = Math.min(
    Math.floor(redeemPoints / 100) * 10000,
    Math.max(0, subtotal - birthdayDiscount),
  );
  const totalDiscount = birthdayDiscount + pointsDiscount;
  const deliveryFee =
    deliveryMethod === 'pickup' ? 0 : subtotal - totalDiscount >= 250_000 ? 0 : 15_000;
  const grandTotal = Math.max(0, subtotal - totalDiscount + deliveryFee);

  const handleSaveBirthDate = async () => {
    if (!user || !profile || !birthDateInput) return;
    setErrorMsg('');
    try {
      await updateCustomerProfileDetails(user.uid, {
        displayName: customerName || profile.displayName,
        whatsappNumber: whatsappNumber || profile.whatsappNumber,
        birthDate: birthDateInput,
      });
      await onProfileUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan tanggal lahir.');
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;

    const normalizedWa = normalizePhoneInput(whatsappNumber.trim());
    if (!customerName.trim() || customerName.trim().length > VALIDATION_LIMITS.customerNameMax) {
      setErrorMsg('Nama pemesan wajib diisi (maks. 100 karakter).');
      return;
    }
    if (!isValidWhatsapp(normalizedWa)) {
      setErrorMsg('Masukkan nomor WhatsApp yang valid (contoh: 081234567890).');
      return;
    }
    if (deliveryMethod === 'delivery' && deliveryAddress.trim().length < 5) {
      setErrorMsg('Alamat pengiriman lengkap wajib diisi untuk pengantaran kurir.');
      return;
    }
    if (cart.length === 0) {
      setErrorMsg('Keranjang belanja Anda masih kosong.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const order = await createCheckoutOrder({
        user,
        profile,
        cart,
        customerName,
        whatsappNumber: normalizedWa,
        deliveryMethod,
        deliveryAddress,
        paymentMethod,
        notes,
        applyBirthdayDiscount: applyBirthday && birthdayEligible,
        birthdayDiscountPercent: storeSettings.birthdayDiscountPercent,
        pointsToRedeem: redeemPoints,
      });
      setCreatedOrder(order);
      setPaymentRef(
        paymentMethod === 'qris'
          ? `QRIS-${order.orderNumber.slice(-4)}`
          : `TRF-${order.orderNumber.slice(-4)}`,
      );
      onClearCart();
      await onProfileUpdated();
      setStep('payment');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat pesanan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPayment = async () => {
    if (!createdOrder) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const result = await confirmOrderPaymentAndNotify({
        order: createdOrder,
        paymentReference: paymentRef || `PAID-${createdOrder.orderNumber.slice(-4)}`,
      });
      setWaResult({ waUrl: result.waUrl, messageBody: result.messageBody });
      setStep('confirmed');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengonfirmasi pembayaran.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(storeSettings.bankAccountNumber);
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 2000);
    } catch {
      setCopiedAccount(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-heading"
    >
      <div className="bg-[#FAF9F6] border border-[#E5E0D8] rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-white border-b border-[#E5E0D8] flex items-center justify-between">
          <div>
            <p className="text-xs text-[#686259]">Karsa Bakehouse · Pembayaran Aman</p>
            <h2 id="checkout-heading" className="text-xl font-medium text-[#1C1917]">
              {step === 'form' && 'Detail Pengiriman & Metode Bayar'}
              {step === 'payment' && 'Selesaikan Pembayaran Digital'}
              {step === 'confirmed' && 'Pesanan & WhatsApp Terkonfirmasi'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup checkout"
            className="p-2 text-[#686259] hover:text-[#1C1917] rounded-lg hover:bg-[#F2EFE9] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {!user ? (
            <div className="bg-white border border-[#E5E0D8] rounded-xl p-8 text-center space-y-4">
              <ShieldCheck className="w-10 h-10 text-[#3E2723] mx-auto" strokeWidth={1.5} />
              <div className="space-y-2 max-w-md mx-auto">
                <h3 className="text-lg font-medium text-[#1C1917]">
                  Masuk untuk Melanjutkan Pesanan
                </h3>
                <p className="text-sm text-[#686259]">
                  Masuk menggunakan akun Google untuk menyimpan poin loyalitas (bonus 100 poin
                  anggota baru), mengaktifkan diskon ulang tahun, dan melacak pesanan secara
                  real-time.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                className="px-6 py-3 bg-[#3E2723] text-[#FAF9F6] text-sm font-medium rounded-lg hover:bg-[#2A1A17] transition-colors cursor-pointer"
              >
                Masuk dengan Google
              </button>
            </div>
          ) : step === 'form' ? (
            <form onSubmit={handleCreateOrder} className="space-y-6">
              {errorMsg && (
                <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-sm rounded-lg">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Customer & Delivery */}
                <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-[#1C1917]">Data Pemesan &amp; Kurir</h3>

                  <div>
                    <label className="block text-xs font-medium text-[#686259] mb-1">
                      Nama Penerima
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={VALIDATION_LIMITS.customerNameMax}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full px-3.5 py-2 border border-[#D8D0C5] rounded-lg text-sm focus:outline-none focus:border-[#3E2723]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#686259] mb-1">
                      Nomor WhatsApp (Untuk Konfirmasi Otomatis)
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="081234567890"
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      className="w-full px-3.5 py-2 border border-[#D8D0C5] rounded-lg text-sm font-mono focus:outline-none focus:border-[#3E2723]"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-[#686259] mb-1.5">
                      Metode Penerimaan
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setDeliveryMethod('delivery')}
                        className={`py-2 px-3 text-xs font-medium rounded-lg border cursor-pointer ${
                          deliveryMethod === 'delivery'
                            ? 'bg-[#3E2723] text-[#FAF9F6] border-[#3E2723]'
                            : 'bg-white text-[#1C1917] border-[#D8D0C5]'
                        }`}
                      >
                        Antar Kurir
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryMethod('pickup')}
                        className={`py-2 px-3 text-xs font-medium rounded-lg border cursor-pointer ${
                          deliveryMethod === 'pickup'
                            ? 'bg-[#3E2723] text-[#FAF9F6] border-[#3E2723]'
                            : 'bg-white text-[#1C1917] border-[#D8D0C5]'
                        }`}
                      >
                        Ambil di Toko (Gratis)
                      </button>
                    </div>
                  </div>

                  {deliveryMethod === 'delivery' && (
                    <div>
                      <label className="block text-xs font-medium text-[#686259] mb-1">
                        Alamat Pengiriman Lengkap
                      </label>
                      <textarea
                        rows={2}
                        required
                        maxLength={VALIDATION_LIMITS.addressMax}
                        placeholder="Jalan, nomor rumah, kecamatan, patokan..."
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        className="w-full px-3.5 py-2 border border-[#D8D0C5] rounded-lg text-sm focus:outline-none focus:border-[#3E2723]"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-[#686259] mb-1">
                      Catatan / Ucapan di Kue (Opsional)
                    </label>
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.notesMax}
                      placeholder="Contoh: Tambah lilin, tulisan Selamat Ulang Tahun"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full px-3.5 py-2 border border-[#D8D0C5] rounded-lg text-sm focus:outline-none focus:border-[#3E2723]"
                    />
                  </div>
                </div>

                {/* Loyalty + Payment + Summary */}
                <div className="space-y-4">
                  {/* Loyalty & Birthday */}
                  {profile && (
                    <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-[#1C1917]">
                          Loyalitas ({profile.tier})
                        </span>
                        <span className="text-xs font-mono tabular-nums text-[#3E2723]">
                          Saldo: {profile.loyaltyPoints} poin
                        </span>
                      </div>

                      {maxPointStep >= 100 && (
                        <div className="space-y-1.5">
                          <label className="flex items-center justify-between text-xs text-[#686259]">
                            <span>Tukar Poin (100 poin = Rp 10.000)</span>
                            <span className="font-mono tabular-nums text-[#1C1917]">
                              {redeemPoints} poin (-{formatRupiah(pointsDiscount)})
                            </span>
                          </label>
                          <input
                            type="range"
                            min={0}
                            max={maxPointStep}
                            step={100}
                            value={redeemPoints}
                            onChange={(e) => setRedeemPoints(Number(e.target.value))}
                            className="w-full accent-[#3E2723]"
                          />
                        </div>
                      )}

                      {!profile.birthDate ? (
                        <div className="pt-2 border-t border-[#EFECE5] space-y-2">
                          <p className="text-xs text-[#686259]">
                            Masukkan tanggal lahir untuk cek Diskon Ulang Tahun{' '}
                            {storeSettings.birthdayDiscountPercent}% bulan ini:
                          </p>
                          <div className="flex gap-2">
                            <input
                              type="date"
                              value={birthDateInput}
                              onChange={(e) => setBirthDateInput(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 border border-[#D8D0C5] rounded-lg text-xs"
                            />
                            <button
                              type="button"
                              onClick={handleSaveBirthDate}
                              className="px-3 py-1.5 bg-[#F2EFE9] text-[#1C1917] text-xs font-medium rounded-lg hover:bg-[#E5E0D8] cursor-pointer"
                            >
                              Simpan
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="pt-2 border-t border-[#EFECE5] flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs text-[#1C1917]">
                            <Gift className="w-4 h-4 text-[#3E2723]" />
                            <span>
                              {birthdayEligible
                                ? `Diskon Ulang Tahun ${storeSettings.birthdayDiscountPercent}% tersedia!`
                                : 'Diskon Ulang Tahun berlaku di bulan lahir Anda.'}
                            </span>
                          </div>
                          {birthdayEligible && (
                            <input
                              type="checkbox"
                              checked={applyBirthday}
                              onChange={(e) => setApplyBirthday(e.target.checked)}
                              aria-label="Gunakan diskon ulang tahun"
                              className="w-4 h-4 accent-[#3E2723]"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Payment Method */}
                  <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-3">
                    <h3 className="text-sm font-semibold text-[#1C1917]">Metode Pembayaran</h3>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('qris')}
                        className={`p-3 border rounded-xl text-left space-y-1 cursor-pointer ${
                          paymentMethod === 'qris'
                            ? 'border-[#3E2723] bg-[#F2EFE9]'
                            : 'border-[#D8D0C5] bg-white'
                        }`}
                      >
                        <QrCode className="w-4 h-4 text-[#3E2723]" />
                        <p className="text-xs font-semibold text-[#1C1917]">QRIS Instan</p>
                        <p className="text-[11px] text-[#686259]">GoPay, OVO, Dana, BCA</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('bank_transfer')}
                        className={`p-3 border rounded-xl text-left space-y-1 cursor-pointer ${
                          paymentMethod === 'bank_transfer'
                            ? 'border-[#3E2723] bg-[#F2EFE9]'
                            : 'border-[#D8D0C5] bg-white'
                        }`}
                      >
                        <Building2 className="w-4 h-4 text-[#3E2723]" />
                        <p className="text-xs font-semibold text-[#1C1917]">Transfer Bank</p>
                        <p className="text-[11px] text-[#686259]">{storeSettings.bankName}</p>
                      </button>
                    </div>
                  </div>

                  {/* Totals */}
                  <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-2 text-sm">
                    <div className="flex justify-between text-[#686259]">
                      <span>Subtotal ({cart.reduce((s, c) => s + c.quantity, 0)} item)</span>
                      <span className="font-mono tabular-nums">{formatRupiah(subtotal)}</span>
                    </div>
                    {totalDiscount > 0 && (
                      <div className="flex justify-between text-[#1E5631]">
                        <span>Diskon Loyalitas &amp; Ultah</span>
                        <span className="font-mono tabular-nums">
                          -{formatRupiah(totalDiscount)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-[#686259]">
                      <span>Ongkos Kirim</span>
                      <span className="font-mono tabular-nums">
                        {deliveryFee === 0 ? 'Gratis' : formatRupiah(deliveryFee)}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-[#EFECE5] flex justify-between font-semibold text-[#1C1917] text-base">
                      <span>Total Pembayaran</span>
                      <span className="font-mono tabular-nums">{formatRupiah(grandTotal)}</span>
                    </div>
                    <p className="text-xs text-[#686259]">
                      Anda akan mendapatkan +{Math.max(5, Math.floor(grandTotal / 10_000))} poin
                      reward dari pesanan ini.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 border border-[#D8D0C5] text-sm font-medium rounded-lg text-[#1C1917] hover:bg-[#F2EFE9] cursor-pointer"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 bg-[#3E2723] text-[#FAF9F6] text-sm font-medium rounded-lg hover:bg-[#2A1A17] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Membuat Pesanan...' : 'Buat Pesanan & Bayar'}
                </button>
              </div>
            </form>
          ) : step === 'payment' && createdOrder ? (
            <div className="max-w-lg mx-auto bg-white border border-[#E5E0D8] rounded-2xl p-6 sm:p-8 space-y-6">
              {errorMsg && (
                <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs rounded-lg">
                  {errorMsg}
                </div>
              )}

              <div className="text-center space-y-1">
                <p className="text-xs font-mono text-[#686259]">{createdOrder.orderNumber}</p>
                <p className="text-2xl font-semibold font-mono tabular-nums text-[#1C1917]">
                  {formatRupiah(createdOrder.totalAmount)}
                </p>
                <p className="text-xs text-[#686259]">
                  {createdOrder.paymentMethod === 'qris'
                    ? 'Pindai kode QRIS di bawah menggunakan aplikasi e-wallet atau mobile banking Anda'
                    : `Transfer sesuai nominal ke rekening ${storeSettings.bankName}`}
                </p>
              </div>

              {createdOrder.paymentMethod === 'qris' ? (
                <div className="space-y-3 text-center">
                  <DeterministicQrisSvg
                    value={`${createdOrder.orderNumber}-${createdOrder.totalAmount}-${storeSettings.qrisMerchantId}`}
                  />
                  <p className="text-xs font-mono text-[#686259]">
                    NMID: {storeSettings.qrisMerchantId}
                  </p>
                </div>
              ) : (
                <div className="bg-[#F2EFE9] border border-[#E5E0D8] rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[#686259]">Bank Tujuan</span>
                    <span className="text-sm font-semibold text-[#1C1917]">
                      {storeSettings.bankName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs text-[#686259]">Nomor Rekening</p>
                      <p className="text-lg font-mono font-semibold tabular-nums text-[#1C1917]">
                        {storeSettings.bankAccountNumber}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyAccount}
                      className="px-3 py-1.5 bg-white border border-[#D8D0C5] rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedAccount ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#1E5631]" />
                          <span>Disalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#686259]">
                    <span>Atas Nama</span>
                    <span className="font-medium text-[#1C1917]">
                      {storeSettings.bankAccountHolder}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#686259] mb-1">
                  Referensi / Nama Pengirim Pembayaran
                </label>
                <input
                  type="text"
                  maxLength={VALIDATION_LIMITS.paymentRefMax}
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  className="w-full px-3.5 py-2 border border-[#D8D0C5] rounded-lg text-sm font-mono focus:outline-none focus:border-[#3E2723]"
                />
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmPayment}
                className="w-full py-3.5 px-6 bg-[#3E2723] text-[#FAF9F6] text-sm font-medium rounded-lg hover:bg-[#2A1A17] disabled:opacity-50 cursor-pointer"
              >
                {submitting
                  ? 'Mengonfirmasi & Mengirim WhatsApp...'
                  : 'Konfirmasi Pembayaran & Kirim Nota WhatsApp'}
              </button>
            </div>
          ) : (
            createdOrder &&
            waResult && (
              <div className="max-w-lg mx-auto bg-white border border-[#E5E0D8] rounded-2xl p-6 sm:p-8 space-y-5">
                <div className="space-y-2 text-center">
                  <div className="w-11 h-11 rounded-full bg-[#ECFDF5] text-[#1E5631] flex items-center justify-center mx-auto">
                    <Check className="w-6 h-6" />
                  </div>
                  <h3 className="text-xl font-medium text-[#1C1917]">
                    Pembayaran Terkonfirmasi
                  </h3>
                  <p className="text-sm text-[#686259]">
                    Pesanan <span className="font-mono text-[#1C1917]">{createdOrder.orderNumber}</span>{' '}
                    telah masuk antrean dapur dan notifikasi WhatsApp otomatis telah dicatat ke{' '}
                    <span className="font-mono text-[#1C1917]">{createdOrder.whatsappNumber}</span>.
                  </p>
                </div>

                <div className="bg-[#F2EFE9] border border-[#E5E0D8] rounded-xl p-4 space-y-2">
                  <p className="text-xs font-medium text-[#686259]">
                    Pratinjau Pesan WhatsApp Otomatis
                  </p>
                  <pre className="text-xs text-[#1C1917] whitespace-pre-wrap font-sans leading-relaxed">
                    {waResult.messageBody}
                  </pre>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <a
                    href={waResult.waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-3 px-4 border border-[#1E5631] text-[#1E5631] text-sm font-medium rounded-lg hover:bg-[#ECFDF5] inline-flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Buka di WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      onOrderCompleted(createdOrder.id);
                      onClose();
                    }}
                    className="flex-1 py-3 px-4 bg-[#3E2723] text-[#FAF9F6] text-sm font-medium rounded-lg hover:bg-[#2A1A17] cursor-pointer"
                  >
                    Lacak Pesanan Real-Time
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
