import React, { useState, useEffect, useMemo } from 'react';
import { Lock, ScanLine, ShieldCheck, KeyRound } from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import { TransportScannerCore } from '../backstage/TransportScannerCore';
import {
  transportPermitService,
  DEFAULT_TRANSPORT_SETTINGS,
  resolvePermitCampaign,
  getPermitCampaignId,
} from '../../services/transportPermitService';
import { automationService } from '../../services/automationService';

export function PublicTransportGateView({
  portalSettings = null,
  campaignId = '',
  syncing = false,
  initialUnlocked = false,
  isLoggedInStaff = false,
  onChangeEvent = null,
}) {
  const campaign = resolvePermitCampaign(portalSettings, campaignId);
  const settings = campaign || DEFAULT_TRANSPORT_SETTINGS;
  const activeCampaignId = settings.id || 'semana-cultural';
  const isRetiro = settings.templateType === 'retiro';

  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [unlocked, setUnlocked] = useState(Boolean(initialUnlocked));
  const [permits, setPermits] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadPermits = async () => {
    if (!isLoggedInStaff) return [];
    setLoading(true);
    try {
      const list = await transportPermitService.listAllPermits();
      const scoped = (list || []).filter((p) => getPermitCampaignId(p) === activeCampaignId);
      setPermits(scoped);
      return scoped;
    } catch {
      return [];
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (unlocked && isLoggedInStaff) {
      loadPermits();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked, isLoggedInStaff]);

  const stats = useMemo(() => {
    const approved = permits.filter((p) => p.approvalStatus !== 'rejected');
    return {
      total: approved.length,
      ownCar: approved.filter((p) => p.mode === 'own_car').length,
      peerCar: approved.filter((p) => p.mode === 'peer_car').length,
      bus: approved.filter((p) => p.mode === 'bus').length,
      inside: approved.filter((p) => p.lastMovement?.type === 'ENTRADA').length,
      outside: approved.filter((p) => p.lastMovement?.type === 'SALIDA').length,
    };
  }, [permits]);

  const handleRecordMovement = async (permit, forcedDir = null) => {
    const res = await transportPermitService.recordMovement(
      permit.id,
      permit.movements || [],
      forcedDir,
      settings.scanOrder || 'entry_exit'
    );
    setPermits((prev) => {
      const exists = prev.some((p) => p.id === permit.id);
      return exists
        ? prev.map((p) => (p.id === permit.id ? { ...p, ...res } : p))
        : [{ ...permit, ...res }, ...prev];
    });
    const mailPromise = automationService
      .notifyParentGateMovement(portalSettings, {
        permit,
        campaignSettings: settings,
        movement: res.lastMovement,
      })
      .catch((err) => {
        console.warn('Error enviando aviso de entrada/salida:', err);
        return { sent: false, reason: err?.message || 'Error al conectar con Apps Script' };
      });
    return { ...permit, ...res, _mailPromise: mailPromise };
  };

  if (syncing && !settings.gatePinEnabled) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="h-10 w-10 rounded-full border-4 border-pastoral/20 border-t-pastoral animate-spin mx-auto" />
          <h1 className="text-lg font-black text-slate-900">Conectando escáner de puerta...</h1>
        </div>
      </div>
    );
  }

  if (!initialUnlocked && (!settings.gatePinEnabled || !settings.gatePin)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-black text-slate-900">Escáner de Puerta desactivado</h1>
          <p className="text-sm text-slate-600">
            El Departamento de Pastoral debe habilitar el PIN temporal de puerta desde Centro de
            Inscripciones → Permisos de Traslado → Fechas.
          </p>
        </div>
      </div>
    );
  }

  if (!unlocked) {
    const handleUnlock = (e) => {
      e.preventDefault();
      if (pinInput.trim() === String(settings.gatePin).trim()) {
        setPinError('');
        setUnlocked(true);
      } else {
        setPinError('PIN incorrecto. Verifica con el Departamento de Pastoral.');
      }
    };

    return (
      <div className="min-h-screen bg-gradient-to-br from-[#141D4F] via-[#2B3890] to-[#3B4EC0] flex items-center justify-center p-4">
        <form
          onSubmit={handleUnlock}
          className="max-w-sm w-full rounded-3xl bg-white p-7 shadow-2xl text-center space-y-5"
        >
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-1.5">
            <LogoImage type="esfer" className="h-6 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-6 w-auto" />
          </div>
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1 rounded-full bg-indigo-50 text-indigo-800 px-3 py-1 text-[11px] font-black uppercase">
              <KeyRound className="h-3.5 w-3.5" />
              <span>Control de Entradas y Salidas</span>
            </div>
            <h1 className="text-xl font-black text-slate-900">{settings.eventTitle}</h1>
            <p className="text-xs text-slate-500">
              Ingresa el PIN temporal de puerta para escanear permisos de traslado.
            </p>
          </div>
          <input
            type="password"
            inputMode="numeric"
            autoFocus
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="PIN de puerta"
            className="w-full rounded-2xl border-2 border-slate-200 focus:border-pastoral px-4 py-3 text-center text-xl font-mono font-black tracking-widest focus:outline-none"
          />
          {pinError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700">
              {pinError}
            </div>
          )}
          <button
            type="submit"
            className="w-full rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-black text-sm py-3 shadow-md"
          >
            Activar Escáner de Puerta
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-10">
      <header className="bg-gradient-to-br from-[#141D4F] via-[#2B3890] to-[#3B4EC0] text-white px-4 py-5">
        <div className="max-w-2xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-pastoral-gold">
              <ScanLine className="h-3.5 w-3.5" />
              <span>Escáner Puerta · Permisos de Traslado</span>
            </div>
            <h1 className="text-xl font-black">{settings.eventTitle}</h1>
          </div>
          <div className="flex items-center gap-2">
            {onChangeEvent && (
              <button
                type="button"
                onClick={onChangeEvent}
                className="inline-flex items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-extrabold text-white"
              >
                <span>← Cambiar evento</span>
              </button>
            )}
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-300/30 px-3 py-1 text-xs font-extrabold text-emerald-100">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{loading ? 'Sincronizando...' : `${stats.total} permisos`}</span>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 -mt-3 space-y-4">
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          <div className="rounded-2xl bg-white border border-slate-200 p-2.5 text-center shadow-xs">
            <div className="text-[9px] font-extrabold uppercase text-slate-400">Total</div>
            <div className="text-lg font-black text-slate-900">{stats.total}</div>
          </div>
          {!isRetiro && (
            <>
              <div className="rounded-2xl bg-blue-50 border border-blue-200 p-2.5 text-center shadow-xs">
                <div className="text-[9px] font-extrabold uppercase text-blue-700">Propio</div>
                <div className="text-lg font-black text-blue-950">{stats.ownCar}</div>
              </div>
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-2.5 text-center shadow-xs">
                <div className="text-[9px] font-extrabold uppercase text-amber-700">Compañero</div>
                <div className="text-lg font-black text-amber-950">{stats.peerCar}</div>
              </div>
            </>
          )}
          <div className="rounded-2xl bg-teal-50 border border-teal-200 p-2.5 text-center shadow-xs">
            <div className="text-[9px] font-extrabold uppercase text-teal-700">
              {isRetiro ? 'Transp. ESFER' : 'Camión'}
            </div>
            <div className="text-lg font-black text-teal-950">{stats.bus}</div>
          </div>
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-2.5 text-center shadow-xs">
            <div className="text-[9px] font-extrabold uppercase text-emerald-700">Adentro</div>
            <div className="text-lg font-black text-emerald-950">{stats.inside}</div>
          </div>
          <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-2.5 text-center shadow-xs">
            <div className="text-[9px] font-extrabold uppercase text-indigo-700">Salieron</div>
            <div className="text-lg font-black text-indigo-950">{stats.outside}</div>
          </div>
        </div>

        <div className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-6 shadow-card">
          <TransportScannerCore
            permits={permits}
            scanOrder={settings.scanOrder || 'entry_exit'}
            askTransportOption={settings.askTransportOption === true}
            publicGateMode={!isLoggedInStaff}
            active={unlocked}
            onLookupById={(id) => transportPermitService.getPermitById(id)}
            onRefreshPermits={isLoggedInStaff ? loadPermits : null}
            onRecordMovement={handleRecordMovement}
          />
        </div>
      </main>
    </div>
  );
}
