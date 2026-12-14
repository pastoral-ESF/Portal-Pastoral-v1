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
import { passLookupService } from '../../services/passLookupService';
import {
  getDevicePassRefs,
  saveDevicePassRef,
  clearDevicePassRefs,
  normalizeContactForLookup,
  normalizeFolioForLookup,
} from '../../utils/cryptoHelpers';

export function PublicMyPassesView({ portalSettings = null, onGoHome }) {
  const [contactInput, setContactInput] = useState(''); // correo o teléfono (10 dígitos)
  const [folioInput, setFolioInput] = useState('');

  const [walletRefs, setWalletRefs] = useState(() => getDevicePassRefs());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [transportPermits, setTransportPermits] = useState([]);
  const [accessPasses, setAccessPasses] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null); // { kind: 'permit' | 'access', data }

  const loadFromDeviceRefs = async (refsList) => {
    const refs = Array.isArray(refsList) ? refsList : [];
    if (refs.length === 0) {
      setTransportPermits([]);
      setAccessPasses([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const results = await Promise.all(
        refs.map(async (ref) => {
          try {
            if (ref.kind === 'permit') {
              const p = await transportPermitService.getPermitById(ref.id);
              return p ? { kind: 'permit', data: p } : null;
            }
            const r = await registrationService.getRegistrationById(ref.id);
            return r ? { kind: 'registration', data: r } : null;
          } catch {
            return null;
          }
        })
      );

      const nextPermits = [];
      const nextAccess = [];
      results.filter(Boolean).forEach((item) => {
        if (item.kind === 'permit') {
          nextPermits.push(item.data);
        } else if (item.data?.passCode || item.data?.isAccessPass) {
          nextAccess.push(item.data);
        }
      });

      setTransportPermits(nextPermits);
      setAccessPasses(nextAccess);
    } catch {
      setError('No se pudieron cargar tus pases guardados en este dispositivo.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (walletRefs.length > 0) {
      loadFromDeviceRefs(walletRefs);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRecoverSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const normContact = normalizeContactForLookup(contactInput);
    const normFolio = normalizeFolioForLookup(folioInput);

    if (!normContact || (!normContact.includes('@') && normContact.length < 10)) {
      setError('Escribe tu correo completo o tu teléfono celular a 10 dígitos.');
      return;
    }
    if (normFolio.length < 5) {
      setError('Escribe el folio completo de tu pase (ej. TR-12345 o ESFER-12345).');
      return;
    }

    setLoading(true);
    try {
      const found = await passLookupService.findPassByContactAndFolio(contactInput, folioInput);
      if (!found || !found.data?.id) {
        setError(
          'No encontramos ese pase. Verifica el dato o escribe a Pastoral para que te reenviemos tu pase.'
        );
        return;
      }

      const updatedRefs = saveDevicePassRef({
        kind: found.kind === 'permit' ? 'permit' : 'registration',
        id: found.data.id,
      });
      setWalletRefs(updatedRefs);
      await loadFromDeviceRefs(updatedRefs);
      setContactInput('');
      setFolioInput('');
    } catch {
      setError('No se pudo consultar el pase en este momento. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  const handleClearDeviceWallet = () => {
    clearDevicePassRefs();
    setWalletRefs([]);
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
            Tus pases generados en este celular se guardan automáticamente aquí. También puedes
            recuperar un pase usando tu correo o teléfono y su folio.
          </p>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 -mt-5 space-y-5">
        {/* Lista de pases en este dispositivo */}
        {walletRefs.length > 0 && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold uppercase text-slate-400">
                  Cartera en este dispositivo
                </div>
                <div className="text-xs sm:text-sm font-black text-slate-900">
                  {loading
                    ? 'Actualizando pases...'
                    : `${totalFound} pase${totalFound === 1 ? '' : 's'} disponible${totalFound === 1 ? '' : 's'}`}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => loadFromDeviceRefs(walletRefs)}
                  disabled={loading}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 text-xs font-bold"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Actualizar</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearDeviceWallet}
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 py-1.5 text-xs font-bold"
                  title="Limpiar pases guardados en este celular"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Limpiar</span>
                </button>
              </div>
            </div>

            {!loading && totalFound === 0 && (
              <div className="rounded-3xl bg-white border border-slate-200 p-6 text-center space-y-2 shadow-card">
                <p className="text-sm font-black text-slate-800">
                  No encontramos pases vigentes guardados
                </p>
                <p className="text-xs text-slate-500">
                  Usa el formulario de abajo para recuperar un pase con tu correo/teléfono y folio.
                </p>
              </div>
            )}

            {/* Permisos y Cartas Responsivas */}
            {transportPermits.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 px-1">
                  Permisos y Cartas Responsivas ({transportPermits.length})
                </h2>
                {transportPermits.map((p) => {
                  const isRetiro = p.templateType === 'retiro';
                  const isApproved = p.approvalStatus !== 'pending' && p.approvalStatus !== 'rejected';
                  const meta = getTransportModeMeta(p.mode);
                  const permDates = getPermitPermanenceDates(p);
                  const ModeIcon =
                    p.mode === 'bus' || p.retiroTransport === 'bus_esfer'
                      ? Bus
                      : p.mode === 'peer_car'
                        ? Users
                        : Car;

                  return (
                    <div
                      key={p.id}
                      className="rounded-3xl bg-white border border-slate-200 p-4 shadow-card space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 px-2.5 py-0.5 text-[10px] font-black">
                              <ModeIcon className="h-3 w-3" />
                              {isRetiro
                                ? p.retiroTransport === 'bus_esfer'
                                  ? 'Transporte ESFER'
                                  : p.participantType === 'adult'
                                    ? 'Mayor de edad'
                                    : 'Permiso Pastoral'
                                : meta.shortLabel}
                            </span>
                            <span className="rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-mono font-black">
                              {p.permitCode}
                            </span>
                            {p.approvalStatus === 'pending' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-black">
                                <Clock className="h-3 w-3" /> En revisión
                              </span>
                            ) : p.approvalStatus === 'rejected' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 px-2 py-0.5 text-[10px] font-black">
                                <XCircle className="h-3 w-3" /> No aprobado
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-black">
                                <ShieldCheck className="h-3 w-3" /> Vigente
                              </span>
                            )}
                          </div>
                          <div className="text-base font-black text-slate-900">
                            {p.studentName}
                          </div>
                          <div className="text-xs font-semibold text-slate-500">
                            {p.eventTitle || 'Actividad Pastoral'} · {p.plantel}
                            {p.gradeGroup ? ` (${p.gradeGroup})` : ''}
                          </div>
                          {!isRetiro && (
                            <div className="text-[11px] font-bold text-emerald-800">
                              Permanencia: {permDates.length > 0 ? permDates.join(' · ') : 'No'}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {isApproved && (
                          <button
                            type="button"
                            onClick={() => setSelectedItem({ kind: 'permit', data: p })}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-black text-xs py-2.5 px-3 shadow-xs"
                          >
                            <QrCode className="h-4 w-4" />
                            <span>Abrir Pase QR</span>
                          </button>
                        )}
                        {p.mode === 'own_car' && isApproved && (
                          <button
                            type="button"
                            onClick={() => openWindshieldPlacardPrint(p)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-extrabold text-xs py-2.5 px-3"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            <span>Parabrisas</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openSignedTransportLetterPrint(p, portalSettings?.transportPermits)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs py-2.5 px-3"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>Carta PDF</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {/* Pases de Acceso (Visitantes / Semana Cultural) */}
            {accessPasses.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 px-1">
                  Pases de Acceso a Eventos ({accessPasses.length})
                </h2>
                {accessPasses.map((r) => {
                  const isApproved = r.approvalStatus !== 'pending' && r.approvalStatus !== 'rejected';
                  return (
                    <div
                      key={r.id}
                      className="rounded-3xl bg-white border border-slate-200 p-4 shadow-card space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 px-2.5 py-0.5 text-[10px] font-black">
                              <Ticket className="h-3 w-3" />
                              {r.visitorType || 'Pase de Acceso'}
                            </span>
                            <span className="rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-mono font-black">
                              {r.passCode}
                            </span>
                            {r.approvalStatus === 'pending' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-black">
                                <Clock className="h-3 w-3" /> En revisión
                              </span>
                            ) : r.approvalStatus === 'rejected' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 px-2 py-0.5 text-[10px] font-black">
                                <XCircle className="h-3 w-3" /> No aprobado
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-black">
                                <ShieldCheck className="h-3 w-3" /> Vigente
                              </span>
                            )}
                          </div>
                          <div className="text-base font-black text-slate-900">{r.fullName}</div>
                          <div className="text-xs font-semibold text-slate-500">
                            {r.eventTitle || 'Evento ESFER'}
                            {r.studentName ? ` · Familiar de ${r.studentName}` : ''}
                          </div>
                        </div>
                      </div>

                      {isApproved && (
                        <button
                          type="button"
                          onClick={() => setSelectedItem({ kind: 'access', data: r })}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-black text-xs py-2.5 px-3 shadow-xs"
                        >
                          <QrCode className="h-4 w-4" />
                          <span>Abrir Pase QR con Foto</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </section>
            )}
          </div>
        )}

        {/* Recuperación segura con contacto + folio */}
        <form
          onSubmit={handleRecoverSubmit}
          className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-card space-y-4"
        >
          <div className="space-y-1">
            <h2 className="text-sm sm:text-base font-black text-slate-900">
              {walletRefs.length > 0
                ? 'Agregar otro pase o recuperar desde otro celular'
                : 'Recuperar mi pase'}
            </h2>
            <p className="text-xs text-slate-500">
              Ingresa el <strong>correo o teléfono completo (10 dígitos)</strong> que registraste
              junto con el <strong>folio</strong> que llegó en tu confirmación.
            </p>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="block text-xs font-extrabold text-slate-700 uppercase">
                Correo o teléfono (10 dígitos) registrado *
              </label>
              <input
                type="text"
                required
                value={contactInput}
                onChange={(e) => setContactInput(e.target.value)}
                placeholder="correo@gmail.com  ó  6141234567"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:border-pastoral"
              />
            </div>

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
          </div>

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
            <span>{loading ? 'Buscando pase...' : 'Abrir Mi Pase'}</span>
          </button>

          <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-3 flex items-start gap-2 text-[11px] text-indigo-900">
            <Smartphone className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
            <span>
              <strong>Tip estilo Wallet:</strong> guarda esta página en la pantalla de inicio de
              tu celular (<em>Compartir → Agregar a inicio</em>) para abrir tus pases en 1 toque.
            </span>
          </div>
        </form>
      </main>

      {/* Modal Pase Completo */}
      <Modal
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={
          selectedItem?.kind === 'permit'
            ? `Pase Digital · ${selectedItem.data?.studentName || ''}`
            : `Pase de Acceso · ${selectedItem?.data?.fullName || ''}`
        }
        maxWidth="max-w-md"
      >
        {selectedItem?.kind === 'permit' && <TransportPassCard permit={selectedItem.data} />}
        {selectedItem?.kind === 'access' && (
          <AccessPassCard
            record={selectedItem.data}
            eventTitle={selectedItem.data?.eventTitle || ''}
          />
        )}
      </Modal>
    </div>
  );
}
