import React, { useState } from 'react';
import { Fingerprint, KeyRound, ShieldCheck, AlertCircle } from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import { ROLE_LABELS } from '../../constants/config';
import { biometricLockService } from '../../services/biometricLockService';

function getInitials(name = '', email = '') {
  const clean = String(name || email || 'ES').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function BiometricLockScreen({ currentUser, onUnlocked, onFallbackPassword }) {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleUnlock = async () => {
    if (!currentUser?.uid || busy) return;
    setErrorMsg('');
    setBusy(true);
    try {
      await biometricLockService.verify(currentUser.uid);
      onUnlocked();
    } catch (err) {
      if (err?.name === 'NotAllowedError') {
        setErrorMsg(
          'Verificación cancelada o no reconocida. Pulsa de nuevo para usar tu huella / Face ID, o entra con contraseña.'
        );
      } else if (err?.name === 'InvalidStateError') {
        setErrorMsg(
          'Esta credencial biométrica ya no coincide con el dispositivo. Entra con tu contraseña y vuelve a activarla.'
        );
      } else {
        setErrorMsg(err?.message || 'No se pudo validar tu biometría.');
      }
    } finally {
      setBusy(false);
    }
  };

  const initials = getInitials(currentUser?.name, currentUser?.email);
  const roleLabel = ROLE_LABELS[currentUser?.role] || 'Equipo de Pastoral';

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0F173D] via-[#1A235A] to-[#2B3890] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-[2rem] bg-white shadow-2xl border border-white/20 p-6 sm:p-8 text-center space-y-6">
        <div className="inline-flex items-center gap-2.5 rounded-full bg-slate-50 border border-slate-200 px-4 py-1.5">
          <LogoImage type="esfer" className="h-6 w-auto" />
          <span className="h-4 w-px bg-slate-200" />
          <LogoImage type="pastoral" className="h-6 w-auto" />
        </div>

        <div className="space-y-3">
          <div className="relative mx-auto h-16 w-16 rounded-full bg-gradient-to-br from-pastoral-gold to-amber-500 text-pastoral-deep font-black text-xl flex items-center justify-center shadow-md">
            {initials}
            <span className="absolute -bottom-1 -right-1 h-6 w-6 rounded-full bg-pastoral text-white flex items-center justify-center ring-2 ring-white">
              <ShieldCheck className="h-3.5 w-3.5" />
            </span>
          </div>

          <div>
            <div className="text-[11px] font-black uppercase tracking-widest text-pastoral">
              Sesión protegida en este dispositivo
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
              {currentUser?.name || 'Sistema de Administración Pastoral'}
            </h1>
            <p className="text-xs font-semibold text-slate-500 mt-0.5">
              {currentUser?.plantel || 'General'} · {roleLabel}
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 text-left flex items-start gap-2 text-xs font-semibold text-rose-800">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={handleUnlock}
            className="w-full inline-flex items-center justify-center gap-2.5 rounded-2xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-60 text-white font-extrabold text-sm py-3.5 px-5 shadow-md transition-all"
          >
            <Fingerprint className="h-5 w-5 text-pastoral-gold" />
            <span>{busy ? 'Verificando biometría...' : 'Desbloquear con Face ID / Huella'}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onFallbackPassword}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs py-2.5 px-4 transition-colors"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Usar correo y contraseña</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed">
          La verificación se realiza directo en tu dispositivo; tu contraseña nunca se guarda en el
          navegador.
        </p>
      </div>
    </div>
  );
}
