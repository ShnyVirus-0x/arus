# Arus — Pencatat Keuangan Pribadi (iOS)

Aplikasi pencatat keuangan pribadi untuk iPhone. **Semua data tersimpan lokal di HP**, tanpa server.

- **Stack:** Expo SDK 58 · React Native 0.88 · TypeScript (strict) · Expo Router · WatermelonDB (SQLite)
- **Periode anggaran mengikuti tanggal gajian** (bawaan tanggal 25) dan berganti otomatis.

## Fitur fase 1 (sudah jadi)

| Layar | Isi |
|---|---|
| Beranda | Total saldo (bisa disembunyikan), pemasukan/pengeluaran periode berjalan, saldo per akun (e-wallet digabung), anggaran periode gajian + batas aman per hari, transaksi terbaru |
| Tambah transaksi | Pengeluaran / pemasukan / transfer, keypad nominal, kategori, akun, hari ini/kemarin/2 hari lalu, catatan |
| Riwayat | Geser antar periode gajian, cari (catatan, kategori, akun, nominal), filter cepat, dikelompokkan per hari, tekan lama untuk hapus |
| Laporan | Arus kas bersih, % menabung, pengeluaran per kategori |
| Lainnya | Tanggal gajian, aturan akhir pekan, nama panggilan |

Ketuk baris akun di Beranda untuk **mencocokkan saldo** dengan saldo asli (mis. dari Livin'). Ketuk kartu anggaran untuk mengatur batas per periode.

**Fase berikutnya:** Kelola akun & kategori, impor mutasi Mandiri (PDF), pindai struk (OCR), tagihan & target tabungan, Face ID, cadangan iCloud, grafik.

## Menjalankan

WatermelonDB memakai modul native, jadi aplikasi **tidak bisa dibuka di Expo Go**. Dibutuhkan *development build*.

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
npm test            # 46 test: periode gajian, saldo, anggaran, keypad, riwayat, + integrasi database
npm run typecheck   # TypeScript strict
npm run lint        # ESLint (aturan React Hooks & React Compiler)
```

## Arsitektur

```
src/
  app/                 Layar (Expo Router). (tabs)/ = tab bar native iOS, add.tsx = modal
  domain/types.ts      Tipe domain murni, tanpa ketergantungan database
  features/            Logika bisnis murni + teruji (period, budgetMath, balance, grouping, amountInput)
  data/                Repository: SATU-SATUNYA tempat yang memakai WatermelonDB
  db/                  Skema, migrasi, model WatermelonDB
  hooks/               useObservable (data reaktif), useToday (ganti hari otomatis)
  ui/                  Design token & komponen dasar
```

Keputusan penting:

- **Uang selalu bilangan bulat rupiah**, tidak pernah float, supaya tidak ada error pembulatan.
- **Saldo tidak disimpan**, tetapi dihitung dari saldo awal + transaksi, sehingga tidak bisa melenceng dari riwayatnya.
- **Periode tidak disimpan**, tetapi dihitung dari tanggal hari ini + tanggal gajian. `useToday` memperbarui tanggal saat lewat tengah malam atau saat aplikasi dibuka lagi, sehingga periode dan "sisa hari" ikut berganti otomatis.
- **Database terisolasi di `src/data` + `src/db`.** Plugin Expo untuk WatermelonDB resminya diuji sampai SDK 50. Jika build gagal di SDK ini, cukup ganti dua folder itu (mis. ke `expo-sqlite` + Drizzle) tanpa menyentuh layar dan logika.

## Mengubah skema database

1. Ubah `src/db/schema.ts` **dan naikkan `version`**.
2. Tambahkan langkah migrasi di `src/db/migrations.ts`.
3. Tambahkan test di `src/data/repositories.test.ts`.

Tanpa migrasi, data pengguna yang sudah ada bisa hilang saat aplikasi diperbarui.
