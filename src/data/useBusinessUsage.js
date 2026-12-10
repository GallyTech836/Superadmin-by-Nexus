import { useState, useEffect, useCallback } from 'react';
import { collection, doc, onSnapshot, getCountFromServer } from 'firebase/firestore';
import { db } from '../firebase/config';
import { usagePeriodKey } from '../shared/capabilityModel';

async function countCollection(ref) {
  // Sin respaldo con getDocs: si el conteo falla, leería TODOS los documentos
  // (con cuota agotada o sin índice, eso eran miles de lecturas de golpe).
  const snap = await getCountFromServer(ref);
  return snap.data().count;
}

/**
 * Consumo de un negocio:
 *  - mensual: negocios/{id}/uso/{AAAA-MM} (lo escribe el backend)
 *  - cantidades actuales: profesionales y sucursales (conteo de documentos)
 */
export function useBusinessUsage(negocioId, period = usagePeriodKey()) {
  const [monthly, setMonthly] = useState({});
  const [counts, setCounts] = useState({ profesionales: null, sucursales: null });
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!negocioId) return undefined;
    const unsub = onSnapshot(
      doc(db, 'negocios', negocioId, 'uso', period),
      (snap) => setMonthly(snap.exists() ? snap.data() : {}),
      (err) => setError(err.message),
    );
    return () => unsub();
  }, [negocioId, period]);

  const refreshCounts = useCallback(async () => {
    if (!negocioId) return;
    try {
      const [profesionales, sucursales] = await Promise.all([
        countCollection(collection(db, 'negocios', negocioId, 'profesionales')),
        countCollection(collection(db, 'negocios', negocioId, 'sucursales')),
      ]);
      setCounts({ profesionales, sucursales });
      return { profesionales, sucursales };
    } catch (err) {
      setError(err.message);
      return null;
    }
  }, [negocioId]);

  // Conteo EN VIVO: si el negocio agrega o elimina profesionales/sucursales
  // mientras el detalle está abierto, el "Excede el límite" se actualiza solo.
  useEffect(() => {
    if (!negocioId) return undefined;
    const unsubs = ['profesionales', 'sucursales'].map((key) => onSnapshot(
      collection(db, 'negocios', negocioId, key),
      (snap) => setCounts((c) => ({ ...c, [key]: snap.size })),
      () => refreshCounts(), // sin permiso de escucha: conteo puntual
    ));
    return () => unsubs.forEach((u) => u());
  }, [negocioId, refreshCounts]);

  /** Consumo actual de una capacidad según su definición en el catálogo. */
  function usedFor(cap) {
    if (!cap?.limit) return null;
    if (cap.kind === 'quota') return counts[cap.key] ?? null;
    if (cap.limit.usageKey) return Number(monthly[cap.limit.usageKey]) || 0;
    return null;
  }

  function rejectedFor(cap) {
    if (!cap?.limit?.usageKey) return 0;
    return Number(monthly.rechazados?.[cap.limit.usageKey]) || 0;
  }

  return { period, monthly, counts, usedFor, rejectedFor, refreshCounts, error };
}
