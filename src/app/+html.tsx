import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

import appConfig from '../../app.json';

/**
 * Kerangka HTML untuk versi web/PWA (tidak dipakai di iOS native).
 * Meta "apple-mobile-web-app-*" membuat Arus tampil layar penuh seperti aplikasi
 * saat dibuka dari ikon di Layar Utama iPhone.
 */
const base = (appConfig.expo.experiments as { baseUrl?: string }).baseUrl ?? '';

export default function Root({ children }: PropsWithChildren) {
  // SDK 58: skrip bundel & aset disisipkan lewat headNodes/bodyNodes — wajib dirender.
  const { htmlAttributes, bodyAttributes, headNodes, bodyNodes } = useServerDocumentContext();
  return (
    <html {...htmlAttributes} lang="id">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#F4F5F7" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Arus" />
        <meta name="description" content="Pencatat keuangan pribadi. Semua data tersimpan di HP Anda." />
        <link rel="manifest" href={`${base}/manifest.webmanifest`} />
        <link rel="apple-touch-icon" href={`${base}/icons/apple-touch-icon.png`} />
        <link rel="icon" type="image/png" sizes="192x192" href={`${base}/icons/icon-192.png`} />
        <title>Arus</title>
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: 'html,body{background:#F4F5F7;overscroll-behavior:none;-webkit-tap-highlight-color:transparent}' }} />
        <script
          dangerouslySetInnerHTML={{
            __html: `if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('${base}/sw.js',{scope:'${base}/'}).catch(function(e){console.warn('[sw]',e)})})}`,
          }}
        />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
