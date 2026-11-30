#!/usr/bin/env node
/**
 * Langkah akhir build PWA:
 * - 404.html = index.html, agar tautan langsung ke halaman mana pun tetap membuka aplikasi
 *   (GitHub Pages menampilkan 404.html untuk path yang tidak ada).
 * - Isi BUILD_ID service worker dengan id build agar setiap rilis memakai cache baru.
 * - .nojekyll agar GitHub Pages menyajikan folder berawalan "_" (mis. _expo) apa adanya.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const dist = path.resolve(__dirname, '..', 'dist');
const must = (p) => {
  if (!fs.existsSync(p)) {
    console.error(`[finalize-web] tidak ditemukan: ${p}`);
    process.exit(1);
  }
  return p;
};

fs.copyFileSync(must(path.join(dist, 'index.html')), path.join(dist, '404.html'));
fs.writeFileSync(path.join(dist, '.nojekyll'), '');

const buildId = process.env.GITHUB_SHA?.slice(0, 12) || crypto.randomBytes(6).toString('hex');
const sw = must(path.join(dist, 'sw.js'));
fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace('__BUILD_ID__', buildId));
console.log(`[finalize-web] selesai (build ${buildId})`);
