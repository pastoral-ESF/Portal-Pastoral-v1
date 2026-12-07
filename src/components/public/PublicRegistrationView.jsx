import React, { useState, useEffect, useMemo } from 'react';
import {
  CheckCircle2,
  Send,
  Lock,
  Sparkles,
  Calendar,
  MapPin,
  Clock,
  ExternalLink,
  Users,
  AlertCircle,
  Printer,
} from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import { EVALUATION_AUDIENCE_OPTIONS } from '../../constants/config';
import {
  registrationService,
  DEFAULT_REGISTRATION_FIELDS,
  REGISTRATION_LEVEL_OPTIONS,
  REGISTRATION_MJS_OPTIONS,
  SHIRT_SIZE_OPTIONS,
} from '../../services/registrationService';
import { automationService } from '../../services/automationService';
import { formatPermissionDateLabel } from '../backstage/PrintablePermissionSlip';
import { PublicAccessPassFormView } from './PublicAccessPassFormView';

const PLANTEL_OPTIONS = [
  'Glandorff',
  'Kennedy',
  'Cordilleras',
  'TSJB (Templo San Juan Bosco)',
  'Otro / Invitado',
];

export function PublicRegistrationView({
  event,
  config,
  portalSettings = null,
  onPrintPermissionSlip,
  syncing = false,
}) {
  const fields = useMemo(
    () => ({ ...DEFAULT_REGISTRATION_FIELDS, ...(config?.fields || {}) }),
    [config]
  );

  const customQuestions = useMemo(
    () => (Array.isArray(config?.customQuestions) ? config.customQuestions.filter((q) => q.label?.trim()) : []),
    [config]
  );

  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [plantel, setPlantel] = useState(() => {
    if (event?.plantel && ['Glandorff', 'Kennedy', 'Cordilleras'].includes(event.plantel)) {
      return event.plantel;
    }
    return '';
  });
  const [audience, setAudience] = useState('Alumno');
  const [level, setLevel] = useState('');
  const [gradeGroup, setGradeGroup] = useState('');
  const [participatesMjs, setParticipatesMjs] = useState(''); // 'Sí' | 'No'
  const [mjsGroup, setMjsGroup] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [medicalNotes, setMedicalNotes] = useState('');
  const [shirtSize, setShirtSize] = useState('');
  const [customAnswers, setCustomAnswers] = useState({});

  const [currentCount, setCurrentCount] = useState(0);
  const [loadingCount, setLoadingCount] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [closeHint, setCloseHint] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!event?.id) {
      setLoadingCount(false);
      return;
    }
    setLoadingCount(true);
    registrationService
      .listEventRegistrations(event.id)
      .then((list) => setCurrentCount(list.length))
      .catch(() => setCurrentCount(0))
      .finally(() => setLoadingCount(false));
  }, [event?.id]);

  const maxCapacity = Number(config?.maxCapacity || 0);
  const isFull = maxCapacity > 0 && currentCount >= maxCapacity;
  const todayIso = new Date().toISOString().slice(0, 10);
  const isExpired = Boolean(config?.deadline && config.deadline < todayIso);

  const levelOptions = useMemo(() => {
    if (String(audience || '').trim().toLowerCase() === 'alumno') {
      return REGISTRATION_LEVEL_OPTIONS.filter((l) => l !== 'General / Transversal');
    }
    return REGISTRATION_LEVEL_OPTIONS;
  }, [audience]);

  useEffect(() => {
    if (level && !levelOptions.includes(level)) {
      setLevel('');
    }
  }, [level, levelOptions]);

  // Modalidad especial: Pase de Acceso Digital con Foto, QR y Código de Barras
  if (event && config?.enabled && !isFull && !isExpired && config?.accessPass?.enabled) {
    return (
      <PublicAccessPassFormView
        event={event}
        config={config}
        portalSettings={portalSettings}
      />
    );
  }

  // Mientras se sincroniza Firestore en el primer acceso desde un celular nuevo
  if (syncing && (!event || !config?.enabled)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-2">
            <LogoImage type="esfer" className="h-7 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-7 w-auto" />
          </div>
          <div className="h-10 w-10 rounded-full border-4 border-emerald-600/20 border-t-emerald-600 animate-spin mx-auto" />
          <h1 className="text-lg font-black text-slate-900">Cargando inscripción...</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Un momento por favor, estamos conectando con el Portal Pastoral.
          </p>
        </div>
      </div>
    );
  }

  // Evento no encontrado o inscripción cerrada
  if (!event || !config?.enabled) {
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
          <h1 className="text-xl font-black text-slate-900">
            {!event ? 'Evento no encontrado' : 'Inscripciones cerradas'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {!event
              ? 'El enlace de inscripción no corresponde a un evento activo o tu conexión tardó en responder.'
              : `El registro para "${event.title}" se encuentra cerrado por el Departamento de Pastoral.`}
          </p>
          {!event && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-5 py-2.5 shadow-sm transition-colors"
            >
              Reintentar conexión
            </button>
          )}
          <p className="text-xs font-semibold text-slate-400">
            Ya puedes cerrar esta ventana.
          </p>
        </div>
      </div>
    );
  }

  // Modo híbrido: redirección a enlace externo (ej. Google Forms)
  if (config.externalUrl && String(config.externalUrl).trim()) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3F4DAE] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white p-8 shadow-2xl text-center space-y-5">
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-2">
            <LogoImage type="esfer" className="h-6 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-6 w-auto" />
          </div>
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-pastoral/10 text-pastoral px-3 py-1 text-[11px] font-extrabold uppercase">
              Registro Externo
            </span>
            <h1 className="text-xl font-black text-slate-900">{event.title}</h1>
            {config.instructions && (
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {config.instructions}
              </p>
            )}
          </div>
          <a
            href={config.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-black text-sm py-3.5 shadow-md transition-colors"
          >
            <span>Abrir formulario de inscripción</span>
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </div>
    );
  }

  // Cupo lleno o fecha límite vencida
  if (!submittedRecord && (isFull || isExpired)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-2">
            <LogoImage type="esfer" className="h-7 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-7 w-auto" />
          </div>
          <div className="h-12 w-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-black text-slate-900">
            {isFull ? 'Cupo completo' : 'Fecha límite de registro vencida'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {isFull
              ? `Se alcanzó el límite de ${maxCapacity} lugares para "${event.title}". Acércate al Departamento de Pastoral si necesitas información adicional.`
              : `El plazo de inscripción para "${event.title}" cerró el ${config.deadline}.`}
          </p>
          <p className="text-xs font-semibold text-slate-400">
            Ya puedes cerrar esta ventana.
          </p>
        </div>
      </div>
    );
  }

  // Confirmación tras inscribirse
  if (submittedRecord) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3F4DAE] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white p-8 shadow-2xl text-center space-y-5">
          <div className="h-16 w-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-black text-slate-900">¡Inscripción confirmada!</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              <strong>{submittedRecord.fullName}</strong> quedó registrado(a) para{' '}
              <strong>{event.title}</strong>.
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-left text-xs text-slate-700 space-y-1.5">
            {event.date && (
              <div>
                <strong>Fecha:</strong> {event.date}
                {event.startTime ? ` · ${event.startTime}` : ''}
              </div>
            )}
            {event.location && (
              <div>
                <strong>Lugar:</strong> {event.location}
              </div>
            )}
            {submittedRecord.plantel && (
              <div>
                <strong>Plantel:</strong> {submittedRecord.plantel}
              </div>
            )}
            {submittedRecord.mjsGroup && (
              <div>
                <strong>Asociación MJS:</strong> {submittedRecord.mjsGroup}
              </div>
            )}
          </div>
          <div className="rounded-2xl bg-pastoral/5 border border-pastoral/15 px-4 py-3 text-center space-y-1">
            <div className="text-xs font-semibold text-pastoral-deep italic">
              «La caridad es paciente, la caridad es benigna»
            </div>
            <div className="text-[11px] font-extrabold text-pastoral tracking-wide">
              ESFER Salesianos
            </div>
          </div>
          {fields.trackPermission && onPrintPermissionSlip && (
            <button
              type="button"
              onClick={() => {
                const perm = config?.permissionConfig || {};
                const gradeInfo = [
                  submittedRecord.plantel,
                  submittedRecord.level,
                  submittedRecord.gradeGroup,
                ]
                  .filter(Boolean)
                  .join(' · ');
                onPrintPermissionSlip({
                  copies: 1,
                  eventTitle: event.title,
                  plantel: event.plantel || 'General',
                  dateText: perm.dateText || formatPermissionDateLabel(event.date),
                  locationText:
                    perm.locationText || event.location || `Plantel ${event.plantel || 'General'}`,
                  customTitle: perm.customTitle || 'AUTORIZACIÓN DEL PADRE, MADRE O TUTOR',
                  customBody: perm.customBody || '',
                  extraNote: perm.extraNote || config?.instructions || '',
                  studentName: submittedRecord.fullName || '',
                  parentName: submittedRecord.emergencyContact || '',
                  gradeInfo,
                  contactPhone: submittedRecord.emergencyPhone || submittedRecord.phone || '',
                  medicalNotes: submittedRecord.medicalNotes || '',
                  dateSigned: new Date().toLocaleDateString('es-MX', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  }),
                });
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm py-3 shadow-sm transition-colors"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimir / Guardar mi Permiso prellenado</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              window.close();
              setCloseHint(true);
            }}
            className="w-full rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-extrabold text-sm py-3 transition-colors"
          >
            Cerrar ventana
          </button>
          {closeHint && (
            <p className="text-xs font-semibold text-slate-500">
              Tu registro quedó guardado. Ya puedes cerrar esta pestaña.
            </p>
          )}
        </div>
      </div>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError('Por favor escribe tu nombre completo.');
      return;
    }
    if (fields.askAge && (!String(age).trim() || Number(age) <= 0)) {
      setError('Por favor indica tu edad.');
      return;
    }
    if (fields.askPlantel && !plantel) {
      setError('Por favor selecciona tu plantel.');
      return;
    }
    if (fields.askAudience && !audience) {
      setError('Por favor selecciona tu perfil.');
      return;
    }
    if (fields.askLevel && !level) {
      setError('Por favor selecciona tu nivel educativo.');
      return;
    }
    if (fields.askGradeGroup && !gradeGroup.trim()) {
      setError('Por favor indica tu grado y grupo (o área).');
      return;
    }
    if (fields.askMjsGroup) {
      if (!participatesMjs) {
        setError('Por favor indica si participas en el MJS.');
        return;
      }
      if (participatesMjs === 'Sí' && !mjsGroup) {
        setError('Por favor selecciona tu asociación del MJS.');
        return;
      }
    }
    if (fields.askPhone && !phone.trim()) {
      setError('Por favor proporciona un teléfono o WhatsApp de contacto.');
      return;
    }
    if (fields.askEmail && !email.trim()) {
      setError('Por favor proporciona un correo electrónico.');
      return;
    }
    if (fields.askEmergencyPhone && (!emergencyContact.trim() || !emergencyPhone.trim())) {
      setError('Por favor ingresa el nombre y teléfono de contacto de emergencia.');
      return;
    }
    if (fields.askShirtSize && !shirtSize) {
      setError('Por favor selecciona tu talla de playera.');
      return;
    }
    for (const cq of customQuestions) {
      if (cq.required && !String(customAnswers[cq.id] || '').trim()) {
        setError(`Por favor responde: "${cq.label}"`);
        return;
      }
    }

    setError('');
    setSubmitting(true);
    try {
      const saved = await registrationService.submitRegistration({
        eventId: event.id,
        eventTitle: event.title,
        eventDate: event.date || '',
        eventPlantel: event.plantel || 'General',
        fullName: fullName.trim(),
        age: fields.askAge ? String(age).trim() : '',
        plantel: fields.askPlantel ? plantel : event.plantel || 'General',
        audience: fields.askAudience ? audience : '',
        level: fields.askLevel ? level : '',
        gradeGroup: fields.askGradeGroup ? gradeGroup.trim() : '',
        mjsGroup: fields.askMjsGroup && participatesMjs === 'Sí' ? mjsGroup : '',
        phone: fields.askPhone ? phone.trim() : '',
        email: fields.askEmail ? email.trim() : '',
        emergencyContact: fields.askEmergencyPhone ? emergencyContact.trim() : '',
        emergencyPhone: fields.askEmergencyPhone ? emergencyPhone.trim() : '',
        medicalNotes: fields.askMedicalNotes ? medicalNotes.trim() : '',
        shirtSize: fields.askShirtSize ? shirtSize : '',
        customAnswers: customQuestions.map((cq) => ({
          id: cq.id,
          label: cq.label,
          value: String(customAnswers[cq.id] || '').trim(),
        })),
      });
      setSubmittedRecord(saved);
      // Envío silencioso de confirmación por correo si el participante dejó su email
      if (
        saved?.email &&
        automationService.isConfigured(portalSettings) &&
        portalSettings?.autoEmailRegistrationConfirm !== false
      ) {
        automationService
          .sendRegistrationConfirmation(portalSettings, {
            event: {
              id: event.id,
              title: event.title,
              date: event.date || '',
              startTime: event.startTime || '',
              endTime: event.endTime || '',
              location: event.location || '',
              plantel: event.plantel || 'General',
            },
            registration: saved,
            config: {
              instructions: config?.instructions || '',
              fields,
            },
          })
          .catch(() => {});
      }
    } catch (err) {
      console.error(err);
      setError(
        'No se pudo completar tu inscripción. Verifica tu conexión o avisa al Departamento de Pastoral.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-6 sm:py-10 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Encabezado institucional del evento */}
        <div className="rounded-3xl bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3F4DAE] text-white p-6 sm:p-8 shadow-soft space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 bg-white rounded-full px-3.5 py-1.5 shadow-sm">
              <LogoImage type="esfer" className="h-6 w-auto" />
              <span className="h-4 w-px bg-slate-200" />
              <LogoImage type="pastoral" className="h-6 w-auto" />
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 border border-emerald-300/40 px-3 py-1 text-[11px] font-extrabold text-emerald-200 uppercase tracking-wider">
              <Sparkles className="h-3 w-3" />
              Inscripción Abierta
            </span>
          </div>

          <div>
            <h1 className="text-xl sm:text-2xl font-black leading-snug">{event.title}</h1>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-2 text-xs text-blue-100">
              {event.date && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-pastoral-gold" />
                  {event.date}
                </span>
              )}
              {event.startTime && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-pastoral-cyan" />
                  {event.startTime}
                  {event.endTime ? ` - ${event.endTime}` : ''}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-pastoral-cyan" />
                {event.location ? `${event.location} · ` : ''}Plantel {event.plantel || 'General'}
              </span>
            </div>
            {maxCapacity > 0 && !loadingCount && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-white">
                <Users className="h-3.5 w-3.5 text-pastoral-gold" />
                <span>
                  Lugares disponibles: {Math.max(0, maxCapacity - currentCount)} de {maxCapacity}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Formulario de inscripción */}
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-card space-y-5"
        >
          {config.instructions && (
            <div className="rounded-2xl bg-pastoral/5 border border-pastoral/15 p-4 text-xs sm:text-sm text-pastoral-deep leading-relaxed">
              <strong className="block mb-0.5">Indicaciones importantes:</strong>
              {config.instructions}
            </div>
          )}

          {/* Nombre completo y Edad */}
          <div className={fields.askAge ? 'grid grid-cols-1 sm:grid-cols-12 gap-4' : ''}>
            <div className={fields.askAge ? 'sm:col-span-9' : ''}>
              <label className="block text-sm font-extrabold text-slate-800 mb-1.5">
                Nombre completo <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setError('');
                }}
                placeholder="Ej. María Fernanda López García"
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral"
              />
            </div>

            {fields.askAge && (
              <div className="sm:col-span-3">
                <label className="block text-sm font-extrabold text-slate-800 mb-1.5">
                  Edad <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min="3"
                  max="99"
                  required
                  value={age}
                  onChange={(e) => {
                    setAge(e.target.value);
                    setError('');
                  }}
                  placeholder="Ej. 15"
                  className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral"
                />
              </div>
            )}
          </div>

          {/* Plantel */}
          {fields.askPlantel && (
            <div className="space-y-2">
              <label className="block text-sm font-extrabold text-slate-800">
                Plantel <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PLANTEL_OPTIONS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setPlantel(p);
                      setError('');
                    }}
                    className={`rounded-xl border py-2.5 px-2 text-xs font-extrabold transition-all ${
                      plantel === p
                        ? 'bg-pastoral text-white border-pastoral shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-pastoral/50'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Perfil / Audiencia */}
          {fields.askAudience && (
            <div className="space-y-2">
              <label className="block text-sm font-extrabold text-slate-800">
                Perfil / Participación <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {EVALUATION_AUDIENCE_OPTIONS.map((aud) => (
                  <button
                    key={aud}
                    type="button"
                    onClick={() => {
                      setAudience(aud);
                      setError('');
                    }}
                    className={`rounded-xl border py-2 px-2 text-xs font-bold transition-all ${
                      audience === aud
                        ? 'bg-pastoral text-white border-pastoral shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-pastoral/50'
                    }`}
                  >
                    {aud}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Nivel Educativo */}
          {fields.askLevel && (
            <div className="space-y-2">
              <label className="block text-sm font-extrabold text-slate-800">
                Nivel educativo <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {levelOptions.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      setLevel(lvl);
                      setError('');
                    }}
                    className={`rounded-xl border py-2.5 px-2 text-xs font-extrabold transition-all ${
                      level === lvl
                        ? 'bg-pastoral text-white border-pastoral shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-pastoral/50'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Grado y Grupo */}
          {fields.askGradeGroup && (
            <div>
              <label className="block text-sm font-extrabold text-slate-800 mb-1.5">
                Grado y Grupo (o Área) <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={gradeGroup}
                onChange={(e) => {
                  setGradeGroup(e.target.value);
                  setError('');
                }}
                placeholder="Ej. 2.º B, 4.º Semestre, o Familia / Docente"
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral"
              />
            </div>
          )}

          {/* Participación y Asociación MJS */}
          {fields.askMjsGroup && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
              <div className="space-y-2">
                <label className="block text-sm font-extrabold text-slate-800">
                  ¿Participas en el MJS? <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {['Sí', 'No'].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setParticipatesMjs(opt);
                        if (opt === 'No') setMjsGroup('');
                        setError('');
                      }}
                      className={`rounded-xl border py-2.5 text-sm font-extrabold transition-all ${
                        participatesMjs === opt
                          ? 'bg-pastoral text-white border-pastoral shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-pastoral/50'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {participatesMjs === 'Sí' && (
                <div className="space-y-2 pt-1 border-t border-slate-200/80">
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-pastoral-deep">
                    ¿En qué asociación del MJS participas? <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {REGISTRATION_MJS_OPTIONS.map((grp) => (
                      <button
                        key={grp}
                        type="button"
                        onClick={() => {
                          setMjsGroup(grp);
                          setError('');
                        }}
                        className={`rounded-xl border py-2.5 px-2 text-xs font-extrabold transition-all ${
                          mjsGroup === grp
                            ? 'bg-pastoral text-white border-pastoral shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-pastoral/50'
                        }`}
                      >
                        {grp}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Contacto: Teléfono y Correo */}
          {(fields.askPhone || fields.askEmail) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {fields.askPhone && (
                <div>
                  <label className="block text-sm font-extrabold text-slate-800 mb-1.5">
                    Teléfono / WhatsApp <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setError('');
                    }}
                    placeholder="Ej. 614 123 4567"
                    className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral"
                  />
                </div>
              )}
              {fields.askEmail && (
                <div>
                  <label className="block text-sm font-extrabold text-slate-800 mb-1.5">
                    Correo electrónico <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setError('');
                    }}
                    placeholder="correo@ejemplo.com"
                    className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral"
                  />
                </div>
              )}
            </div>
          )}

          {/* Contacto de emergencia */}
          {fields.askEmergencyPhone && (
            <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                Contacto de emergencia (obligatorio)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder="Nombre del papá, mamá o tutor"
                  className="w-full rounded-xl border border-amber-300 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-pastoral"
                />
                <input
                  type="tel"
                  required
                  value={emergencyPhone}
                  onChange={(e) => setEmergencyPhone(e.target.value)}
                  placeholder="Teléfono de emergencia (10 dígitos)"
                  className="w-full rounded-xl border border-amber-300 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-pastoral"
                />
              </div>
            </div>
          )}

          {/* Alergias / indicaciones médicas */}
          {fields.askMedicalNotes && (
            <div>
              <label className="block text-sm font-extrabold text-slate-800 mb-1.5">
                Alergias, medicamentos o indicaciones médicas
              </label>
              <textarea
                rows={2}
                value={medicalNotes}
                onChange={(e) => setMedicalNotes(e.target.value)}
                placeholder='Escribe "Ninguna" si no aplica, o detalla alergias / cuidados especiales...'
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral"
              />
            </div>
          )}

          {/* Talla de playera */}
          {fields.askShirtSize && (
            <div className="space-y-2">
              <label className="block text-sm font-extrabold text-slate-800">
                Talla de playera <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {SHIRT_SIZE_OPTIONS.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => {
                      setShirtSize(sz);
                      setError('');
                    }}
                    className={`rounded-xl border py-2 text-xs font-extrabold transition-all ${
                      shirtSize === sz
                        ? 'bg-pastoral text-white border-pastoral shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-pastoral/50'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Preguntas personalizadas extra */}
          {customQuestions.map((cq) => (
            <div key={cq.id}>
              <label className="block text-sm font-extrabold text-slate-800 mb-1.5">
                {cq.label} {cq.required && <span className="text-rose-500">*</span>}
              </label>
              <input
                type="text"
                required={Boolean(cq.required)}
                value={customAnswers[cq.id] || ''}
                onChange={(e) =>
                  setCustomAnswers((prev) => ({ ...prev, [cq.id]: e.target.value }))
                }
                placeholder="Escribe tu respuesta..."
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral"
              />
            </div>
          ))}

          {error && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-60 text-white font-black text-sm py-3.5 shadow-md transition-all"
          >
            <Send className="h-4 w-4" />
            <span>{submitting ? 'Registrando inscripción...' : 'Confirmar mi Inscripción'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
