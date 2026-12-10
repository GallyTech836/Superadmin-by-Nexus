// FirestoreUsagePanel.jsx — Uso de Firestore de hoy contra el límite gratis.
// Datos: GET /api/superadmin/firestore-uso (Cloud Monitoring, mismos números
// que la pestaña Uso de la consola de Firebase, con 3-4 min de atraso).
// La cuota se reinicia a medianoche hora del Pacífico (03:00 o 04:00 en Bolivia).

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ExternalLink } from 'lucide-react';
import { Panel, Button, Badge, Notice } from './common';
import { getFirestoreUsage } from '../data/superadminApi';

const ROWS = [
  { key: 'reads', label: 'Lecturas' },
  { key: 'writes', label: 'Escrituras' },
  { key: 'deletes', label: 'Borrados' },
];
const LEVEL = {
  normal: { tone: 'ok', label: 'Normal', bar: 'bg-brand' },
  alto: { tone: 'warn', label: 'Alto', bar: 'bg-warn' },
  critico: { tone: 'bad', label: 'Cerca del límite', bar: 'bg-bad' },
};
const REFRESH_MS = 5 * 60 * 1000;
const CONSOLE_USAGE_URL = 'https://console.firebase.google.com/project/gally-flow/usage';

const fmt = (n) => Number(n || 0).toLocaleString('es-BO');
const hora = (iso) => (iso ? new Date(iso).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' }) : '—');

export default function FirestoreUsagePanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [sinBlaze, setSinBlaze] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (force = false) => {
    setLoading(true);
    setError('');
    try {
      setData(await getFirestoreUsage(force));
      setSinBlaze(false);
    } catch (err) {
      setSinBlaze(err.code === 'BILLING_REQUIRED');
      setError(err.message || 'No se pudo leer el uso de Firestore.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => load(), REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  const level = LEVEL[data?.level] || LEVEL.normal;

  return (
    <Panel
      title="Uso de Firestore hoy"
      description={data ? `Desde las ${hora(data.since)} · se reinicia a las ${hora(data.resetsAt)} · actualizado ${hora(data.updatedAt)}` : 'Lecturas, escrituras y borrados contra el límite gratis'}
      actions={(
        <div className="flex items-center gap-3">
          {data && <Badge tone={level.tone}>{level.label}</Badge>}
          <Button size="sm" variant="ghost" icon={RefreshCw} onClick={() => load(true)} disabled={loading}>
            {loading ? 'Actualizando…' : 'Actualizar'}
          </Button>
        </div>
      )}
    >
      {error && sinBlaze && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">Con el plan gratis, Google no deja leer el uso desde aquí. Míralo en la consola de Firebase.</p>
          <Button size="sm" variant="secondary" icon={ExternalLink} onClick={() => window.open(CONSOLE_USAGE_URL, '_blank', 'noopener')}>
            Ver uso en Firebase
          </Button>
        </div>
      )}
      {error && !sinBlaze && (
        <Notice tone="warn" title="No se pudo leer el uso">
          <p>{error}</p>
        </Notice>
      )}
      {!error && !data && <div className="h-24 animate-pulse rounded-md bg-raised" />}
      {data && (
        <ul className="space-y-4">
          {ROWS.map(({ key, label }) => {
            const r = data[key];
            if (!r) return null;
            const l = LEVEL[r.level] || LEVEL.normal;
            return (
              <li key={key}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-fg">{label}</span>
                  <span className="nx-num text-muted">
                    {fmt(r.total)} <span className="text-xs text-subtle">de {fmt(r.limit)} · {String(r.pct).replace('.', ',')}%</span>
                  </span>
                </div>
                <div
                  className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-raised-hover"
                  role="img"
                  aria-label={`${label}: ${fmt(r.total)} de ${fmt(r.limit)}`}
                >
                  <div className={`h-full rounded-full ${l.bar}`} style={{ width: `${Math.min(100, r.pct)}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {data?.level === 'critico' && (
        <Notice tone="bad" title="Casi sin cuota" className="mt-4">
          <p>Si se pasa el límite, Nexus deja de funcionar para todos los negocios hasta que se reinicie. Evita pruebas pesadas hoy.</p>
        </Notice>
      )}
    </Panel>
  );
}
