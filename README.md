# Arus — Pencatat Keuangan Pribadi (iOS)

Aplikasi pencatat keuangan pribadi untuk iPhone. **Semua data tersimpan lokal di HP**, tanpa server.

- **Stack:** Expo SDK 58 · React Native 0.88 · TypeScript (strict) · Expo Router · expo-sqlite
- **Periode anggaran mengikuti tanggal gajian** (bawaan tanggal 25) dan berganti otomatis.

## Fitur

| Area | Isi |
|---|---|
| **Beranda** | Total saldo (bisa disembunyikan), arus kas periode gajian, saldo per akun (e-wallet jarang dipakai digabung), anggaran + batas aman per hari, tagihan terdekat, transaksi terbaru |
| **Transaksi** | Tambah & ubah (pengeluaran/pemasukan/transfer), keypad nominal, tanggal & jam bebas, catatan, foto struk terlampir, hapus |
| **Riwayat** | Geser antar periode gajian, cari (catatan/kategori/akun/nominal), filter cepat, per hari |
| **Laporan** | Arus kas & % menabung, donat per kategori, batang 6 periode, perubahan vs periode lalu (hari yang sama), proyeksi akhir periode |
| **Anggaran** | Total & per kategori per periode gajian, status Aman/Waspada/Hampir habis/Terlewati |
| **Tagihan & target** | Tagihan bulanan + "Tandai lunas" (otomatis mencatat pengeluaran), pengingat notifikasi H-3 & hari-H; target tabungan dengan setoran/bulan |
| **Impor** | Struk (OCR di HP), tangkapan layar DANA/OVO, mutasi rekening (tempel teks / CSV / TXT) dengan deteksi duplikat & transfer ke e-wallet sendiri |
| **Akun & kategori** | Tambah/ubah/arsipkan, cocokkan saldo, gabungkan di Beranda, ikon & warna kategori |
| **Keamanan & data** | Kunci Face ID (+ tutup layar di app switcher), ekspor CSV, cadangan & pulihkan (JSON) |

## Batasan yang perlu diketahui

- **Build native diverifikasi oleh CI**, bukan di iPhone fisik. Workflow `.github/workflows/ci.yml` meng-compile aplikasi untuk simulator iOS di runner macOS dan menjalankannya 30 detik (screenshot + log diunggah sebagai artifact).
- Database memakai **expo-sqlite** (modul resmi Expo). WatermelonDB sempat dipakai, tetapi versi terakhirnya (0.28) tidak bisa di-compile di React Native 0.88 karena masih bergantung pada bridge lama yang sudah dihapus — ini terdeteksi oleh CI.
- **Mutasi Mandiri:** PDF (termasuk berpassword) dibaca langsung dengan PDFKit, tetapi parser **belum diverifikasi dengan file mutasi Mandiri asli**. Selalu periksa pratinjau sebelum impor.
- Cadangan dienkripsi AES-256-GCM dengan password (kunci dari scrypt). **Lupa password = cadangan tidak bisa dibuka.** File CSV tidak terenkripsi. Foto struk tidak ikut di file cadangan (tercadang lewat cadangan iCloud iPhone).
- iOS tidak mengizinkan aplikasi membaca notifikasi/SMS aplikasi lain, jadi pencatatan otomatis penuh dari DANA/OVO/Mandiri tidak mungkin.

## Modul native lokal

`modules/arus-native` (Swift, Expo Modules API) — tanpa library pihak ketiga:

- `recognizeText(uri)` — OCR dengan **Apple Vision** (bahasa id-ID/en-US, koreksi bahasa dimatikan agar angka tidak "dibetulkan").
- `extractPdfText(uri, password?)` — teks PDF per baris dengan **PDFKit**, mendukung PDF terkunci.

## Memasang di iPhone sebagai web app (PWA) — gratis, tanpa komputer

1. Buka **https://shnyvirus-0x.github.io/arus/** di **Safari** iPhone.
2. Ketuk **Bagikan** → **Tambahkan ke Layar Utama** → **Tambah**.
3. Buka **Arus** dari ikon di Layar Utama (bukan dari Safari), karena data web app di Layar Utama terpisah dari Safari.

- Data tersimpan di HP (SQLite WebAssembly di IndexedDB), tidak dikirim ke server mana pun. Situs hanya menyajikan file aplikasi.
- Bisa dipakai offline setelah dibuka sekali. Versi baru terpasang otomatis saat aplikasi dibuka dengan internet.
- **Buat cadangan terenkripsi secara rutin** (Lainnya → Buat cadangan → simpan ke iCloud Drive). Menghapus ikon Arus dari Layar Utama juga menghapus datanya.
- Perbedaan dengan versi iOS native: tidak ada notifikasi tagihan (iOS tidak mengizinkan web app menjadwalkan notifikasi; tagihan terdekat tampil di Beranda), OCR struk memakai Tesseract (lebih lambat dan kurang akurat daripada Apple Vision), dan kunci memakai Face ID lewat passkey Safari.

Pengembangan web lokal: `npm run web`. Build produksi: `npm run build:web` (hasil di `dist/`).

## Memasang di iPhone (gratis, lewat SideStore)

