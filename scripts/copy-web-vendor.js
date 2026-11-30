#!/usr/bin/env node
/**
 * Menyalin file mesin WebAssembly (SQLite, OCR, PDF) dari node_modules ke public/vendor,
 * agar PWA menyajikannya dari situs sendiri — tanpa CDN pihak ketiga, dan bisa offline.
 * Dijalankan otomatis sebelum `expo export` / `expo start --web`.
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'public', 'vendor');
const nm = (...p) => path.join(root, 'node_modules', ...p);

const files = [
  [nm('sql.js/dist/sql-wasm-browser.js'), 'sql-wasm-browser.js'],
  [nm('sql.js/dist/sql-wasm-browser.wasm'), 'sql-wasm-browser.wasm'],
  [nm('tesseract.js/dist/tesseract.min.js'), 'tesseract/tesseract.min.js'],
  [nm('tesseract.js/dist/worker.min.js'), 'tesseract/worker.min.js'],
  // OEM LSTM_ONLY: Tesseract memilih salah satu varian sesuai dukungan SIMD browser.
  [nm('tesseract.js-core/tesseract-core-lstm.wasm.js'), 'tesseract/core/tesseract-core-lstm.wasm.js'],
  [nm('tesseract.js-core/tesseract-core-simd-lstm.wasm.js'), 'tesseract/core/tesseract-core-simd-lstm.wasm.js'],
  [nm('tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js'), 'tesseract/core/tesseract-core-relaxedsimd-lstm.wasm.js'],
  [nm('@tesseract.js-data/ind/4.0.0/ind.traineddata.gz'), 'tesseract/lang/ind.traineddata.gz'],
  [nm('pdfjs-dist/build/pdf.min.mjs'), 'pdfjs/pdf.min.mjs'],
  [nm('pdfjs-dist/build/pdf.worker.min.mjs'), 'pdfjs/pdf.worker.min.mjs'],
];

fs.rmSync(out, { recursive: true, force: true });
let total = 0;
for (const [from, to] of files) {
  if (!fs.existsSync(from)) {
    console.error(`[vendor] tidak ditemukan: ${path.relative(root, from)} — jalankan npm install`);
    process.exit(1);
  }
  const dest = path.join(out, to);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(from, dest);
  total += fs.statSync(dest).size;
}
console.log(`[vendor] ${files.length} file disalin ke public/vendor (${(total / 1e6).toFixed(1)} MB)`);
