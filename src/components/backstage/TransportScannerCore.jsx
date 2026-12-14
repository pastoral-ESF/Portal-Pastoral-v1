import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  XCircle,
  Search,
  ScanLine,
  LogIn,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import {
  getTransportModeMeta,
  getPermitPermanenceDates,
} from '../../services/transportPermitService';
import { createVideoQrReader } from '../../utils/qrCameraScanner';

function normalizeFolio(val = '') {
  return String(val || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function TransportScannerCore({
  permits = [],
  onRefreshPermits,
  onLookupById,
  onRecordMovement,
  scanOrder = 'entry_exit',
  askTransportOption = false,
  publicGateMode = false,
  active = true,
}) {
  const isExitReturn = scanOrder === 'exit_return';
  const [scanInput, setScanInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [scanResult, setScanResult] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const inputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const lastScannedRef = useRef({ code: '', time: 0 });
  const processingRef = useRef(false);
  const validateRef = useRef(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (active) {
      setTimeout(() => inputRef.current?.focus(), 120);
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [active]);

  const validateAndToggle = async (rawCode, forcedDir = null, { fromCamera = false } = {}) => {
    const clean = String(rawCode || '').trim();
    const norm = normalizeFolio(clean);
    if (!norm || processingRef.current) return;
    // Ignorar lecturas parciales/ruido de código de barras en cámara (ej. < 5 caracteres)
    if (fromCamera && norm.length < 5) return;

    const now = Date.now();
    if (
      !forcedDir &&
      lastScannedRef.current.code === norm &&
      now - lastScannedRef.current.time < 3500
    ) {
      return;
    }
    lastScannedRef.current = { code: norm, time: now };

    processingRef.current = true;
    setProcessing(true);
    try {
      let found = permits.find(
        (p) => p.id === clean || normalizeFolio(p.permitCode) === norm || normalizeFolio(p.id) === norm
      );

      // Si tenemos ID directo (QR nuevo o entrada mínima de manifiesto), consultar getDoc puntual
      if (onLookupById && (!found || found.movements === undefined)) {
        const lookupId = found?.id || clean;
        const direct = await onLookupById(lookupId).catch(() => null);
        if (direct) {
          found = direct;
        }
      }

      if (!found && onRefreshPermits) {
        const fresh = await onRefreshPermits();
        found = (fresh || []).find(
          (p) => p.id === clean || normalizeFolio(p.permitCode) === norm || normalizeFolio(p.id) === norm
        );
      }

      if (!found) {
        setScanResult({
          status: 'denied',
          title: 'SIN PERMISO AUTORIZADO',
          subtitle: `El folio "${clean}" no tiene permiso de traslado registrado.`,
          permit: null,
        });
        return;
      }

      if (found.approvalStatus === 'pending' || found.approvalStatus === 'rejected') {
        setScanResult({
          status: 'denied',
          title:
            found.approvalStatus === 'pending'
              ? 'PERMISO PENDIENTE DE APROBACIÓN'
              : 'PERMISO RECHAZADO',
          subtitle: 'Este alumno aún no tiene autorización aprobada por Pastoral.',
          permit: found,
        });
        return;
      }

      const updated = await onRecordMovement(found, forcedDir);
      if (updated) {
        const dir = updated.lastMovement?.type || (isExitReturn ? 'SALIDA' : 'ENTRADA');
        const scanId = `${updated.id}-${Date.now()}`;
        setScanResult({
          _scanId: scanId,
          status: dir === 'ENTRADA' ? 'in' : 'out',
          title: isExitReturn
            ? dir === 'SALIDA'
              ? 'SALIDA DEL PLANTEL'
              : 'REGRESO AL PLANTEL'
            : dir === 'ENTRADA'
              ? 'ENTRADA REGISTRADA'
              : 'SALIDA AUTORIZADA',
          subtitle: new Date(updated.lastMovement.at).toLocaleTimeString('es-MX', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          permit: updated,
          mailStatus: updated._mailPromise ? { state: 'sending', text: 'Enviando aviso por correo...' } : null,
        });
        if (updated._mailPromise) {
          updated._mailPromise.then((mailRes) => {
            setScanResult((prev) => {
              if (!prev || prev._scanId !== scanId) return prev;
              return {
                ...prev,
                mailStatus: mailRes?.sent
                  ? { state: 'sent', text: `Aviso enviado a ${mailRes.email}` }
                  : { state: 'skipped', text: `Correo: ${mailRes?.reason || 'No enviado'}` },
              };
            });
          });
        }
      }
    } finally {
      processingRef.current = false;
      setProcessing(false);
    }
  };

  validateRef.current = validateAndToggle;

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!scanInput.trim()) return;
    validateAndToggle(scanInput.trim());
    setScanInput('');
    inputRef.current?.focus();
  };

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Tu navegador no permite abrir la cámara aquí. Usa lector USB o búsqueda.');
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
          if (!processingRef.current && videoRef.current && videoRef.current.readyState >= 2) {
            const rawValue = await reader.detect(videoRef.current);
            if (rawValue) {
              await validateRef.current?.(rawValue, null, { fromCamera: true });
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
    } catch {
      setCameraError('No se pudo abrir la cámara. Verifica los permisos del navegador.');
      stopCamera();
    }
  };

  const searchMatches = useMemo(() => {
    const q = searchQuery
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (!q) return [];
    return permits
      .filter((p) => {
        const hay = [
          p.studentName,
          p.permitCode,
          p.plate,
          p.driverName,
          p.plantel,
          p.gradeGroup,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        return hay.includes(q);
      })
      .slice(0, 6);
  }, [permits, searchQuery]);

  return (
    <div className="space-y-4">
      {/* Resultado en vivo */}
      {scanResult && (
        <div
          className={`rounded-3xl border-2 p-4 space-y-1.5 ${
            scanResult.status === 'in'
              ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
              : scanResult.status === 'out'
                ? 'bg-indigo-50 border-indigo-500 text-indigo-950'
                : 'bg-rose-50 border-rose-500 text-rose-950'
          }`}
        >
          <div className="flex items-center gap-2 text-base font-black uppercase">
            {scanResult.status === 'denied' ? (
              <XCircle className="h-6 w-6 text-rose-600 shrink-0" />
            ) : (
              <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
            )}
            <span>{scanResult.title}</span>
          </div>
          {scanResult.permit && (
            <div className="space-y-0.5 text-xs sm:text-sm">
              <div className="font-black text-slate-900">
                {scanResult.permit.studentName} ({scanResult.permit.plantel} ·{' '}
                {scanResult.permit.gradeGroup})
              </div>
              {scanResult.permit.templateType === 'retiro' ? (
                (askTransportOption || scanResult.permit.retiroTransport === 'bus_esfer') && (
                  <div className="font-bold">
                    {scanResult.permit.retiroTransport === 'bus_esfer'
                      ? 'Transporte ESFER'
                      : 'Traslado por Padres / Tutores'}
                  </div>
                )
              ) : (
                <div className="font-bold">
                  {getTransportModeMeta(scanResult.permit.mode).shortLabel}
                  {scanResult.permit.plate ? ` · PLACAS: ${scanResult.permit.plate}` : ''}
                  {scanResult.permit.driverName
                    ? ` · Conductor: ${scanResult.permit.driverName}`
                    : ''}
                </div>
              )}
              {scanResult.permit.templateType === 'retiro' ? (() => {
                const alg = String(scanResult.permit.allergies || '').trim();
                const hasRealAllergy =
                  Boolean(alg) && alg.toLowerCase() !== 'ninguna' && alg.toLowerCase() !== 'no';
                return (
                  <div className="mt-1.5 space-y-1 text-xs text-slate-800">
                    <div className="font-semibold text-slate-700">
                      {scanResult.permit.participantType === 'adult'
                        ? 'Responsiva personal firmada (Mayor de edad)'
                        : `Autorizó: ${scanResult.permit.parentName || 'Padre / Madre / Tutor'}`}
                      {scanResult.permit.authorizedPickup
                        ? ` · Recoge: ${scanResult.permit.authorizedPickup}`
                        : ''}
                    </div>
                    {hasRealAllergy && (
                      <div className="rounded-xl bg-amber-100 border border-amber-300 px-3 py-1 text-xs font-extrabold text-amber-950">
                        ⚠ Alergias / Cuidados: {alg}
                      </div>
                    )}
                  </div>
                );
              })() : (() => {
                const pDates = getPermitPermanenceDates(scanResult.permit);
                return pDates.length > 0 ? (
                  <div className="mt-1.5 rounded-xl bg-emerald-100/90 border border-emerald-300 px-3 py-1.5 text-xs font-black text-emerald-950">
                    PERMANENCIA AUTORIZADA: {pDates.join(' · ')}
                    {scanResult.permit.permanenceReturnPlan && (
                      <div className="font-semibold text-[11px] text-emerald-900 mt-0.5">
                        Regreso / Recoge: {scanResult.permit.permanenceReturnPlan}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-1.5 rounded-xl bg-rose-100/90 border border-rose-300 px-3 py-1.5 text-xs font-black text-rose-900">
                    SIN PERMANENCIA VESPERTINA AUTORIZADA
                  </div>
                );
              })()}
            </div>
          )}
          <div className="text-xs font-semibold opacity-80">{scanResult.subtitle}</div>
          {scanResult.mailStatus && (
            <div
              className={`mt-1 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                scanResult.mailStatus.state === 'sent'
                  ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                  : scanResult.mailStatus.state === 'sending'
                    ? 'bg-white/70 text-slate-700 border border-slate-200'
                    : 'bg-amber-100 text-amber-900 border border-amber-300'
              }`}
            >
              <span>
                {scanResult.mailStatus.state === 'sent'
                  ? '📧 ✓'
                  : scanResult.mailStatus.state === 'sending'
                    ? '📧'
                    : '⚠️'}
              </span>
              <span>{scanResult.mailStatus.text}</span>
            </div>
          )}
        </div>
      )}

      {/* Lector USB / Folio manual */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <ScanLine className="h-3.5 w-3.5 text-pastoral" />
            <span>Lector USB (Código de barras / QR) o Folio manual</span>
          </label>
          {onRefreshPermits && (
            <button
              type="button"
              onClick={onRefreshPermits}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-pastoral hover:underline"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Sincronizar</span>
            </button>
          )}
        </div>
        <form onSubmit={handleManualSubmit} className="flex gap-2">
          <input
            ref={inputRef}
            type="text"
            value={scanInput}
            onChange={(e) => setScanInput(e.target.value)}
            placeholder="Escanea el folio TR-XXXXX con lector USB o escríbelo y presiona Enter..."
            className="flex-1 rounded-xl border-2 border-pastoral/40 focus:border-pastoral px-3.5 py-2.5 text-sm font-mono font-bold focus:outline-none"
          />
          <button
            type="submit"
            disabled={!scanInput.trim() || processing}
            className="rounded-xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-40 text-white px-4 py-2.5 text-xs font-extrabold"
          >
            Registrar
          </button>
        </form>
      </div>

      {/* Cámara del celular */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-700">
            <Camera className="h-4 w-4 text-pastoral" />
            <span>Escáner con Cámara del Celular (QR / Código de barras)</span>
          </div>
          <button
            type="button"
            onClick={cameraActive ? stopCamera : startCamera}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
              cameraActive
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-white border border-slate-300 hover:bg-slate-100 text-slate-800'
            }`}
          >
            {cameraActive ? (
              <>
                <CameraOff className="h-3.5 w-3.5" />
                <span>Detener cámara</span>
              </>
            ) : (
              <>
                <Camera className="h-3.5 w-3.5" />
                <span>Activar cámara</span>
              </>
            )}
          </button>
        </div>

        {cameraError && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-semibold text-amber-900">
            {cameraError}
          </div>
        )}

        {cameraActive && (
          <div className="relative rounded-2xl overflow-hidden bg-black aspect-video max-h-64 mx-auto">
            <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-44 h-44 border-2 border-emerald-400 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            </div>
          </div>
        )}
      </div>

      {/* Búsqueda manual por nombre o placas */}
      <div className="space-y-2">
        <label className="text-[11px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
          <Search className="h-3.5 w-3.5 text-slate-400" />
          <span>Búsqueda manual (si olvidó o se descargó su celular)</span>
        </label>
        <input
          type="search"
          autoComplete="off"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={
            publicGateMode && permits.length === 0
              ? 'Solicita a Pastoral el enlace secreto (/puerta/<token>) para búsqueda manual por nombre'
              : 'Buscar por nombre del alumno, placas, conductor o folio...'
          }
          disabled={publicGateMode && permits.length === 0}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white disabled:opacity-70 px-3.5 py-2 text-xs font-semibold focus:outline-none focus:border-pastoral"
        />
        {publicGateMode && permits.length === 0 && (
          <p className="text-[11px] text-amber-700 font-semibold">
            En este modo con PIN solo opera el escáner QR (lectura puntual por ID). Para búsqueda manual por nombre, solicita a Pastoral el enlace confidencial con manifiesto.
          </p>
        )}

        {searchMatches.length > 0 && (
          <div className="space-y-1.5">
            {searchMatches.map((p) => {
              const lastType = p.lastMovement?.type;
              return (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 truncate">
                      {p.studentName}{' '}
                      <span className="font-mono text-[10px] text-slate-500">({p.permitCode})</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {getTransportModeMeta(p.mode).shortLabel}
                      {p.plate ? ` · ${p.plate}` : ''} · {p.plantel} {p.gradeGroup}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => validateAndToggle(p.permitCode || p.id, 'ENTRADA')}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                        lastType === 'ENTRADA'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      <LogIn className="h-3 w-3" />
                      <span>{isExitReturn ? 'Regreso' : 'Entrada'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => validateAndToggle(p.permitCode || p.id, 'SALIDA')}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                        lastType === 'SALIDA'
                          ? 'bg-indigo-100 text-indigo-800 border border-indigo-300'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                      }`}
                    >
                      <LogOut className="h-3 w-3" />
                      <span>{isExitReturn ? 'Salida' : 'Salida'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <p className="text-[11px] text-slate-500">
        {isExitReturn ? (
          <>
            Al escanear con lector USB o cámara, registra primero <strong>SALIDA DEL PLANTEL</strong>{' '}
            y al volver <strong>REGRESO AL PLANTEL</strong> con la hora exacta.
          </>
        ) : (
          <>
            Al escanear con lector USB o cámara, alterna automáticamente entre{' '}
            <strong>ENTRADA</strong> y <strong>SALIDA</strong> con la hora exacta.
          </>
        )}
      </p>
    </div>
  );
}