Tanpa Apple Developer berbayar. SideStore menandatangani aplikasi dengan **Apple ID biasa** dan memperpanjangnya otomatis setiap 7 hari langsung dari iPhone.

1. **Pasang SideStore** dengan mengikuti panduan resmi di [sidestore.io](https://sidestore.io). Ini butuh komputer (Windows/Mac) **sekali saja**. Unduh hanya dari situs resmi.
2. **Buat file Arus.ipa:** di GitHub buka tab **Actions** → **Build IPA (SideStore)** → **Run workflow**. Tunggu sekitar 30–40 menit.
3. **Unduh di iPhone:** buka halaman **Releases** repo ini di Safari (login GitHub), lalu unduh **Arus.ipa** dari rilis terbaru.
4. **Pasang:** buka **Arus.ipa** di aplikasi File → **Bagikan** → **SideStore**. Atau dari SideStore: **My Apps** → **+** → pilih file.
5. **Pertama kali dibuka:** iOS mungkin meminta **Developer Mode** (Pengaturan → Privasi & Keamanan → Mode Pengembang) dan mempercayai Apple ID Anda (Pengaturan → Umum → VPN & Manajemen Perangkat).

Catatan:

- Biarkan iPhone tersambung internet minimal seminggu sekali agar SideStore bisa memperpanjang aplikasi. Jika telat, aplikasi tidak bisa dibuka sampai diperpanjang lagi, tetapi **data tidak hilang** selama aplikasi tidak dihapus.
- **Update:** jalankan lagi langkah 2–4. Memasang versi baru di atas versi lama tidak menghapus data.
- Batas Apple ID gratis: maksimal 3 aplikasi sideload aktif (SideStore memakai 1 slot).
- Buat **cadangan terenkripsi** secara rutin (Lainnya → Buat cadangan) dan simpan di iCloud Drive.
- Build ini sengaja tanpa izin push notification server (tidak didukung Apple ID gratis). Pengingat tagihan memakai notifikasi lokal, jadi tetap berfungsi.

## Pengembangan (development build)

Aplikasi memakai modul native sendiri (OCR & PDF), jadi **tidak bisa dibuka di Expo Go**. Untuk mengembangkan dengan Mac + Xcode: `npm install`, lalu `npm run ios`.

## CI & kuota GitHub Actions

- Setiap push: typecheck, lint, dan test (runner Linux, murah).
- Build iOS (runner macOS) **hanya manual**, karena di repo private menit macOS dihitung 10×: **Build IPA (SideStore)** untuk rilis, dan **CI → Run workflow** untuk smoke test di simulator.

## Perintah

```bash
npm test            # 117 test (mesin iOS)
npm run test:web    # test yang sama di mesin PWA (sql.js)
# (test mencakup logika bisnis, parser, enkripsi cadangan, integrasi database & migrasi)
npm run typecheck   # TypeScript strict
npm run lint        # ESLint (aturan React Hooks & React Compiler)
```

## Arsitektur

```
src/
  app/                 Layar (Expo Router). (tabs)/ = tab bar native iOS, add.tsx = modal
  domain/types.ts      Tipe domain murni, tanpa ketergantungan database
  features/            Logika bisnis murni + teruji (periode, anggaran, saldo, tagihan, target, impor, laporan, cadangan)
  data/                Repository: SATU-SATUNYA tempat yang menulis SQL
  db/                  Adapter SQLite (expo-sqlite / node:sqlite untuk test), skema & migrasi
  services/            Integrasi perangkat: OCR, PDF, foto struk, notifikasi, Face ID, berbagi file
modules/arus-native/   Modul native Swift (Vision + PDFKit)
.github/workflows/     CI: test + build simulator iOS + smoke test
  hooks/               useObservable (data reaktif), useToday (ganti hari otomatis)
  ui/                  Design token & komponen dasar
```

Keputusan penting:

- **Uang selalu bilangan bulat rupiah**, tidak pernah float, supaya tidak ada error pembulatan.
- **Saldo tidak disimpan**, tetapi dihitung dari saldo awal + transaksi, sehingga tidak bisa melenceng dari riwayatnya.
- **Periode tidak disimpan**, tetapi dihitung dari tanggal hari ini + tanggal gajian. `useToday` memperbarui tanggal saat lewat tengah malam atau saat aplikasi dibuka lagi, sehingga periode dan "sisa hari" ikut berganti otomatis.
- **Database terisolasi di `src/data` + `src/db`.** Penggantian WatermelonDB → expo-sqlite hanya menyentuh dua folder itu; tidak ada layar yang berubah. Test integrasi memakai SQLite sungguhan (`node:sqlite`) dengan SQL yang sama.

## Mengubah skema database

1. Tambahkan langkah SQL **baru di akhir** array `MIGRATIONS` di `src/db/schema.ts`. Jangan ubah langkah yang sudah dirilis.
2. Sesuaikan repository & mapper di `src/data`.
3. Jalankan `npm test` (termasuk `src/db/schema.test.ts`).

Setiap langkah migrasi berjalan dalam satu transaksi bersama `PRAGMA user_version`, jadi gagal di tengah tidak meninggalkan skema setengah jadi.
