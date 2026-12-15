import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Award, Check, Gift } from 'lucide-react';
import { updateCustomerProfileDetails } from '../services/bakeryService';
import {
  formatRupiah,
  isBirthdayDiscountAvailable,
  normalizePhoneInput,
} from '../lib/validation';
import type { CustomerProfile, StoreSettings } from '../types/bakery';

interface LoyaltyViewProps {
  user: User | null;
  profile: CustomerProfile | null;
  storeSettings: StoreSettings;
  onSignIn: () => Promise<void>;
  onProfileUpdated: () => Promise<void>;
  onGoToStorefront: () => void;
}

export function LoyaltyView({
  user,
  profile,
  storeSettings,
  onSignIn,
  onProfileUpdated,
  onGoToStorefront,
}: LoyaltyViewProps) {
  const [displayName, setDisplayName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setWhatsappNumber(profile.whatsappNumber);
      setBirthDate(profile.birthDate);
    }
  }, [profile]);

  if (!user || !profile) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-[#E5E0D8] rounded-2xl p-8 sm:p-12 text-center space-y-5">
          <Award className="w-10 h-10 text-[#3E2723] mx-auto" strokeWidth={1.5} />
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-medium text-[#1C1917]">
              Program Loyalitas Karsa Bakehouse
            </h1>
            <p className="text-sm sm:text-base text-[#686259] max-w-lg mx-auto">
              Masuk untuk mengaktifkan kartu anggota Anda. Anggota baru langsung mendapatkan 100
              poin sambutan serta diskon ulang tahun {storeSettings.birthdayDiscountPercent}% setiap
              tahun.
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

  const birthdayReady = isBirthdayDiscountAvailable(
    profile.birthDate,
    profile.birthdayDiscountUsedYear,
  );
  const nextTierTarget = profile.tier === 'Silver' ? 1_000_000 : 3_000_000;
  const tierProgress =
    profile.tier === 'Platinum'
      ? 100
      : Math.min(100, Math.round((profile.totalSpent / nextTierTarget) * 100));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setSavedNotice(false);
    try {
      await updateCustomerProfileDetails(user.uid, {
        displayName: displayName || profile.displayName,
        whatsappNumber: whatsappNumber ? normalizePhoneInput(whatsappNumber) : '',
        birthDate,
      });
      await onProfileUpdated();
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui profil.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="space-y-1">
        <p className="text-xs text-[#686259]">Keanggotaan Karsa Bakehouse</p>
        <h1 className="text-3xl font-medium text-[#1C1917]">Poin Reward &amp; Hadiah Ulang Tahun</h1>
      </div>

      {/* Member Card + Birthday Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-[#3E2723] text-[#FAF9F6] rounded-2xl p-8 flex flex-col justify-between gap-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs text-[#D8D0C5]">Tier Keanggotaan</p>
              <h2 className="text-3xl font-medium mt-1">{profile.tier} Member</h2>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#D8D0C5]">Saldo Poin</p>
              <p className="text-3xl font-mono font-semibold tabular-nums mt-1">
                {profile.loyaltyPoints}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-[#D8D0C5]">
              <span>Total Belanja: {formatRupiah(profile.totalSpent)}</span>
              <span>
                {profile.tier === 'Platinum'
                  ? 'Tier Tertinggi Tercapai'
                  : `Menuju ${profile.tier === 'Silver' ? 'Gold' : 'Platinum'} (${formatRupiah(nextTierTarget)})`}
              </span>
            </div>
            <div className="h-2 bg-white/15 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#FAF9F6] transition-all duration-300"
                style={{ width: `${tierProgress}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-[#D8D0C5] pt-1">
              <span>Nilai Tukar: 100 poin = Rp 10.000</span>
              <span>{profile.ordersCount} pesanan selesai</span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#E5E0D8] rounded-2xl p-7 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <Gift className="w-6 h-6 text-[#3E2723]" />
            <h3 className="text-lg font-semibold text-[#1C1917]">
              Diskon Ulang Tahun {storeSettings.birthdayDiscountPercent}%
            </h3>
            <p className="text-sm text-[#686259] leading-relaxed">
              {birthdayReady
                ? 'Selamat ulang tahun! Diskon 15% aktif otomatis pada checkout Anda bulan ini.'
                : profile.birthDate
                  ? `Tanggal lahir tercatat (${profile.birthDate}). Diskon ${storeSettings.birthdayDiscountPercent}% akan aktif otomatis pada bulan kelahiran Anda.`
                  : 'Lengkapi tanggal lahir Anda di bawah untuk mengaktifkan voucher diskon tahunan.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToStorefront}
            className="w-full py-2.5 px-4 bg-[#F2EFE9] text-[#1C1917] text-sm font-medium rounded-lg hover:bg-[#E5E0D8] transition-colors cursor-pointer"
          >
            Belanja &amp; Tukar Poin
          </button>
        </div>
      </div>

      {/* Profile Form */}
      <form
        onSubmit={handleSave}
        className="bg-white border border-[#E5E0D8] rounded-2xl p-6 sm:p-8 space-y-5"
      >
        <h3 className="text-lg font-medium text-[#1C1917]">Pengaturan Profil &amp; Tanggal Lahir</h3>

        {errorMsg && (
          <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs rounded-lg">
            {errorMsg}
          </div>
        )}

        {savedNotice && (
          <div className="p-3 bg-[#ECFDF5] border border-[#A7F3D0] text-[#1E5631] text-xs rounded-lg inline-flex items-center gap-2">
            <Check className="w-4 h-4" />
            <span>Data keanggotaan dan tanggal lahir berhasil diperbarui.</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#686259] mb-1">Nama Lengkap</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 border border-[#D8D0C5] rounded-lg text-sm focus:outline-none focus:border-[#3E2723]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#686259] mb-1">
              Nomor WhatsApp
            </label>
            <input
              type="tel"
              placeholder="081234567890"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              className="w-full px-3.5 py-2 border border-[#D8D0C5] rounded-lg text-sm font-mono focus:outline-none focus:border-[#3E2723]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#686259] mb-1">
              Tanggal Lahir (Untuk Diskon 15%)
            </label>
            <input
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="w-full px-3.5 py-2 border border-[#D8D0C5] rounded-lg text-sm focus:outline-none focus:border-[#3E2723]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-[#3E2723] text-[#FAF9F6] text-sm font-medium rounded-lg hover:bg-[#2A1A17] disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Menyimpan...' : 'Simpan Profil Loyalitas'}
          </button>
        </div>
      </form>
    </section>
  );
}
