import React, { useState, useEffect, useMemo } from 'react';
import {
  QrCode,
  Search,
  Car,
  Bus,
  Users,
  Ticket,
  ShieldCheck,
  Clock,
  XCircle,
  LogOut,
  RefreshCw,
  Smartphone,
  Printer,
  FileText,
  ArrowLeft,
} from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import { Modal } from '../common/Modal';
import {
  TransportPassCard,
  openWindshieldPlacardPrint,
} from '../common/TransportPassCard';
import { AccessPassCard } from '../common/AccessPassCard';
import { openSignedTransportLetterPrint } from '../backstage/PrintableTransportLetter';
import {
  transportPermitService,
  getTransportModeMeta,
  getPermitPermanenceDates,
} from '../../services/transportPermitService';
import { registrationService } from '../../services/registrationService';

const WALLET_SESSION_KEY = 'portal_pastoral_my_passes_wallet_v1';

function norm(str = '') {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normFolio(str = '') {
  return String(str || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function namesOverlap(queryName = '', candidateName = '') {
  const qTokens = norm(queryName)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  const cNorm = norm(candidateName);
  if (qTokens.length === 0 || !cNorm) return false;
  return qTokens.every((t) => cNorm.includes(t));
}

function last4(phone = '') {
  const d = String(phone || '').replace(/\D/g, '');
  return d.length >= 4 ? d.slice(-4) : '';
}

export function PublicMyPassesView({ portalSettings = null, onGoHome }) {
  const [searchMode, setSearchMode] = useState('account'); // 'account' | 'folio'
  const [nameInput, setNameInput] = useState('');
  const [contactInput, setContactInput] = useState(''); // email o últimos 4 dígitos del teléfono
  const [folioInput, setFolioInput] = useState('');

  const [savedQuery, setSavedQuery] = useState(() => {
    try {
      const raw = window.localStorage.getItem(WALLET_SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [transportPermits, setTransportPermits] = useState([]);
  const [accessPasses, setAccessPasses] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null); // { kind: 'permit' | 'access', data }

  const runSearch = async (queryObj, { persist = true } = {}) => {
    setLoading(true);
    setError('');
    try {
      const [allPermits, allRegs] = await Promise.all([
        transportPermitService.listAllPermits().catch(() => []),
        registrationService.listAllRegistrations().catch(() => []),
      ]);

      let matchedPermits = [];
      let matchedAccess = [];

      if (queryObj.mode === 'folio') {
        const nf = normFolio(queryObj.folio);
        matchedPermits = (allPermits || []).filter(
          (p) => normFolio(p.permitCode) === nf || normFolio(p.id) === nf
        );
        matchedAccess = (allRegs || []).filter(
          (r) =>
            r.passCode && (normFolio(r.passCode) === nf || normFolio(r.id) === nf)
        );
      } else {
        const contactRaw = String(queryObj.contact || '').trim();
        const isEmail = contactRaw.includes('@');
        const emailLow = contactRaw.toLowerCase();
        const digits4 = last4(contactRaw);
        const qName = String(queryObj.name || '').trim();

        matchedPermits = (allPermits || []).filter((p) => {
          const contactMatch = isEmail
            ? String(p.parentEmail || '').trim().toLowerCase() === emailLow
            : digits4 && last4(p.emergencyPhone) === digits4;
          if (!contactMatch) return false;
          if (!qName) return true;
          return (
            namesOverlap(qName, p.studentName) || namesOverlap(qName, p.parentName)
          );
        });

        matchedAccess = (allRegs || []).filter((r) => {
          if (!r.passCode) return false;
          const contactMatch = isEmail
            ? String(r.email || '').trim().toLowerCase() === emailLow
            : digits4 &&
              (last4(r.phone) === digits4 || last4(r.emergencyPhone) === digits4);
          if (!contactMatch) return false;
          if (!qName) return true;
          return (
            namesOverlap(qName, r.fullName) || namesOverlap(qName, r.studentName)
          );
        });
      }

      setTransportPermits(matchedPermits);
      setAccessPasses(matchedAccess);
      setSavedQuery(queryObj);

      if (persist) {
        try {
          window.localStorage.setItem(WALLET_SESSION_KEY, JSON.stringify(queryObj));
        } catch {
          // ignore
        }
      }
    } catch {
      setError('No se pudieron consultar tus pases. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (savedQuery) {
      runSearch(savedQuery, { persist: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (searchMode === 'folio') {
      if (normFolio(folioInput).length < 4) {
        setError('Escribe un folio válido (ej. TR-12345 o ESFER-12345).');
        return;
      }
      runSearch({ mode: 'folio', folio: folioInput.trim() });
    } else {
      const c = contactInput.trim();
      const isEmail = c.includes('@');
      if (!nameInput.trim() || nameInput.trim().length < 3) {
        setError('Escribe el nombre (o apellido) del alumno o visitante.');
        return;
      }
      if (!isEmail && last4(c).length < 4) {
        setError('Escribe el correo registrado o los últimos 4 dígitos del teléfono.');
        return;
      }
      runSearch({ mode: 'account', name: nameInput.trim(), contact: c });
    }
  };

  const handleLogoutWallet = () => {
    try {
      window.localStorage.removeItem(WALLET_SESSION_KEY);
    } catch {
      // ignore
    }
    setSavedQuery(null);
    setTransportPermits([]);
    setAccessPasses([]);
    setSelectedItem(null);
    setError('');
  };

  const totalFound = useMemo(
    () => transportPermits.length + accessPasses.length,
    [transportPermits.length, accessPasses.length]
  );

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* Encabezado Wallet */}
      <header className="bg-gradient-to-br from-[#141D4F] via-[#2B3890] to-[#3B4EC0] text-white px-4 pt-5 pb-10">
        <div className="max-w-xl mx-auto space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 bg-white/95 rounded-full px-3.5 py-1.5 shadow-sm">
              <LogoImage type="esfer" className="h-6 w-auto" />
              <span className="h-4 w-px bg-slate-200" />
              <LogoImage type="pastoral" className="h-6 w-auto" />
            </div>
            {onGoHome && (
              <button
                type="button"
                onClick={onGoHome}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-bold text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Portal</span>
              </button>
            )}
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-pastoral-gold">
            <QrCode className="h-3.5 w-3.5" />
            <span>Tarjetero Digital · ESFER Salesianos</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black leading-tight">Mis Pases Vigentes</h1>
          <p className="text-xs sm:text-sm text-indigo-100 leading-relaxed">
            Consulta todos tus pases de acceso, permisos de traslado y cartas responsivas en un
            solo lugar, sin buscar en tu galería.
          </p>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 -mt-5 space-y-5">
        {!savedQuery ? (
          <form
            onSubmit={handleSubmit}
            className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-card space-y-4"
          >
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setSearchMode('account');
                  setError('');
                }}
                className={`rounded-xl py-2 text-xs font-extrabold transition ${
                  searchMode === 'account'
                    ? 'bg-white text-pastoral-deep shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Por Nombre y Correo/Cel.
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchMode('folio');
                  setError('');
                }}
                className={`rounded-xl py-2 text-xs font-extrabold transition ${
                  searchMode === 'folio'
                    ? 'bg-white text-pastoral-deep shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Por Folio (TR / ESFER)
              </button>
            </div>

            {searchMode === 'account' ? (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-slate-700 uppercase">
                    Nombre o apellido del alumno / visitante *
                  </label>
                  <input
                    type="text"
                    required
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Ej. Dayana Mendoza"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:border-pastoral"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-slate-700 uppercase">
                    Correo registrado o últimos 4 dígitos del teléfono *
                  </label>
                  <input
                    type="text"
                    required
                    value={contactInput}
                    onChange={(e) => setContactInput(e.target.value)}
                    placeholder="correo@gmail.com  ó  4140"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:border-pastoral"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                <label className="block text-xs font-extrabold text-slate-700 uppercase">
                  Folio del pase o permiso *
                </label>
                <input
                  type="text"
                  required
                  value={folioInput}
                  onChange={(e) => setFolioInput(e.target.value.toUpperCase())}
                  placeholder="Ej. TR-72117 o ESFER-28670"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm font-mono font-black uppercase focus:outline-none focus:border-pastoral"
                />
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-50 text-white font-black text-sm py-3.5 shadow-md"
            >
              <Search className="h-4 w-4" />
              <span>{loading ? 'Buscando tus pases...' : 'Abrir Mis Pases'}</span>
            </button>

            <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-3 flex items-start gap-2 text-[11px] text-indigo-900">
              <Smartphone className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
              <span>
                <strong>Tip estilo Wallet:</strong> guarda esta página en la pantalla de inicio de
                tu celular (<em>Compartir → Agregar a inicio</em>). Recordaremos tu consulta en este
                dispositivo para que tus pases abran en 1 toque.
              </span>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {/* Barra de sesión activa */}
            <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold uppercase text-slate-400">
                  Mostrando pases de
                </div>
                <div className="text-xs sm:text-sm font-black text-slate-900 truncate">
                  {savedQuery.mode === 'folio'
                    ? `Folio ${savedQuery.folio}`
                    : `${savedQuery.name} (${savedQuery.contact})`}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => runSearch(savedQuery, { persist: false })}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 text-xs font-bold"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Actualizar</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogoutWallet}
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 py-1.5 text-xs font-bold"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Cambiar</span>
                </button>
              </div>
            </div>

            {loading ? (
              <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-3">
                <div className="h-8 w-8 rounded-full border-4 border-pastoral/20 border-t-pastoral animate-spin mx-auto" />
                <div className="text-xs font-bold text-slate-500">Actualizando tus pases...</div>
              </div>
            ) : totalFound === 0 ? (
              <div className="rounded-3xl bg-white border border-dashed border-slate-300 p-8 text-center space-y-3">
                <div className="text-sm font-black text-slate-800">
                  No encontramos pases con esos datos
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Verifica que el correo (o los últimos 4 dígitos del teléfono) coincida con el que
                  usaste al llenar tu permiso o pase, o intenta buscar directamente con tu folio.
                </p>
                <button
                  type="button"
                  onClick={handleLogoutWallet}
                  className="rounded-xl bg-pastoral text-white font-extrabold text-xs px-4 py-2"
                >
                  Intentar otra búsqueda
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Tarjetas de Permisos de Traslado / Retiros */}
                {transportPermits.map((p) => {
                  const isRetiro = p.templateType === 'retiro';
                  const isPending = p.approvalStatus === 'pending';
                  const isRejected = p.approvalStatus === 'rejected';
                  const permDates = getPermitPermanenceDates(p);
                  const headerBg = isRetiro
                    ? 'from-[#312E81] to-[#6D28D9]'
                    : p.mode === 'own_car'
                      ? 'from-[#141D4F] to-[#2B3890]'
                      : p.mode === 'peer_car'
                        ? 'from-[#78350F] to-[#D97706]'
                        : 'from-[#064E3B] to-[#059669]';
                  const Icon = isRetiro
                    ? Ticket
                    : p.mode === 'own_car'
                      ? Car
                      : p.mode === 'peer_car'
                        ? Users
                        : Bus;

                  return (
                    <div
                      key={p.id}
                      className="rounded-3xl bg-white border border-slate-200 shadow-card overflow-hidden"
                    >
                      <div
                        className={`bg-gradient-to-r ${headerBg} text-white px-4 py-3 flex items-center justify-between gap-2`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Icon className="h-4 w-4 text-pastoral-gold shrink-0" />
                          <span className="text-xs font-black truncate">
                            {p.eventTitle || 'Permiso ESFER'}
                          </span>
                        </div>
                        <span className="font-mono text-xs font-black bg-white/15 px-2.5 py-0.5 rounded-full shrink-0">
                          {p.permitCode}
                        </span>
                      </div>

                      <div className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-base font-black text-slate-900 truncate">
                              {p.studentName}
                            </div>
                            <div className="text-xs font-semibold text-slate-500">
                              {isRetiro
                                ? p.participantType === 'adult'
                                  ? `Pase de Participante · ${p.participantProfile || 'Mayor de edad'}`
                                  : `Pase y Permiso · ${p.plantel || ''}`
                                : `${getTransportModeMeta(p.mode).shortLabel}${p.plate ? ` · ${p.plate}` : ''}`}
                            </div>
                          </div>
                          {isPending ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-1 text-[10px] font-black shrink-0">
                              <Clock className="h-3 w-3" />
                              <span>En revisión</span>
                            </span>
                          ) : isRejected ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 px-2.5 py-1 text-[10px] font-black shrink-0">
                              <XCircle className="h-3 w-3" />
                              <span>Rechazado</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-1 text-[10px] font-black shrink-0">
                              <ShieldCheck className="h-3 w-3" />
                              <span>Activo</span>
                            </span>
                          )}
                        </div>

                        {!isRetiro && permDates.length > 0 && (
                          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-[11px] font-bold text-emerald-900">
                            Permanencia autorizada: {permDates.join(' · ')}
                          </div>
                        )}

                        {!isPending && !isRejected && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setSelectedItem({ kind: 'permit', data: p })}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white font-black text-xs py-2.5 px-3 shadow-xs"
                            >
                              <QrCode className="h-4 w-4" />
                              <span>Mostrar Pase QR</span>
                            </button>
                            {p.mode === 'own_car' && (
                              <button
                                type="button"
                                onClick={() => openWindshieldPlacardPrint(p)}
                                className="inline-flex items-center gap-1 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-extrabold text-xs px-3 py-2.5"
                              >
                                <Printer className="h-3.5 w-3.5" />
                                <span>Parabrisas</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openSignedTransportLetterPrint(p)}
                              className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs px-3 py-2.5"
                              title="Ver Carta Responsiva PDF"
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Tarjetas de Pases de Acceso Digitales (Familias / Exalumnos) */}
                {accessPasses.map((r) => {
                  const isPending = r.approvalStatus === 'pending';
                  const isRejected = r.approvalStatus === 'rejected';
                  return (
                    <div
                      key={r.id}
                      className="rounded-3xl bg-white border border-slate-200 shadow-card overflow-hidden"
                    >
                      <div className="bg-gradient-to-r from-[#1A235A] to-[#2B3890] text-white px-4 py-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Ticket className="h-4 w-4 text-pastoral-gold shrink-0" />
                          <span className="text-xs font-black truncate">
                            {r.eventTitle || 'Pase de Acceso ESFER'}
                          </span>
                        </div>
                        <span className="font-mono text-xs font-black bg-white/15 px-2.5 py-0.5 rounded-full shrink-0">
                          {r.passCode}
                        </span>
                      </div>

                      <div className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-base font-black text-slate-900 truncate">
                              {r.fullName}
                            </div>
                            <div className="text-xs font-semibold text-slate-500">
                              {r.visitorType || 'Visitante'}
                              {r.studentName ? ` · Alumno: ${r.studentName}` : ''}
                            </div>
                          </div>
                          {isPending ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-1 text-[10px] font-black shrink-0">
                              <Clock className="h-3 w-3" />
                              <span>En revisión</span>
                            </span>
                          ) : isRejected ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 px-2.5 py-1 text-[10px] font-black shrink-0">
                              <XCircle className="h-3 w-3" />
                              <span>Rechazado</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-1 text-[10px] font-black shrink-0">
                              <ShieldCheck className="h-3 w-3" />
                              <span>Aprobado</span>
                            </span>
                          )}
                        </div>

                        {!isPending && !isRejected && (
                          <button
                            type="button"
                            onClick={() => setSelectedItem({ kind: 'access', data: r })}
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white font-black text-xs py-2.5 px-3 shadow-xs"
                          >
                            <QrCode className="h-4 w-4" />
                            <span>Mostrar Pase QR</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Modal Pase en Pantalla Completa */}
      <Modal
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={
          selectedItem?.kind === 'permit'
            ? selectedItem.data?.eventTitle || 'Pase Digital'
            : selectedItem?.data?.eventTitle || 'Pase de Acceso'
        }
        maxWidth="max-w-md"
      >
        {selectedItem?.kind === 'permit' && (
          <TransportPassCard permit={selectedItem.data} />
        )}
        {selectedItem?.kind === 'access' && (
          <AccessPassCard
            registration={selectedItem.data}
            event={{
              title: selectedItem.data.eventTitle,
              date: selectedItem.data.eventDate,
            }}
          />
        )}
      </Modal>
    </div>
  );
}
