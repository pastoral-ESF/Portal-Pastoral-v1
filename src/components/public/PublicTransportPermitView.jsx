import React, { useState, useRef, useEffect } from 'react';
import {
  Car,
  Bus,
  Users,
  Camera,
  Trash2,
  ShieldCheck,
  AlertCircle,
  Send,
  Lock,
  Sparkles,
  FileText,
} from 'lucide-react';
import {
  sanitizeNameInput,
  validateFullName,
  sanitizePhoneInput,
  validateMexicanPhone,
} from '../../utils/formValidation';
import {
  getLevelsForPlantel,
  getGradesForSchoolLevel,
  getGroupsForSchoolLevel,
  formatSchoolGradeGroup,
  parseSchoolGradeGroup,
} from '../../constants/schoolGrades';
import { LogoImage } from '../common/LogoImage';
import { SignaturePad } from '../common/SignaturePad';
import { TransportPassCard } from '../common/TransportPassCard';
import {
  buildLegalClauseText,
  openSignedTransportLetterPrint,
} from '../backstage/PrintableTransportLetter';
import {
  transportPermitService,
  TRANSPORT_MODES,
  DEFAULT_TRANSPORT_SETTINGS,
  resolvePermitCampaign,
  buildFamilyGuideLink,
  generatePermitCode,
  compressInePhoto,
} from '../../services/transportPermitService';
import { studentRosterService } from '../../services/studentRosterService';
import { registrationService } from '../../services/registrationService';
import { automationService } from '../../services/automationService';
import { passLookupService } from '../../services/passLookupService';
import { saveDevicePassRef, normalizeKeyText } from '../../utils/cryptoHelpers';

const ESFER_PLANTELES = ['Cordilleras', 'Kennedy', 'Glandorff'];
const RETIRO_PLANTELES = [
  'Cordilleras',
  'Kennedy',
  'Glandorff',
  'TSJB (Templo San Juan Bosco)',
  'Otro / Invitado',
];
const STOP_WORDS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'san', 'santa']);

