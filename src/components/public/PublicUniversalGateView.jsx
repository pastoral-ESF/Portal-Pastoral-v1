import React, { useState, useMemo } from 'react';
import {
  ScanLine,
  KeyRound,
  ShieldCheck,
  Calendar,
  FileCheck2,
  QrCode,
  ArrowRight,
  Lock,
  UserCheck,
} from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import { PublicGateScannerView } from './PublicGateScannerView';
import { PublicTransportGateView } from './PublicTransportGateView';
import { getAllPermitCampaigns } from '../../services/transportPermitService';

export function PublicUniversalGateView({
  portalSettings = null,
  allEvents = [],
  eventRegistrationConfigs = {},
  currentUser = null,
  syncing = false,
}) {
  const [selectedTarget, setSelectedTarget] = useState(null); // { kind: 'permit' | 'access_pass', id, title, subtitle, pin, event?, config?, campaign? }
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [unlocked, setUnlocked] = useState(false);

  const masterPin = String(portalSettings?.masterGatePin || '').trim();
  const isLoggedInStaff = Boolean(
    currentUser && currentUser.role && currentUser.role !== 'sin_acceso'
  );

  // Construir lista unificada de eventos escaneables (Permisos/Responsivas + Pases de Acceso)
  const scannableItems = useMemo(() => {
    const items = [];

    // 1. Campañas de Permisos y Responsivas
    const campaigns = getAllPermitCampaigns(portalSettings);
    campaigns.forEach((c) => {
      if (!c || !c.id) return;
      if (c.enabled === false && !c.gatePinEnabled) return;
      items.push({
        kind: 'permit',
        id: `permit:${c.id}`,
        campaignId: c.id,
        title: c.eventTitle || 'Permiso Pastoral',
        subtitle: [c.eventDatesText, c.locationText].filter(Boolean).join(' · ') || 'Permisos y Responsivas',
        badge: c.templateType === 'retiro' ? 'Permiso / Experiencia' : 'Permiso de Traslado',
        badgeCls:
          c.templateType === 'retiro'
            ? 'bg-violet-100 text-violet-900 border-violet-200'
            : 'bg-blue-100 text-blue-900 border-blue-200',
        pin: c.gatePinEnabled && c.gatePin ? String(c.gatePin).trim() : '',
        campaign: c,
      });
    });

    // 2. Eventos con Pase de Acceso Digital (Visitantes / Semana Cultural)
    const seenEventIds = new Set();
    (allEvents || []).forEach((ev) => {
      if (!ev?.id || seenEventIds.has(ev.id)) return;
      const cfg =
        eventRegistrationConfigs[ev.id] ||
        (ev.linkedQuickEventId ? eventRegistrationConfigs[ev.linkedQuickEventId] : null);
      if (!cfg?.accessPass?.enabled) return;
      seenEventIds.add(ev.id);
      items.push({
        kind: 'access_pass',
        id: `pass:${ev.id}`,
        eventId: ev.id,
        title: ev.title || 'Evento ESFER',
        subtitle: [ev.date, ev.plantel ? `Plantel ${ev.plantel}` : ''].filter(Boolean).join(' · ') || 'Pases de Acceso',
        badge: 'Pase de Acceso (Visitantes)',
        badgeCls: 'bg-emerald-100 text-emerald-900 border-emerald-200',
        pin:
          cfg.accessPass?.gatePinEnabled && cfg.accessPass?.gatePin
            ? String(cfg.accessPass.gatePin).trim()
            : '',
        event: ev,
        config: cfg,
      });
    });

    return items;
  }, [portalSettings, allEvents, eventRegistrationConfigs]);

  // Si ya desbloqueó un evento, renderizar directamente su escáner
  if (unlocked && selectedTarget) {
    if (selectedTarget.kind === 'permit') {
      return (
        <PublicTransportGateView
          portalSettings={portalSettings}
          campaignId={selectedTarget.campaignId}
          syncing={syncing}
          initialUnlocked
          isLoggedInStaff={isLoggedInStaff}
          onChangeEvent={() => {
            setUnlocked(false);
            setSelectedTarget(null);
            setPinInput('');
            setPinError('');
          }}
        />
      );
    }
    return (
      <PublicGateScannerView
        event={selectedTarget.event}
        config={selectedTarget.config}
        syncing={syncing}
        initialUnlocked
        isLoggedInStaff={isLoggedInStaff}
        onChangeEvent={() => {
          setUnlocked(false);
          setSelectedTarget(null);
          setPinInput('');
          setPinError('');
        }}
      />
    );
  }

  // Pantalla de PIN una vez elegido el evento
  if (selectedTarget && !unlocked) {
    const allowedPins = [selectedTarget.pin, masterPin].filter(Boolean);
    const hasAnyPin = allowedPins.length > 0;

    const handleUnlock = (e) => {
      e.preventDefault();
      const entered = pinInput.trim();
      if (!entered) {
        setPinError('Ingresa el PIN de puerta.');
        return;
      }
      if (allowedPins.includes(entered)) {
        setPinError('');
        setUnlocked(true);
      } else {
        setPinError('PIN incorrecto. Verifica con el Departamento de Pastoral.');
      }
    };

    return (
      <div className="min-h-screen bg-gradient-to-br from-[#141D4F] via-[#2B3890] to-[#3B4EC0] flex items-center justify-center p-4">
        <div className="max-w-sm w-full rounded-3xl bg-white p-7 shadow-2xl text-center space-y-5">
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-1.5">
            <LogoImage type="esfer" className="h-6 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-6 w-auto" />
          </div>

          <div className="space-y-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase ${selectedTarget.badgeCls}`}
            >
              {selectedTarget.badge}
            </span>
            <h1 className="text-xl font-black text-slate-900">{selectedTarget.title}</h1>
            <p className="text-xs text-slate-500">{selectedTarget.subtitle}</p>
          </div>

          {isLoggedInStaff && (
            <button
              type="button"
              onClick={() => setUnlocked(true)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs py-3 shadow-sm"
            >
              <UserCheck className="h-4 w-4" />
              <span>Entrar como equipo Pastoral ({currentUser.name?.split(' ')[0] || 'Staff'})</span>
            </button>
          )}

          {hasAnyPin ? (
            <form onSubmit={handleUnlock} className="space-y-3">
              <div className="text-[11px] font-bold text-slate-500">
                {isLoggedInStaff ? 'O ingresa el PIN de puerta:' : 'Ingresa el PIN de puerta:'}
              </div>
              <input
                type="password"
                inputMode="numeric"
                autoFocus={!isLoggedInStaff}
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 6));
                  setPinError('');
                }}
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
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-black text-sm py-3 shadow-md"
              >
                <KeyRound className="h-4 w-4" />
                <span>Activar Escáner</span>
              </button>
            </form>
          ) : !isLoggedInStaff ? (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-1.5">
              <div className="font-black flex items-center justify-center gap-1.5">
                <Lock className="h-4 w-4 text-amber-700" />
                <span>PIN de puerta no configurado</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                El Departamento de Pastoral debe configurar un <strong>PIN Maestro de Puerta</strong>{' '}
                (en Centro de Inscripciones) o habilitar el PIN de este evento para escanear sin
                iniciar sesión.
              </p>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => {
              setSelectedTarget(null);
              setPinInput('');
              setPinError('');
            }}
            className="text-xs font-extrabold text-slate-500 hover:text-pastoral"
          >
            ← Elegir otro evento
          </button>
        </div>
      </div>
    );
  }

  // Pantalla principal: Selector Universal de Evento (ideal para tarjetas NFC)
  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      <header className="bg-gradient-to-br from-[#141D4F] via-[#2B3890] to-[#3B4EC0] text-white px-4 pt-6 pb-10">
        <div className="max-w-2xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2.5 bg-white/95 rounded-full px-4 py-1.5 shadow-sm">
            <LogoImage type="esfer" className="h-6 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-6 w-auto" />
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-pastoral-gold">
            <ScanLine className="h-3.5 w-3.5" />
            <span>Escáner Universal de Puerta · ESFER Salesianos</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black leading-tight">
            ¿Qué evento vas a recibir hoy?
          </h1>
          <p className="text-xs sm:text-sm text-indigo-100 leading-relaxed">
            Selecciona la actividad activa para abrir el lector de pases (cámara iPhone/Android,
            lector USB o búsqueda manual).
          </p>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 -mt-5 space-y-3">
        {syncing && scannableItems.length === 0 ? (
          <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-3 shadow-card">
            <div className="h-10 w-10 rounded-full border-4 border-pastoral/20 border-t-pastoral animate-spin mx-auto" />
            <div className="text-sm font-black text-slate-800">Cargando eventos activos...</div>
          </div>
        ) : scannableItems.length === 0 ? (
          <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-2 shadow-card">
            <ShieldCheck className="h-10 w-10 text-slate-300 mx-auto" />
            <h2 className="text-base font-black text-slate-800">Sin eventos activos por escanear</h2>
            <p className="text-xs text-slate-500">
              Activa un Permiso o Pase de Acceso desde el Backstage del Departamento de Pastoral.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {scannableItems.map((item) => {
              const Icon = item.kind === 'permit' ? FileCheck2 : QrCode;
              const readyWithPin = Boolean(item.pin || masterPin || isLoggedInStaff);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedTarget(item);
                    setPinInput('');
                    setPinError('');
                  }}
                  className="w-full text-left rounded-3xl bg-white border border-slate-200 hover:border-pastoral p-4 sm:p-5 shadow-card hover:shadow-md transition-all flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`h-12 w-12 rounded-2xl flex items-center justify-center shrink-0 ${
                        item.kind === 'permit'
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      <Icon className="h-6 w-6" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${item.badgeCls}`}
                        >
                          {item.badge}
                        </span>
                        {readyWithPin ? (
                          <span className="rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold">
                            Listo para escanear
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 text-slate-500 px-2 py-0.5 text-[10px] font-bold">
                            Sin PIN
                          </span>
                        )}
                      </div>
                      <div className="text-base font-black text-slate-900 group-hover:text-pastoral truncate">
                        {item.title}
                      </div>
                      <div className="text-xs font-semibold text-slate-500 flex items-center gap-1 truncate">
                        <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{item.subtitle}</span>
                      </div>
                    </div>
                  </div>
                  <div className="h-10 w-10 rounded-2xl bg-slate-100 group-hover:bg-pastoral group-hover:text-white text-slate-500 flex items-center justify-center shrink-0 transition-colors">
                    <ArrowRight className="h-5 w-5" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
