import React, { useState, useEffect } from 'react';
import { Fingerprint, ShieldCheck, Lock, Trash2, CheckCircle2, Smartphone } from 'lucide-react';
import { Modal } from './Modal';
import { biometricLockService } from '../../services/biometricLockService';

export function BiometricSetupModal({
  open,
  onClose,
  currentUser,
  onLockNow = null,
  onToast,
  onEnrollmentChanged = null,
}) {
  const [supported, setSupported] = useState(null);
  const [enrolledInfo, setEnrolledInfo] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    biometricLockService.isSupported().then((ok) => {
      if (active) setSupported(ok);
    });
    setEnrolledInfo(biometricLockService.getEnrollmentInfo(currentUser?.uid));
    return () => {
      active = false;
    };
  }, [open, currentUser?.uid]);

  const handleEnroll = async () => {
    if (!currentUser?.uid || busy) return;
    setBusy(true);
    try {
      const entry = await biometricLockService.enroll(currentUser);
      setEnrolledInfo(entry);
      onEnrollmentChanged?.(true);
      onToast?.('¡Acceso biométrico activado para este dispositivo!', 'success');
    } catch (err) {
      if (err?.name === 'NotAllowedError') {
        onToast?.('Registro cancelado. Intenta de nuevo cuando gustes.', 'info');
      } else {
        onToast?.(err?.message || 'No se pudo activar la biometría.', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = () => {
    if (!currentUser?.uid) return;
    biometricLockService.remove(currentUser.uid);
    setEnrolledInfo(null);
    onEnrollmentChanged?.(false);
    onToast?.('Bloqueo biométrico desactivado en este dispositivo.', 'info');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Desbloqueo Biométrico en este Dispositivo"
      subtitle="Face ID, Touch ID, huella dactilar o Windows Hello"
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        {supported === null ? (
          <div className="py-6 text-center text-xs font-bold text-slate-500">
            Comprobando compatibilidad biométrica del dispositivo...
          </div>
        ) : !supported ? (
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs text-slate-600">
            <div className="flex items-center gap-2 font-extrabold text-slate-800">
              <Smartphone className="h-4 w-4 text-slate-500" />
              <span>Este equipo no tiene sensor biométrico disponible</span>
            </div>
            <p className="leading-relaxed">
              Tu acceso en esta computadora sigue funcionando con total normalidad mediante tu{' '}
              <strong>correo y contraseña</strong>. En tu iPhone, Android o equipo con Windows Hello
              sí podrás activar la huella o Face ID por separado.
            </p>
          </div>
        ) : enrolledInfo ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-emerald-900 font-extrabold text-sm">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Protección biométrica activa</span>
              </div>
              <p className="text-xs text-emerald-800 leading-relaxed">
                Vinculado a <strong>{enrolledInfo.deviceLabel || 'este dispositivo'}</strong>. Al
                abrir la app o volver tras 5 minutos inactivo, te pedirá tu huella / Face ID antes
                de mostrar tus datos.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {onLockNow && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLockNow();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-3.5 py-2 text-xs font-extrabold"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Bloquear ahora</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDisable}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white px-3.5 py-2 text-xs font-bold transition-colors ml-auto"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Desactivar en este equipo</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-4 space-y-2 text-xs text-indigo-950">
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <ShieldCheck className="h-4 w-4 text-pastoral" />
                <span>Protege tu sesión con un toque</span>
              </div>
              <p className="leading-relaxed text-indigo-900/90">
                Al activarlo, la app bloqueará automáticamente tu pantalla al abrirla o tras 5
                minutos en segundo plano, pidiéndote <strong>Face ID o huella</strong> para entrar.
                No afecta a tus demás equipos sin biometría.
              </p>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleEnroll}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-60 text-white font-extrabold text-xs sm:text-sm py-3 px-4 shadow-sm transition-colors"
            >
              <Fingerprint className="h-4 w-4 text-pastoral-gold" />
              <span>{busy ? 'Configurando...' : 'Activar Face ID / Huella en este equipo'}</span>
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
