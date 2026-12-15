# Karsa Bakehouse — Platform Toko Roti & Kue Artisan Online

**Karsa Bakehouse** adalah aplikasi web toko roti dan patisserie modern berbasis full-stack React, Express, dan Firebase. Dirancang dengan pengalaman belanja yang cepat di desktop maupun perangkat seluler, sistem ini menghubungkan etalase pelanggan, pembayaran digital (**QRIS & Transfer Bank**), pelacakan proses pemanggangan secara *real-time*, program loyalitas, notifikasi WhatsApp otomatis, serta dasbor admin komprehensif.

---

## Fitur Utama

### 1. Etalase Pelanggan & Keranjang Belanja
- **Katalog Produk Artisan**: Pencarian produk *real-time*, filter kategori (`Roti Artisan`, `Kue Tart & Cake`, `Pastry & Viennoiserie`, `Hampers`), modal detail produk, dan sinkronisasi stok langsung dari Firestore.
- **Keranjang Belanja Interaktif**: Panel geser (*slide-over drawer*) dengan persistensi `localStorage`, pengatur kuantitas berbasis stok tersedia, dan indikator batas gratis ongkir kurir.

### 2. Pembayaran Digital & Checkout Terintegrasi
- **QRIS Instan & Transfer Bank**: Menghasilkan tampilan kode QRIS sesuai nominal pesanan beserta opsi transfer bank dengan tombol salin nomor rekening.
- **Perhitungan Otomatis**: Mendukung opsi antar kurir atau ambil di toko (*pickup*), catatan ucapan kue, penukaran poin loyalitas, dan diskon ulang tahun otomatis.

### 3. Pelacakan Pesanan Real-Time
- **Pemantauan Langsung (`onSnapshot`)**: Pelanggan dapat memantau progres pesanan secara *real-time* melalui 5 tahapan: `Dikonfirmasi` → `Dipanggang` → `Siap` → `Dikirim` → `Selesai`.
- **Riwayat Notifikasi**: Menampilkan log konfirmasi pembayaran dan pembaruan status yang dikirim ke WhatsApp pelanggan.

### 4. Program Loyalitas & Diskon Ulang Tahun
- **Poin Reward & Tier Keanggotaan**: Anggota baru otomatis mendapat **100 poin sambutan**. Setiap transaksi Rp 10.000 menghasilkan 1 poin (dapat ditukar kelipatan 100 poin = Rp 10.000) dengan peningkatan tier `Silver`, `Gold`, dan `Platinum`.
- **Diskon Ulang Tahun 15%**: Pelanggan yang melengkapi tanggal lahir otomatis memperoleh voucher diskon ulang tahun tahunan di bulan kelahirannya.

### 5. Notifikasi WhatsApp Otomatis & Laporan Bulanan
- **Konfirmasi Pesanan & Pembaruan Status**: Setiap konfirmasi pembayaran atau perubahan status oleh dapur otomatis memanggil endpoint `/api/whatsapp/send`, mencatat log ke `whatsappLogs`, dan menyediakan tautan langsung `wa.me`.
- **Integrasi Gateway Opsional**: Mendukung integrasi *server-side webhook* (seperti Fonnte, Wablas, atau gateway kustom) melalui variabel lingkungan tanpa mengekspos token di sisi klien.

### 6. Dasbor Admin & Analitik Toko
- **Analitik Performa**: Ringkasan pendapatan kumulatif, rata-rata nilai pesanan, produk terlaris, dan grafik penjualan 6 bulan interaktif.
- **Manajemen Pesanan & Stok**: Antrean pesanan langsung untuk memperbarui status produksi serta pengelolaan CRUD katalog kue dan penyesuaian stok cepat.
- **Laporan Penjualan Bulanan**: Rekap transaksi per periode (`YYYY-MM`), ekspor laporan ke format **CSV**, serta pengiriman ringkasan penjualan bulanan ke WhatsApp pemilik toko.

---

## Arsitektur & Teknologi

