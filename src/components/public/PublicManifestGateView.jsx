import React, { useState, useEffect } from 'react';
import { Lock, ScanLine, ShieldCheck, ShieldAlert, RefreshCw } from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import { TransportScannerCore } from '../backstage/TransportScannerCore';
import { AccessPassScannerModal } from '../backstage/AccessPassScannerModal';
import { gateManifestService } from '../../services/gateManifestService';
import {
  transportPermitService,
  resolvePermitCampaign,
  DEFAULT_TRANSPORT_SETTINGS,
} from '../../services/transportPermitService';
import { registrationService } from '../../services/registrationService';
import { automationService } from '../../services/automationService';

export function PublicManifestGateView({ token = '', portalSettings = null }) {
  const [manifest, setManifest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [entries, setEntries] = useState([]);

  const loadManifest = async () => {
    if (!token) {
      setError('Enlace de puerta incompleto.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await gateManifestService.fetchManifestByToken(token);
      if (!data) {
        setError(
          'Este enlace de puerta ya venció, fue regenerado por Pastoral o no es válido.'
        );
        setManifest(null);
        setEntries([]);
      } else {
        setManifest(data);
        setEntries(Array.isArray(data.entries) ? data.entries : []);
      }
    } catch {
      setError('No se pudo cargar la lista de puerta. Verifica tu conexión e intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadManifest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-1.5">
            <LogoImage type="esfer" className="h-6 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-6 w-auto" />
          </div>
          <div className="h-10 w-10 rounded-full border-4 border-pastoral/20 border-t-pastoral animate-spin mx-auto" />
          <h1 className="text-lg font-black text-slate-900">Cargando control de puerta...</h1>
        </div>
      </div>
    );
  }

  if (error || !manifest) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-black text-slate-900">Acceso de puerta no disponible</h1>
          <p className="text-sm text-slate-600 leading-relaxed">{error}</p>
        </div>
      </div>
    );
  }

  const isPermit = manifest.kind !== 'access_pass';
  const campaignSettings = isPermit
    ? resolvePermitCampaign(portalSettings, manifest.scopeId) || {
        ...DEFAULT_TRANSPORT_SETTINGS,
        id: manifest.scopeId || 'semana-cultural',
        eventTitle: manifest.eventTitle || 'Actividad Pastoral',
        scanOrder: manifest.scanOrder || 'entry_exit',
        askTransportOption: Boolean(manifest.askTransportOption),
      }
    : null;

  const handleRecordMovement = async (permit, forcedDir = null) => {
    const livePermit =
      permit.movements !== undefined
        ? permit
        : (await transportPermitService.getPermitById(permit.id)) || permit;

    const res = await transportPermitService.recordMovement(
      livePermit.id,
      livePermit.movements || [],
      forcedDir,
      manifest.scanOrder || campaignSettings?.scanOrder || 'entry_exit'
    );

    const updatedRecord = { ...livePermit, ...res };
    setEntries((prev) =>
      prev.map((item) => (item.id === updatedRecord.id ? { ...item, ...res } : item))
    );

    const mailPromise = automationService
      .notifyParentGateMovement(portalSettings, {
        permit: livePermit,
        campaignSettings,
        movement: res.lastMovement,
      })
      .catch((err) => {
        console.warn('Error enviando aviso de entrada/salida:', err);
        return { sent: false, reason: err?.message || 'Error al conectar con Apps Script' };
      });

    return { ...updatedRecord, _mailPromise: mailPromise };
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-10">
      <header className="bg-gradient-to-br from-[#141D4F] via-[#2B3890] to-[#3B4EC0] text-white px-4 py-5">
        <div className="max-w-2xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-pastoral-gold">
              <ScanLine className="h-3.5 w-3.5" />
              <span>
                {isPermit ? 'Puerta · Permisos de Traslado' : 'Puerta · Pases de Acceso'}
              </span>
            </div>
            <h1 className="text-xl font-black truncate">{manifest.eventTitle || 'Control de Puerta'}</h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadManifest}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-extrabold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Actualizar</span>
            </button>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-300/30 px-3 py-1 text-xs font-extrabold text-emerald-100">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{entries.length} en lista</span>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* Aviso obligatorio de confidencialidad para voluntarios */}
        <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3.5 flex items-start gap-2.5 text-xs text-amber-950">
          <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            <strong>Información confidencial de uso exclusivo en puerta:</strong> no compartas este
            enlace ni tomes capturas de pantalla. Al terminar la actividad, Pastoral regenerará el
            enlace.
          </span>
        </div>

        <div className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-6 shadow-card">
          {isPermit ? (
            <TransportScannerCore
              permits={entries}
              scanOrder={manifest.scanOrder || campaignSettings?.scanOrder || 'entry_exit'}
              askTransportOption={Boolean(
                manifest.askTransportOption ?? campaignSettings?.askTransportOption
              )}
              active
              onLookupById={(id) => transportPermitService.getPermitById(id)}
              onRecordMovement={handleRecordMovement}
            />
          ) : (
            <AccessPassScannerModal
              embedded
              open
              event={{ id: manifest.scopeId, title: manifest.eventTitle }}
              config={{
                accessPass: {
                  sessions: Array.isArray(manifest.sessions) ? manifest.sessions : [],
                },
              }}
              registrations={entries}
              disableListFetch
              onLookupById={(id) => registrationService.getRegistrationById(id)}
              onRegistrationUpdated={(updated) => {
                setEntries((prev) =>
                  prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
                );
              }}
            />
          )}
        </div>
      </main>
    </div>
  );
}
