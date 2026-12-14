import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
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
import {
  sanitizeNameInput,
  validateFullName,
  sanitizePhoneInput,
  validateMexicanPhone,
} from '../../utils/formValidation';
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
import { passLookupService } from '../../services/passLookupService';
import { saveDevicePassRef, normalizeKeyText } from '../../utils/cryptoHelpers';
import { buildTransportPermitLink } from '../../services/transportPermitService';
import {
  mjsDirectoryService,
  buildMjsDirectoryLink,
} from '../../services/mjsDirectoryService';
import { getMjsAssociationLogo } from '../../constants/mjsLogos';

function calcAgeFromBirthIso(iso = '') {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const now = new Date();
  let a = now.getFullYear() - Number(m[1]);
  const cm = now.getMonth() + 1;
  const cd = now.getDate();
  if (cm < Number(m[2]) || (cm === Number(m[2]) && cd < Number(m[3]))) a -= 1;
  return a >= 5 && a <= 99 ? String(a) : '';
}

const REGISTRATION_PROFILE_OPTIONS = [
  'Alumno',
  'Exalumno / Animador',
  'Invitado / Externo',
  'Padre / Madre de Familia',
  'Asesor / Docente / Salesiano',
];

const EMERGENCY_RELATIONSHIPS = ['Mamá', 'Papá', 'Hermano(a)', 'Tutor / Abuelo(a)', 'Otro'];
const PERMISSION_MONTH_NAMES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
function formatPermissionDateLabel(dateStr = '') {
  if (!dateStr) return 'en la fecha indicada';
  const [y, m, d] = String(dateStr).split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `el día ${d} de ${PERMISSION_MONTH_NAMES[(m || 1) - 1]} de ${y}`;
}
const PublicAccessPassFormView = lazy(() =>
  import('./PublicAccessPassFormView').then((m) => ({ default: m.PublicAccessPassFormView }))
);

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
    () => ({
      ...DEFAULT_REGISTRATION_FIELDS,
      ...(config?.fields || {}),
      ...(config?.linkedPermitCampaignId ? { askAge: true } : {}),
    }),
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
  const [emergencyRelationship, setEmergencyRelationship] = useState('Mamá');
  const [emergencyCustomRel, setEmergencyCustomRel] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [medicalNotes, setMedicalNotes] = useState('');
  const [shirtSize, setShirtSize] = useState('');
  const [customAnswers, setCustomAnswers] = useState({});

  const [currentCount, setCurrentCount] = useState(0);
  const [loadingCount, setLoadingCount] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [copiedPermitLink, setCopiedPermitLink] = useState(false);
  const [closeHint, setCloseHint] = useState(false);
  const [error, setError] = useState('');

  // Inscripción rápida MJS (doble llave: Nombre + últimos 4 dígitos del celular)
  const [quickName, setQuickName] = useState('');
  const [quickLast4, setQuickLast4] = useState('');
  const [quickSearching, setQuickSearching] = useState(false);
  const [quickNotFound, setQuickNotFound] = useState(false);
  const [matchedMjsMember, setMatchedMjsMember] = useState(null);

  const handleQuickMjsLookup = async () => {
    if (!quickName.trim() || quickLast4.replace(/\D/g, '').length < 4) return;
    setQuickSearching(true);
    setQuickNotFound(false);
    setError('');
    try {
      const found = await mjsDirectoryService.lookupMemberForQuickReg(quickName, quickLast4);
      if (!found) {
        setQuickNotFound(true);
        return;
      }
      setMatchedMjsMember(found);
      setFullName(found.fullName || quickName.trim());
      const derivedAge = calcAgeFromBirthIso(found.birthDate);
      if (derivedAge) setAge(derivedAge);
      if (found.plantel) setPlantel(found.plantel);
      const roleLow = String(found.mjsRole || '').toLowerCase();
      if (roleLow.includes('animador') || roleLow.includes('coordinador')) {
        setAudience('Exalumno / Animador');
      } else if (roleLow.includes('asesor')) {
        setAudience('Asesor / Docente / Salesiano');
      } else {
        setAudience('Alumno');
      }
      if (Array.isArray(found.associations) && found.associations.length > 0) {
        setParticipatesMjs('Sí');
        setMjsGroup(found.associations[0]);
      }
      if (found.phone) setPhone(found.phone);
      if (found.email) setEmail(found.email);
      if (found.emergencyContactName) setEmergencyContact(found.emergencyContactName);
      if (found.emergencyContactRelationship) {
        if (EMERGENCY_RELATIONSHIPS.includes(found.emergencyContactRelationship)) {
          setEmergencyRelationship(found.emergencyContactRelationship);
        } else {
          setEmergencyRelationship('Otro');
          setEmergencyCustomRel(found.emergencyContactRelationship);
        }
      }
      if (found.emergencyContactPhone) setEmergencyPhone(found.emergencyContactPhone);
      if (found.allergies) setMedicalNotes(found.allergies);
    } finally {
      setQuickSearching(false);
    }
  };

  const clearMatchedMjs = () => {
    setMatchedMjsMember(null);
    setQuickNotFound(false);
  };

  const maxCapacity = Number(config?.maxCapacity || 0);

  useEffect(() => {
    if (!event?.id || maxCapacity <= 0) {
      setLoadingCount(false);
      return;
    }
    setLoadingCount(true);
    passLookupService
      .getEventCounter(event.id)
      .then((count) => setCurrentCount(count))
      .catch(() => setCurrentCount(0))
      .finally(() => setLoadingCount(false));
  }, [event?.id, maxCapacity]);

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
      <Suspense fallback={<div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-xs font-bold text-slate-500">Cargando formulario de pase...</div>}>
        <PublicAccessPassFormView
          event={event}
          config={config}
          portalSettings={portalSettings}
        />
      </Suspense>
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
            {submittedRecord._alreadyRegistered && (
              <div className="rounded-2xl bg-indigo-50 border border-indigo-200 px-3.5 py-2.5 text-xs font-bold text-indigo-950">
                ¡Ya estabas inscrito(a) en este evento! No es necesario registrarte de nuevo; aquí
                tienes tu confirmación existente.
              </div>
            )}
            <h1 className="text-2xl font-black text-slate-900">
              {submittedRecord._alreadyRegistered ? 'Registro ya existente' : '¡Inscripción confirmada!'}
            </h1>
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
          {config?.linkedPermitCampaignId && (() => {
            const ageNum = Number(submittedRecord.age || 0);
            const audLow = String(submittedRecord.audience || '').toLowerCase();
            // La edad siempre manda: si ingresó edad < 18 SIEMPRE es menor de edad (aunque sea Exalumno/Invitado)
            const isAdult =
              ageNum > 0
                ? ageNum >= 18
                : audLow.includes('docente') ||
                  audLow.includes('padre') ||
                  audLow.includes('madre');
            const mappedProfile = audLow.includes('invitado') || audLow.includes('externo')
              ? 'Invitado externo'
              : audLow.includes('docente') || audLow.includes('asesor') || audLow.includes('salesiano')
                ? 'Docente / Colaborador'
                : audLow.includes('animador')
                  ? 'Animador / Asesor MJS'
                  : 'Exalumno ESFER';
            const permitLink = buildTransportPermitLink(config.linkedPermitCampaignId, {
              reg: submittedRecord.id,
              n: submittedRecord.fullName || '',
              a: submittedRecord.age || '',
              p: submittedRecord.plantel || '',
              g: submittedRecord.gradeGroup || '',
              t: isAdult ? 'adult' : 'minor',
              prof: isAdult ? mappedProfile : '',
              alg: submittedRecord.medicalNotes || '',
              ec: submittedRecord.emergencyContact || '',
              ep: submittedRecord.emergencyPhone || '',
            });
            const waMsg = `Hola mamá/papá, ya me inscribí a *${event.title}* en ESFER Salesianos. Solo falta que firmes mi permiso digital aquí (mis datos ya vienen prellenados):\n\n${permitLink}`;
            const waUrl = `https://wa.me/?text=${encodeURIComponent(waMsg)}`;
            return isAdult ? (
              <div className="rounded-2xl bg-violet-50 border-2 border-violet-300 p-4 text-left space-y-2.5">
                <div className="text-xs font-black text-violet-950 uppercase">
                  Como eres mayor de edad, tú mismo firmas tu Carta Responsiva
                </div>
                <p className="text-xs text-violet-900 leading-relaxed">
                  Tus datos ya van prellenados. Solo adjunta tu INE y firma en pantalla para
                  generar tu <strong>Pase Digital</strong>.
                </p>
                <a
                  href={permitLink}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-violet-700 hover:bg-violet-800 text-white font-black text-xs py-3 shadow-sm"
                >
                  <span>Firmar aquí mismo</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            ) : (
              <div className="rounded-2xl bg-amber-50 border-2 border-amber-300 p-4 text-left space-y-2.5">
                <div className="text-xs font-black text-amber-950 uppercase">
                  ¡Lugar apartado! Falta la firma de tu padre, madre o tutor
                </div>
                <p className="text-xs text-amber-950/90 leading-relaxed">
                  Envíale este enlace por WhatsApp a tu papá, mamá o tutor para que autorice y firme
                  tu permiso desde su celular. Tus datos ya van prellenados y al firmar se activará
                  tu <strong>Pase Digital</strong>.
                </p>
                <div className="flex flex-col gap-2">
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white font-black text-xs py-3 shadow-sm"
                  >
                    <span>Enviar a mi papá/mamá/tutor por WhatsApp</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(permitLink);
                      setCopiedPermitLink(true);
                      setTimeout(() => setCopiedPermitLink(false), 3000);
                    }}
                    className="w-full rounded-xl bg-white border border-amber-300 hover:bg-amber-100 text-amber-950 font-extrabold text-[11px] py-2.5"
                  >
                    {copiedPermitLink
                      ? '✓ Enlace copiado — envíaselo a tu papá, mamá o tutor'
                      : 'Copiar enlace para enviar a mi papá, mamá o tutor'}
                  </button>
                </div>
                <p className="text-[10px] font-bold text-amber-900/80 leading-snug">
                  Por seguridad escolar, este permiso debe ser firmado obligatoriamente por tu padre,
                  madre o tutor.
                </p>
              </div>
            );
          })()}

          {!matchedMjsMember && submittedRecord.mjsGroup && (
            <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-3.5 text-center space-y-1.5">
              <div className="text-[11px] font-extrabold text-indigo-950">
                ¿Aún no estás en el Directorio del MJS?
              </div>
              <p className="text-[11px] text-indigo-800/90">
                Regístrate una sola vez para usar <strong>Inscripción Rápida</strong> en próximos
                eventos.
              </p>
              <a
                href={buildMjsDirectoryLink()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold text-[11px] px-3 py-1.5"
              >
                <span>Registrarme en el Directorio MJS</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}

          {fields.trackPermission && !config?.linkedPermitCampaignId && onPrintPermissionSlip && (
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
    const nameErr = validateFullName(fullName, 'tu nombre completo');
    if (nameErr) {
      setError(nameErr);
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
    if (fields.askPhone) {
      const phoneErr = validateMexicanPhone(phone, 'tu teléfono o WhatsApp');
      if (phoneErr) {
        setError(phoneErr);
        return;
      }
    }
    if (fields.askEmail && !email.trim()) {
      setError('Por favor proporciona un correo electrónico.');
      return;
    }
    if (fields.askEmergencyPhone) {
      const emgNameErr = validateFullName(
        emergencyContact,
        'el nombre completo del contacto de emergencia'
      );
      if (emgNameErr) {
        setError(emgNameErr);
        return;
      }
      const emgPhoneErr = validateMexicanPhone(emergencyPhone, 'el teléfono de emergencia');
      if (emgPhoneErr) {
        setError(emgPhoneErr);
        return;
      }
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

    const finalRel =
      emergencyRelationship === 'Otro' ? emergencyCustomRel.trim() : emergencyRelationship;
    if (fields.askEmergencyPhone && (!emergencyContact.trim() || !finalRel || !emergencyPhone.trim())) {
      setError('Completa el nombre, parentesco y teléfono de tu contacto de emergencia.');
      return;
    }
    if (fields.askMedicalNotes && !medicalNotes.trim()) {
      setError('Indica tus alergias o cuidados especiales (si no tienes, presiona "Ninguna").');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      // Candado antiduplicados sin listar la colección (clave atómica dedupeKeys/{hash})
      const targetName = normalizeKeyText(fullName);
      const dedupeKey = `reg|${event.id}|${targetName}`;
      const existingCheck = await passLookupService.checkDedupeKey(dedupeKey);
      if (existingCheck.exists) {
        const existingRec = existingCheck.data?.refId
          ? await registrationService.getRegistrationById(existingCheck.data.refId).catch(() => null)
          : null;
        if (existingRec && existingRec.approvalStatus !== 'rejected') {
          setSubmittedRecord({ ...existingRec, _alreadyRegistered: true });
          window.scrollTo({ top: 0, behavior: 'smooth' });
          setSubmitting(false);
          return;
        }
        if (!existingRec) {
          setError(`Ya existe una inscripción registrada a nombre de ${fullName.trim()} para este evento.`);
          setSubmitting(false);
          return;
        }
      }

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
        emergencyContact: fields.askEmergencyPhone
          ? emergencyContact.trim().includes('(')
            ? emergencyContact.trim()
            : `${emergencyContact.trim()} (${finalRel})`
          : '',
        emergencyRelationship: fields.askEmergencyPhone ? finalRel : '',
        emergencyPhone: fields.askEmergencyPhone ? emergencyPhone.trim() : '',
        medicalNotes: fields.askMedicalNotes ? medicalNotes.trim() : '',
        shirtSize: fields.askShirtSize ? shirtSize : '',
        customAnswers: customQuestions.map((cq) => ({
          id: cq.id,
          label: cq.label,
          value: String(customAnswers[cq.id] || '').trim(),
        })),
      });
      saveDevicePassRef({ kind: 'registration', id: saved.id });
      passLookupService.claimDedupeKey(dedupeKey, { kind: 'registration', refId: saved.id }).catch(() => {});
      if (maxCapacity > 0) {
        passLookupService.incrementEventCounter(event.id).catch(() => {});
      }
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

          {/* Inscripción Rápida MJS (doble llave segura sin exponer datos privados) */}
          {fields.askMjsGroup && (
            <div className="rounded-2xl bg-indigo-50/80 border border-indigo-200 p-4 space-y-3">
              {matchedMjsMember ? (
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-black text-emerald-800 uppercase">
                        ✓ ¡Hola, {matchedMjsMember.fullName}!
                      </div>
                      <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">
                        Encontramos tu perfil en el <strong>Directorio MJS</strong> (
                        {matchedMjsMember.plantel}
                        {matchedMjsMember.associations?.length
                          ? ` · ${matchedMjsMember.associations.join(', ')}`
                          : ''}
                        ). Tus datos de contacto, emergencia y alergias ya se cargaron de forma
                        privada.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={clearMatchedMjs}
                      className="text-[11px] font-bold text-slate-500 hover:text-rose-600 underline shrink-0"
                    >
                      Cambiar
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <div className="text-xs font-black text-indigo-950 uppercase tracking-wide flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                      <span>¿Ya estás en el Directorio MJS? Inscripción rápida (opcional)</span>
                    </div>
                    <p className="text-[11px] text-indigo-900/80 mt-0.5">
                      Escribe tu nombre completo y los últimos 4 dígitos de tu celular para cargar
                      tus datos de forma segura sin volver a escribir todo.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={quickName}
                      onChange={(e) => {
                        setQuickName(e.target.value);
                        setQuickNotFound(false);
                      }}
                      placeholder="Tu nombre completo"
                      className="sm:col-span-6 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold focus:outline-none focus:border-pastoral"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={quickLast4}
                      onChange={(e) => {
                        setQuickLast4(e.target.value.replace(/\D/g, '').slice(0, 4));
                        setQuickNotFound(false);
                      }}
                      placeholder="Últimos 4 dígitos cel."
                      className="sm:col-span-3 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-mono font-bold text-center focus:outline-none focus:border-pastoral"
                    />
                    <button
                      type="button"
                      disabled={
                        quickSearching ||
                        !quickName.trim() ||
                        quickLast4.replace(/\D/g, '').length < 4
                      }
                      onClick={handleQuickMjsLookup}
                      className="sm:col-span-3 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-40 text-white font-extrabold text-xs px-3 py-2"
                    >
                      {quickSearching ? 'Buscando...' : 'Buscar datos'}
                    </button>
                  </div>
                  {quickNotFound && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-semibold text-amber-900">
                      No encontramos tu registro en el Directorio MJS con esos datos. No te
                      preocupes, llena el formulario normal aquí abajo para completar tu inscripción.
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Nombre completo y Edad */}
          {(!matchedMjsMember || (fields.askAge && !age)) && (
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
                  setFullName(sanitizeNameInput(e.target.value));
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
          )}

          {/* Plantel */}
          {fields.askPlantel && !matchedMjsMember && (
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

          {/* Perfil / Audiencia (simplificado y claro para jóvenes y comunidad) */}
          {fields.askAudience && (
            <div className="space-y-2">
              <label className="block text-sm font-extrabold text-slate-800">
                Perfil / Participación <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {REGISTRATION_PROFILE_OPTIONS.map((aud) => (
                  <button
                    key={aud}
                    type="button"
                    onClick={() => {
                      setAudience(aud);
                      setError('');
                    }}
                    className={`rounded-xl border py-2.5 px-2.5 text-xs font-extrabold transition-all ${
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
          {fields.askMjsGroup && !matchedMjsMember && (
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {REGISTRATION_MJS_OPTIONS.map((grp) => {
                      const active = mjsGroup === grp;
                      const assocLogo = getMjsAssociationLogo(grp);
                      return (
                        <button
                          key={grp}
                          type="button"
                          onClick={() => {
                            setMjsGroup(grp);
                            setError('');
                          }}
                          className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2 text-left text-xs font-extrabold transition-all ${
                            active
                              ? 'bg-pastoral text-white border-pastoral shadow-sm'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-pastoral/50'
                          }`}
                        >
                          {assocLogo ? (
                            <span className="h-9 w-9 rounded-xl bg-white p-1 flex items-center justify-center shrink-0 shadow-xs">
                              <img
                                src={assocLogo}
                                alt={grp}
                                className="h-full w-full object-contain"
                              />
                            </span>
                          ) : (
                            <span
                              className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                                active ? 'bg-white/20 text-white' : 'bg-pastoral/10 text-pastoral'
                              }`}
                            >
                              <Users className="h-4 w-4" />
                            </span>
                          )}
                          <span className="flex-1 leading-snug">{grp}</span>
                          {active && <span className="text-sm font-black shrink-0">✓</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Contacto: Teléfono y Correo */}
          {(fields.askPhone || fields.askEmail) && !matchedMjsMember && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {fields.askPhone && (
                <div>
                  <label className="block text-sm font-extrabold text-slate-800 mb-1.5">
                    Teléfono / WhatsApp (10 dígitos) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={phone}
                    onChange={(e) => {
                      setPhone(sanitizePhoneInput(e.target.value));
                      setError('');
                    }}
                    placeholder="Ej. 6141234567"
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

          {/* Contacto de emergencia (estilo Directorio MJS: Nombre + Parentesco + Teléfono obligatorios) */}
          {fields.askEmergencyPhone && !matchedMjsMember && (
            <div className="rounded-2xl bg-rose-50/60 border border-rose-200 p-4 space-y-3">
              <div className="text-xs font-black uppercase tracking-wider text-rose-900">
                Contacto de emergencia (obligatorio)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-[11px] font-extrabold text-slate-700 uppercase">
                    Nombre completo del contacto *
                  </label>
                  <input
                    type="text"
                    required
                    value={emergencyContact}
                    onChange={(e) => setEmergencyContact(sanitizeNameInput(e.target.value))}
                    placeholder="Ej. María García López"
                    className="w-full rounded-xl border border-rose-200 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-pastoral"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-extrabold text-slate-700 uppercase">
                    Parentesco *
                  </label>
                  <select
                    required
                    value={emergencyRelationship}
                    onChange={(e) => setEmergencyRelationship(e.target.value)}
                    className="w-full rounded-xl border border-rose-200 bg-white px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:border-pastoral"
                  >
                    {EMERGENCY_RELATIONSHIPS.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-extrabold text-slate-700 uppercase">
                    Teléfono de emergencia (10 dígitos) *
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(sanitizePhoneInput(e.target.value))}
                    placeholder="Ej. 614 123 4567"
                    className="w-full rounded-xl border border-rose-200 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-pastoral"
                  />
                </div>
                {emergencyRelationship === 'Otro' && (
                  <div className="sm:col-span-2 space-y-1">
                    <label className="block text-[11px] font-extrabold text-slate-700 uppercase">
                      Especifica el parentesco *
                    </label>
                    <input
                      type="text"
                      required
                      value={emergencyCustomRel}
                      onChange={(e) => setEmergencyCustomRel(e.target.value)}
                      placeholder="Ej. Tía, Padrino, Amigo cercano"
                      className="w-full rounded-xl border border-rose-200 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-pastoral"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Alergias / indicaciones médicas (obligatorio con botón rápido Ninguna) */}
          {fields.askMedicalNotes && !matchedMjsMember && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-sm font-extrabold text-slate-800">
                  Alergias o cuidados especiales <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setMedicalNotes('Ninguna')}
                  className="rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 text-[11px] font-extrabold"
                >
                  Marcar "Ninguna"
                </button>
              </div>
              <textarea
                rows={2}
                required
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
