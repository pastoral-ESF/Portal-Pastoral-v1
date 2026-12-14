import React, { useState, useEffect } from 'react';
import { Lock, ShieldCheck, KeyRound, RefreshCw, AlertCircle, LogOut } from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import { AccessPassScannerModal } from '../backstage/AccessPassScannerModal';
import { registrationService } from '../../services/registrationService';

export function PublicGateScannerView({
  event,
  config,
  syncing = false,
  initialUnlocked = false,
  isLoggedInStaff = false,
  onChangeEvent = null,
}) {
  const [pinInput, setPinInput] = useState('');
  const [unlocked, setUnlocked] = useState(Boolean(initialUnlocked));
  const [pinError, setPinError] = useState('');
  const [registrations, setRegistrations] = useState([]);
  const [loadingRegs, setLoadingRegs] = useState(false);

  const gateEnabled = Boolean(
    initialUnlocked ||
      (event && config?.accessPass?.enabled && config?.accessPass?.gatePinEnabled && config?.accessPass?.gatePin)
  );

  const loadRegs = async () => {
    if (!isLoggedInStaff || !event?.id) return;
    setLoadingRegs(true);
    try {
      const list = await registrationService.listEventRegistrations(event.id);
      setRegistrations(list || []);
    } catch {
      setRegistrations([]);
    } finally {
      setLoadingRegs(false);
    }
  };

  useEffect(() => {
    if (unlocked && isLoggedInStaff && event?.id) {
      loadRegs();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked, isLoggedInStaff, event?.id]);

  if (syncing && !gateEnabled) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-2">
            <LogoImage type="esfer" className="h-7 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-7 w-auto" />
          </div>
          <div className="h-10 w-10 rounded-full border-4 border-pastoral/20 border-t-pastoral animate-spin mx-auto" />
          <h1 className="text-lg font-black text-slate-900">Cargando Control de Acceso...</h1>
        </div>
      </div>
    );
  }

  if (!gateEnabled) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-2">
            <LogoImage type="esfer" className="h-7 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-7 w-auto" />
          </div>
          <div className="h-12 w-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-black text-slate-900">Control de Acceso Cerrado</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Este enlace temporal de escáner de puerta no está activo en este momento.
          </p>
        </div>
      </div>
    );
  }

  if (!unlocked) {
    const handleUnlock = (e) => {
      e.preventDefault();
      setPinError('');
      if (pinInput.trim() === String(config.accessPass.gatePin).trim()) {
        setUnlocked(true);
      } else {
        setPinError('PIN incorrecto. Verifica los dígitos con el Departamento de Pastoral.');
      }
    };

    return (
      <div className="min-h-screen bg-gradient-to-br from-[#141D4F] via-[#2B3890] to-slate-900 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white p-7 sm:p-8 shadow-2xl space-y-5 text-center">
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-1.5">
            <LogoImage type="esfer" className="h-6 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-6 w-auto" />
          </div>

          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-pastoral/10 text-pastoral px-3 py-1 text-[11px] font-black uppercase">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Staff de Puerta · Control de Acceso</span>
            </span>
            <h1 className="text-xl font-black text-slate-900 pt-1">{event.title}</h1>
            <p className="text-xs text-slate-500">
              Ingresa el PIN temporal proporcionado por Pastoral para activar el escáner de pases.
            </p>
          </div>

          <form onSubmit={handleUnlock} className="space-y-3.5 text-left">
            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1 text-center">
                PIN de acceso
              </label>
              <div className="relative">
                <KeyRound className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  required
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value.replace(/\D/g, ''));
                    setPinError('');
                  }}
                  placeholder="••••"
                  className="w-full rounded-2xl border border-slate-300 bg-slate-50 focus:bg-white pl-10 pr-4 py-3 text-center text-xl font-mono font-black tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-pastoral/30 focus:border-pastoral"
                />
              </div>
            </div>

            {pinError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-start gap-2 text-xs font-bold text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{pinError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-black text-sm py-3.5 shadow-md transition-colors"
            >
              Desbloquear Escáner de Puerta
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 pb-10">
      <header className="bg-gradient-to-r from-[#141D4F] via-[#2B3890] to-[#3B4EC0] text-white px-4 py-4 shadow-md">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-white rounded-xl p-1.5 shrink-0">
              <LogoImage type="esfer" className="h-7 w-auto" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-pastoral-gold">
                Control de Acceso en Puerta · ESFER Salesianos
              </div>
              <h1 className="text-sm sm:text-base font-black truncate">{event.title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onChangeEvent && (
              <button
                type="button"
                onClick={onChangeEvent}
                className="inline-flex items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-extrabold"
              >
                <span>← Cambiar evento</span>
              </button>
            )}
            <button
              type="button"
              onClick={loadRegs}
              disabled={loadingRegs}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-extrabold"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingRegs ? 'animate-spin' : ''}`} />
              <span>Actualizar lista</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setUnlocked(false);
                setPinInput('');
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-white/15 hover:bg-rose-500/80 px-3 py-1.5 text-xs font-extrabold"
              title="Bloquear pantalla"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Bloquear</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-5">
        <div className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-6 shadow-card">
          <AccessPassScannerModal
            embedded
            open
            event={event}
            config={config}
            registrations={registrations}
            disableListFetch={!isLoggedInStaff}
            onLookupById={(id) => registrationService.getRegistrationById(id)}
            onRegistrationUpdated={(updated) => {
              setRegistrations((prev) => {
                const exists = prev.some((r) => r.id === updated.id);
                return exists
                  ? prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r))
                  : [updated, ...prev];
              });
            }}
          />
        </div>
      </main>
    </div>
  );
}
