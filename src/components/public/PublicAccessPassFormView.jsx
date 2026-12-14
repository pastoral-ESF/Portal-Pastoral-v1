import React, { useState, useRef, useMemo } from 'react';
import {
  Camera,
  Trash2,
  ShieldCheck,
  Calendar,
  MapPin,
  Users,
  AlertCircle,
  Send,
  UserPlus,
  Lock,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  sanitizeNameInput,
  validateFullName,
  sanitizePhoneInput,
  validateMexicanPhone,
} from '../../utils/formValidation';
import { LogoImage } from '../common/LogoImage';
import { AccessPassCard } from '../common/AccessPassCard';
import { compressMemberPhoto } from '../../services/mjsDirectoryService';
import { registrationService, generatePassCode } from '../../services/registrationService';
import { studentRosterService } from '../../services/studentRosterService';
import { automationService } from '../../services/automationService';
import { passLookupService } from '../../services/passLookupService';
import { saveDevicePassRef, normalizeKeyText } from '../../utils/cryptoHelpers';

const FAMILY_RELATIONSHIPS = [
  'Mamá',
  'Papá',
  'Tutor(a)',
  'Abuelo(a)',
  'Hermano(a)',
  'Tío(a)',
  'Otro familiar',
];

const ESFER_PLANTELES = ['Glandorff', 'Kennedy', 'Cordilleras'];

function normalizeCompare(str = '') {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP_WORDS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'san', 'santa']);

function extractSurnameTokens(fullName = '') {
  const raw = String(fullName || '').trim();
  // Si viene en formato "Apellidos, Nombre(s)", tomar la parte de apellidos
  const part = raw.includes(',') ? raw.split(',')[0] : raw;
  const words = normalizeCompare(part)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  if (raw.includes(',')) return words;
  // En formato normal "Nombre(s) Ap1 Ap2", tomar las últimas 2 palabras significativas
  return words.length >= 2 ? words.slice(-2) : words;
}

function hasSharedSurname(visitorName = '', studentName = '') {
  const visitorSurnames = extractSurnameTokens(visitorName);
  const studentSurnames = extractSurnameTokens(studentName);
  if (visitorSurnames.length === 0 || studentSurnames.length === 0) return false;
  const studentSet = new Set(studentSurnames);
  return visitorSurnames.some((s) => studentSet.has(s));
}