| Lapisan | Teknologi |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Tailwind CSS v4, Lucide React |
| **Backend Server** | Node.js, Express 4, Vite 8 Middleware |
| **Database & Auth** | Firebase Cloud Firestore (Real-Time) & Firebase Auth (Google Sign-In) |
| **Keamanan Data** | Firestore Security Rules (`firestore.rules`) & Schema Blueprint (`firebase-blueprint.json`) |

---

## Struktur Proyek

```text
├── server.ts                  # Server Express + API /api/whatsapp/send & Vite middleware
├── firebase-blueprint.json    # Definisi skema entitas & koleksi Firestore
├── firestore.rules            # Aturan keamanan akses database (RBAC & validasi payload)
├── eslint.config.js           # Konfigurasi audit ESLint untuk Firestore Security Rules
├── .env.example               # Templat variabel lingkungan
└── src/
    ├── App.tsx                # Shell aplikasi, navigasi 3-zona, dan sinkronisasi state global
    ├── firebase.ts            # Inisialisasi SDK Firebase & structured error handler
    ├── data/
    │   └── defaultCatalog.ts  # Katalog artisan awal & sampel riwayat penjualan
    ├── lib/
    │   └── validation.ts      # Format Rupiah, kalkulasi tier, validator & templat pesan WA
    ├── services/
    │   └── bakeryService.ts   # Operasi batch Firestore, checkout, & integrasi WhatsApp
    └── components/
        ├── StorefrontView.tsx     # Halaman utama toko, hero, filter, & katalog produk
        ├── CartDrawer.tsx         # Panel keranjang belanja
        ├── CheckoutModal.tsx      # Alur checkout, diskon, QRIS, & transfer bank
        ├── OrderTrackingView.tsx  # Pelacakan pesanan real-time pelanggan
        ├── LoyaltyView.tsx        # Kartu keanggotaan & profil ulang tahun
        ├── AdminDashboardView.tsx # Konsol analitik, stok, pesanan live, & laporan bulanan
        └── ProductVisual.tsx      # Komponen visual produk dengan fallback tangguh
```

---

## Panduan Instalasi & Pengembangan

### 1. Prasyarat
- **Node.js** versi 20 atau lebih baru
- Proyek **Firebase** dengan layanan **Authentication (Google)** dan **Cloud Firestore** aktif

### 2. Instalasi Dependensi
```bash
npm install
```

### 3. Konfigurasi Lingkungan & Rahasia
Salin `.env.example` menjadi `.env` dan sesuaikan variabel yang diperlukan:
```bash
cp .env.example .env
```

Pastikan konfigurasi klien Firebase Anda tersedia di `firebase-applet-config.json` pada direktori root (file ini sudah dikecualikan dari Git melalui `.gitignore`):
```json
{
  "projectId": "your-firebase-project-id",
  "appId": "your-app-id",
  "apiKey": "your-web-api-key",
  "authDomain": "your-project.firebaseapp.com",
  "firestoreDatabaseId": "(default)"
}
```

> **Catatan Gateway WhatsApp (Opsional):** Jika Anda ingin pengiriman pesan berlangsung otomatis di latar belakang melalui layanan pihak ketiga, isi `WHATSAPP_WEBHOOK_URL` dan `WHATSAPP_API_TOKEN` di dalam `.env`. Jika dikosongkan, sistem tetap mencatat pesan dan menghasilkan tautan `wa.me` siap kirim.

### 4. Menjalankan Mode Pengembangan
```bash
npm run dev
```
Aplikasi berjalan pada `http://localhost:3000`.

### 5. Build & Produksi
```bash
npm run build
npm start
```

---

## Pemeriksaan Kualitas & Keamanan

- **Pemeriksaan Tipe TypeScript:**
  ```bash
  npm run lint
  ```
- **Audit Aturan Keamanan Firestore:**
  ```bash
  npx eslint firestore.rules
  ```

Sebelum mendistribusikan aplikasi ke lingkungan produksi publik, pastikan seluruh aturan di `firestore.rules` telah ditinjau ulang dan disesuaikan dengan kebutuhan akses admin serta kebijakan keamanan organisasi Anda.
