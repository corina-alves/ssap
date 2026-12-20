'use client';

import { useEffect } from 'react';

/**
 * Registra o service worker dos arquivos estáticos (public/sw.js): JS, CSS e
 * fontes do Next ficam guardados no navegador mesmo com o "no-store" que o proxy
 * de produção acrescenta. Só em produção: no `next dev` os arquivos mudam a cada
 * edição e o service worker atrapalharia a recarga.
 */
export function RegistroServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') {
      // no next dev: tira o service worker que ficou de uma execução em produção no mesmo endereço (ele
      // entregava o JavaScript antigo guardado, 20/12/2026) e o que ele guardou
      navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
      if ('caches' in window) caches.keys().then((ns) => ns.filter((n) => n.startsWith('ssap-estaticos-')).forEach((n) => caches.delete(n))).catch(() => {});
      return;
    }
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  }, []);
  return null;
}
