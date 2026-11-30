# Arus — Pencatat Keuangan Pribadi (iOS)

Aplikasi pencatat keuangan pribadi untuk iPhone. **Semua data tersimpan lokal di HP**, tanpa server.

- **Stack:** Expo SDK 58 · React Native 0.88 · TypeScript (strict) · Expo Router · WatermelonDB (SQLite)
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

- **Belum diuji di iPhone sungguhan.** Semua logika teruji (88 test), bundle & prebuild iOS berhasil, tetapi build native belum dijalankan.
- **Kompatibilitas native:** plugin Expo WatermelonDB resminya diuji sampai SDK 50, dan `@react-native-ml-kit/text-recognition` memakai NativeModules gaya lama. Keduanya perlu dibuktikan saat build pertama.
- **Mutasi Mandiri:** parser dibuat toleran untuk format umum bank Indonesia, tetapi **belum diverifikasi dengan file mutasi Mandiri asli**. PDF belum dibaca langsung; salin teksnya dari PDF lalu tempel.
- **Cadangan JSON tidak terenkripsi.** Simpan di tempat pribadi. Foto struk tidak ikut dalam file cadangan (tercadang lewat cadangan iCloud iPhone).
- iOS tidak mengizinkan aplikasi membaca notifikasi/SMS aplikasi lain, jadi pencatatan otomatis penuh dari DANA/OVO/Mandiri tidak mungkin.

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
npm test            # 88 test: logika bisnis, parser struk & mutasi, cadangan, + integrasi database & migrasi
npm run typecheck   # TypeScript strict
npm run lint        # ESLint (aturan React Hooks & React Compiler)
```

## Arsitektur

```
src/
  app/                 Layar (Expo Router). (tabs)/ = tab bar native iOS, add.tsx = modal
  domain/types.ts      Tipe domain murni, tanpa ketergantungan database
  features/            Logika bisnis murni + teruji (periode, anggaran, saldo, tagihan, target, impor, laporan, cadangan)
  data/                Repository: SATU-SATUNYA tempat yang memakai WatermelonDB
  db/                  Skema (v2), migrasi, model WatermelonDB
  services/            Integrasi perangkat: OCR, foto struk, notifikasi, Face ID, berbagi file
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
3. Jalankan `npm test`: `src/db/migrations.test.ts` gagal bila skema dan migrasi tidak sinkron.

Tanpa migrasi, data pengguna yang sudah ada bisa hilang saat aplikasi diperbarui.
