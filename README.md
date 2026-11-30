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

## Menjalankan

Aplikasi memakai modul native sendiri (OCR & PDF), jadi **tidak bisa dibuka di Expo Go**. Dibutuhkan *development build*.

### Tanpa Mac (EAS Build di cloud)

Butuh akun Apple Developer (USD 99/tahun) dan akun Expo gratis.

```bash
npm install
npx eas-cli@latest login
npx eas-cli@latest build:configure
npx eas-cli@latest device:create          # daftarkan iPhone Anda
npx eas-cli@latest build --profile development --platform ios
```

Pasang hasil build di iPhone lewat tautan dari EAS, lalu jalankan server pengembangan:

```bash
npm start
```

### Dengan Mac + Xcode

```bash
npm install
npm run ios
```

Sebelum build pertama, ganti `ios.bundleIdentifier` di `app.json` (saat ini `com.example.arus`) dengan ID milik Anda, mis. `com.namaanda.arus`.

## Perintah

```bash
npm test            # 113 test: logika bisnis, parser, enkripsi cadangan, + integrasi database & migrasi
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
