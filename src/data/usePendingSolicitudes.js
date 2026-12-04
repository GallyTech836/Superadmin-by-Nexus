import { useCallback, useEffect, useState } from 'react';
import { listSolicitudes } from './superadminApi';

/**
 * Cantidad de solicitudes de registro pendientes, para el circulito del menú.
 * Se actualiza al entrar, cada minuto y al volver a la pestaña/app.
 */
export function usePendingSolicitudes(enabled) {
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const list = await listSolicitudes('pendiente');
      setCount(list.length);
    } catch {
      /* sin red o sesión vencida: se mantiene el último número */
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) { setCount(0); return undefined; }
    refresh();
    const timer = setInterval(refresh, 60 * 1000);
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, refresh]);

  // Número sobre el ícono de la app instalada (Windows/Mac/ChromeOS/iOS;
  // en Android Chrome no lo muestra y la llamada no hace nada).
  useEffect(() => {
    try {
      if (count > 0) navigator.setAppBadge?.(count)?.catch?.(() => {});
      else navigator.clearAppBadge?.()?.catch?.(() => {});
    } catch { /* navegador sin soporte */ }
  }, [count]);

  return { count, refresh };
}
