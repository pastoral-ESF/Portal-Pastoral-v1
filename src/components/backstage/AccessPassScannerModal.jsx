import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Search,
  ScanLine,
  RefreshCw,
  Users,
  RotateCcw,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { registrationService } from '../../services/registrationService';
import { createVideoQrReader } from '../../utils/qrCameraScanner';

export function AccessPassScannerModal({
  open = true,
  embedded = false,
  onClose,
  event,
  config,
  registrations = [],
  disableListFetch = false,
  onLookupById,
  onRegistrationUpdated,
  onToast,
}) {
  const sessions = useMemo(() => {
    const list = Array.isArray(config?.accessPass?.sessions)
      ? config.accessPass.sessions.filter((s) => s?.label?.trim())
      : [];
    return list.length > 0 ? list : [{ id: 'general', label: 'Acceso General' }];
  }, [config]);

  const [liveRegs, setLiveRegs] = useState(registrations);
  const [activeSessionId, setActiveSessionId] = useState(sessions[0]?.id || 'general');
  const [scanInput, setScanInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [scanResult, setScanResult] = useState(null); // { status: 'ok' | 'duplicate' | 'denied', title, subtitle, record }
  const [processing, setProcessing] = useState(false);

  const inputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const lastScannedRef = useRef({ code: '', time: 0 });

  useEffect(() => {
    setLiveRegs(registrations);
  }, [registrations]);

  const fetchLatestRegistrations = async () => {
    if (disableListFetch || !event?.id) return liveRegs;
    try {
      const lists = [await registrationService.listEventRegistrations(event.id)];
      if (event.linkedQuickEventId && event.linkedQuickEventId !== event.id) {
        lists.push(await registrationService.listEventRegistrations(event.linkedQuickEventId));
      }
      const byId = new Map();
      lists.flat().forEach((r) => {
        if (r?.id) byId.set(r.id, r);
      });
      const merged = Array.from(byId.values());
      setLiveRegs(merged);
      return merged;
    } catch {
      return liveRegs;
    }
  };

  useEffect(() => {
    if (open) {
      setActiveSessionId(sessions[0]?.id || 'general');
      setScanResult(null);
      setScanInput('');
      setSearchQuery('');
      setCameraError('');
      fetchLatestRegistrations();
      setTimeout(() => inputRef.current?.focus(), 180);
    } else {
      stopCamera();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, event?.id]);

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || sessions[0],
    [sessions, activeSessionId]
  );

  // Estadísticas en vivo para la sesión seleccionada
  const sessionStats = useMemo(() => {
    const eligible = liveRegs.filter((r) => {
      if (r.approvalStatus === 'rejected') return false;
      if (!Array.isArray(r.allowedSessionIds) || r.allowedSessionIds.length === 0) return true;
      return r.allowedSessionIds.includes(activeSessionId);
    });
    const inside = eligible.filter((r) => Boolean(r.checkIns?.[activeSessionId])).length;
    return { total: eligible.length, inside };
  }, [liveRegs, activeSessionId]);

  const normalizeFolio = (val = '') =>
    String(val || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');

  const validateAndCheckIn = async (rawCode, { allowReentry = false } = {}) => {
    const cleanCode = String(rawCode || '').trim().toUpperCase();
    const normCode = normalizeFolio(cleanCode);
    if (!normCode || processing) return;

    // Evitar doble lectura accidental en menos de 2.5 segundos desde cámara
    const now = Date.now();
    if (
      !allowReentry &&
      lastScannedRef.current.code === normCode &&
      now - lastScannedRef.current.time < 2500
    ) {
      return;
    }
    lastScannedRef.current = { code: normCode, time: now };

    const rawTrimmed = String(rawCode || '').trim();
    let found = liveRegs.find(
      (r) =>
        r.id === rawTrimmed ||
        normalizeFolio(r.passCode) === normCode ||
        normalizeFolio(r.id) === normCode
    );

    // Si es lectura directa de QR por ID o entrada mínima de manifiesto, consultar por getDoc
    if (onLookupById && (!found || found.checkIns === undefined)) {
      setProcessing(true);
      const direct = await onLookupById(found?.id || rawTrimmed).catch(() => null);
      setProcessing(false);
      if (direct) found = direct;
    }

    // Solo en sesiones autenticadas del Backstage se puede refrescar la lista
    if (!found && !disableListFetch) {
      setProcessing(true);
      const freshList = await fetchLatestRegistrations();
      setProcessing(false);
      found = freshList.find(
        (r) =>
          r.id === rawTrimmed ||
          normalizeFolio(r.passCode) === normCode ||
          normalizeFolio(r.id) === normCode
      );
    }

    if (!found) {
      setScanResult({
        status: 'denied',
        title: 'PASE NO ENCONTRADO',
        subtitle: `El folio "${cleanCode}" no pertenece a este evento.`,
        record: null,
      });
      return;
    }

    if (found.approvalStatus === 'pending') {
      setScanResult({
        status: 'denied',
        title: 'PASE PENDIENTE DE APROBACIÓN',
        subtitle: 'Esta solicitud aún no ha sido aprobada por el Departamento de Pastoral.',
        record: found,
      });
      return;
    }

    if (found.approvalStatus === 'rejected') {
      setScanResult({
        status: 'denied',
        title: 'PASE RECHAZADO / NO AUTORIZADO',
        subtitle: 'Este registro fue rechazado por el Departamento de Pastoral.',
        record: found,
      });
      return;
    }

    // Verificar si el pase incluye la sesión seleccionada
    const hasSessionRestriction =
      Array.isArray(found.allowedSessionIds) && found.allowedSessionIds.length > 0;
    if (hasSessionRestriction && !found.allowedSessionIds.includes(activeSessionId)) {
      setScanResult({
        status: 'denied',
        title: 'NO AUTORIZADO PARA ESTA SESIÓN',
        subtitle: `Este pase solo tiene acceso a: ${(found.allowedSessionLabels || []).join(', ')}.`,
        record: found,
      });
      return;
    }

    const prevCheckIn = found.checkIns?.[activeSessionId];
    if (prevCheckIn && !allowReentry) {
      const timeStr = prevCheckIn.firstCheckedInAt
        ? new Date(prevCheckIn.firstCheckedInAt).toLocaleTimeString('es-MX', {
            hour: '2-digit',
            minute: '2-digit',
          })
        : '';
      setScanResult({
        status: 'duplicate',
        title: 'PASE YA UTILIZADO EN ESTA SESIÓN',
        subtitle: `Registró entrada anteriormente${timeStr ? ` a las ${timeStr}` : ''} (${prevCheckIn.count || 1} vez/veces).`,
        record: found,
      });
      return;
    }

    setProcessing(true);
    try {
      const nextCheckIns = await registrationService.recordSessionCheckIn(
        found.id,
        found.checkIns || {},
        activeSessionId
      );
      const updatedRecord = { ...found, attended: true, checkIns: nextCheckIns };
      setLiveRegs((prev) =>
        prev.map((r) => (r.id === updatedRecord.id ? updatedRecord : r))
      );
      onRegistrationUpdated?.(updatedRecord);
      setScanResult({
        status: 'ok',
        title: allowReentry ? 'REINGRESO REGISTRADO' : 'ACCESO PERMITIDO',
        subtitle: `${activeSession?.label || ''} · ${new Date().toLocaleTimeString('es-MX', {
          hour: '2-digit',
          minute: '2-digit',
        })}`,
        record: updatedRecord,
      });
    } catch (err) {
      console.error('Error registrando check-in:', err);
      onToast?.('No se pudo registrar la entrada. Revisa tu conexión.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const validateRef = useRef(null);
  validateRef.current = validateAndCheckIn;

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!scanInput.trim()) return;
    validateAndCheckIn(scanInput.trim());
    setScanInput('');
    inputRef.current?.focus();
  };

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Tu navegador no permite abrir la cámara aquí. Usa el lector USB o la búsqueda.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 80);

      const reader = createVideoQrReader();

      const scanLoop = async () => {
        if (!streamRef.current) return;
        try {
          if (videoRef.current && videoRef.current.readyState >= 2) {
            const rawValue = await reader.detect(videoRef.current);
            if (rawValue && String(rawValue).trim().length >= 5) {
              await validateRef.current?.(rawValue);
            }
          }
        } catch {
          // ignore frame errors
        }
        if (streamRef.current) {
          setTimeout(() => {
            if (streamRef.current) requestAnimationFrame(scanLoop);
          }, 150);
        }
      };
      requestAnimationFrame(scanLoop);
    } catch (err) {
      console.error('Error cámara escáner:', err);
      setCameraError('No se pudo abrir la cámara. Verifica los permisos del navegador.');
      stopCamera();
    }
  };

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return liveRegs
      .filter((r) => {
        const hay = [r.fullName, r.studentName, r.passCode, r.visitorType, r.plantel]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 6);
  }, [liveRegs, searchQuery]);

  const content = (
    <div className="space-y-4">
        {/* Selector de sesión activa + Aforo en vivo */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex-1 space-y-1">
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500">
              Sesión / Evento que estás recibiendo ahorita:
            </label>
            <select
              value={activeSessionId}
              onChange={(e) => {
                setActiveSessionId(e.target.value);
                setScanResult(null);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-extrabold text-slate-900"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-2xl bg-pastoral text-white px-4 py-2.5 text-center shrink-0">
            <div className="text-[10px] font-bold uppercase text-indigo-200 flex items-center justify-center gap-1">
              <Users className="h-3 w-3" />
              <span>Aforo en puerta</span>
            </div>
            <div className="text-xl font-black leading-tight">
              {sessionStats.inside}{' '}
              <span className="text-xs font-bold text-indigo-200">/ {sessionStats.total}</span>
            </div>
          </div>
        </div>

        {/* Resultado visual gigante del último escaneo */}
        {scanResult && (
          <div
            className={`rounded-3xl border-2 p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-4 shadow-sm ${
              scanResult.status === 'ok'
                ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                : scanResult.status === 'duplicate'
                  ? 'bg-amber-50 border-amber-500 text-amber-950'
                  : 'bg-rose-50 border-rose-500 text-rose-950'
            }`}
          >
            {scanResult.record?.photoDataUrl ? (
              <img
                src={scanResult.record.photoDataUrl}
                alt={scanResult.record.fullName}
                className="h-24 w-24 sm:h-28 sm:w-28 rounded-2xl object-cover border-4 border-white shadow-md shrink-0"
              />
            ) : (
              <div className="h-20 w-20 rounded-2xl bg-white/80 flex items-center justify-center shrink-0">
                {scanResult.status === 'ok' ? (
                  <CheckCircle2 className="h-11 w-11 text-emerald-600" />
                ) : scanResult.status === 'duplicate' ? (
                  <AlertTriangle className="h-11 w-11 text-amber-600" />
                ) : (
                  <XCircle className="h-11 w-11 text-rose-600" />
                )}
              </div>
            )}

            <div className="flex-1 text-center sm:text-left space-y-1 min-w-0">
              <div className="text-base sm:text-lg font-black uppercase tracking-tight">
                {scanResult.title}
              </div>
              {scanResult.record && (
                <>
                  <div className="text-sm sm:text-base font-black text-slate-900">
                    {scanResult.record.fullName}
                  </div>
                  <div className="text-xs font-bold opacity-85">
                    {scanResult.record.visitorType || 'Visitante'}
                    {scanResult.record.studentName
                      ? ` · ${scanResult.record.visitorRelationship || 'Familiar'} de ${scanResult.record.studentName}`
                      : ''}
                    {scanResult.record.alumniGeneration
                      ? ` · Gen. ${scanResult.record.alumniGeneration}`
                      : ''}
                    {scanResult.record.plantel ? ` · ${scanResult.record.plantel}` : ''}
                  </div>
                </>
              )}
              <div className="text-xs font-semibold opacity-80">{scanResult.subtitle}</div>

              {scanResult.status === 'duplicate' && scanResult.record && (
                <div className="pt-2">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() =>
                      validateAndCheckIn(scanResult.record.passCode || scanResult.record.id, {
                        allowReentry: true,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-3.5 py-2 text-xs font-extrabold shadow-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Confirmar reingreso</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Modo 1: Lector USB de código de barras / QR + folio manual */}
        <form onSubmit={handleManualSubmit} className="space-y-1.5">
          <label className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700 uppercase">
            <ScanLine className="h-3.5 w-3.5 text-pastoral" />
            <span>Lector USB (código de barras / QR) o folio manual</span>
          </label>
          <div className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="Escanea con lector USB o escribe ESFER-12345 y presiona Enter..."
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs sm:text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral"
            />
            <button
              type="submit"
              disabled={processing || !scanInput.trim()}
              className="rounded-xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-40 text-white px-4 py-2.5 text-xs font-extrabold"
            >
              Validar
            </button>
          </div>
        </form>

        {/* Modo 2: Cámara del celular (QR en vivo) */}
        <div className="rounded-2xl border border-slate-200 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
              <Camera className="h-4 w-4 text-pastoral" />
              <span>Escáner con Cámara del Celular (QR / Código de barras)</span>
            </div>
            <button
              type="button"
              onClick={cameraActive ? stopCamera : startCamera}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                cameraActive
                  ? 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                  : 'bg-pastoral/10 text-pastoral hover:bg-pastoral hover:text-white'
              }`}
            >
              {cameraActive ? <CameraOff className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
              <span>{cameraActive ? 'Apagar cámara' : 'Activar cámara'}</span>
            </button>
          </div>

          {cameraError && (
            <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              {cameraError}
            </p>
          )}

          {cameraActive && (
            <div className="relative rounded-2xl overflow-hidden bg-black max-w-sm mx-auto">
              <video ref={videoRef} playsInline muted className="w-full h-56 object-cover" />
              <div className="pointer-events-none absolute inset-0 border-4 border-emerald-400/60 rounded-2xl m-8" />
            </div>
          )}
        </div>

        {/* Modo 3: Búsqueda manual por nombre (respaldo sin pila) */}
        <div className="space-y-2">
          <label className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700 uppercase">
            <Search className="h-3.5 w-3.5 text-slate-500" />
            <span>Búsqueda manual (si olvidó o se descargó su celular)</span>
          </label>
          <input
            type="text"
            value={searchQuery}
            disabled={disableListFetch && liveRegs.length === 0}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              disableListFetch && liveRegs.length === 0
                ? 'Solicita a Pastoral el enlace confidencial (/puerta/<token>) para búsqueda manual...'
                : 'Buscar por nombre del visitante, alumno o folio...'
            }
            className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white disabled:opacity-70 px-3.5 py-2 text-xs font-semibold focus:outline-none focus:border-pastoral"
          />
          {disableListFetch && liveRegs.length === 0 && (
            <p className="text-[11px] text-amber-700 font-semibold">
              Sin sesión activa o manifiesto, solo opera la lectura por QR / ID directo.
            </p>
          )}
          {searchMatches.length > 0 && (
            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {searchMatches.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {m.photoDataUrl && (
                      <img
                        src={m.photoDataUrl}
                        alt={m.fullName}
                        className="h-9 w-9 rounded-lg object-cover shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 truncate">{m.fullName}</div>
                      <div className="text-[10px] font-semibold text-slate-500 truncate">
                        {m.passCode || m.id} · {m.visitorType || m.audience}
                        {m.studentName ? ` de ${m.studentName}` : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      validateAndCheckIn(m.passCode || m.id);
                      setSearchQuery('');
                    }}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-[11px] font-extrabold shrink-0"
                  >
                    Dar entrada
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
    </div>
  );

  if (embedded) return content;

  return (
    <Modal
      open={open}
      onClose={() => {
        stopCamera();
        onClose?.();
      }}
      title={`Control de Acceso en Puerta · ${event?.title || ''}`}
      maxWidth="max-w-3xl"
    >
      {content}
    </Modal>
  );
}