function normText(str = '') {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasSharedSurname(parentName = '', studentName = '') {
  const getSurnames = (raw) => {
    const part = String(raw || '').includes(',') ? String(raw).split(',')[0] : String(raw || '');
    const words = normText(part)
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
    return String(raw || '').includes(',') ? words : words.length >= 2 ? words.slice(-2) : words;
  };
  const pSet = getSurnames(parentName);
  const sSet = new Set(getSurnames(studentName));
  return pSet.some((w) => sSet.has(w));
}

export function PublicTransportPermitView({
  portalSettings = null,
  campaignId = '',
  prefill = null,
  syncing = false,
}) {
  const campaign = resolvePermitCampaign(portalSettings, campaignId);
  const settings = campaign || DEFAULT_TRANSPORT_SETTINGS;
  const isRetiro = settings.templateType === 'retiro';
  const [linkedRegistrationId, setLinkedRegistrationId] = useState(() =>
    String(prefill?.reg || '').trim()
  );

  // Paso 1: Alumno (prellenado si viene desde Inscripciones)
  const [studentName, setStudentName] = useState(() => sanitizeNameInput(prefill?.n || ''));
  const [studentMatricula, setStudentMatricula] = useState('');
  const [studentAge, setStudentAge] = useState(() => prefill?.a || '');
  const [plantel, setPlantel] = useState(() => {
    const p = prefill?.p || '';
    if (isRetiro) return RETIRO_PLANTELES.includes(p) ? p : '';
    return ESFER_PLANTELES.includes(p) ? p : '';
  });
  const [customOrigin, setCustomOrigin] = useState('');
  const [schoolLevel, setSchoolLevel] = useState(() => {
    const p = prefill?.p || '';
    return parseSchoolGradeGroup(prefill?.g || '', p).level;
  });
  const [schoolGrade, setSchoolGrade] = useState(() => {
    const p = prefill?.p || '';
    return parseSchoolGradeGroup(prefill?.g || '', p).grade;
  });
  const [schoolGroup, setSchoolGroup] = useState(() => {
    const p = prefill?.p || '';
    return parseSchoolGradeGroup(prefill?.g || '', p).group;
  });

  const isExternalPlantel =
    isRetiro && (plantel === 'TSJB (Templo San Juan Bosco)' || plantel === 'Otro / Invitado');
  const resolvedPlantelLabel =
    plantel === 'Otro / Invitado' ? customOrigin.trim() || 'Otro / Invitado' : plantel;
  const availableLevels = getLevelsForPlantel(plantel);
  const availableGrades = getGradesForSchoolLevel(schoolLevel);
  const availableGroups = getGroupsForSchoolLevel(schoolLevel);
  const resolvedGradeGroup = formatSchoolGradeGroup({
    level: schoolLevel,
    grade: schoolGrade,
    group: schoolGroup,
  });

  // Paso 2A: Modalidad Semana Cultural
  const [mode, setMode] = useState('own_car'); // 'own_car' | 'peer_car' | 'bus'
  const [plate, setPlate] = useState('');
  const [carModelColor, setCarModelColor] = useState('');
  const [driverName, setDriverName] = useState('');
  const [permanenceDates, setPermanenceDates] = useState([]);
  const [permanenceReturnPlan, setPermanenceReturnPlan] = useState('');

  // Paso 2B: Campos para Retiros / Experiencias / Salidas
  const [participantType, setParticipantType] = useState(() =>
    prefill?.t === 'adult' ? 'adult' : 'minor'
  ); // 'minor' | 'adult'
  const [participantProfile, setParticipantProfile] = useState(
    () => prefill?.prof || 'Exalumno ESFER'
  );
  const [retiroTransport, setRetiroTransport] = useState(() =>
    settings.askTransportOption === true ? 'bus_esfer' : 'parents'
  ); // 'bus_esfer' | 'parents'
  const [allergies, setAllergies] = useState(() => prefill?.alg || '');
  const [authorizedPickup, setAuthorizedPickup] = useState('');
  const [imageConsent, setImageConsent] = useState(true);

  const lockedMinorFromPrefill =
    prefill?.t === 'minor' ||
    (Boolean(prefill?.a) && Number(prefill.a) > 0 && Number(prefill.a) < 18);
  const lockedAdultFromPrefill = prefill?.t === 'adult' && !lockedMinorFromPrefill;
  const allowAdult = isRetiro && settings.allowAdultSelfSign !== false && !lockedMinorFromPrefill;
  const showParticipantTypeToggle = allowAdult && !lockedAdultFromPrefill;
  const isAdultRetiro = allowAdult && participantType === 'adult';
  const requireIne = settings.requireInePhoto !== false;
  const retiroSec2Parts = [
    settings.askTransportOption === true ? 'Traslado' : '',
    settings.askAllergies !== false ? 'Salud' : '',
    !isAdultRetiro && settings.askAuthorizedPickup !== false ? 'Recogida' : '',
    settings.askImageConsent !== false ? 'Uso de Imagen' : '',
  ].filter(Boolean);
  const showRetiroSection2 = isRetiro && retiroSec2Parts.length > 0;
  const hasSection2 = !isRetiro || showRetiroSection2;
  const parentStepNum = hasSection2 ? 3 : 2;
  const legalStepNum = hasSection2 ? 4 : 3;

  const availablePermanenceDates =
    Array.isArray(settings.permanenceDates) && settings.permanenceDates.length > 0
      ? settings.permanenceDates
      : DEFAULT_TRANSPORT_SETTINGS.permanenceDates;

  const togglePermanenceDate = (dateLabel) => {
    setPermanenceDates((prev) =>
      prev.includes(dateLabel) ? prev.filter((d) => d !== dateLabel) : [...prev, dateLabel]
    );
  };

  // Paso 3: Padre / Madre / Tutor + Emergencia
  const [parentName, setParentName] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState(() =>
    sanitizeNameInput(String(prefill?.ec || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim())
  );
  const [emergencyPhone, setEmergencyPhone] = useState(() =>
    sanitizePhoneInput(prefill?.ep || '')
  );

  // Paso 4: Triple candado (INE + Firma + Aceptación)
  const [inePhotoDataUrl, setInePhotoDataUrl] = useState('');
  const [processingIne, setProcessingIne] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [acceptedLetter, setAcceptedLetter] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submittedPermit, setSubmittedPermit] = useState(null);

  // Si el enlace prellenado corresponde a una inscripción ya con permiso firmado, leerlo por getDoc directo
  useEffect(() => {
    if (!linkedRegistrationId || submittedPermit) return;
    let cancelled = false;
    registrationService
      .getRegistrationById(linkedRegistrationId)
      .then(async (reg) => {
        if (!cancelled && reg?.linkedPermitId) {
          const existing = await transportPermitService.getPermitById(reg.linkedPermitId);
          if (!cancelled && existing && existing.approvalStatus !== 'rejected') {
            saveDevicePassRef({ kind: 'permit', id: existing.id });
            setSubmittedPermit({ ...existing, _alreadySigned: true });
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [linkedRegistrationId, submittedPermit]);
  const [offerManualReview, setOfferManualReview] = useState(false);
  const [error, setError] = useState('');

  const ineCameraRef = useRef(null);
  const ineGalleryRef = useRef(null);

  if (syncing && (!campaign || !settings.enabled)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="h-10 w-10 rounded-full border-4 border-pastoral/20 border-t-pastoral animate-spin mx-auto" />
          <h1 className="text-lg font-black text-slate-900">Cargando autorización...</h1>
        </div>
      </div>
    );
  }

  if (!campaign || !settings.enabled) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-black text-slate-900">
            {!campaign ? 'Permiso no encontrado' : 'Registro de permisos cerrado'}
          </h1>
          <p className="text-sm text-slate-600">
            {!campaign
              ? 'El enlace no corresponde a una carta responsiva activa.'
              : 'El registro digital de permisos no está abierto en este momento.'}
          </p>
        </div>
      </div>
    );
  }

  const handleIneSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessingIne(true);
    setError('');
    try {
      const url = await compressInePhoto(file, 640, 0.72);
      setInePhotoDataUrl(url);
    } catch (err) {
      setError(err?.message || 'No se pudo cargar la foto de la INE.');
    } finally {
      setProcessingIne(false);
    }
  };

  const submitPermit = async ({ forceManualReview = false } = {}) => {
    setError('');
    setOfferManualReview(false);

    const studentNameErr = validateFullName(
      studentName,
      isAdultRetiro ? 'tu nombre completo' : 'el nombre completo del alumno'
    );
    if (studentNameErr) {
      setError(studentNameErr);
      return;
    }
    if (isAdultRetiro) {
      if (!studentAge.trim()) {
        setError('Escribe tu edad.');
        return;
      }
      if (Number(studentAge) < 18) {
        setError('Para firmar por cuenta propia debes ser mayor de 18 años. Si eres menor de edad, selecciona "Menor de edad (Alumno)".');
        return;
      }
    } else if (isExternalPlantel) {
      if (!studentAge.trim() || !plantel) {
        setError('Completa la edad y procedencia.');
        return;
      }
      if (plantel === 'Otro / Invitado' && !customOrigin.trim()) {
        setError('Especifica la escuela, universidad o procedencia.');
        return;
      }
    } else {
      if (!studentAge.trim()) {
        setError('Escribe la edad del alumno.');
        return;
      }
      if (!plantel) {
        setError('Selecciona el plantel del alumno.');
        return;
      }
      if (!schoolLevel) {
        setError('Selecciona el nivel educativo del alumno (Preescolar, Primaria, etc.).');
        return;
      }
      if (!schoolGrade) {
        setError('Selecciona el grado del alumno.');
        return;
      }
      if (!schoolGroup) {
        setError('Selecciona el grupo del alumno (A, B, C...).');
        return;
      }
    }
    if (!isRetiro) {
      if (mode === 'own_car' && !plate.trim()) {
        setError('Escribe las placas del automóvil propio.');
        return;
      }
      if (mode === 'peer_car') {
        const driverErr = validateFullName(driverName, 'el nombre completo del compañero conductor');
        if (driverErr) {
          setError(driverErr);
          return;
        }
        if (!plate.trim()) {
          setError('Indica las placas del automóvil.');
          return;
        }
      }
      if (mode !== 'own_car' && permanenceDates.length > 0 && !permanenceReturnPlan.trim()) {
        setError(
          'Indica quién recoge a tu hijo(a) o en qué se regresa los días que autorizaste permanencia vespertina.'
        );
        return;
      }
    } else {
      if (settings.askAllergies !== false && !allergies.trim()) {
        setError('Indica si tienes alergias o cuidados médicos (puedes presionar "Ninguna").');
        return;
      }
      if (!isAdultRetiro && settings.askAuthorizedPickup !== false && !authorizedPickup.trim()) {
        setError('Indica el nombre de la(s) persona(s) autorizada(s) para recoger al alumno.');
        return;
      }
    }
    if (!isAdultRetiro) {
      const parentErr = validateFullName(parentName, 'el nombre completo del padre, madre o tutor');
      if (parentErr) {
        setError(parentErr);
        return;
      }
    }
    if (!parentEmail.trim() || !parentEmail.includes('@')) {
      setError('Escribe un correo electrónico válido para enviar copia de tu carta responsiva.');
      return;
    }
    const emgNameErr = validateFullName(
      emergencyContactName,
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
    if (requireIne && !inePhotoDataUrl) {
      setError(
        isAdultRetiro
          ? 'Adjunta la fotografía de tu INE o identificación oficial.'
          : 'Adjunta la fotografía de la INE del padre, madre o tutor que autoriza.'
      );
      return;
    }
    if (!signatureDataUrl) {
      setError('Por favor firma dentro del recuadro de firma digital.');
      return;
    }
    if (!acceptedLetter) {
      setError('Por favor acepta la Carta Responsiva y el Aviso de Privacidad.');
      return;
    }

    setSubmitting(true);
    try {
      // Candado antiduplicados sin listar la colección (dedupeKeys/{hash})
      const campaignKey = settings.id || 'semana-cultural';
      const permitKindKey = isRetiro ? 'retiro' : 'traslado';
      const dedupeRawKey = `permit|${campaignKey}|${normalizeKeyText(studentName)}|${permitKindKey}`;
      const existingCheck = await passLookupService.checkDedupeKey(dedupeRawKey);
      if (existingCheck.exists) {
        const existingPermit = existingCheck.data?.refId
          ? await transportPermitService.getPermitById(existingCheck.data.refId).catch(() => null)
          : null;
        if (existingPermit && existingPermit.approvalStatus !== 'rejected') {
          saveDevicePassRef({ kind: 'permit', id: existingPermit.id });
          setSubmittedPermit({ ...existingPermit, _alreadySigned: true });
          window.scrollTo({ top: 0, behavior: 'smooth' });
          setSubmitting(false);
          return;
        }
        if (!existingPermit) {
          setError(
            `El alumno ${studentName.trim()} ya tiene un permiso registrado para esta actividad (Folio ${existingCheck.data?.folio || ''}). Puedes abrirlo en "Mis pases" usando tu correo o teléfono y folio.`
          );
          setSubmitting(false);
          return;
        }
      }

      let approvalStatus = 'approved';
      let reviewReason = '';
      let studentValidationKey = '';

      if (!isAdultRetiro && !isExternalPlantel && settings.requireStudentRoster) {
        const validation = await studentRosterService.validateStudent({
          studentName: studentName.trim(),
          plantel,
          matricula: studentMatricula.trim(),
        });
        if (validation.matched) {
          studentValidationKey = validation.studentKey || '';
        } else if (!forceManualReview) {
          setError(
            'No encontramos coincidencia exacta con ese nombre y plantel en el padrón vigente de alumnos. Verifica que escribiste nombre y dos apellidos (o ingresa la matrícula si la tienes).'
          );
          setOfferManualReview(true);
          setSubmitting(false);
          return;
        } else {
          approvalStatus = 'pending';
          reviewReason = 'Alumno no coincidió exactamente con el padrón CSV';
        }
      }

      if (!isAdultRetiro && approvalStatus === 'approved' && !hasSharedSurname(parentName, studentName)) {
        approvalStatus = 'pending';
        reviewReason = 'Apellido del padre/tutor no coincide con los apellidos del alumno';
      }

      const effectiveReturnPlan =
        permanenceDates.length > 0
          ? mode === 'own_car'
            ? 'En su automóvil propio'
            : permanenceReturnPlan.trim()
          : '';

      const permitCode = generatePermitCode();
      const saved = await transportPermitService.submitPermit({
        permitCode,
        linkedRegistrationId,
        campaignId: settings.id || 'semana-cultural',
        templateType: isRetiro ? 'retiro' : 'semana_cultural',
        eventTitle: settings.eventTitle,
        prepDatesText: settings.prepDatesText || '',
        eventDatesText: settings.eventDatesText || '',
        locationText: settings.locationText || '',
        scheduleText: settings.scheduleText || '',
        approvalStatus,
        reviewReason,
        studentValidationKey,
        studentName: studentName.trim(),
        studentMatricula: isAdultRetiro || isExternalPlantel ? '' : studentMatricula.trim(),
        studentAge: studentAge.trim(),
        plantel: isAdultRetiro ? plantel || 'Externo / Exalumno' : resolvedPlantelLabel,
        gradeGroup: isAdultRetiro ? participantProfile : isExternalPlantel ? '' : resolvedGradeGroup,
        participantType: isAdultRetiro ? 'adult' : 'minor',
        participantProfile: isAdultRetiro ? participantProfile : '',
        mode: isRetiro
          ? settings.askTransportOption === true && retiroTransport === 'bus_esfer'
            ? 'bus'
            : 'parents'
          : mode,
        plate: isRetiro ? '' : plate.trim().toUpperCase(),
        carModelColor: isRetiro ? '' : carModelColor.trim(),
        driverName: isRetiro ? '' : driverName.trim(),
        permanenceDates: isRetiro ? [] : permanenceDates,
        permanenceReturnPlan: isRetiro ? '' : effectiveReturnPlan,
        stayAtCordilleras: !isRetiro && permanenceDates.length > 0,
        retiroTransport: isRetiro
          ? settings.askTransportOption === true
            ? retiroTransport
            : 'parents'
          : '',
        askAllergies: isRetiro ? settings.askAllergies !== false : false,
        askAuthorizedPickup: isRetiro ? settings.askAuthorizedPickup !== false : false,
        askImageConsent: isRetiro ? settings.askImageConsent !== false : false,
        allergies: isRetiro && settings.askAllergies !== false ? allergies.trim() || 'Ninguna' : '',
        authorizedPickup:
          isRetiro && !isAdultRetiro && settings.askAuthorizedPickup !== false
            ? authorizedPickup.trim()
            : '',
        imageConsent: isRetiro && settings.askImageConsent !== false ? Boolean(imageConsent) : true,
        parentName: isAdultRetiro ? studentName.trim() : parentName.trim(),
        parentEmail: parentEmail.trim(),
        emergencyContactName: emergencyContactName.trim(),
        emergencyPhone: emergencyPhone.trim(),
        inePhotoDataUrl,
        signatureDataUrl,
        privacyAcceptedAt: new Date().toISOString(),
      });

      // Guardar en cartera local, índice passLookup y llave dedupeKeys
      saveDevicePassRef({ kind: 'permit', id: saved.id });
      passLookupService.indexRecord({ kind: 'permit', record: saved }).catch(() => {});
      passLookupService
        .claimDedupeKey(dedupeRawKey, { kind: 'permit', refId: saved.id, folio: permitCode })
        .catch(() => {});

      // Si vino vinculado desde una Inscripción, marcar automáticamente "Permiso firmado" en la lista de Inscripciones
      if (linkedRegistrationId) {
        registrationService
          .updateRegistration(linkedRegistrationId, {
            permissionSigned: true,
            linkedPermitId: saved.id || '',
            linkedPermitCode: permitCode,
          })
          .catch((syncErr) => {
            console.warn('No se pudo sincronizar estatus de permiso en inscripción:', syncErr);
          });
      }

      // Enviar copia inmediata al correo del padre/madre (3er candado anti-falsificación)
      let emailSent = false;
      if (parentEmail.trim() && automationService.isConfigured(portalSettings)) {
        const modeLabel = isRetiro
          ? settings.askTransportOption === true && retiroTransport === 'bus_esfer'
            ? 'Transporte proporcionado por ESFER Salesianos'
            : isAdultRetiro
              ? 'Participación confirmada (Mayor de edad)'
              : 'Participación autorizada por padre/tutor'
          : mode === 'own_car'
            ? `Auto propio (${plate.trim().toUpperCase()}${carModelColor.trim() ? ` · ${carModelColor.trim()}` : ''})`
            : mode === 'peer_car'
              ? `Auto de compañero (${driverName.trim()} · ${plate.trim().toUpperCase()})`
              : 'Transporte escolar (Kennedy ↔ Cordilleras)';
        const permLabel =
          permanenceDates.length > 0
            ? `${permanenceDates.join(' y ')} (Regreso: ${effectiveReturnPlan})`
            : 'Sin permanencia vespertina autorizada';
        const myPassesUrl = `${window.location.origin}/#mis-pases`;
        try {
          await automationService.sendRegistrationConfirmation(portalSettings, {
            event: {
              id: settings.id || 'permiso-traslado',
              title: `${isRetiro ? 'Carta Responsiva' : 'Permiso de Traslado'} (${permitCode}) · ${settings.eventTitle}`,
              date: settings.eventDatesText || '',
              startTime: settings.scheduleText || '',
              endTime: '',
              location: `${settings.locationText || 'Plantel Cordilleras'} · ${modeLabel}`,
              plantel: plantel || 'General',
            },
            registration: {
              id: saved.id,
              fullName: isAdultRetiro
                ? studentName.trim()
                : `${parentName.trim()} (Tutor de ${studentName.trim()})`,
              email: parentEmail.trim(),
              plantel: isAdultRetiro ? plantel || 'Externo / Exalumno' : resolvedPlantelLabel,
              gradeGroup: isAdultRetiro ? participantProfile : isExternalPlantel ? '' : resolvedGradeGroup,
              emergencyContact: emergencyContactName.trim(),
              emergencyPhone: emergencyPhone.trim(),
              customAnswers: isRetiro
                ? [
                    { id: 'folio', label: 'Folio del Permiso', value: permitCode },
                    { id: 'alumno', label: isAdultRetiro ? 'Participante' : 'Alumno(a)', value: studentName.trim() },
                    { id: 'traslado', label: 'Traslado', value: modeLabel },
                    { id: 'alergias', label: 'Alergias / Cuidados médicos', value: allergies.trim() || 'Ninguna' },
                    ...(!isAdultRetiro
                      ? [{ id: 'recoge', label: 'Personas autorizadas para recoger', value: authorizedPickup.trim() || parentName.trim() }]
                      : []),
                    { id: 'imagen', label: 'Uso de imagen institucional', value: imageConsent ? 'Sí autorizo' : 'No autorizo' },
                    { id: 'wallet', label: 'Ver o volver a abrir tu Pase Digital (Mis Pases)', value: myPassesUrl },
                  ]
                : [
                    { id: 'folio', label: 'Folio del Permiso', value: permitCode },
                    { id: 'alumno', label: 'Alumno(a)', value: `${studentName.trim()} (${plantel} · ${resolvedGradeGroup})` },
                    { id: 'modalidad', label: 'Modalidad autorizada', value: modeLabel },
                    { id: 'permanencia', label: 'Permanencia vespertina', value: permLabel },
                    {
                      id: 'estatus',
                      label: 'Estatus',
                      value:
                        approvalStatus === 'pending'
                          ? 'En revisión por Pastoral'
                          : 'Autorizado (Pase Digital emitido)',
                    },
                    { id: 'wallet', label: 'Ver o volver a abrir tu Pase Digital (Mis Pases)', value: myPassesUrl },
                  ],
            },
            config: {
              emailSubject: `📄 ${isRetiro ? 'Permiso Firmado' : 'Permiso de Traslado'} (${permitCode}) · ${settings.eventTitle} — Pastoral ESFER`,
              emailBadge: 'Autorización Digital · Pastoral ESFER Salesianos',
              emailHeading: isRetiro ? '📄 Permiso Firmado Digitalmente' : '🚗 Permiso de Traslado Autorizado',
              emailHeaderBg: 'linear-gradient(135deg,#141D4F,#2B3890)',
              emailIntro: `Hola ${isAdultRetiro ? studentName.trim() : parentName.trim()}, recibimos correctamente tu autorización digital para ${studentName.trim()}. Aquí tienes el resumen de tu permiso:`,
              emailInstructionsLabel: 'Respaldo de seguridad:',
              instructions:
                `Este correo es una copia de seguridad automática de la Carta Responsiva firmada digitalmente. Si tú NO autorizaste este permiso, comunícate de inmediato con el Departamento de Pastoral de ESFER Salesianos. Puedes consultar tus pases vigentes en cualquier momento desde: ${myPassesUrl}`,
            },
          });
          emailSent = true;
        } catch (mailErr) {
          console.warn('No se pudo enviar copia del permiso por correo:', mailErr);
        }
      }

      setSubmittedPermit({ ...saved, _emailSent: emailSent });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Error guardando permiso de traslado:', err);
      setError('No se pudo guardar el permiso. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedPermit) {
    const isPending = submittedPermit.approvalStatus === 'pending';
    const alreadySigned = Boolean(submittedPermit._alreadySigned);
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#141D4F] via-[#2B3890] to-[#3B4EC0] py-8 px-4">
        <div className="max-w-lg mx-auto rounded-3xl bg-white p-6 sm:p-8 shadow-2xl text-center space-y-5">
          {alreadySigned && (
            <div className="rounded-2xl bg-indigo-50 border border-indigo-200 px-4 py-3 text-xs text-indigo-950 font-bold leading-relaxed">
              ¡Este permiso ya había sido firmado anteriormente! No es necesario volver a llenarlo;
              aquí tienes nuevamente tu pase y tu carta responsiva.
            </div>
          )}
          {isPending ? (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 text-amber-800 px-3 py-1 text-[11px] font-black uppercase">
                <Lock className="h-3.5 w-3.5" />
                <span>Carta enviada a revisión</span>
              </span>
              <h1 className="text-xl font-black text-slate-900">
                Recibimos la carta responsiva de {submittedPermit.studentName}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                El folio <strong className="font-mono">{submittedPermit.permitCode}</strong> quedó
                en revisión del Departamento de Pastoral para cotejar datos e INE. También enviamos
                copia al correo <strong>{submittedPermit.parentEmail}</strong>.
              </p>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 text-emerald-800 px-3 py-1 text-[11px] font-black uppercase">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>
                    {submittedPermit.templateType === 'retiro'
                      ? '¡Pase Digital Generado!'
                      : '¡Permiso de Traslado Autorizado!'}
                  </span>
                </span>
                <h1 className="text-xl font-black text-slate-900">{submittedPermit.studentName}</h1>
                <p className="text-xs text-slate-500">
                  Enviamos copia de confirmación al correo{' '}
                  <strong>{submittedPermit.parentEmail}</strong>.
                </p>
              </div>
              {submittedPermit.participantType !== 'adult' && (
                <div className="rounded-2xl bg-amber-50 border-2 border-amber-300 px-4 py-3 text-left space-y-1">
                  <div className="text-xs font-black text-amber-950 uppercase">
                    📲 ¡Recuerda compartir este pase con tu hijo(a)!
                  </div>
                  <p className="text-xs text-amber-900/90 leading-relaxed">
                    Presiona <strong>“Guardar Pase (PNG)”</strong> aquí abajo y envíaselo por
                    WhatsApp (o imprímeselo) para que lo muestre el día de la actividad.
                  </p>
                </div>
              )}
              <TransportPassCard permit={submittedPermit} />
            </>
          )}

          <div className="pt-2 border-t border-slate-100 space-y-2">
            <button
              type="button"
              onClick={() => openSignedTransportLetterPrint(submittedPermit, settings)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 font-extrabold text-xs py-3 transition-colors"
            >
              <FileText className="h-4 w-4 text-pastoral" />
              <span>Guardar copia de mi Carta Responsiva (PDF)</span>
            </button>
            {submittedPermit.participantType !== 'adult' && (
              <button
                type="button"
                onClick={() => {
                  setLinkedRegistrationId('');
                  setStudentName('');
                  setStudentMatricula('');
                  setStudentAge('');
                  setSchoolLevel('');
                  setSchoolGrade('');
                  setSchoolGroup('');
                  setAllergies('');
                  setSignatureDataUrl('');
                  setAcceptedLetter(false);
                  setError('');
                  setOfferManualReview(false);
                  setSubmittedPermit(null);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 font-extrabold text-xs py-3 transition-colors"
              >
                <Users className="h-4 w-4 text-pastoral" />
                <span>Firmar permiso para otro hijo(a)</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const previewClause = buildLegalClauseText(
    {
      templateType: isRetiro ? 'retiro' : 'semana_cultural',
      participantType: isAdultRetiro ? 'adult' : 'minor',
      participantProfile: isAdultRetiro ? participantProfile : '',
      parentName: isAdultRetiro ? studentName : parentName,
      studentName,
      studentAge,
      gradeGroup: isExternalPlantel ? '' : resolvedGradeGroup,
      plantel: isAdultRetiro ? plantel || 'Externo / Exalumno' : resolvedPlantelLabel,
      mode,
      plate,
      carModelColor,
      driverName,
      retiroTransport,
      allergies,
      authorizedPickup,
      imageConsent,
      permanenceDates,
      permanenceReturnPlan:
        permanenceDates.length > 0
          ? mode === 'own_car'
            ? 'En su automóvil propio'
            : permanenceReturnPlan
          : '',
      stayAtCordilleras: permanenceDates.length > 0,
    },
    settings
  );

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
              href={buildFamilyGuideLink(settings.id)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-1.5 text-[11px] font-extrabold text-white transition"
            >
              <FileText className="h-3.5 w-3.5 text-pastoral-gold" />
              <span>¿Cómo funciona? Ver guía</span>
            </a>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-pastoral-gold">
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {isAdultRetiro
                ? 'Carta Responsiva Digital · ESFER Salesianos'
                : 'Autorización Oficial de Padres · ESFER Salesianos'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black leading-tight">
            {isRetiro
              ? isAdultRetiro
                ? `Carta Responsiva · ${settings.eventTitle}`
                : `Permiso y Carta Responsiva · ${settings.eventTitle}`
              : `Permiso de Traslado · ${settings.eventTitle}`}
          </h1>
          <p className="text-xs sm:text-sm text-indigo-100 leading-relaxed">
            {isRetiro
              ? `${isAdultRetiro ? 'Participante mayor de edad (firma propia).' : allowAdult ? 'Para padres, madres o tutores (y mayores de edad con firma propia).' : 'Exclusivo para padres, madres o tutores.'}${settings.eventDatesText ? ` Fecha: ${settings.eventDatesText}.` : ''}${settings.locationText ? ` Lugar: ${settings.locationText}.` : ''}${settings.scheduleText ? ` Horario: ${settings.scheduleText}.` : ''}`
              : 'Exclusivo para padres, madres o tutores. Registra la modalidad de traslado de tu hijo(a) y genera su pase digital (y tarjetón de parabrisas si lleva auto propio).'}
          </p>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 -mt-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitPermit({ forceManualReview: false });
          }}
          className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-7 shadow-card space-y-6"
        >
          {linkedRegistrationId && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-bold text-emerald-900 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                Datos precargados desde la inscripción de <strong>{studentName || 'tu hijo(a)'}</strong>.
                Revisa la información{requireIne ? ', adjunta tu INE' : ''} y firma para activar su Pase Digital.
              </span>
            </div>
          )}

          {/* 1. Datos del alumno / participante */}
          <div className="space-y-3">
            {showParticipantTypeToggle && (
              <div className="grid grid-cols-2 gap-2 pb-1">
                <button
                  type="button"
                  onClick={() => setParticipantType('minor')}
                  className={`rounded-2xl border p-3 text-left transition ${
                    participantType === 'minor'
                      ? 'bg-pastoral border-pastoral text-white shadow-sm'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-pastoral/40'
                  }`}
                >
                  <div className="text-xs font-black">Menor de edad (Alumno)</div>
                  <div className={`text-[10px] mt-0.5 ${participantType === 'minor' ? 'text-indigo-100' : 'text-slate-500'}`}>
                    Autoriza y firma padre, madre o tutor
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setParticipantType('adult')}
                  className={`rounded-2xl border p-3 text-left transition ${
                    participantType === 'adult'
                      ? 'bg-violet-700 border-violet-700 text-white shadow-sm'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-violet-400'
                  }`}
                >
                  <div className="text-xs font-black">Mayor de edad (18+)</div>
                  <div className={`text-[10px] mt-0.5 ${participantType === 'adult' ? 'text-violet-100' : 'text-slate-500'}`}>
                    Exalumno, animador o externo (firma propia)
                  </div>
                </button>
              </div>
            )}

            <div className="text-xs font-black uppercase tracking-wider text-pastoral">
              {isAdultRetiro ? '1. Datos del Participante (Mayor de edad)' : '1. Datos del Alumno'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-8 space-y-1">
                <label className="block text-xs font-extrabold text-slate-700 uppercase">
                  {isAdultRetiro ? 'Nombre completo *' : 'Nombre completo del alumno *'}
                </label>
                <input
                  type="text"
                  required
                  value={studentName}
                  onChange={(e) => setStudentName(sanitizeNameInput(e.target.value))}
                  placeholder="Nombre(s) y dos apellidos"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="sm:col-span-4 space-y-1">
                <label className="block text-xs font-extrabold text-slate-700 uppercase">
                  Edad (años) *
                </label>
                <input
                  type="number"
                  min={isAdultRetiro ? '18' : '3'}
                  max="85"
                  required
                  value={studentAge}
                  onChange={(e) => setStudentAge(e.target.value)}
                  placeholder={isAdultRetiro ? 'Ej. 20' : 'Ej. 10'}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm"
                />
              </div>
              {isAdultRetiro ? (
                <div className="sm:col-span-12 space-y-1">
                  <label className="block text-xs font-extrabold text-slate-700 uppercase">
                    Perfil / Vínculo con ESFER *
                  </label>
                  <select
                    value={participantProfile}
                    onChange={(e) => setParticipantProfile(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm font-semibold"
                  >
                    <option value="Exalumno ESFER">Exalumno ESFER</option>
                    <option value="Animador / Asesor MJS">Animador / Asesor MJS</option>
                    <option value="Invitado externo">Invitado externo</option>
                    <option value="Docente / Colaborador">Docente / Colaborador</option>
                  </select>
                </div>
              ) : (
                <>
                  <div className={`${isExternalPlantel ? 'sm:col-span-6' : 'sm:col-span-6'} space-y-1`}>
                    <label className="block text-xs font-extrabold text-slate-700 uppercase">
                      {isRetiro ? 'Plantel / Procedencia *' : 'Plantel *'}
                    </label>
                    <select
                      required
                      value={plantel}
                      onChange={(e) => {
                        const nextP = e.target.value;
                        setPlantel(nextP);
                        const validLevels = getLevelsForPlantel(nextP);
                        if (schoolLevel && !validLevels.includes(schoolLevel)) {
                          setSchoolLevel('');
                          setSchoolGrade('');
                          setSchoolGroup('');
                        }
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm font-semibold"
                    >
                      <option value="">Selecciona...</option>
                      {(isRetiro ? RETIRO_PLANTELES : ESFER_PLANTELES).map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  {plantel === 'Otro / Invitado' && (
                    <div className="sm:col-span-6 space-y-1">
                      <label className="block text-xs font-extrabold text-slate-700 uppercase">
                        Escuela, universidad o procedencia *
                      </label>
                      <input
                        type="text"
                        required
                        value={customOrigin}
                        onChange={(e) => setCustomOrigin(e.target.value)}
                        placeholder="Ej. Universidad, Secundaria externa, Invitado..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  )}
                  {!isExternalPlantel && (
                    <>
                      <div className="sm:col-span-6 space-y-1">
                        <label className="block text-xs font-extrabold text-slate-700 uppercase">
                          Matrícula <span className="text-slate-400 font-normal normal-case">(opc.)</span>
                        </label>
                        <input
                          type="text"
                          value={studentMatricula}
                          onChange={(e) => setStudentMatricula(e.target.value)}
                          placeholder="Ej. 17536"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm"
                        />
                      </div>

                      <div className="sm:col-span-4 space-y-1">
                        <label className="block text-xs font-extrabold text-slate-700 uppercase">
                          Nivel educativo *
                        </label>
                        <select
                          required
                          value={schoolLevel}
                          onChange={(e) => {
                            const nextLvl = e.target.value;
                            setSchoolLevel(nextLvl);
                            const validGrades = getGradesForSchoolLevel(nextLvl);
                            if (!validGrades.includes(schoolGrade)) setSchoolGrade('');
                            const validGroups = getGroupsForSchoolLevel(nextLvl);
                            if (!validGroups.includes(schoolGroup)) setSchoolGroup('');
                          }}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm font-semibold"
                        >
                          <option value="">Selecciona nivel...</option>
                          {availableLevels.map((lvl) => (
                            <option key={lvl} value={lvl}>
                              {lvl}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-4 space-y-1">
                        <label className="block text-xs font-extrabold text-slate-700 uppercase">
                          Grado *
                        </label>
                        <select
                          required
                          disabled={!schoolLevel}
                          value={schoolGrade}
                          onChange={(e) => setSchoolGrade(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm font-semibold disabled:opacity-60"
                        >
                          <option value="">
                            {schoolLevel ? 'Selecciona grado...' : 'Primero elige nivel...'}
                          </option>
                          {availableGrades.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-4 space-y-1">
                        <label className="block text-xs font-extrabold text-slate-700 uppercase">
                          Grupo *
                        </label>
                        <select
                          required
                          disabled={!schoolGrade}
                          value={schoolGroup}
                          onChange={(e) => setSchoolGroup(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm font-semibold disabled:opacity-60"
                        >
                          <option value="">
                            {schoolGrade ? 'Selecciona grupo...' : 'Primero elige grado...'}
                          </option>
                          {availableGroups.map((grp) => (
                            <option key={grp} value={grp}>
                              Grupo {grp}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          {/* 2. Modalidad de traslado (Semana Cultural) O Datos del Retiro/Experiencia */}
          {isRetiro ? (
            showRetiroSection2 ? (
            <div className="space-y-4 pt-2 border-t border-slate-100">
              <div className="text-xs font-black uppercase tracking-wider text-pastoral">
                2. {retiroSec2Parts.join(', ').replace(/, ([^,]*)$/, ' y $1')}
              </div>

              {settings.askTransportOption === true && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRetiroTransport('bus_esfer')}
                    className={`rounded-2xl border p-3 text-left transition-all ${
                      retiroTransport === 'bus_esfer'
                        ? 'bg-pastoral border-pastoral text-white shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-pastoral/40'
                    }`}
                  >
                    <Bus
                      className={`h-5 w-5 mb-1 ${
                        retiroTransport === 'bus_esfer' ? 'text-pastoral-gold' : 'text-pastoral'
                      }`}
                    />
                    <div className="text-xs font-black">Transporte de ESFER Salesianos</div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        retiroTransport === 'bus_esfer' ? 'text-indigo-100' : 'text-slate-500'
                      }`}
                    >
                      {isAdultRetiro
                        ? 'Me traslado en el autobús institucional'
                        : 'Mi hijo(a) se traslada en el autobús institucional'}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRetiroTransport('parents')}
                    className={`rounded-2xl border p-3 text-left transition-all ${
                      retiroTransport === 'parents'
                        ? 'bg-pastoral border-pastoral text-white shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-pastoral/40'
                    }`}
                  >
                    <Car
                      className={`h-5 w-5 mb-1 ${
                        retiroTransport === 'parents' ? 'text-pastoral-gold' : 'text-pastoral'
                      }`}
                    />
                    <div className="text-xs font-black">
                      {isAdultRetiro
                        ? 'Traslado por cuenta propia'
                        : 'Lo llevan y recogen sus papás'}
                    </div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        retiroTransport === 'parents' ? 'text-indigo-100' : 'text-slate-500'
                      }`}
                    >
                      {isAdultRetiro
                        ? 'Llegada y salida directa a la sede por cuenta propia'
                        : 'Traslado directo a la sede por cuenta familiar'}
                    </div>
                  </button>
                </div>
              )}

              {settings.askAllergies !== false && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-extrabold text-slate-700 uppercase">
                      Alergias, medicamentos o cuidados médicos *
                    </label>
                    <button
                      type="button"
                      onClick={() => setAllergies('Ninguna')}
                      className="rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 text-[10px] font-extrabold"
                    >
                      Marcar "Ninguna"
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                    placeholder='Ej. Ninguna, o especifica alergias / medicamentos que toma'
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>
              )}

              {!isAdultRetiro && settings.askAuthorizedPickup !== false && (
                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-slate-700 uppercase">
                    Personas autorizadas para recoger al alumno *
                  </label>
                  <input
                    type="text"
                    required
                    value={authorizedPickup}
                    onChange={(e) => setAuthorizedPickup(e.target.value)}
                    placeholder="Ej. María López (Mamá), Carlos Pérez (Papá), Ana López (Tía)"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>
              )}

              {settings.askImageConsent !== false && (
                <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-3.5 space-y-2">
                  <div className="text-xs font-black text-indigo-950 uppercase">
                    Autorización de uso de imagen institucional
                  </div>
                  <p className="text-[11px] text-indigo-900/90 leading-relaxed">
                    {isAdultRetiro
                      ? '¿Autorizas que fotografías o videos tomados durante esta actividad donde aparezca tu imagen puedan utilizarse con fines pastorales y de difusión institucional de ESFER Salesianos?'
                      : '¿Autorizas que fotografías o videos tomados durante esta actividad donde aparezca tu hijo(a) puedan utilizarse con fines pastorales y de difusión institucional de ESFER Salesianos?'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setImageConsent(true)}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold border transition ${
                        imageConsent
                          ? 'bg-emerald-600 border-emerald-700 text-white'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      ✓ Sí autorizo uso de imagen
                    </button>
                    <button
                      type="button"
                      onClick={() => setImageConsent(false)}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold border transition ${
                        !imageConsent
                          ? 'bg-rose-600 border-rose-700 text-white'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      ✕ No autorizo uso de imagen
                    </button>
                  </div>
                </div>
              )}
            </div>
            ) : null
          ) : (
            <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="text-xs font-black uppercase tracking-wider text-pastoral">
              2. Modalidad de Traslado Autorizada *
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {TRANSPORT_MODES.map((m) => {
                const active = mode === m.id;
                const Icon = m.id === 'own_car' ? Car : m.id === 'peer_car' ? Users : Bus;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`rounded-2xl border p-3 text-left transition-all ${
                      active
                        ? 'bg-pastoral border-pastoral text-white shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-pastoral/40'
                    }`}
                  >
                    <Icon className={`h-5 w-5 mb-1.5 ${active ? 'text-pastoral-gold' : 'text-pastoral'}`} />
                    <div className="text-xs font-black leading-tight">{m.shortLabel}</div>
                    <div className={`text-[10px] mt-0.5 ${active ? 'text-indigo-100' : 'text-slate-500'}`}>
                      {m.description}
                    </div>
                  </button>
                );
              })}
            </div>

            {mode === 'own_car' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-blue-50/60 border border-blue-200 p-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-slate-700 uppercase">
                    Placas del automóvil *
                  </label>
                  <input
                    type="text"
                    required
                    value={plate}
                    onChange={(e) => setPlate(e.target.value.toUpperCase())}
                    placeholder="Ej. EFA-482-A"
                    className="w-full rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-sm font-mono font-black uppercase"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-slate-700 uppercase">
                    Marca, modelo y color <span className="text-slate-400 font-normal normal-case">(opc.)</span>
                  </label>
                  <input
                    type="text"
                    value={carModelColor}
                    onChange={(e) => setCarModelColor(e.target.value)}
                    placeholder="Ej. Nissan Versa Blanco"
                    className="w-full rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            {mode === 'peer_car' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-amber-50/60 border border-amber-200 p-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-slate-700 uppercase">
                    Nombre del compañero conductor *
                  </label>
                  <input
                    type="text"
                    required
                    value={driverName}
                    onChange={(e) => setDriverName(sanitizeNameInput(e.target.value))}
                    placeholder="Nombre completo del conductor"
                    className="w-full rounded-xl border border-amber-200 bg-white px-3.5 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-slate-700 uppercase">
                    Placas del automóvil *
                  </label>
                  <input
                    type="text"
                    required
                    value={plate}
                    onChange={(e) => setPlate(e.target.value.toUpperCase())}
                    placeholder="Ej. EFA-482-A"
                    className="w-full rounded-xl border border-amber-200 bg-white px-3.5 py-2 text-sm font-mono font-black uppercase"
                  />
                </div>
              </div>
            )}

            {/* Permanencia vespertina explícita por fecha (aplica a todas las modalidades) */}
            <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-3">
              <div>
                <div className="text-xs font-black text-emerald-950 uppercase tracking-wide">
                  Permanencia vespertina en Plantel Cordilleras (solo fechas habilitadas)
                </div>
                <p className="text-[11px] text-emerald-900/90 mt-0.5 leading-relaxed">
                  Marca <strong>únicamente</strong> los días en los que autorizas expresamente que
                  tu hijo(a) permanezca en Plantel Cordilleras por la tarde (sin regresar al
                  término de la jornada matutina / autobús escolar de las 2:15 pm). Si no marcas
                  ningún día, quedará registrado <strong>SIN autorización de permanencia</strong>.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {availablePermanenceDates.map((dateLabel) => {
                  const checked = permanenceDates.includes(dateLabel);
                  return (
                    <label
                      key={dateLabel}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 cursor-pointer select-none transition ${
                        checked
                          ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs'
                          : 'bg-white border-emerald-200 text-emerald-950 hover:border-emerald-400'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePermanenceDate(dateLabel)}
                        className="h-4 w-4 rounded border-emerald-300 text-emerald-700"
                      />
                      <span className="text-xs font-extrabold">{dateLabel}</span>
                    </label>
                  );
                })}
              </div>

              {mode !== 'own_car' && permanenceDates.length > 0 && (
                <div className="space-y-1 pt-1">
                  <label className="block text-xs font-extrabold text-emerald-950 uppercase">
                    ¿Quién lo recoge o cómo se regresa al terminar la tarde? *
                  </label>
                  <input
                    type="text"
                    required
                    value={permanenceReturnPlan}
                    onChange={(e) => setPermanenceReturnPlan(e.target.value)}
                    placeholder="Ej. Pasa por él/ella su mamá / Con su compañero Juan Pérez..."
                    className="w-full rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-800"
                  />
                </div>
              )}
            </div>
          </div>
          )}

          {/* Paso Padre / Madre / Tutor (o correo propio si es mayor de edad) y Emergencia */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="text-xs font-black uppercase tracking-wider text-pastoral">
              {isAdultRetiro
                ? `${parentStepNum}. Tu Correo (recibe copia) y Contacto de Emergencia`
                : `${parentStepNum}. Datos del Padre, Madre o Tutor y Contacto de Emergencia`}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {!isAdultRetiro && (
                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-slate-700 uppercase">
                    Nombre completo del padre/madre/tutor *
                  </label>
                  <input
                    type="text"
                    required
                    value={parentName}
                    onChange={(e) => setParentName(sanitizeNameInput(e.target.value))}
                    placeholder="Nombre y apellidos"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>
              )}
              <div className={`space-y-1 ${isAdultRetiro ? 'sm:col-span-2' : ''}`}>
                <label className="block text-xs font-extrabold text-slate-700 uppercase">
                  {isAdultRetiro
                    ? 'Tu correo electrónico (recibe copia) *'
                    : 'Correo del padre/madre (recibe copia) *'}
                </label>
                <input
                  type="email"
                  required
                  value={parentEmail}
                  onChange={(e) => setParentEmail(e.target.value)}
                  placeholder={isAdultRetiro ? 'tu.correo@gmail.com' : 'papa.mama@gmail.com'}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-extrabold text-slate-700 uppercase">
                  En caso de emergencia contactar a *
                </label>
                <input
                  type="text"
                  required
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(sanitizeNameInput(e.target.value))}
                  placeholder="Nombre y apellidos"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-extrabold text-slate-700 uppercase">
                  Teléfono / Celular de emergencia (10 dígitos) *
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  value={emergencyPhone}
                  onChange={(e) => setEmergencyPhone(sanitizePhoneInput(e.target.value))}
                  placeholder="Ej. 6141234567"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Paso Carta Responsiva + INE (opcional) + Firma */}
          <div className="space-y-4 pt-2 border-t border-slate-100">
            <div className="text-xs font-black uppercase tracking-wider text-pastoral flex items-center gap-1.5">
              <FileText className="h-4 w-4" />
              <span>
                {requireIne
                  ? `${legalStepNum}. Carta Responsiva, INE y Firma Digital`
                  : `${legalStepNum}. Carta Responsiva y Firma Digital`}
              </span>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-[11px] text-slate-700 leading-relaxed space-y-2 max-h-48 overflow-y-auto">
              <p>{previewClause}</p>
              {settings.customLegalNote && String(settings.customLegalNote).trim() && (
                <p className="font-semibold text-slate-800">
                  {String(settings.customLegalNote).trim()}
                </p>
              )}
              <p>
                {isAdultRetiro
                  ? 'Por lo que manifiesto expresamente, por mi propio derecho y como mayor de edad, que conozco los riesgos que dicha experiencia implica, sabiendo que pueden ocurrir accidentes, y con pleno consentimiento participo en la misma, '
                  : 'Por lo que manifestamos expresamente, como sus padres y/o tutores, que conocemos los riesgos que dicha experiencia implica, sabiendo que pueden ocurrir accidentes, y con pleno consentimiento autorizamos el traslado y participación en las actividades, '}
                <strong>
                  deslindando así de toda responsabilidad a los organizadores del evento, a la
                  escuela ESFER Salesianos y a la “Congregación Salesiana de San Juan Bosco
                  Provincia de Cristo Rey y María Auxiliadora AR”
                </strong>, así como a cualquiera de sus representantes legales ante cualquier situación
                adversa que pudiera suceder durante la realización de dicha experiencia.
              </p>
              <p>
                <strong>{isAdultRetiro ? 'POR ELLO DECLARO:' : 'POR ELLO DECLARAMOS:'}</strong>{' '}
                {isAdultRetiro
                  ? 'Bajo protesta de decir verdad que soy mayor de edad, conozco el convenio y reglamento relacionado con la experiencia, y acepto participar libremente en la misma.'
                  : 'Bajo protesta de decir verdad que somos los padres y/o tutores del(a) menor amparado(a) en la presente carta y que conocemos el convenio relacionado con la experiencia; por dichas razones, aceptamos que nuestro(a) hijo(a) participe de la misma.'}
              </p>
            </div>

            {/* Foto INE (solo si la campaña la solicita) */}
            {requireIne && (
              <div className="rounded-2xl bg-indigo-50/50 border border-indigo-200 p-4 flex flex-col sm:flex-row items-center gap-4">
                <div className="h-20 w-28 rounded-xl bg-white border border-indigo-200 overflow-hidden flex items-center justify-center shrink-0">
                  {inePhotoDataUrl ? (
                    <img src={inePhotoDataUrl} alt="INE" className="h-full w-full object-cover" />
                  ) : (
                    <Camera className="h-7 w-7 text-slate-300" />
                  )}
                </div>
                <div className="flex-1 text-center sm:text-left space-y-1.5">
                  <div className="text-xs font-extrabold text-slate-800 uppercase">
                    {isAdultRetiro
                      ? 'Foto de tu INE / identificación oficial (frente) *'
                      : 'Foto de INE del padre, madre o tutor (frente) *'}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Uso confidencial exclusivo del Departamento de Pastoral para validar la firma.
                  </p>
                  <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                    <input
                      ref={ineCameraRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleIneSelect}
                      className="hidden"
                    />
                    <input
                      ref={ineGalleryRef}
                      type="file"
                      accept="image/*"
                      onChange={handleIneSelect}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={processingIne}
                      onClick={() => ineCameraRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-3 py-1.5 text-xs font-extrabold"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>{processingIne ? 'Procesando...' : 'Tomar foto INE'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={processingIne}
                      onClick={() => ineGalleryRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 px-3 py-1.5 text-xs font-extrabold"
                    >
                      <span>Subir imagen</span>
                    </button>
                    {inePhotoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setInePhotoDataUrl('')}
                        className="inline-flex items-center gap-1 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-2.5 py-1.5 text-xs font-bold"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Firma digital */}
            <SignaturePad
              value={signatureDataUrl}
              onChange={setSignatureDataUrl}
              label={
                isAdultRetiro
                  ? 'Tu firma autógrafa (Mayor de edad) *'
                  : 'Firma autógrafa del padre, madre o tutor *'
              }
            />

            {/* Aceptación */}
            <label className="flex items-start gap-2.5 cursor-pointer select-none rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
              <input
                type="checkbox"
                checked={acceptedLetter}
                onChange={(e) => setAcceptedLetter(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-pastoral shrink-0"
              />
              <span className="text-xs font-bold text-slate-700 leading-snug">
                {isAdultRetiro
                  ? 'Declaro bajo protesta de decir verdad que soy mayor de edad, acepto la '
                  : 'Declaro bajo protesta de decir verdad que soy padre, madre o tutor legal del alumno, acepto la '}
                <strong>Carta Responsiva</strong> anterior y el{' '}
                <strong>Aviso de Privacidad</strong> de ESFER Salesianos (uso exclusivo para
                seguridad y control escolar; derechos ARCO en pastoral@esfersalesianos.edu.mx). *
              </span>
            </label>
          </div>

          {error && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 space-y-2.5 text-xs font-bold text-rose-700">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {offerManualReview && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => submitPermit({ forceManualReview: true })}
                  className="w-full rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs py-2.5 px-3"
                >
                  Enviar carta a revisión manual de Pastoral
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
            <span>
              {submitting
                ? 'Guardando carta responsiva...'
                : isRetiro
                  ? 'Firmar y Generar Pase Digital'
                  : 'Firmar y Generar Permiso de Traslado'}
            </span>
          </button>
        </form>
      </main>
    </div>
  );
}