export function PublicAccessPassFormView({ event, config, portalSettings = null }) {
  const allowAlumni = Boolean(config?.accessPass?.allowAlumni);
  const requireStudentRoster = Boolean(config?.accessPass?.requireStudentRoster);
  const maxPassesPerStudent = Number(config?.accessPass?.maxPassesPerStudent || 0);
  const requireApprovalForAlumni = config?.accessPass?.requireApprovalForAlumni !== false;
  const sessions = useMemo(() => {
    const list = Array.isArray(config?.accessPass?.sessions)
      ? config.accessPass.sessions.filter((s) => s?.label?.trim())
      : [];
    return list;
  }, [config]);

  const [visitorType, setVisitorType] = useState('Familia ESFER'); // 'Familia ESFER' | 'Exalumno'
  const [selectedSessionIds, setSelectedSessionIds] = useState(() =>
    sessions.length === 1 ? [sessions[0].id] : []
  );
  const [fullName, setFullName] = useState('');
  const [visitorRelationship, setVisitorRelationship] = useState('');
  const [studentName, setStudentName] = useState('');
  const [studentMatricula, setStudentMatricula] = useState('');
  const [plantel, setPlantel] = useState(() =>
    ESFER_PLANTELES.includes(event?.plantel) ? event.plantel : ''
  );
  const [gradeGroup, setGradeGroup] = useState('');
  const [alumniGeneration, setAlumniGeneration] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [showPrivacyText, setShowPrivacyText] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [processingPhoto, setProcessingPhoto] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [offerManualReview, setOfferManualReview] = useState(false);
  const [duplicatePass, setDuplicatePass] = useState(null);
  const [error, setError] = useState('');

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  const toggleSession = (id) => {
    setSelectedSessionIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handlePhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessingPhoto(true);
    setError('');
    try {
      const dataUrl = await compressMemberPhoto(file, 256, 0.78);
      setPhotoDataUrl(dataUrl);
    } catch (err) {
      setError(err?.message || 'No se pudo procesar la fotografía.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const submitPassRecord = async ({ forceManualReview = false } = {}) => {
    setError('');
    setOfferManualReview(false);
    setDuplicatePass(null);

    if (!photoDataUrl) {
      setError('Por favor tómate o sube una fotografía para generar tu Pase de Acceso.');
      return;
    }
    if (sessions.length > 0 && selectedSessionIds.length === 0) {
      setError('Selecciona al menos un evento autorizado al que asistirás.');
      return;
    }
    const visitorNameErr = validateFullName(fullName, 'tu nombre completo');
    if (visitorNameErr) {
      setError(visitorNameErr);
      return;
    }
    if (phone.trim()) {
      const phoneErr = validateMexicanPhone(phone, 'tu teléfono o WhatsApp');
      if (phoneErr) {
        setError(phoneErr);
        return;
      }
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Por favor escribe un correo electrónico válido.');
      return;
    }
    if (!privacyAccepted) {
      setError('Por favor lee y acepta el Aviso de Privacidad para continuar.');
      return;
    }

    const isAlumni = visitorType === 'Exalumno' && allowAlumni;
    if (!isAlumni) {
      if (!visitorRelationship) {
        setError('Selecciona tu parentesco con el alumno.');
        return;
      }
      const stNameErr = validateFullName(studentName, 'el nombre completo del alumno de ESFER Salesianos');
      if (stNameErr) {
        setError(stNameErr);
        return;
      }
      if (!plantel) {
        setError('Selecciona el plantel del alumno.');
        return;
      }
      if (!gradeGroup.trim()) {
        setError('Indica el grado y grupo del alumno.');
        return;
      }
    } else {
      if (!alumniGeneration.trim()) {
        setError('Indica tu generación o año de egreso.');
        return;
      }
      if (!plantel) {
        setError('Selecciona tu plantel.');
        return;
      }
    }

    setSubmitting(true);
    try {
      let approvalStatus = 'approved';
      let reviewReason = '';
      let studentValidationKey = '';

      const cleanVisitorName = normalizeKeyText(fullName);
      const cleanStudentName = normalizeKeyText(studentName);

      if (isAlumni) {
        if (requireApprovalForAlumni) {
          approvalStatus = 'pending';
          reviewReason = 'Registro de Exalumno (requiere validación)';
        }
      } else if (requireStudentRoster) {
        const validation = await studentRosterService.validateStudent({
          studentName: studentName.trim(),
          plantel,
          matricula: studentMatricula.trim(),
        });

        if (validation.matched) {
          studentValidationKey = validation.studentKey || '';
        } else if (!forceManualReview) {
          setError(
            'No encontramos coincidencia exacta con ese nombre y plantel en el padrón vigente de alumnos. Verifica que escribiste el nombre completo con ambos apellidos (o ingresa la matrícula si la tienes).'
          );
          setOfferManualReview(true);
          setSubmitting(false);
          return;
        } else {
          approvalStatus = 'pending';
          reviewReason = 'Alumno no coincidió exactamente con el padrón CSV';
        }
      }

      // Candado anti-suplantación por apellido: si ningún apellido del familiar coincide con los del alumno,
      // pasa automáticamente a revisión manual de Pastoral (evita que alumnos registren amigos externos).
      if (!isAlumni && approvalStatus === 'approved' && !hasSharedSurname(fullName, studentName)) {
        approvalStatus = 'pending';
        reviewReason = 'Apellido del visitante no coincide con los apellidos del alumno';
      }

      const studentScopeKey = isAlumni
        ? 'exalumno'
        : studentValidationKey || `${cleanStudentName}|${normalizeKeyText(plantel)}`;

      // Candado antiduplicados sin listar la colección: dedupeKeys/{hash}
      const dupRawKey = `passdup|${event.id}|${cleanVisitorName}|${studentScopeKey}`;
      const dupCheck = await passLookupService.checkDedupeKey(dupRawKey);
      if (dupCheck.exists) {
        const existingDup = dupCheck.data?.refId
          ? await registrationService.getRegistrationById(dupCheck.data.refId).catch(() => null)
          : null;
        if (existingDup && existingDup.approvalStatus !== 'rejected') {
          setDuplicatePass(existingDup);
          setError(
            existingDup.approvalStatus === 'pending'
              ? `Ya existe una solicitud pendiente a nombre de ${existingDup.fullName} (Folio ${existingDup.passCode || ''}). No es necesario registrarte de nuevo.`
              : `Ya existe un pase registrado a nombre de ${existingDup.fullName} (Folio ${existingDup.passCode || ''}). Puedes abrir y descargar tu pase existente aquí abajo.`
          );
          setSubmitting(false);
          return;
        }
        if (!existingDup) {
          setError(
            `Ya existe una solicitud o pase registrado a nombre de ${fullName.trim()} para este evento (Folio ${dupCheck.data?.folio || ''}).`
          );
          setSubmitting(false);
          return;
        }
      }

      // Verificar tope de pases por alumno sin listar registros mediante ranuras en dedupeKeys
      let openSlotKey = '';
      if (!isAlumni && maxPassesPerStudent > 0 && studentScopeKey) {
        for (let slot = 1; slot <= maxPassesPerStudent; slot += 1) {
          const candidateSlotKey = `passslot|${event.id}|${studentScopeKey}|slot${slot}`;
          const slotCheck = await passLookupService.checkDedupeKey(candidateSlotKey);
          if (!slotCheck.exists) {
            openSlotKey = candidateSlotKey;
            break;
          }
        }
        if (!openSlotKey) {
          setError(
            `Este alumno ya alcanzó el límite máximo de ${maxPassesPerStudent} pase(s) familiar(es) permitidos para este evento.`
          );
          setSubmitting(false);
          return;
        }
      }

      const passCode = generatePassCode('ESFER');
      const allowedSessionLabels = sessions
        .filter((s) => selectedSessionIds.includes(s.id))
        .map((s) => s.label);

      const saved = await registrationService.submitRegistration({
        eventId: event.id,
        eventTitle: event.title,
        eventDate: event.date || '',
        eventPlantel: event.plantel || 'General',
        isAccessPass: true,
        passCode,
        approvalStatus,
        reviewReason,
        studentValidationKey,
        studentMatricula: isAlumni ? '' : studentMatricula.trim(),
        visitorType: isAlumni ? 'Exalumno' : 'Familia ESFER',
        audience: isAlumni ? 'Exalumno' : 'Familia',
        fullName: fullName.trim(),
        visitorRelationship: isAlumni ? '' : visitorRelationship,
        studentName: isAlumni ? '' : studentName.trim(),
        alumniGeneration: isAlumni ? alumniGeneration.trim() : '',
        plantel,
        gradeGroup: isAlumni ? '' : gradeGroup.trim(),
        phone: phone.trim(),
        email: email.trim(),
        privacyAcceptedAt: new Date().toISOString(),
        allowedSessionIds: selectedSessionIds,
        allowedSessionLabels,
        photoDataUrl,
        checkIns: {},
      });

      // Guardar en cartera local del dispositivo, índice passLookup y llaves dedupeKeys
      saveDevicePassRef({ kind: 'registration', id: saved.id });
      passLookupService.indexRecord({ kind: 'registration', record: saved }).catch(() => {});
      passLookupService
        .claimDedupeKey(dupRawKey, { kind: 'registration', refId: saved.id, folio: passCode })
        .catch(() => {});
      if (openSlotKey) {
        passLookupService
          .claimDedupeKey(openSlotKey, { kind: 'slot', refId: saved.id, folio: passCode })
          .catch(() => {});
      }
      if (Number(config?.maxCapacity || 0) > 0) {
        passLookupService.incrementEventCounter(event.id).catch(() => {});
      }

      if (approvalStatus === 'approved' && email.trim() && portalSettings?.autoEmailRegistrationConfirm) {
        automationService
          .sendRegistrationConfirmation(portalSettings, {
            eventTitle: `${event.title} · Pase ${passCode}`,
            eventDate: event.date || '',
            eventLocation: event.location || plantel,
            fullName: fullName.trim(),
            email: email.trim(),
            plantel,
          })
          .catch(() => {});
      }

      setSubmittedRecord(saved);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Error generando Pase de Acceso:', err);
      setError('No se pudo generar tu pase. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitPassRecord({ forceManualReview: false });
  };

  if (submittedRecord) {
    const isPending = submittedRecord.approvalStatus === 'pending';
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#141D4F] via-[#2B3890] to-[#3B4EC0] py-8 px-4">
        <div className="max-w-lg mx-auto rounded-3xl bg-white p-6 sm:p-8 shadow-2xl text-center space-y-5">
          {isPending ? (
            <>
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 text-amber-800 px-3 py-1 text-[11px] font-black uppercase">
                  <Lock className="h-3.5 w-3.5" />
                  <span>Solicitud enviada a revisión</span>
                </span>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900">
                  Recibimos tu solicitud, {submittedRecord.fullName}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Tu pase con folio{' '}
                  <strong className="font-mono text-pastoral">{submittedRecord.passCode}</strong>{' '}
                  quedó en revisión por el <strong>Departamento de Pastoral</strong>. Una vez
                  aprobado, podrás acceder en puerta presentando tu folio o identificación.
                </p>
              </div>
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-left text-xs text-amber-950 space-y-1">
                <div>
                  <strong>Folio asignado:</strong>{' '}
                  <span className="font-mono font-black">{submittedRecord.passCode}</span>
                </div>
                <div>
                  <strong>Tipo:</strong> {submittedRecord.visitorType}
                </div>
                <div>
                  <strong>Eventos solicitados:</strong>{' '}
                  {(submittedRecord.allowedSessionLabels || []).join(', ')}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 text-emerald-800 px-3 py-1 text-[11px] font-black uppercase">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>¡Pase de Acceso Generado!</span>
                </span>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900">
                  Listo, {submittedRecord.fullName}
                </h1>
                <p className="text-xs text-slate-500">
                  Guarda esta imagen en tu celular o imprímela en casa para mostrarla en la entrada.
                </p>
              </div>

              <AccessPassCard record={submittedRecord} eventTitle={event.title} />
            </>
          )}

          {submittedRecord.visitorType !== 'Exalumno' ? (
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setSubmittedRecord(null);
                  setFullName('');
                  setVisitorRelationship('');
                  setPhotoDataUrl('');
                  setPhone('');
                  setEmail('');
                  setPrivacyAccepted(false);
                  setError('');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 font-extrabold text-xs sm:text-sm py-3 transition-colors"
              >
                <UserPlus className="h-4 w-4" />
                <span>Registrar a otro familiar</span>
              </button>
              <p className="text-[11px] text-slate-400">
                Conservaremos el nombre del alumno y plantel para agilizar el registro del siguiente
                familiar.
              </p>
            </div>
          ) : (
            <div className="pt-2 border-t border-slate-100 text-[11px] font-semibold text-slate-500">
              Este pase de Exalumno es estrictamente personal e intransferible (no incluye
              acompañantes). Ya puedes cerrar esta ventana.
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      <header className="bg-gradient-to-br from-[#141D4F] via-[#2B3890] to-[#3B4EC0] text-white px-4 pt-6 pb-10">
        <div className="max-w-2xl mx-auto space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2.5 bg-white/95 rounded-full px-4 py-1.5 shadow-sm">
              <LogoImage type="esfer" className="h-6 w-auto" />
              <span className="h-4 w-px bg-slate-200" />
              <LogoImage type="pastoral" className="h-6 w-auto" />
            </div>
            <a
              href={`${window.location.origin}/#guia-familias`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-1.5 text-[11px] font-extrabold text-white transition"
            >
              <Sparkles className="h-3.5 w-3.5 text-pastoral-gold" />
              <span>¿Cómo funciona? Ver guía</span>
            </a>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-pastoral-gold">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Pase de Acceso Digital · ESFER Salesianos</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black leading-tight">{event.title}</h1>
          <div className="flex flex-wrap gap-3 text-xs font-semibold text-indigo-100">
            {event.date && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-pastoral-gold" />
                {event.date}
              </span>
            )}
            {event.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-pastoral-gold" />
                {event.location}
              </span>
            )}
          </div>
          {config?.instructions && (
            <p className="text-xs sm:text-sm text-indigo-100/95 leading-relaxed">
              {config.instructions}
            </p>
          )}
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 -mt-5">
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-7 shadow-card space-y-5"
        >
          {/* 1. Foto obligatoria */}
          <div className="flex flex-col sm:flex-row items-center gap-4 rounded-2xl bg-slate-50 border border-slate-200/80 p-4">
            <div className="h-20 w-20 rounded-full bg-white border-2 border-pastoral/25 overflow-hidden flex items-center justify-center shrink-0">
              {photoDataUrl ? (
                <img src={photoDataUrl} alt="Foto visitante" className="h-full w-full object-cover" />
              ) : (
                <Camera className="h-7 w-7 text-slate-300" />
              )}
            </div>
            <div className="flex-1 text-center sm:text-left space-y-1.5">
              <div className="text-xs font-extrabold text-slate-800 uppercase">
                Fotografía para tu Pase de Acceso *
              </div>
              <p className="text-[11px] text-slate-500">
                Por seguridad escolar, cada visitante requiere su propia foto visible en el pase.
              </p>
              <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="user"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={processingPhoto}
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-3 py-1.5 text-xs font-extrabold"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>{processingPhoto ? 'Procesando...' : 'Tomar foto'}</span>
                </button>
                <button
                  type="button"
                  disabled={processingPhoto}
                  onClick={() => galleryInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 hover:border-pastoral text-slate-700 px-3 py-1.5 text-xs font-extrabold"
                >
                  <span>Subir de galería</span>
                </button>
                {photoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl('')}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-2.5 py-1.5 text-xs font-bold"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Quitar</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 2. Tipo de visitante */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 uppercase">
              <Users className="h-3.5 w-3.5 text-pastoral" />
              <span>Tipo de visitante *</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setVisitorType('Familia ESFER')}
                className={`rounded-2xl border p-3 text-left transition-all ${
                  visitorType === 'Familia ESFER'
                    ? 'bg-pastoral border-pastoral text-white shadow-sm'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <div className="text-xs font-black">Familia de alumno ESFER</div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    visitorType === 'Familia ESFER' ? 'text-indigo-100' : 'text-slate-500'
                  }`}
                >
                  Mamá, papá, tutores o familiares
                </div>
              </button>

              {allowAlumni ? (
                <button
                  type="button"
                  onClick={() => setVisitorType('Exalumno')}
                  className={`rounded-2xl border p-3 text-left transition-all ${
                    visitorType === 'Exalumno'
                      ? 'bg-amber-600 border-amber-600 text-white shadow-sm'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="text-xs font-black">Exalumno ESFER</div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      visitorType === 'Exalumno' ? 'text-amber-100' : 'text-slate-500'
                    }`}
                  >
                    Público asistente / egresados
                  </div>
                </button>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-3 text-left opacity-70">
                  <div className="text-xs font-black text-slate-500 flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5" />
                    <span>Exalumnos (Próximamente)</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    El registro para exalumnos se habilitará próximamente.
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 3. Selección de eventos permitidos */}
          {sessions.length > 0 && (
            <div className="rounded-2xl bg-indigo-50/60 border border-indigo-200 p-4 space-y-2.5">
              <label className="flex items-center gap-1.5 text-xs font-black text-indigo-950 uppercase">
                <ShieldCheck className="h-4 w-4 text-pastoral" />
                <span>Selecciona los eventos a los que asistirás *</span>
              </label>
              <p className="text-[11px] text-indigo-900/80">
                Solo los eventos mostrados aquí están abiertos a visitantes; los demás eventos de la
                semana son exclusivos para alumnos por seguridad escolar.
              </p>
              <div className="space-y-2">
                {sessions.map((ses) => {
                  const active = selectedSessionIds.includes(ses.id);
                  return (
                    <button
                      key={ses.id}
                      type="button"
                      onClick={() => toggleSession(ses.id)}
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-left text-xs font-extrabold flex items-center justify-between gap-2 transition-all ${
                        active
                          ? 'bg-pastoral border-pastoral text-white shadow-sm'
                          : 'bg-white border-indigo-200 text-slate-700 hover:border-pastoral'
                      }`}
                    >
                      <span>{ses.label}</span>
                      <span className="text-sm font-black">{active ? '✓' : '+'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Datos de identificación */}
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="block text-xs font-extrabold text-slate-700 uppercase">
                Nombre completo del visitante *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(sanitizeNameInput(e.target.value))}
                placeholder="Nombre y apellidos"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-pastoral"
              />
            </div>

            {visitorType === 'Familia ESFER' || !allowAlumni ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-slate-700 uppercase">
                    Parentesco con el alumno *
                  </label>
                  <select
                    required
                    value={visitorRelationship}
                    onChange={(e) => setVisitorRelationship(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800"
                  >
                    <option value="">Selecciona...</option>
                    {FAMILY_RELATIONSHIPS.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-slate-700 uppercase">
                    Nombre del alumno ESFER *
                  </label>
                  <input
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(sanitizeNameInput(e.target.value))}
                    placeholder="Ej. Mateo Hernández"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm text-slate-800"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-slate-700 uppercase">
                    Plantel *
                  </label>
                  <select
                    required
                    value={plantel}
                    onChange={(e) => setPlantel(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800"
                  >
                    <option value="">Selecciona plantel...</option>
                    {ESFER_PLANTELES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-slate-700 uppercase">
                    Grado y Grupo *
                  </label>
                  <input
                    type="text"
                    required
                    value={gradeGroup}
                    onChange={(e) => setGradeGroup(e.target.value)}
                    placeholder="Ej. 2° B Secundaria"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm text-slate-800"
                  />
                </div>
                {requireStudentRoster && (
                  <div className="sm:col-span-2 space-y-1">
                    <label className="block text-xs font-extrabold text-slate-700 uppercase">
                      Matrícula del alumno{' '}
                      <span className="text-slate-400 font-normal normal-case">
                        (opcional — si te la sabes, agiliza la validación)
                      </span>
                    </label>
                    <input
                      type="text"
                      value={studentMatricula}
                      onChange={(e) => setStudentMatricula(e.target.value)}
                      placeholder="Ej. 17536"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2 text-sm text-slate-800"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-slate-700 uppercase">
                    Generación / Año de egreso *
                  </label>
                  <input
                    type="text"
                    required
                    value={alumniGeneration}
                    onChange={(e) => setAlumniGeneration(e.target.value)}
                    placeholder="Ej. 2019 - 2022"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm text-slate-800"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-slate-700 uppercase">
                    Plantel *
                  </label>
                  <select
                    required
                    value={plantel}
                    onChange={(e) => setPlantel(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800"
                  >
                    <option value="">Selecciona plantel...</option>
                    {ESFER_PLANTELES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <label className="block text-xs font-extrabold text-slate-700 uppercase">
                  Teléfono / WhatsApp (10 dígitos){' '}
                  <span className="text-slate-400 font-normal normal-case">(opcional)</span>
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                  placeholder="Ej. 6141234567"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm text-slate-800"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-extrabold text-slate-700 uppercase">
                  Correo electrónico *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="correo@ejemplo.com"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm text-slate-800"
                />
              </div>
            </div>
          </div>

          {/* Aviso de Privacidad obligatorio */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 uppercase">
                <ShieldCheck className="h-4 w-4 text-pastoral shrink-0" />
                <span>Aviso de Privacidad</span>
              </div>
              <button
                type="button"
                onClick={() => setShowPrivacyText((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-extrabold text-pastoral hover:underline"
              >
                <span>{showPrivacyText ? 'Ocultar aviso completo' : 'Leer aviso completo'}</span>
                {showPrivacyText ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {showPrivacyText ? (
              <div className="rounded-xl bg-white border border-slate-200/80 p-3.5 text-[11px] text-slate-600 leading-relaxed space-y-2 max-h-52 overflow-y-auto">
                <p>
                  <strong>Responsable:</strong> El Departamento de Pastoral de{' '}
                  <strong>ESFER Salesianos (Chihuahua)</strong> es responsable del uso, resguardo y
                  protección de los datos personales proporcionados en este registro.
                </p>
                <p>
                  <strong>Datos recabados:</strong> Fotografía, nombre completo, correo electrónico,
                  teléfono, vínculo escolar (parentesco, nombre/grado del alumno o generación de
                  exalumno) y sesiones seleccionadas.
                </p>
                <p>
                  <strong>Finalidad:</strong> Exclusivamente para control de acceso, identificación
                  visual y seguridad escolar durante los eventos autorizados. Los datos no se
                  comparten con terceros ni se usan con fines comerciales.
                </p>
                <p>
                  <strong>Derechos ARCO:</strong> Puedes solicitar la corrección o eliminación de tu
                  registro escribiendo a{' '}
                  <span className="font-bold text-slate-800">pastoral@esfersalesianos.edu.mx</span>.
                </p>
              </div>
            ) : (
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Tu fotografía y datos serán resguardados por <strong>ESFER Salesianos</strong>{' '}
                únicamente para la identificación y seguridad escolar en el acceso a este evento. No
                se comparten con terceros.
              </p>
            )}

            <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={privacyAccepted}
                onChange={(e) => setPrivacyAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-pastoral focus:ring-pastoral shrink-0"
              />
              <span className="text-xs font-bold text-slate-700 leading-snug">
                He leído y acepto el <strong>Aviso de Privacidad</strong> y autorizo el uso de mi
                fotografía y datos exclusivamente para el control de acceso al evento. *
              </span>
            </label>
          </div>

          {error && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 space-y-2.5 text-xs font-bold text-rose-700">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {duplicatePass && duplicatePass.approvalStatus !== 'pending' && (
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedRecord(duplicatePass);
                    setError('');
                    setDuplicatePass(null);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="w-full rounded-xl bg-pastoral hover:bg-pastoral-deep text-white font-extrabold text-xs py-2.5 px-3 shadow-xs transition-colors"
                >
                  Ver / Descargar mi pase existente ({duplicatePass.passCode})
                </button>
              )}
              {offerManualReview && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => submitPassRecord({ forceManualReview: true })}
                  className="w-full rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs py-2.5 px-3 shadow-xs transition-colors"
                >
                  Enviar solicitud a revisión manual de Pastoral
                </button>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-50 text-white font-black text-sm py-3.5 shadow-md transition-colors"
          >
            <Send className="h-4 w-4" />
            <span>{submitting ? 'Generando tu pase...' : 'Generar mi Pase de Acceso'}</span>
          </button>
        </form>
      </main>
    </div>
  );
}
