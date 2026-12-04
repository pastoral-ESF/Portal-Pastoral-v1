import React, { useState, useEffect, useMemo } from 'react';
import {
  UserPlus,
  Copy,
  ExternalLink,
  QrCode,
  CheckCircle2,
  Power,
  MessageCircle,
  Printer,
  Users,
  Plus,
  Trash2,
  ClipboardList,
  Maximize2,
  X,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { LogoImage } from '../common/LogoImage';
import { buildQrImageUrl } from '../../services/evaluationService';
import {
  registrationService,
  buildRegistrationLink,
  DEFAULT_REGISTRATION_FIELDS,
} from '../../services/registrationService';
import {
  formatPermissionDateLabel,
  buildDefaultPermissionBody,
} from './PrintablePermissionSlip';

const FIELD_TOGGLES = [
  { key: 'askPlantel', label: 'Plantel (Glandorff · Kennedy · Cordilleras)' },
  { key: 'askAge', label: 'Edad (años)' },
  { key: 'askAudience', label: 'Perfil (Alumno, Familia, Docente...)' },
  { key: 'askLevel', label: 'Nivel educativo (Preescolar a Prepa)' },
  { key: 'askGradeGroup', label: 'Grado y Grupo / Área' },
  { key: 'askMjsGroup', label: 'Asociación del MJS (ads, PDB, Grumis...)' },
  { key: 'askPhone', label: 'Teléfono / WhatsApp' },
  { key: 'askEmail', label: 'Correo electrónico' },
  { key: 'askEmergencyPhone', label: 'Contacto y teléfono de emergencia' },
  { key: 'askMedicalNotes', label: 'Alergias o indicaciones médicas' },
  { key: 'askShirtSize', label: 'Talla de playera' },
  { key: 'trackPermission', label: 'Controlar "Permiso firmado" en lista' },
  { key: 'trackPayment', label: 'Controlar "Cuota / Pago" en lista' },
];

export function EventRegistrationModal({
  open,
  event,
  config,
  onClose,
  onSaveConfig,
  onPrintQrPoster,
  onPrintPermissionSlip,
  onOpenCenter,
  onToast,
}) {
  const [enabled, setEnabled] = useState(true);
  const [maxCapacity, setMaxCapacity] = useState('');
  const [deadline, setDeadline] = useState('');
  const [instructions, setInstructions] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [fields, setFields] = useState(DEFAULT_REGISTRATION_FIELDS);
  const [permissionConfig, setPermissionConfig] = useState({
    customTitle: 'AUTORIZACIÓN DEL PADRE, MADRE O TUTOR',
    customBody: '',
    extraNote: '',
  });
  const [customQuestions, setCustomQuestions] = useState([]);
  const [newQuestionLabel, setNewQuestionLabel] = useState('');
  const [registrations, setRegistrations] = useState([]);
  const [loadingRegs, setLoadingRegs] = useState(false);
  const [projectorOpen, setProjectorOpen] = useState(false);

  useEffect(() => {
    if (!open || !event) return;
    setEnabled(config?.enabled ?? true);
    setMaxCapacity(config?.maxCapacity ? String(config.maxCapacity) : '');
    setDeadline(config?.deadline || '');
    setInstructions(config?.instructions || '');
    setExternalUrl(config?.externalUrl || '');
    setFields({ ...DEFAULT_REGISTRATION_FIELDS, ...(config?.fields || {}) });
    const defaultBody = buildDefaultPermissionBody({
      eventTitle: event.title,
      dateText: config?.permissionConfig?.dateText || formatPermissionDateLabel(event.date),
      locationText:
        config?.permissionConfig?.locationText ||
        event.location ||
        `Plantel ${event.plantel || 'General'}`,
      plantel: event.plantel || 'General',
    });
    setPermissionConfig({
      customTitle:
        config?.permissionConfig?.customTitle || 'AUTORIZACIÓN DEL PADRE, MADRE O TUTOR',
      customBody: config?.permissionConfig?.customBody || defaultBody,
      extraNote: config?.permissionConfig?.extraNote || '',
    });
    setCustomQuestions(Array.isArray(config?.customQuestions) ? config.customQuestions : []);
    setNewQuestionLabel('');

    setLoadingRegs(true);
    registrationService
      .listEventRegistrations(event.id)
      .then((list) => setRegistrations(list))
      .catch(() => setRegistrations([]))
      .finally(() => setLoadingRegs(false));
  }, [open, event, config]);

  const registrationUrl = useMemo(
    () => (event ? buildRegistrationLink(event.id) : ''),
    [event]
  );

  if (!open || !event) return null;

  const toggleField = (key) => {
    setFields((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const addCustomQuestion = () => {
    const clean = newQuestionLabel.trim();
    if (!clean) return;
    setCustomQuestions((prev) => [
      ...prev,
      { id: `cq-${Date.now()}`, label: clean, required: true },
    ]);
    setNewQuestionLabel('');
  };

  const removeCustomQuestion = (id) => {
    setCustomQuestions((prev) => prev.filter((q) => q.id !== id));
  };

  const buildConfigPayload = () => ({
    enabled,
    maxCapacity: Number(maxCapacity) > 0 ? Number(maxCapacity) : 0,
    deadline: deadline || '',
    instructions: instructions.trim(),
    externalUrl: externalUrl.trim(),
    fields,
    permissionConfig: fields.trackPermission ? permissionConfig : null,
    customQuestions,
  });

  const ensureSavedBeforeShare = () => {
    if (!config?.enabled && enabled && onSaveConfig) {
      onSaveConfig(event.id, buildConfigPayload());
    }
  };

  const handleSave = () => {
    onSaveConfig(event.id, buildConfigPayload());
    if (onToast) {
      onToast(
        enabled
          ? 'Inscripción guardada y abierta para participantes'
          : 'Inscripción cerrada para este evento'
      );
    }
  };

  const copyText = async (text, label = 'Enlace de inscripción copiado') => {
    ensureSavedBeforeShare();
    try {
      await navigator.clipboard.writeText(text);
      if (onToast) onToast(label, 'success');
    } catch {
      if (onToast) onToast('No se pudo copiar automáticamente; cópialo manualmente.', 'info');
    }
  };

  const shareUrl = externalUrl.trim() || registrationUrl;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `¡Hola! Te compartimos el enlace de inscripción para *${event.title}* — Pastoral ESFER Salesianos:\n${shareUrl}`
  )}`;

  const capNum = Number(maxCapacity) || 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Inscripción al Evento (Registro, Cupo y QR)"
      subtitle={`${event.title} · ${event.date || ''} · Plantel ${event.plantel || 'General'}`}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        {/* Estado Abierto / Cerrado */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`h-10 w-10 rounded-xl flex items-center justify-center ${
                enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
              }`}
            >
              <Power className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-slate-900">
                {enabled ? 'Inscripciones Abiertas' : 'Inscripciones Cerradas'}
              </div>
              <p className="text-xs text-slate-500">
                {enabled
                  ? 'Visible con botón "Inscribirme" en el Calendario Público y por enlace/QR.'
                  : 'Nadie podrá registrarse hasta que vuelvas a abrirlo.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEnabled((prev) => !prev)}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold transition-colors ${
              enabled
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-slate-700 hover:bg-slate-800 text-white'
            }`}
          >
            {enabled ? 'Abierto (Clic para cerrar)' : 'Cerrado (Clic para abrir)'}
          </button>
        </div>

        {/* 1. Cupo, fecha límite e indicaciones */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-extrabold text-slate-600 uppercase mb-1">
              Cupo máximo (vacío = ilimitado)
            </label>
            <input
              type="number"
              min="0"
              value={maxCapacity}
              onChange={(e) => setMaxCapacity(e.target.value)}
              placeholder="Ej. 60"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold focus:outline-none focus:border-pastoral"
            />
          </div>
          <div>
            <label className="block text-[11px] font-extrabold text-slate-600 uppercase mb-1">
              Fecha límite de registro (opcional)
            </label>
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold focus:outline-none focus:border-pastoral"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-extrabold text-slate-600 uppercase mb-1">
            Indicaciones o requisitos visibles al inscribirse (opcional)
          </label>
          <textarea
            rows={2}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Ej. Traer permiso firmado, botella de agua y playera del MJS..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-pastoral"
          />
        </div>

        {/* 2. Campos a solicitar */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-pastoral" />
            <span>Datos que pedirá el formulario (Nombre completo siempre obligatorio)</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {FIELD_TOGGLES.map((item) => (
              <label
                key={item.key}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
                  fields[item.key]
                    ? 'bg-pastoral/5 border-pastoral/30 text-pastoral-deep'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <input
                  type="checkbox"
                  checked={Boolean(fields[item.key])}
                  onChange={() => toggleField(item.key)}
                  className="rounded border-slate-300 text-pastoral focus:ring-pastoral"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          {/* Configuración e impresión del Formato de Permiso cuando está activo */}
          {fields.trackPermission && (
            <div className="rounded-2xl bg-sky-50/70 border border-sky-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-sky-900">
                    Formato de Permiso de Padres y Tutores (Edición libre)
                  </div>
                  <p className="text-[11px] text-sky-800/80">
                    Edita libremente el título y texto. Usa <code className="font-bold">{'{TUTOR}'}</code> y{' '}
                    <code className="font-bold">{'{ALUMNO}'}</code> donde van las líneas o datos prellenados.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setPermissionConfig((p) => ({
                        ...p,
                        customTitle: 'AUTORIZACIÓN DEL PADRE, MADRE O TUTOR',
                        customBody: buildDefaultPermissionBody({
                          eventTitle: event.title,
                          dateText: formatPermissionDateLabel(event.date),
                          locationText: event.location || `Plantel ${event.plantel || 'General'}`,
                          plantel: event.plantel || 'General',
                        }),
                      }))
                    }
                    className="rounded-xl border border-sky-300 bg-white hover:bg-sky-100 text-sky-800 px-2.5 py-2 text-[11px] font-bold"
                  >
                    Restaurar base
                  </button>
                  {onPrintPermissionSlip && (
                    <button
                      type="button"
                      onClick={() =>
                        onPrintPermissionSlip({
                          copies: 2,
                          eventTitle: event.title,
                          plantel: event.plantel || 'General',
                          customTitle: permissionConfig.customTitle,
                          customBody: permissionConfig.customBody,
                          extraNote: permissionConfig.extraNote || instructions,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white px-3.5 py-2 text-xs font-extrabold shadow-sm"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Imprimir Permiso (2 por hoja)</span>
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-sky-900 uppercase mb-1">
                  Título del permiso
                </label>
                <input
                  type="text"
                  value={permissionConfig.customTitle}
                  onChange={(e) =>
                    setPermissionConfig((p) => ({ ...p, customTitle: e.target.value }))
                  }
                  placeholder="AUTORIZACIÓN DEL PADRE, MADRE O TUTOR"
                  className="w-full rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs font-bold focus:outline-none focus:border-pastoral"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-sky-900 uppercase mb-1">
                  Texto completo del permiso (100% editable)
                </label>
                <textarea
                  rows={5}
                  value={permissionConfig.customBody}
                  onChange={(e) =>
                    setPermissionConfig((p) => ({ ...p, customBody: e.target.value }))
                  }
                  placeholder="Redacta aquí el texto completo del permiso..."
                  className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs leading-relaxed focus:outline-none focus:border-pastoral"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-sky-900 uppercase mb-1">
                  Indicaciones extra al pie del permiso (opcional: horario, costo, qué llevar)
                </label>
                <input
                  type="text"
                  value={permissionConfig.extraNote}
                  onChange={(e) =>
                    setPermissionConfig((p) => ({ ...p, extraNote: e.target.value }))
                  }
                  placeholder="Ej. Horario 8:00 a 14:00 h · Traer lunch, agua y ropa cómoda"
                  className="w-full rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs focus:outline-none focus:border-pastoral"
                />
              </div>
            </div>
          )}

          {/* Preguntas personalizadas extra */}
          <div className="pt-2 space-y-2">
            <div className="text-[11px] font-extrabold text-slate-600 uppercase">
              Preguntas extra personalizadas (opcional)
            </div>
            {customQuestions.map((cq) => (
              <div
                key={cq.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                <span className="truncate">{cq.label}</span>
                <button
                  type="button"
                  onClick={() => removeCustomQuestion(cq.id)}
                  className="text-slate-400 hover:text-rose-600 p-1"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newQuestionLabel}
                onChange={(e) => setNewQuestionLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomQuestion();
                  }
                }}
                placeholder="Ej. ¿Requieres transporte escolar? / ¿Asistirá con acompañante?"
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs focus:bg-white focus:outline-none focus:border-pastoral"
              />
              <button
                type="button"
                onClick={addCustomQuestion}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 text-xs font-bold"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Agregar</span>
              </button>
            </div>
          </div>

          {/* Modo híbrido opcional (Google Forms externo) */}
          <div className="pt-2">
            <label className="block text-[11px] font-extrabold text-slate-500 uppercase mb-1">
              Enlace externo opcional (Google Forms) — déjalo vacío para usar el registro del Portal
            </label>
            <input
              type="url"
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
              placeholder="https://forms.gle/..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:bg-white focus:outline-none focus:border-pastoral"
            />
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-4 py-2 text-xs font-extrabold shadow-sm"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Guardar configuración de inscripción</span>
            </button>
          </div>
        </div>

        {/* QR y Enlace */}
        <div className="rounded-3xl bg-gradient-to-br from-emerald-800 via-teal-800 to-pastoral-deep text-white p-5 space-y-4">
          <div className="flex flex-col sm:flex-row items-center gap-5">
            <div className="bg-white p-2.5 rounded-2xl shadow-lg shrink-0">
              <img
                src={buildQrImageUrl(shareUrl, 200)}
                alt="Código QR de inscripción"
                className="h-32 w-32 object-contain"
              />
            </div>
            <div className="flex-1 space-y-2.5 text-center sm:text-left min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-bold text-emerald-200">
                <QrCode className="h-3.5 w-3.5" />
                <span>Enlace y QR de Inscripción</span>
              </div>
              <p className="text-xs text-emerald-50/90 leading-relaxed">
                Comparte este enlace o código QR para que alumnos, familias o docentes se registren
                sin iniciar sesión.
              </p>
              <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                <button
                  type="button"
                  onClick={() => copyText(shareUrl)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral-gold hover:bg-amber-400 text-pastoral-deep font-extrabold text-xs px-3.5 py-2"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copiar enlace</span>
                </button>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => ensureSavedBeforeShare()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white font-extrabold text-xs px-3.5 py-2"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => ensureSavedBeforeShare()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs px-3.5 py-2"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Probar</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    ensureSavedBeforeShare();
                    setProjectorOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white text-emerald-900 hover:bg-emerald-50 font-black text-xs px-3.5 py-2 shadow-sm"
                  title="Proyectar el código QR en pantalla completa para que todos escaneen en vivo"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Proyectar QR</span>
                </button>
                {onPrintQrPoster && (
                  <button
                    type="button"
                    onClick={() =>
                      onPrintQrPoster({
                        mode: 'registration',
                        eventTitle: event.title,
                        eventDate: event.date || '',
                        plantel: event.plantel || 'General',
                        url: shareUrl,
                        maxCapacity: capNum,
                        deadline: deadline || '',
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white text-pastoral-deep hover:bg-amber-50 font-extrabold text-xs px-3.5 py-2 shadow-sm"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Cartel QR</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Resumen en vivo de inscritos */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <UserPlus className="h-5 w-5 text-emerald-600" />
            <div>
              <div className="text-sm font-extrabold text-slate-900">
                {loadingRegs
                  ? 'Cargando inscritos...'
                  : capNum > 0
                  ? `${registrations.length} / ${capNum} lugares ocupados`
                  : `${registrations.length} persona(s) inscrita(s)`}
              </div>
              <div className="text-xs text-slate-500">
                Gestiona pase de lista, permisos, pagos y exportación en Inscripciones.
              </div>
            </div>
          </div>

          {onOpenCenter && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCenter(event.id);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral/10 hover:bg-pastoral text-pastoral hover:text-white px-3.5 py-2 text-xs font-extrabold transition-colors"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>Ver lista y pase de lista</span>
            </button>
          )}
        </div>
      </div>

      {/* Modo Proyector a Pantalla Completa para inscripciones en vivo */}
      {projectorOpen && (
        <div className="fixed inset-0 z-[100] bg-gradient-to-br from-emerald-900 via-teal-800 to-pastoral-deep text-white flex flex-col justify-between p-6 sm:p-10 overflow-y-auto">
          <div className="flex items-center justify-between gap-4">
            <div className="inline-flex items-center gap-3 bg-white rounded-full px-4 py-2 shadow-md">
              <LogoImage type="esfer" className="h-8 w-auto" />
              <span className="h-5 w-px bg-slate-200" />
              <LogoImage type="pastoral" className="h-8 w-auto" />
            </div>
            <button
              type="button"
              onClick={() => setProjectorOpen(false)}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 px-4 py-2 text-sm font-extrabold text-white transition-colors"
            >
              <X className="h-4 w-4" />
              <span>Cerrar proyector</span>
            </button>
          </div>

          <div className="my-auto py-6 flex flex-col lg:flex-row items-center justify-center gap-8 lg:gap-14 max-w-6xl mx-auto w-full">
            <div className="bg-white p-6 rounded-[32px] shadow-2xl border-4 border-emerald-300 shrink-0">
              <img
                src={buildQrImageUrl(shareUrl, 420)}
                alt="Código QR de inscripción en pantalla completa"
                className="h-64 w-64 sm:h-80 sm:w-80 lg:h-96 lg:w-96 object-contain"
              />
            </div>

            <div className="text-center lg:text-left space-y-4 max-w-xl">
              <span className="inline-block rounded-full bg-emerald-300 text-emerald-950 px-4 py-1 text-xs font-black uppercase tracking-widest">
                ¡Regístrate y participa! · Sin iniciar sesión
              </span>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black leading-tight">
                {event.title}
              </h2>
              <p className="text-sm sm:text-base text-emerald-100">
                Plantel {event.plantel || 'General'}
                {event.date ? ` · ${event.date}` : ''}
                {capNum > 0 ? ` · Cupo: ${capNum} lugares` : ''}
              </p>
              <div className="text-xs text-emerald-200/80 break-all pt-1">{shareUrl}</div>
            </div>
          </div>

          <div className="text-center text-xs font-bold text-emerald-200/80">
            Departamento de Pastoral · ESFER Salesianos Chihuahua
          </div>
        </div>
      )}
    </Modal>
  );
}
