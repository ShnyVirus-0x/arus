/**
 * Menyusun ulang teks PDF mutasi menjadi SATU BARIS PER TRANSAKSI memakai posisi teks.
 *
 * Masalah: di e-Statement Mandiri satu transaksi menempati 2–4 baris visual dan nominalnya
 * berada di tengah tinggi baris. Mengurutkan teks per posisi Y saja membuat baris keterangan
 * pertama bisa muncul SEBELUM tanggal, sehingga tercampur ke transaksi sebelumnya.
 *
 * Solusi: setiap transaksi punya tepat satu nominal bertanda (+/−). Nominal itu dijadikan
 * "jangkar"; setiap potongan teks di area tabel dimasukkan ke jangkar terdekat secara vertikal,
 * lalu disusun per kolom (kiri → kanan, atas → bawah). Teks di luar tabel (kop, kaki halaman)
 * tetap dikelompokkan per baris seperti biasa.
 */

export interface PdfItem {
  str: string;
  /** Posisi kiri (satuan PDF). */
  x: number;
  /** Garis dasar; koordinat PDF: makin besar makin ATAS. */
  y: number;
}

/** "-1.000,00", "+2.000.000,00" (juga gaya Inggris "-1,000.00"). */
const SIGNED_AMOUNT = /^[+-]\s?(\d{1,3}(\.\d{3})*,\d{2}|\d{1,3}(,\d{3})*\.\d{2})$/;
const COLUMN_GAP = 24;
const Y_TOLERANCE = 3;

function groupByY(items: PdfItem[]): { y: number; text: string }[] {
  const rows = new Map<number, PdfItem[]>();
  for (const it of items) {
    const y = Math.round(it.y / Y_TOLERANCE) * Y_TOLERANCE;
    rows.set(y, [...(rows.get(y) ?? []), it]);
  }
  return [...rows.entries()].map(([y, parts]) => ({
    y,
    text: parts
      .sort((a, b) => a.x - b.x)
      .map((p) => p.str.trim())
      .join('  '),
  }));
}

/** Gabungkan potongan satu transaksi per kolom: kolom urut kiri→kanan, isi kolom atas→bawah. */
function joinByColumns(items: PdfItem[]): string {
  const sorted = [...items].sort((a, b) => a.x - b.x);
  const columns: PdfItem[][] = [];
  for (const it of sorted) {
    const col = columns.find((c) => Math.abs(c[0].x - it.x) <= COLUMN_GAP);
    if (col) col.push(it);
    else columns.push([it]);
  }
  return columns
    .sort((a, b) => Math.min(...a.map((i) => i.x)) - Math.min(...b.map((i) => i.x)))
    .map((col) =>
      col
        .sort((a, b) => Math.round((b.y - a.y) / Y_TOLERANCE) || a.x - b.x)
        .map((i) => i.str.trim())
        .join(' '),
    )
    .join('  ');
}

export function itemsToLines(rawItems: PdfItem[]): string[] {
  const items = rawItems.filter((i) => i.str.trim());
  const anchors = items.filter((i) => SIGNED_AMOUNT.test(i.str.trim()));
  if (anchors.length === 0) {
    return groupByY(items)
      .sort((a, b) => b.y - a.y)
      .map((r) => r.text);
  }

  // Lebar "pita" jangkar = setengah jarak antar-transaksi (median), dibatasi wajar.
  const ys = anchors.map((a) => a.y).sort((a, b) => b - a);
  const gaps = ys.slice(1).map((y, i) => ys[i] - y).filter((g) => g > Y_TOLERANCE).sort((a, b) => a - b);
  const median = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 60;
  const band = Math.min(45, Math.max(14, median / 2));

  const groups = new Map<PdfItem, PdfItem[]>(anchors.map((a) => [a, [a]]));
  const free: PdfItem[] = [];
  for (const it of items) {
    if (groups.has(it)) continue;
    let best: PdfItem | null = null;
    for (const a of anchors) if (!best || Math.abs(a.y - it.y) < Math.abs(best.y - it.y)) best = a;
    if (best && Math.abs(best.y - it.y) <= band) groups.get(best)!.push(it);
    else free.push(it);
  }

  return [
    ...groupByY(free),
    ...[...groups.entries()].map(([anchor, parts]) => ({ y: anchor.y, text: joinByColumns(parts) })),
  ]
    .sort((a, b) => b.y - a.y)
    .map((r) => r.text);
}
