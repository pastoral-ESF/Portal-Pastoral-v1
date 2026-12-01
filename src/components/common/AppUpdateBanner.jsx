import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';

/* global __APP_BUILD_VERSION__ */
const CURRENT_VERSION =
  typeof __APP_BUILD_VERSION__ !== 'undefined' ? __APP_BUILD_VERSION__ : '';

export function AppUpdateBanner() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);

  const checkForUpdate = useCallback(async () => {
    if (!import.meta.env.PROD || !CURRENT_VERSION) return;
    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.version && data.version !== CURRENT_VERSION) {
        setUpdateAvailable(true);
      }
    } catch {
      // Sin conexión o error temporal; se reintentará después
    }
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD || !CURRENT_VERSION) return undefined;

    // Primera revisión 4s después de abrir
    const initialTimer = setTimeout(checkForUpdate, 4000);
    // Revisión periódica cada 5 minutos
    const interval = setInterval(checkForUpdate, 5 * 60 * 1000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdate();
      }
    };
    const handleFocus = () => checkForUpdate();

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [checkForUpdate]);

  const handleApplyUpdate = async () => {
    setUpdating(true);
    try {
      // Limpia cachés viejas del Service Worker (no borra sesión ni datos locales)
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => {})));
      }
    } catch {
      // Continuar con recarga directa
    }
    window.location.reload();
  };

  if (!updateAvailable || dismissed) return null;

  return (
    <div className="no-print sticky top-0 z-[90] bg-gradient-to-r from-[#FBB03B] via-amber-400 to-[#FBB03B] text-[#1A235A] border-b border-amber-500/40 shadow-md">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold min-w-0">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span className="truncate">
            Hay una nueva actualización disponible del Portal Pastoral
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={updating}
            onClick={handleApplyUpdate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1A235A] hover:bg-[#2B3890] disabled:opacity-70 text-white px-3.5 py-1.5 text-xs font-black shadow-sm transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${updating ? 'animate-spin' : ''}`} />
            <span>{updating ? 'Actualizando...' : 'Actualizar ahora'}</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="p-1 rounded-lg hover:bg-black/10 text-[#1A235A]"
            aria-label="Cerrar aviso por ahora"
            title="Más tarde"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
