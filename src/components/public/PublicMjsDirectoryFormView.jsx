import React, { useState, useRef } from 'react';
import {
  CheckCircle2,
  Send,
  Lock,
  Sparkles,
  Cake,
  Users,
  MapPin,
  AlertCircle,
  UserPlus,
  Camera,
  Trash2,
  ShieldAlert,
  HeartPulse,
  ShieldCheck,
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
import {
  mjsDirectoryService,
  compressMemberPhoto,
  MJS_DIRECTORY_ASSOCIATIONS,
  MJS_DIRECTORY_ROLES,
  MJS_DIRECTORY_PLANTELES,
} from '../../services/mjsDirectoryService';
import { MJS_MAIN_LOGO, getMjsAssociationLogo } from '../../constants/mjsLogos';

export const DEFAULT_MJS_PRIVACY_TEXT = `Responsable: La Coordinación de Pastoral de ESFER Salesianos (Chihuahua) es responsable del uso, resguardo y protección de los datos personales proporcionados en este formulario.

Datos recabados: Fotografía, nombre completo, fecha de nacimiento, plantel o sede, asociación(es) del MJS, rol, teléfono, correo electrónico, contacto de emergencia y, en su caso, alergias o cuidados especiales.

Finalidades del tratamiento: Sus datos serán utilizados exclusivamente para fines pastorales y formativos internos: (1) integrar el directorio oficial y dar seguimiento a la participación en actividades y eventos del Movimiento Juvenil Salesiano (MJS); (2) salvaguardar la integridad y atención oportuna en caso de emergencia médica o cuidado especial; (3) celebrar cumpleaños dentro de la comunidad MJS; y (4) habilitar el acceso al repositorio de recursos pastorales en el caso de animadores y asesores.

Confidencialidad y menores de edad: La información se resguarda de forma confidencial, no se comparte con terceros ni se utiliza con fines comerciales. En el caso de menores de edad, el registro se realiza con conocimiento y autorización de su madre, padre o tutor.

Derechos ARCO (Acceso, Rectificación, Cancelación y Oposición): En cualquier momento puedes solicitar la actualización, corrección o eliminación definitiva de tus datos escribiendo a pastoral@esfersalesianos.edu.mx.`;

export function PublicMjsDirectoryFormView({
  isOpen = true,
  syncing = false,
  privacyEnabled = true,
  privacyText = '',
}) {
  const [firstName, setFirstName] = useState('');
  const [paternalLastName, setPaternalLastName] = useState('');
  const [maternalLastName, setMaternalLastName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [associations, setAssociations] = useState([]);
  const [plantel, setPlantel] = useState('');
  const [mjsRole, setMjsRole] = useState('Integrante');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactRelationship, setEmergencyContactRelationship] = useState('');
  const [emergencyContactCustomRel, setEmergencyContactCustomRel] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [allergies, setAllergies] = useState('');
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [showPrivacyText, setShowPrivacyText] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [closeHint, setCloseHint] = useState(false);
  const [error, setError] = useState('');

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
      setError(err?.message || 'No se pudo cargar la foto.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const toggleAssociation = (assoc) => {
    setAssociations((prev) =>
      prev.includes(assoc) ? prev.filter((a) => a !== assoc) : [...prev, assoc]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!photoDataUrl) {
      setError('Por favor tómate o sube una fotografía para completar tu registro.');
      return;
    }
    if (!firstName.trim()) {
      setError('Por favor escribe tu nombre(s).');
      return;
    }
    if (!paternalLastName.trim()) {
      setError('Por favor escribe tu apellido paterno.');
      return;
    }
    if (!maternalLastName.trim()) {
      setError('Por favor escribe tu apellido materno.');
      return;
    }
    if (!birthDate) {
      setError('Por favor selecciona tu día, mes y año de nacimiento.');
      return;
    }
    const birthMatch = String(birthDate).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!birthMatch) {
      setError('Por favor selecciona una fecha de nacimiento válida (día, mes y año).');
      return;
    }
    const bYear = Number(birthMatch[1]);
    const bMonth = Number(birthMatch[2]);
    const bDay = Number(birthMatch[3]);
    const nowDate = new Date();
    let calcAge = nowDate.getFullYear() - bYear;
    if (
      nowDate.getMonth() + 1 < bMonth ||
      (nowDate.getMonth() + 1 === bMonth && nowDate.getDate() < bDay)
    ) {
      calcAge -= 1;
    }
    if (calcAge < 6 || calcAge > 99) {
      setError(
        'Revisa tu año de nacimiento: asegúrate de seleccionar el año en que naciste (no el año actual).'
      );
      return;
    }
    if (associations.length === 0) {
      setError('Por favor selecciona al menos una asociación del MJS en la que participas.');
      return;
    }
    if (!plantel) {
      setError('Por favor selecciona tu plantel o sede.');
      return;
    }
    const emailRequired = mjsRole !== 'Integrante';
    if (emailRequired && !email.trim()) {
      setError(
        'Por favor escribe tu correo electrónico (puede ser Gmail o personal) para poder habilitarte el acceso al repositorio.'
      );
      return;
    }
    const finalRelationship =
      emergencyContactRelationship === 'Otro'
        ? emergencyContactCustomRel.trim()
        : emergencyContactRelationship;
    const myFullNameErr = validateFullName(
      [firstName, paternalLastName, maternalLastName].join(' '),
      'tu nombre y apellidos'
    );
    if (myFullNameErr) {
      setError(myFullNameErr);
      return;
    }
    if (phone.trim()) {
      const myPhoneErr = validateMexicanPhone(phone, 'tu teléfono o WhatsApp');
      if (myPhoneErr) {
        setError(myPhoneErr);
        return;
      }
    }
    const emgNameErr = validateFullName(
      emergencyContactName,
      'el nombre completo de tu contacto de emergencia'
    );
    if (emgNameErr) {
      setError(emgNameErr);
      return;
    }
    if (!finalRelationship) {
      setError('Por favor indica el parentesco de tu contacto de emergencia.');
      return;
    }
    const emgPhoneErr = validateMexicanPhone(
      emergencyContactPhone,
      'el teléfono de tu contacto de emergencia'
    );
    if (emgPhoneErr) {
      setError(emgPhoneErr);
      return;
    }
    if (!allergies.trim()) {
      setError(
        'Por favor indica tus alergias o cuidados especiales (si no tienes, escribe "Ninguna").'
      );
      return;
    }
    if (privacyEnabled && !privacyAccepted) {
      setError('Por favor lee y acepta el Aviso de Privacidad para continuar.');
      return;
    }

    setSubmitting(true);
    try {
      const candidateFullName = [firstName, paternalLastName, maternalLastName]
        .map((s) => String(s || '').trim())
        .filter(Boolean)
        .join(' ');
      const isDuplicate = await mjsDirectoryService.checkDuplicateMember({
        fullName: candidateFullName,
        phone: phone.trim(),
        birthDate,
      });
      if (isDuplicate) {
        setError(
          '¡Ya existe un registro tuyo en el Directorio del MJS! No necesitas volver a registrarte. Si cambiaste de teléfono, foto o asociación, avisa a tu animador o al Departamento de Pastoral para actualizar tu ficha.'
        );
        setSubmitting(false);
        return;
      }

      const saved = await mjsDirectoryService.addMember({
        firstName: firstName.trim(),
        paternalLastName: paternalLastName.trim(),
        maternalLastName: maternalLastName.trim(),
        birthDate,
        associations,
        plantel,
        mjsRole,
        phone: phone.trim(),
        email: email.trim(),
        emergencyContactName: emergencyContactName.trim(),
        emergencyContactRelationship: finalRelationship,
        emergencyContactPhone: emergencyContactPhone.trim(),
        allergies: allergies.trim(),
        ...(privacyEnabled ? { privacyAcceptedAt: new Date().toISOString() } : {}),
        photoDataUrl: photoDataUrl || '',
      });
      setSubmittedRecord(saved);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Error al registrar en Directorio MJS:', err);
      setError('No se pudo guardar tu registro. Revisa tu conexión e intenta nuevamente.');
    } finally {
      setSubmitting(false);
    }
  };

  if (syncing && !isOpen) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-2">
            <LogoImage type="esfer" className="h-7 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-7 w-auto" />
          </div>
          <div className="h-10 w-10 rounded-full border-4 border-pastoral/20 border-t-pastoral animate-spin mx-auto" />
          <h1 className="text-lg font-black text-slate-900">Cargando registro MJS...</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Un momento por favor, estamos conectando con el Portal Pastoral.
          </p>
        </div>
      </div>
    );
  }

  if (!isOpen) {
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
          <h1 className="text-xl font-black text-slate-900">Registro cerrado</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            El registro al <strong>Directorio del MJS</strong> se encuentra cerrado en este
            momento.
          </p>
          <p className="text-xs font-semibold text-slate-400">Ya puedes cerrar esta ventana.</p>
        </div>
      </div>
    );
  }

  if (submittedRecord) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3F4DAE] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white p-8 shadow-2xl text-center space-y-5">
          <div className="h-16 w-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-black text-slate-900">¡Registro completado!</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              <strong>{submittedRecord.fullName}</strong> quedó registrado(a) en el{' '}
              <strong>Directorio del Movimiento Juvenil Salesiano (MJS)</strong>.
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-left text-xs text-slate-700 space-y-1.5">
            <div>
              <strong>Plantel / Sede:</strong> {submittedRecord.plantel}
            </div>
            <div>
              <strong>Asociación(es):</strong> {(submittedRecord.associations || []).join(', ')}
            </div>
            <div>
              <strong>Fecha de nacimiento:</strong> {submittedRecord.birthDate}
            </div>
          </div>
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                setSubmittedRecord(null);
                setFirstName('');
                setPaternalLastName('');
                setMaternalLastName('');
                setBirthDate('');
                setAssociations([]);
                setPhone('');
                setEmail('');
                setEmergencyContactName('');
                setEmergencyContactRelationship('');
                setEmergencyContactCustomRel('');
                setEmergencyContactPhone('');
                setAllergies('');
                setPrivacyAccepted(false);
                setPhotoDataUrl('');
                setCloseHint(false);
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 font-extrabold text-sm py-3 transition-colors"
            >
              <UserPlus className="h-4 w-4" />
              <span>Registrar a otra persona</span>
            </button>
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
          </div>
          {closeHint && (
            <p className="text-xs font-semibold text-slate-500">
              Tu registro quedó guardado. Ya puedes cerrar esta pestaña.
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      <header className="bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3F4DAE] text-white px-4 pt-6 pb-10">
        <div className="max-w-2xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2.5 bg-white/95 rounded-full px-4 py-1.5 shadow-sm">
            <LogoImage type="esfer" className="h-6 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-6 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <img src={MJS_MAIN_LOGO} alt="MJS" className="h-6 w-auto object-contain" />
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-pastoral-gold">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Movimiento Juvenil Salesiano · Chihuahua</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black leading-tight">
            Registro al Directorio MJS
          </h1>
          <p className="text-xs sm:text-sm text-indigo-100 leading-relaxed">
            Completa tus datos para integrarte al directorio oficial del MJS de ESFER Salesianos,
            celebrar tu cumpleaños y dar seguimiento a tu participación en las experiencias del ciclo.
          </p>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 -mt-5">
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-7 shadow-card space-y-5"
        >
          {/* Foto de perfil obligatoria */}
          <div className="flex flex-col sm:flex-row items-center gap-4 rounded-2xl bg-slate-50 border border-slate-200/80 p-4">
            <div className="h-20 w-20 rounded-full bg-white border-2 border-pastoral/20 overflow-hidden flex items-center justify-center shrink-0 shadow-xs">
              {photoDataUrl ? (
                <img src={photoDataUrl} alt="Vista previa" className="h-full w-full object-cover" />
              ) : (
                <Camera className="h-7 w-7 text-slate-300" />
              )}
            </div>
            <div className="flex-1 text-center sm:text-left space-y-1.5">
              <div className="text-xs font-extrabold text-slate-800 uppercase">
                Fotografía *
              </div>
              <p className="text-[11px] text-slate-500">
                Tómate una foto o elige una de tu galería para tu ficha del MJS y cumpleaños.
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
                  className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-3 py-1.5 text-xs font-extrabold shadow-xs transition-colors"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>{processingPhoto ? 'Procesando...' : 'Tomar foto'}</span>
                </button>
                <button
                  type="button"
                  disabled={processingPhoto}
                  onClick={() => galleryInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 hover:border-pastoral text-slate-700 hover:text-pastoral px-3 py-1.5 text-xs font-extrabold transition-colors"
                >
                  <span>Subir de galería</span>
                </button>
                {photoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl('')}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 px-2.5 py-1.5 text-xs font-bold"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Quitar</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Nombre y Apellidos */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-extrabold text-slate-700 uppercase">
                Nombre(s) *
              </label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(sanitizeNameInput(e.target.value))}
                placeholder="Ej. María José"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral focus:bg-white"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-extrabold text-slate-700 uppercase">
                Apellido Paterno *
              </label>
              <input
                type="text"
                required
                value={paternalLastName}
                onChange={(e) => setPaternalLastName(sanitizeNameInput(e.target.value))}
                placeholder="Ej. Hernández"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral focus:bg-white"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-extrabold text-slate-700 uppercase">
                Apellido Materno *
              </label>
              <input
                type="text"
                required
                value={maternalLastName}
                onChange={(e) => setMaternalLastName(sanitizeNameInput(e.target.value))}
                placeholder="Ej. López"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral focus:bg-white"
              />
            </div>
          </div>

          {/* Fecha de nacimiento (Día / Mes / Año explícitos para evitar año actual por error) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 uppercase">
                <Cake className="h-3.5 w-3.5 text-pastoral" />
                <span>Fecha de nacimiento *</span>
              </label>
              {(() => {
                const [bY = '', bM = '', bD = ''] = String(birthDate || '').split('-');
                const maxBirthYear = new Date().getFullYear() - 6;
                const years = [];
                for (let y = maxBirthYear; y >= 1945; y -= 1) years.push(y);
                const months = [
                  ['01', 'Ene'],
                  ['02', 'Feb'],
                  ['03', 'Mar'],
                  ['04', 'Abr'],
                  ['05', 'May'],
                  ['06', 'Jun'],
                  ['07', 'Jul'],
                  ['08', 'Ago'],
                  ['09', 'Sep'],
                  ['10', 'Oct'],
                  ['11', 'Nov'],
                  ['12', 'Dic'],
                ];
                const updateParts = (nextY, nextM, nextD) => {
                  if (!nextY && !nextM && !nextD) {
                    setBirthDate('');
                    return;
                  }
                  setBirthDate(`${nextY || ''}-${nextM || ''}-${nextD || ''}`);
                };
                return (
                  <div className="grid grid-cols-3 gap-1.5">
                    <select
                      required
                      value={bD}
                      onChange={(e) => updateParts(bY, bM, e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral focus:bg-white"
                    >
                      <option value="">Día</option>
                      {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map(
                        (d) => (
                          <option key={d} value={d}>
                            {Number(d)}
                          </option>
                        )
                      )}
                    </select>
                    <select
                      required
                      value={bM}
                      onChange={(e) => updateParts(bY, e.target.value, bD)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral focus:bg-white"
                    >
                      <option value="">Mes</option>
                      {months.map(([val, lbl]) => (
                        <option key={val} value={val}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                    <select
                      required
                      value={bY}
                      onChange={(e) => updateParts(e.target.value, bM, bD)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral focus:bg-white"
                    >
                      <option value="">Año</option>
                      {years.map((y) => (
                        <option key={y} value={String(y)}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })()}
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-extrabold text-slate-700 uppercase">
                Participación / Rol
              </label>
              <select
                value={mjsRole}
                onChange={(e) => setMjsRole(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral focus:bg-white"
              >
                {MJS_DIRECTORY_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Asociación(es) MJS - Selección Múltiple */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 uppercase">
              <Users className="h-3.5 w-3.5 text-pastoral" />
              <span>Asociación(es) en la(s) que participas * (puedes elegir varias)</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MJS_DIRECTORY_ASSOCIATIONS.map((assoc) => {
                const active = associations.includes(assoc);
                const assocLogo = getMjsAssociationLogo(assoc);
                return (
                  <button
                    key={assoc}
                    type="button"
                    onClick={() => toggleAssociation(assoc)}
                    className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2 text-left text-xs font-extrabold transition-all ${
                      active
                        ? 'bg-pastoral border-pastoral text-white shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-pastoral/40'
                    }`}
                  >
                    {assocLogo ? (
                      <span className="h-9 w-9 rounded-xl bg-white p-1 flex items-center justify-center shrink-0 shadow-xs">
                        <img
                          src={assocLogo}
                          alt={assoc}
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
                    <span className="flex-1 leading-snug">{assoc}</span>
                    {active && <span className="text-sm font-black shrink-0">✓</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Plantel / Sede */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 uppercase">
              <MapPin className="h-3.5 w-3.5 text-pastoral" />
              <span>Plantel / Sede *</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {MJS_DIRECTORY_PLANTELES.map((p) => {
                const active = plantel === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPlantel(p)}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-all ${
                      active
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-indigo-300'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Contacto opcional */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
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
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral focus:bg-white"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-extrabold text-slate-700 uppercase">
                Correo electrónico{' '}
                {mjsRole !== 'Integrante' ? (
                  <span className="text-rose-600">*</span>
                ) : (
                  <span className="text-slate-400 font-normal normal-case">(opcional)</span>
                )}
              </label>
              <input
                type="email"
                required={mjsRole !== 'Integrante'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tucorreo@gmail.com"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral focus:bg-white"
              />
              <p className="text-[11px] text-slate-500">
                Puede ser Gmail, personal o institucional (necesario para dar acceso al repositorio
                a animadores).
              </p>
            </div>
          </div>

          {/* Contacto de emergencia y salud (obligatorios) */}
          <div className="rounded-2xl bg-rose-50/50 border border-rose-200/70 p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-black text-rose-800 uppercase">
              <ShieldAlert className="h-4 w-4 text-rose-600" />
              <span>Contacto de Emergencia y Cuidados Especiales *</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-extrabold text-slate-700 uppercase">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  required
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(sanitizeNameInput(e.target.value))}
                  placeholder="Ej. Laura López"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-300/40 focus:border-rose-400"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-extrabold text-slate-700 uppercase">
                  Parentesco *
                </label>
                <select
                  required
                  value={emergencyContactRelationship}
                  onChange={(e) => setEmergencyContactRelationship(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-300/40 focus:border-rose-400"
                >
                  <option value="">Selecciona...</option>
                  <option value="Mamá">Mamá</option>
                  <option value="Papá">Papá</option>
                  <option value="Tutor(a)">Tutor(a)</option>
                  <option value="Hermano(a)">Hermano(a)</option>
                  <option value="Abuelo(a)">Abuelo(a)</option>
                  <option value="Tío(a)">Tío(a)</option>
                  <option value="Otro">Otro</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-extrabold text-slate-700 uppercase">
                  Teléfono de emergencia (10 dígitos) *
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(sanitizePhoneInput(e.target.value))}
                  placeholder="Ej. 6149876543"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-300/40 focus:border-rose-400"
                />
              </div>
            </div>

            {emergencyContactRelationship === 'Otro' && (
              <div className="space-y-1">
                <label className="block text-xs font-extrabold text-slate-700 uppercase">
                  Especifica el parentesco *
                </label>
                <input
                  type="text"
                  required
                  value={emergencyContactCustomRel}
                  onChange={(e) => setEmergencyContactCustomRel(e.target.value)}
                  placeholder="Ej. Padrino, Primo, Cuidador..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-300/40 focus:border-rose-400"
                />
              </div>
            )}

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 uppercase">
                  <HeartPulse className="h-3.5 w-3.5 text-rose-600" />
                  <span>Alergias o cuidados especiales *</span>
                </label>
                <button
                  type="button"
                  onClick={() => setAllergies('Ninguna')}
                  className="rounded-lg bg-white border border-rose-200 hover:bg-rose-100 text-rose-700 px-2.5 py-0.5 text-[11px] font-extrabold transition-colors"
                >
                  Marcar “Ninguna”
                </button>
              </div>
              <textarea
                rows={2}
                required
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder="Ej. Alergia a la penicilina, asma, medicamento que toma, o escribe 'Ninguna'"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-300/40 focus:border-rose-400 resize-none"
              />
            </div>
          </div>

          {/* Aviso de Privacidad (configurable desde Gestión MJS) */}
          {privacyEnabled && (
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
                <div className="rounded-xl bg-white border border-slate-200/80 p-3.5 text-[11px] text-slate-600 leading-relaxed space-y-2 max-h-56 overflow-y-auto whitespace-pre-line">
                  {privacyText.trim() || DEFAULT_MJS_PRIVACY_TEXT}
                </div>
              ) : (
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Tus datos personales, fotografía y contacto de emergencia serán resguardados por
                  la <strong>Coordinación de Pastoral de ESFER Salesianos</strong> únicamente para
                  la organización interna del MJS, atención de emergencias, celebración de
                  cumpleaños y acceso de animadores al repositorio. No se comparten con terceros.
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
                  He leído y acepto el <strong>Aviso de Privacidad</strong> y autorizo el uso de mis
                  datos (o los de mi hijo/a) exclusivamente para fines pastorales del MJS. *
                </span>
              </label>
            </div>
          )}

          {error && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2 text-xs font-bold text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-50 text-white font-black text-sm py-3.5 shadow-md transition-colors"
          >
            <Send className="h-4 w-4" />
            <span>{submitting ? 'Guardando registro...' : 'Registrarme en el Directorio MJS'}</span>
          </button>
        </form>
      </main>
    </div>
  );
}
