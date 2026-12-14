import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Users,
  Cake,
  ClipboardList,
  Copy,
  MessageCircle,
  ExternalLink,
  Maximize2,
  QrCode,
  Printer,
  RefreshCw,
  Download,
  Plus,
  Edit3,
  Trash2,
  Power,
  Search,
  X,
  Calendar,
  Sparkles,
  Phone,
  Mail,
  Camera,
  ShieldAlert,
  HeartPulse,
  ShieldCheck,
  Image as ImageIcon,
  KeyRound,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { LogoImage } from '../common/LogoImage';
import { PLANTEL_BADGE_STYLES } from '../../constants/config';
import {
  mjsDirectoryService,
  buildMjsDirectoryLink,
  normalizePersonKey,
  compressMemberPhoto,
  MJS_DIRECTORY_ASSOCIATIONS,
  MJS_DIRECTORY_ROLES,
  MJS_DIRECTORY_PLANTELES,
} from '../../services/mjsDirectoryService';
import { registrationService } from '../../services/registrationService';
import { buildQrImageUrl } from '../../services/evaluationService';
import { MjsStudyPanel } from './MjsStudyPanel';
import { MjsBirthdayCardModal } from './MjsBirthdayCardModal';
import { DEFAULT_MJS_PRIVACY_TEXT } from '../public/PublicMjsDirectoryFormView';

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function parseBirthParts(iso = '') {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

function calcAge(iso = '') {
  const p = parseBirthParts(iso);
  if (!p) return null;
  const now = new Date();
  let age = now.getFullYear() - p.year;
  const currentMonth = now.getMonth() + 1;
  const currentDay = now.getDate();
  if (currentMonth < p.month || (currentMonth === p.month && currentDay < p.day)) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

function formatBirthdayShort(iso = '') {
  const p = parseBirthParts(iso);
  if (!p) return '—';
  const monthShort = (MONTH_NAMES[p.month - 1] || '').slice(0, 3);
  return `${String(p.day).padStart(2, '0')} ${monthShort}`;
}

function csvEscape(val) {
  const str = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/[",]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function cleanPhoneDigits(phone = '') {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `52${digits}`;
  return digits;
}

const EMPTY_MEMBER_FORM = {
  id: null,
  firstName: '',
  paternalLastName: '',
  maternalLastName: '',
  birthDate: '',
  associations: [],
  plantel: 'Glandorff',
  mjsRole: 'Integrante',
  phone: '',
  email: '',
  emergencyContactName: '',
  emergencyContactRelationship: '',
  emergencyContactPhone: '',
  allergies: '',
  photoDataUrl: '',
};

function getInitials(fullName = '') {
  return String(fullName || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
}

export function MjsManagementView({
  isOpen = true,
  onToggleOpen,
  isStudyOpen = true,
  onToggleStudyOpen,
  privacyEnabled = true,
  privacyText = '',
  onSavePrivacyConfig,
  onPrintQrPoster,
  onToast,
}) {
  const [subTab, setSubTab] = useState('directorio'); // 'directorio' | 'cumpleanos' | 'estudio'
  const [members, setMembers] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filtros Directorio
  const [searchQuery, setSearchQuery] = useState('');
  const [assocFilter, setAssocFilter] = useState('Todas');
  const [plantelFilter, setPlantelFilter] = useState('Todos');
  const [roleFilter, setRoleFilter] = useState('Todos');
  const [eventFilter, setEventFilter] = useState('Todos');

  // Filtro Ficha de Cumpleaños
  const [birthdayMonth, setBirthdayMonth] = useState(() => new Date().getMonth() + 1); // 1..12 o 0 (todos)
  const [birthdayCardMember, setBirthdayCardMember] = useState(null);

  // Configuración del Aviso de Privacidad del Directorio
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [draftPrivacyEnabled, setDraftPrivacyEnabled] = useState(privacyEnabled);
  const [draftPrivacyText, setDraftPrivacyText] = useState(
    privacyText || DEFAULT_MJS_PRIVACY_TEXT
  );

  // Modal Agregar / Editar miembro y Proyector QR
  const [editingMember, setEditingMember] = useState(null);
  const [savingMember, setSavingMember] = useState(false);
  const [togglingAccessId, setTogglingAccessId] = useState('');
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [projectorOpen, setProjectorOpen] = useState(false);
  const [duplicatesOpen, setDuplicatesOpen] = useState(false);
  const [cleaningDupes, setCleaningDupes] = useState(false);
  const modalPhotoInputRef = useRef(null);

  // Detector automático de posibles duplicados (mismo nombre normalizado o mismo teléfono)
  const duplicateGroups = useMemo(() => {
    const byKey = new Map();
    const seenMemberIds = new Set();
    const groups = [];

    // 1) Agrupar por nombre completo normalizado
    members.forEach((m) => {
      const nKey = normalizePersonKey(m.fullName || '');
      if (!nKey || nKey.length < 4) return;
      if (!byKey.has(`n:${nKey}`)) byKey.set(`n:${nKey}`, []);
      byKey.get(`n:${nKey}`).push(m);
    });
    byKey.forEach((list) => {
      if (list.length > 1) {
        const sorted = [...list].sort((a, b) =>
          String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
        );
        sorted.forEach((m) => seenMemberIds.add(m.id));
        groups.push({
          key: `name-${sorted[0].id}`,
          reason: 'Mismo nombre completo',
          title: sorted[0].fullName,
          items: sorted,
        });
      }
    });

    // 2) Agrupar restantes por mismo teléfono (últimos 10 dígitos)
    const byPhone = new Map();
    members.forEach((m) => {
      if (seenMemberIds.has(m.id)) return;
      const d = String(m.phone || '').replace(/\D/g, '').slice(-10);
      if (d.length < 8) return;
      if (!byPhone.has(d)) byPhone.set(d, []);
      byPhone.get(d).push(m);
    });
    byPhone.forEach((list, phoneKey) => {
      if (list.length > 1) {
        const sorted = [...list].sort((a, b) =>
          String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
        );
        groups.push({
          key: `phone-${phoneKey}`,
          reason: `Mismo teléfono (${phoneKey})`,
          title: sorted[0].fullName,
          items: sorted,
        });
      }
    });

    return groups;
  }, [members]);

  const handleKeepNewestInGroup = async (group) => {
    if (!group || group.items.length < 2) return;
    const [, ...toRemove] = group.items;
    if (
      !window.confirm(
        `¿Conservar el registro más reciente de "${group.title}" y eliminar ${toRemove.length} duplicado(s)?`
      )
    ) {
      return;
    }
    setCleaningDupes(true);
    try {
      for (const dup of toRemove) {
        await mjsDirectoryService.deleteMember(dup.id);
      }
      const removedIds = new Set(toRemove.map((d) => d.id));
      setMembers((prev) => prev.filter((m) => !removedIds.has(m.id)));
      onToast?.(`Se eliminaron ${toRemove.length} duplicado(s) de ${group.title}`, 'success');
    } catch {
      onToast?.('No se pudieron eliminar algunos duplicados.', 'error');
    } finally {
      setCleaningDupes(false);
    }
  };

  const handleModalPhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessingPhoto(true);
    try {
      const dataUrl = await compressMemberPhoto(file, 256, 0.78);
      setEditingMember((prev) => (prev ? { ...prev, photoDataUrl: dataUrl } : prev));
    } catch (err) {
      if (onToast) onToast(err?.message || 'No se pudo procesar la foto.', 'error');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const registerUrl = useMemo(() => buildMjsDirectoryLink(), []);
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `¡Hola! Te compartimos el enlace para registrarte en el *Directorio oficial del MJS — ESFER Salesianos*:\n${registerUrl}`
  )}`;

  const loadData = async () => {
    setLoading(true);
    try {
      const [dirList, regList] = await Promise.all([
        mjsDirectoryService.listAllMembers(),
        registrationService.listAllRegistrations().catch(() => []),
      ]);
      setMembers(dirList);
      setRegistrations(regList);
      // Sincronizar silenciosamente el índice privado de Inscripción Rápida MJS
      mjsDirectoryService.syncAllLookupEntries(dirList).catch(() => {});
    } catch (err) {
      console.warn('Error al cargar Directorio MJS:', err);
      if (onToast) onToast('No se pudo cargar el Directorio MJS.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mapa automático: persona -> lista de eventos en los que se ha inscrito/participado
  const participationByMemberId = useMemo(() => {
    const byName = new Map();
    const byEmail = new Map();
    const byPhone = new Map();

    const addEventToMap = (map, key, evInfo) => {
      if (!key) return;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(evInfo);
    };

    registrations.forEach((r) => {
      const evInfo = {
        eventId: r.eventId || r.eventTitle,
        title: r.eventTitle || 'Evento',
        date: r.eventDate || '',
        attended: Boolean(r.attended),
      };
      addEventToMap(byName, normalizePersonKey(r.fullName), evInfo);
      if (r.email) addEventToMap(byEmail, String(r.email).trim().toLowerCase(), evInfo);
      const digits = cleanPhoneDigits(r.phone);
      if (digits.length >= 10) addEventToMap(byPhone, digits.slice(-10), evInfo);
    });

    const out = new Map();
    members.forEach((m) => {
      const found = [];
      const seen = new Set();
      const collect = (arr) => {
        (arr || []).forEach((ev) => {
          const k = `${ev.eventId}::${ev.title}`;
          if (!seen.has(k)) {
            seen.add(k);
            found.push(ev);
          }
        });
      };
      collect(byName.get(normalizePersonKey(m.fullName)));
      if (m.email) collect(byEmail.get(String(m.email).trim().toLowerCase()));
      const digits = cleanPhoneDigits(m.phone);
      if (digits.length >= 10) collect(byPhone.get(digits.slice(-10)));
      out.set(m.id, found);
    });
    return out;
  }, [members, registrations]);

  const distinctRegisteredEvents = useMemo(() => {
    const map = new Map();
    registrations.forEach((r) => {
      const key = r.eventId || r.eventTitle;
      if (key && !map.has(key)) {
        map.set(key, { id: key, title: r.eventTitle || key, date: r.eventDate || '' });
      }
    });
    return Array.from(map.values()).sort((a, b) =>
      String(b.date || '').localeCompare(String(a.date || ''))
    );
  }, [registrations]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (assocFilter !== 'Todas' && !(m.associations || []).includes(assocFilter)) return false;
      if (plantelFilter !== 'Todos' && m.plantel !== plantelFilter) return false;
      if (roleFilter !== 'Todos' && (m.mjsRole || 'Integrante') !== roleFilter) return false;
      if (eventFilter !== 'Todos') {
        const participated = participationByMemberId.get(m.id) || [];
        if (!participated.some((ev) => ev.eventId === eventFilter)) return false;
      }
      if (q) {
        const hay = [
          m.fullName,
          m.firstName,
          m.paternalLastName,
          m.maternalLastName,
          m.plantel,
          m.email,
          m.phone,
          ...(m.associations || []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    members,
    assocFilter,
    plantelFilter,
    roleFilter,
    eventFilter,
    searchQuery,
    participationByMemberId,
  ]);

  // Ficha de cumpleaños filtrada y ordenada por día del mes
  const birthdayList = useMemo(() => {
    const now = new Date();
    const todayM = now.getMonth() + 1;
    const todayD = now.getDate();

    return members
      .filter((m) => {
        const p = parseBirthParts(m.birthDate);
        if (!p) return false;
        if (birthdayMonth > 0 && p.month !== birthdayMonth) return false;
        if (assocFilter !== 'Todas' && !(m.associations || []).includes(assocFilter)) return false;
        if (plantelFilter !== 'Todos' && m.plantel !== plantelFilter) return false;
        return true;
      })
      .map((m) => {
        const p = parseBirthParts(m.birthDate);
        const isToday = p.month === todayM && p.day === todayD;
        return {
          ...m,
          birthParts: p,
          turningAge: now.getFullYear() - p.year,
          isToday,
        };
      })
      .sort((a, b) => {
        if (a.birthParts.month !== b.birthParts.month) {
          return a.birthParts.month - b.birthParts.month;
        }
        return a.birthParts.day - b.birthParts.day;
      });
  }, [members, birthdayMonth, assocFilter, plantelFilter]);

  const currentMonthBirthdaysCount = useMemo(() => {
    const mNow = new Date().getMonth() + 1;
    return members.filter((m) => parseBirthParts(m.birthDate)?.month === mNow).length;
  }, [members]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(registerUrl);
      if (onToast) onToast('Enlace de registro al Directorio MJS copiado', 'success');
    } catch {
      if (onToast) onToast('No se pudo copiar automáticamente.', 'info');
    }
  };

  const handleSaveMember = async (e) => {
    e.preventDefault();
    if (!editingMember) return;
    if (!editingMember.firstName.trim() || !editingMember.paternalLastName.trim()) {
      if (onToast) onToast('Escribe al menos Nombre y Apellido Paterno.', 'error');
      return;
    }
    setSavingMember(true);
    try {
      const payload = {
        firstName: editingMember.firstName.trim(),
        paternalLastName: editingMember.paternalLastName.trim(),
        maternalLastName: editingMember.maternalLastName.trim(),
        birthDate: editingMember.birthDate || '',
        associations: editingMember.associations || [],
        plantel: editingMember.plantel || 'Glandorff',
        mjsRole: editingMember.mjsRole || 'Integrante',
        phone: editingMember.phone.trim(),
        email: editingMember.email.trim(),
        emergencyContactName: (editingMember.emergencyContactName || '').trim(),
        emergencyContactRelationship: (editingMember.emergencyContactRelationship || '').trim(),
        emergencyContactPhone: (editingMember.emergencyContactPhone || '').trim(),
        allergies: (editingMember.allergies || '').trim(),
        photoDataUrl: editingMember.photoDataUrl || '',
      };
      if (editingMember.id) {
        await mjsDirectoryService.updateMember(editingMember.id, payload);
        if (onToast) onToast('Integrante actualizado en el Directorio MJS', 'success');
      } else {
        await mjsDirectoryService.addMember(payload);
        if (onToast) onToast('Integrante agregado al Directorio MJS', 'success');
      }
      setEditingMember(null);
      await loadData();
    } catch {
      if (onToast) onToast('No se pudo guardar el integrante.', 'error');
    } finally {
      setSavingMember(false);
    }
  };

  const handleDeleteMember = async (member) => {
    const ok = window.confirm(`¿Eliminar a "${member.fullName}" del Directorio MJS?`);
    if (!ok) return;
    try {
      await mjsDirectoryService.deleteMember(member.id);
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      if (onToast) onToast('Registro eliminado del Directorio MJS', 'info');
    } catch {
      if (onToast) onToast('No se pudo eliminar el registro.', 'error');
    }
  };

  const handleToggleAnimatorAccess = async (member) => {
    if (!member.email || !member.email.includes('@')) {
      onToast?.(
        'Primero agrega un correo electrónico (Gmail o personal) editando la ficha de este integrante.',
        'error'
      );
      return;
    }
    const nextAuth = !member.appAccessAuthorized;
    setTogglingAccessId(member.id);
    try {
      await mjsDirectoryService.setAnimatorAppAccess(member, nextAuth);
      setMembers((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, appAccessAuthorized: nextAuth } : m))
      );
      onToast?.(
        nextAuth
          ? `Acceso a la app autorizado para ${member.fullName}. Ya puede activar su cuenta con ${member.email}.`
          : `Acceso a la app revocado para ${member.fullName}.`,
        nextAuth ? 'success' : 'info'
      );
    } catch (err) {
      onToast?.(err?.message || 'No se pudo actualizar el acceso.', 'error');
    } finally {
      setTogglingAccessId('');
    }
  };

  const exportCsv = () => {
    const isBday = subTab === 'cumpleanos';
    const list = isBday ? birthdayList : filteredMembers;
    const headers = [
      'Nombre(s)',
      'Apellido Paterno',
      'Apellido Materno',
      'Fecha de Nacimiento',
      'Edad',
      'Asociación(es) MJS',
      'Plantel',
      'Rol MJS',
      'Teléfono',
      'Correo',
      'Contacto de Emergencia',
      'Parentesco Emergencia',
      'Teléfono de Emergencia',
      'Alergias / Cuidados Especiales',
      'Eventos Participados',
    ];
    const rows = list.map((m) => {
      const evs = (participationByMemberId.get(m.id) || []).map((e) => e.title).join(' | ');
      return [
        m.firstName || '',
        m.paternalLastName || '',
        m.maternalLastName || '',
        m.birthDate || '',
        calcAge(m.birthDate) ?? '',
        (m.associations || []).join(' | '),
        m.plantel || '',
        m.mjsRole || 'Integrante',
        m.phone || '',
        m.email || '',
        m.emergencyContactName || '',
        m.emergencyContactRelationship || '',
        m.emergencyContactPhone || '',
        m.allergies || '',
        evs,
      ];
    });
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = isBday
      ? `cumpleanos-mjs-${birthdayMonth ? MONTH_NAMES[birthdayMonth - 1] : 'todos'}.csv`
      : `directorio-mjs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-pastoral/10 text-pastoral px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider mb-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Exclusivo Coordinación de Pastoral</span>
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
            Gestión MJS · Movimiento Juvenil Salesiano
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Directorio oficial, cruce de participación en eventos, ficha de cumpleaños y estudio MJS.
          </p>
        </div>

        {onToggleOpen && (
          <button
            type="button"
            onClick={() => onToggleOpen(!isOpen)}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-extrabold shadow-sm transition-colors shrink-0 ${
              isOpen
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-slate-700 hover:bg-slate-800 text-white'
            }`}
          >
            <Power className="h-4 w-4" />
            <span>
              {isOpen ? 'Autorregistro Abierto' : 'Autorregistro Cerrado'}
            </span>
          </button>
        )}
      </div>

      {/* Subpestañas internas del Hub MJS */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'directorio', label: `Directorio MJS (${members.length})`, icon: Users },
          {
            id: 'cumpleanos',
            label: `Ficha de Cumpleaños (${currentMonthBirthdaysCount} este mes)`,
            icon: Cake,
          },
          { id: 'estudio', label: 'Estudio MJS', icon: ClipboardList },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-extrabold transition-all ${
                active
                  ? 'bg-pastoral text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:border-pastoral/40'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUBPESTAÑA 1: DIRECTORIO MJS */}
      {subTab === 'directorio' && (
        <div className="space-y-5">
          {/* Tarjeta Enlace y QR de Autorregistro */}
          <section className="rounded-3xl bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3F4DAE] text-white p-5 shadow-card">
            <div className="flex flex-col md:flex-row items-center gap-5">
              <div className="bg-white p-2.5 rounded-2xl shadow-lg shrink-0">
                <img
                  src={buildQrImageUrl(registerUrl, 180)}
                  alt="QR Registro Directorio MJS"
                  className="h-24 w-24 sm:h-28 sm:w-28 object-contain"
                />
              </div>
              <div className="flex-1 space-y-2.5 text-center md:text-left min-w-0">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-bold text-pastoral-gold">
                  <QrCode className="h-3.5 w-3.5" />
                  <span>Enlace de Autorregistro al Directorio MJS</span>
                </div>
                <p className="text-xs sm:text-sm text-indigo-100 leading-relaxed">
                  Comparte este enlace o QR para que cada integrante, animador o asesor registre su
                  nombre completo, fecha de nacimiento y asociación(es) sin iniciar sesión.
                </p>
                <div className="flex flex-wrap justify-center md:justify-start gap-2">
                  <button
                    type="button"
                    onClick={copyLink}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral-gold hover:bg-amber-400 text-pastoral-deep font-extrabold text-xs px-3.5 py-2"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copiar enlace</span>
                  </button>
                  <a
                    href={whatsappShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white font-extrabold text-xs px-3.5 py-2"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </a>
                  <a
                    href={registerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs px-3.5 py-2"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Abrir formulario</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setProjectorOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white text-pastoral-deep hover:bg-indigo-50 font-black text-xs px-3.5 py-2 shadow-sm"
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
                          title: 'Registro al Directorio Oficial del MJS',
                          subtitle: 'Movimiento Juvenil Salesiano · ESFER Chihuahua',
                          plantel: 'General',
                          url: registerUrl,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs px-3.5 py-2"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Póster QR</span>
                    </button>
                  )}
                  {onSavePrivacyConfig && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftPrivacyEnabled(privacyEnabled);
                        setDraftPrivacyText(privacyText.trim() || DEFAULT_MJS_PRIVACY_TEXT);
                        setPrivacyModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs px-3.5 py-2"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-pastoral-gold" />
                      <span>
                        Aviso de Privacidad ({privacyEnabled ? 'Activo' : 'Oculto'})
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Alerta de posibles duplicados */}
          {duplicateGroups.length > 0 && (
            <section className="rounded-3xl bg-amber-50 border-2 border-amber-300 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs sm:text-sm font-black text-amber-950">
                    Se detectaron {duplicateGroups.length} persona(s) con registros duplicados en el
                    Directorio MJS
                  </div>
                  <p className="text-[11px] text-amber-900/90">
                    Puedes revisar cada caso lado a lado y conservar solo la ficha más reciente.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDuplicatesOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs px-4 py-2 shrink-0 shadow-xs"
              >
                <span>Revisar y limpiar duplicados</span>
              </button>
            </section>
          )}

          {/* Filtros y Acciones */}
          <section className="rounded-3xl bg-white border border-slate-200 p-4 shadow-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por nombre, apellido, asociación o teléfono..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white pl-9 pr-3 py-2 text-xs font-semibold focus:outline-none focus:border-pastoral"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingMember({ ...EMPTY_MEMBER_FORM })}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-extrabold shadow-sm"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Agregar registro</span>
                </button>
                <button
                  type="button"
                  onClick={loadData}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 text-xs font-bold"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Actualizar</span>
                </button>
                <button
                  type="button"
                  onClick={exportCsv}
                  disabled={filteredMembers.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-40 text-white px-3.5 py-2 text-xs font-extrabold shadow-sm"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Exportar Excel</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                value={assocFilter}
                onChange={(e) => setAssocFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 max-w-full"
              >
                <option value="Todas">Asociación: Todas</option>
                {MJS_DIRECTORY_ASSOCIATIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>

              <select
                value={plantelFilter}
                onChange={(e) => setPlantelFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 max-w-full"
              >
                <option value="Todos">Plantel: Todos</option>
                {MJS_DIRECTORY_PLANTELES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 max-w-full"
              >
                <option value="Todos">Rol: Todos</option>
                {MJS_DIRECTORY_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>

              <select
                value={eventFilter}
                onChange={(e) => setEventFilter(e.target.value)}
                className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-extrabold text-indigo-900 max-w-full sm:max-w-xs"
                title="Filtra integrantes que se hayan inscrito a un evento específico"
              >
                <option value="Todos">Evento participado: Todos</option>
                {distinctRegisteredEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} {ev.date ? `(${ev.date})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* Listado del Directorio */}
          {loading ? (
            <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-2">
              <div className="h-8 w-8 rounded-full border-4 border-pastoral/20 border-t-pastoral animate-spin mx-auto" />
              <p className="text-xs font-bold text-slate-500">Cargando Directorio MJS...</p>
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-2">
              <Users className="h-10 w-10 text-slate-300 mx-auto" />
              <h3 className="font-extrabold text-slate-800">
                No hay registros en el Directorio MJS para estos filtros
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                Comparte el enlace de autorregistro o pulsa <strong>Agregar registro</strong> para
                empezar a construir tu directorio.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredMembers.map((m) => {
                const age = calcAge(m.birthDate);
                const participated = participationByMemberId.get(m.id) || [];
                const waDigits = cleanPhoneDigits(m.phone);
                return (
                  <article
                    key={m.id}
                    className="rounded-3xl bg-white border border-slate-200 p-4 shadow-card space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="h-12 w-12 rounded-2xl bg-pastoral/10 border border-pastoral/15 overflow-hidden flex items-center justify-center shrink-0">
                          {m.photoDataUrl ? (
                            <img
                              src={m.photoDataUrl}
                              alt={m.fullName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="text-sm font-black text-pastoral-deep">
                              {getInitials(m.fullName) || '?'}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                              PLANTEL_BADGE_STYLES[m.plantel] || PLANTEL_BADGE_STYLES.General
                            }`}
                          >
                            {m.plantel}
                          </span>
                          <span className="rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-extrabold">
                            {m.mjsRole || 'Integrante'}
                          </span>
                        </div>
                        <h3 className="text-sm sm:text-base font-black text-slate-900 mt-1 truncate">
                          {m.fullName}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-0.5">
                          {m.birthDate && (
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                              <Cake className="h-3.5 w-3.5 text-amber-500" />
                              {formatBirthdayShort(m.birthDate)}
                              {age !== null ? (
                                age < 5 ? (
                                  <span className="text-amber-600 font-extrabold">
                                    (año por corregir)
                                  </span>
                                ) : (
                                  ` (${age} años)`
                                )
                              ) : (
                                ''
                              )}
                            </span>
                          )}
                          {m.phone && (
                            <a
                              href={waDigits ? `https://wa.me/${waDigits}` : undefined}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                            >
                              <Phone className="h-3 w-3" />
                              {m.phone}
                            </a>
                          )}
                          {m.email && (
                            <a
                              href={`mailto:${m.email}`}
                              className="inline-flex items-center gap-1 text-slate-500 hover:text-pastoral truncate"
                            >
                              <Mail className="h-3 w-3" />
                              {m.email}
                            </a>
                          )}
                        </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingMember({
                              ...EMPTY_MEMBER_FORM,
                              ...m,
                              associations: Array.isArray(m.associations) ? m.associations : [],
                            })
                          }
                          className="p-1.5 rounded-lg text-slate-400 hover:text-pastoral hover:bg-pastoral/10 transition-colors"
                          title="Editar registro"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMember(m)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Eliminar registro"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Asociaciones */}
                    <div className="flex flex-wrap gap-1.5">
                      {(m.associations || []).map((assoc) => (
                        <span
                          key={assoc}
                          className="rounded-lg bg-pastoral/10 text-pastoral-deep border border-pastoral/20 px-2.5 py-0.5 text-[11px] font-extrabold"
                        >
                          {assoc}
                        </span>
                      ))}
                    </div>

                    {/* Contacto de emergencia y alergias */}
                    {(m.emergencyContactName || m.emergencyContactPhone || m.allergies) && (
                      <div className="rounded-2xl bg-rose-50/60 border border-rose-200/70 px-3 py-2 space-y-1 text-[11px]">
                        {(m.emergencyContactName || m.emergencyContactPhone) && (
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-rose-900">
                            <span className="inline-flex items-center gap-1 font-extrabold">
                              <ShieldAlert className="h-3 w-3 text-rose-600 shrink-0" />
                              Emergencia:
                            </span>
                            <span className="font-semibold">
                              {m.emergencyContactName || '—'}
                              {m.emergencyContactRelationship
                                ? ` (${m.emergencyContactRelationship})`
                                : ''}
                            </span>
                            {m.emergencyContactPhone && (
                              <a
                                href={`tel:${String(m.emergencyContactPhone).replace(/\D/g, '')}`}
                                className="font-black text-rose-700 hover:underline"
                              >
                                {m.emergencyContactPhone}
                              </a>
                            )}
                          </div>
                        )}
                        {m.allergies && (
                          <div className="flex items-start gap-1 text-amber-950">
                            <HeartPulse className="h-3 w-3 text-amber-600 shrink-0 mt-0.5" />
                            <span>
                              <strong className="font-extrabold">Alergias / Cuidados:</strong>{' '}
                              {m.allergies}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Control de acceso a la App para Animadores MJS */}
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={togglingAccessId === m.id}
                        onClick={() => handleToggleAnimatorAccess(m)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-extrabold transition-colors ${
                          m.appAccessAuthorized
                            ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-800 border border-slate-200'
                        }`}
                        title={
                          m.email
                            ? m.appAccessAuthorized
                              ? 'Clic para revocar autorización de acceso'
                              : 'Autorizar a este correo para activar su cuenta de Animador MJS'
                            : 'Agrega primero un correo electrónico en Editar'
                        }
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>
                          {togglingAccessId === m.id
                            ? 'Actualizando...'
                            : m.appAccessAuthorized
                              ? '✓ Acceso App Autorizado'
                              : 'Autorizar acceso App'}
                        </span>
                      </button>

                      {m.appAccessAuthorized && waDigits && (
                        <a
                          href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                            `¡Hola ${m.firstName}! 👋 Ya autorizamos tu acceso como Animador MJS al Portal Pastoral ESFER.\n\n1. Entra a: ${window.location.origin}\n2. Selecciona "Animador MJS"\n3. Toca "Activar mi cuenta", escribe tu correo ${m.email} e inventa una contraseña nueva solo para esta app (no uses la de tu Gmail).\n\n¡Ahí encontrarás el Repositorio y el Planeador de Sesiones de tu asociación!`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white px-2.5 py-1.5 text-[11px] font-extrabold transition-colors"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>Enviar instrucciones</span>
                        </a>
                      )}
                    </div>

                    {/* Eventos participados (cruce automático con Inscripciones) */}
                    {participated.length > 0 && (
                      <div className="pt-2 border-t border-slate-100 space-y-1">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700 flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          <span>Eventos en los que ha participado ({participated.length})</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {participated.map((ev, idx) => (
                            <span
                              key={`${ev.eventId}-${idx}`}
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold border ${
                                ev.attended
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                              }`}
                            >
                              {ev.attended ? '✓ ' : ''}
                              {ev.title}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBPESTAÑA 2: FICHA DE CUMPLEAÑOS */}
      {subTab === 'cumpleanos' && (
        <div className="space-y-4">
          <section className="rounded-3xl bg-white border border-slate-200 p-4 shadow-card flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={birthdayMonth}
                onChange={(e) => setBirthdayMonth(Number(e.target.value))}
                className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-950"
              >
                <option value={0}>Todos los meses</option>
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                value={assocFilter}
                onChange={(e) => setAssocFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700"
              >
                <option value="Todas">Asociación: Todas</option>
                {MJS_DIRECTORY_ASSOCIATIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>

              <select
                value={plantelFilter}
                onChange={(e) => setPlantelFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700"
              >
                <option value="Todos">Plantel: Todos</option>
                {MJS_DIRECTORY_PLANTELES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={exportCsv}
              disabled={birthdayList.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-40 text-white px-3.5 py-2 text-xs font-extrabold shadow-sm"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar Ficha (Excel)</span>
            </button>
          </section>

          {birthdayList.length === 0 ? (
            <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-2">
              <Cake className="h-10 w-10 text-slate-300 mx-auto" />
              <h3 className="font-extrabold text-slate-800">
                No hay cumpleaños registrados para este mes y filtros
              </h3>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {birthdayList.map((m) => {
                const waDigits = cleanPhoneDigits(m.phone);
                const congratsUrl = waDigits
                  ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
                      `¡Muchas felicidades en tu cumpleaños, ${m.firstName}! 🎂🎉 Que Don Bosco y María Auxiliadora te bendigan hoy y siempre. — Pastoral ESFER Salesianos`
                    )}`
                  : '';
                return (
                  <div
                    key={m.id}
                    className={`rounded-3xl border p-4 shadow-card space-y-2.5 ${
                      m.isToday
                        ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-300/60'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2.5 min-w-0">
                        {m.photoDataUrl ? (
                          <div className="relative shrink-0">
                            <img
                              src={m.photoDataUrl}
                              alt={m.fullName}
                              className={`h-12 w-12 rounded-2xl object-cover border-2 ${
                                m.isToday ? 'border-amber-500' : 'border-pastoral/20'
                              }`}
                            />
                            <span
                              className={`absolute -bottom-1 -right-1 rounded-md px-1.5 py-0.5 text-[9px] font-black leading-none shadow-sm ${
                                m.isToday
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-pastoral text-white'
                              }`}
                            >
                              {String(m.birthParts.day).padStart(2, '0')}
                            </span>
                          </div>
                        ) : (
                          <div
                            className={`h-12 w-12 rounded-2xl flex flex-col items-center justify-center font-black leading-none shrink-0 ${
                              m.isToday
                                ? 'bg-amber-500 text-white'
                                : 'bg-pastoral/10 text-pastoral-deep'
                            }`}
                          >
                            <span className="text-base">{String(m.birthParts.day).padStart(2, '0')}</span>
                            <span className="text-[9px] uppercase">
                              {(MONTH_NAMES[m.birthParts.month - 1] || '').slice(0, 3)}
                            </span>
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-sm font-black text-slate-900 truncate">
                            {m.fullName}
                          </div>
                          <div className="text-[11px] font-bold text-slate-500">
                            {String(m.birthParts.day).padStart(2, '0')}{' '}
                            {(MONTH_NAMES[m.birthParts.month - 1] || '').slice(0, 3)} · Cumple{' '}
                            {m.turningAge} años · {m.plantel}
                          </div>
                        </div>
                      </div>
                      {m.isToday && (
                        <span className="rounded-full bg-amber-500 text-white px-2.5 py-0.5 text-[10px] font-black uppercase">
                          ¡Hoy!
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {(m.associations || []).map((a) => (
                        <span
                          key={a}
                          className="rounded-md bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-bold"
                        >
                          {a}
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setBirthdayCardMember(m)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white font-extrabold text-xs py-2 px-3 transition-colors"
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>Crear tarjeta</span>
                      </button>
                      {congratsUrl && (
                        <a
                          href={congratsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white font-extrabold text-xs py-2 px-3 transition-colors"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBPESTAÑA 3: ESTUDIO MJS */}
      {subTab === 'estudio' && (
        <MjsStudyPanel
          isOpen={isStudyOpen}
          onToggleOpen={onToggleStudyOpen}
          onPrintQrPoster={onPrintQrPoster}
          onToast={onToast}
        />
      )}

      {/* Modal Agregar / Editar Integrante */}
      <Modal
        open={Boolean(editingMember)}
        onClose={() => !savingMember && setEditingMember(null)}
        title={editingMember?.id ? 'Editar integrante MJS' : 'Agregar integrante al Directorio MJS'}
        maxWidth="max-w-lg"
      >
        {editingMember && (
          <form onSubmit={handleSaveMember} className="space-y-4">
            {/* Foto del integrante */}
            <div className="flex items-center gap-3.5 rounded-2xl bg-slate-50 border border-slate-200 p-3">
              <div className="h-14 w-14 rounded-2xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                {editingMember.photoDataUrl ? (
                  <img
                    src={editingMember.photoDataUrl}
                    alt="Foto"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Camera className="h-5 w-5 text-slate-300" />
                )}
              </div>
              <div className="flex-1 space-y-1">
                <div className="text-[11px] font-extrabold text-slate-700 uppercase">
                  Foto del integrante (opcional)
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={modalPhotoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleModalPhotoSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={processingPhoto}
                    onClick={() => modalPhotoInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 hover:border-pastoral px-2.5 py-1 text-[11px] font-extrabold text-slate-700 hover:text-pastoral"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>
                      {processingPhoto
                        ? 'Procesando...'
                        : editingMember.photoDataUrl
                        ? 'Cambiar foto'
                        : 'Subir foto'}
                    </span>
                  </button>
                  {editingMember.photoDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditingMember((p) => ({ ...p, photoDataUrl: '' }))
                      }
                      className="rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1 text-[11px] font-bold text-rose-700"
                    >
                      Quitar
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Nombre(s) *
                </label>
                <input
                  type="text"
                  required
                  value={editingMember.firstName}
                  onChange={(e) =>
                    setEditingMember((p) => ({ ...p, firstName: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Apellido Paterno *
                </label>
                <input
                  type="text"
                  required
                  value={editingMember.paternalLastName}
                  onChange={(e) =>
                    setEditingMember((p) => ({ ...p, paternalLastName: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Apellido Materno
                </label>
                <input
                  type="text"
                  value={editingMember.maternalLastName}
                  onChange={(e) =>
                    setEditingMember((p) => ({ ...p, maternalLastName: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Fecha de nacimiento
                </label>
                <input
                  type="date"
                  value={editingMember.birthDate}
                  onChange={(e) =>
                    setEditingMember((p) => ({ ...p, birthDate: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Plantel / Sede
                </label>
                <select
                  value={editingMember.plantel}
                  onChange={(e) => setEditingMember((p) => ({ ...p, plantel: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  {MJS_DIRECTORY_PLANTELES.map((pl) => (
                    <option key={pl} value={pl}>
                      {pl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Rol MJS
                </label>
                <select
                  value={editingMember.mjsRole}
                  onChange={(e) => setEditingMember((p) => ({ ...p, mjsRole: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  {MJS_DIRECTORY_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1.5">
                Asociación(es) MJS
              </label>
              <div className="flex flex-wrap gap-1.5">
                {MJS_DIRECTORY_ASSOCIATIONS.map((a) => {
                  const active = (editingMember.associations || []).includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      onClick={() =>
                        setEditingMember((p) => ({
                          ...p,
                          associations: active
                            ? p.associations.filter((item) => item !== a)
                            : [...p.associations, a],
                        }))
                      }
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold ${
                        active
                          ? 'bg-pastoral border-pastoral text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      {active ? '✓ ' : ''}
                      {a}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Teléfono / WhatsApp
                </label>
                <input
                  type="tel"
                  value={editingMember.phone}
                  onChange={(e) => setEditingMember((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  value={editingMember.email}
                  onChange={(e) => setEditingMember((p) => ({ ...p, email: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="rounded-2xl bg-rose-50/50 border border-rose-200/70 p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-black text-rose-800 uppercase">
                <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                <span>Contacto de emergencia y salud</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                    Nombre completo
                  </label>
                  <input
                    type="text"
                    value={editingMember.emergencyContactName || ''}
                    onChange={(e) =>
                      setEditingMember((p) => ({ ...p, emergencyContactName: e.target.value }))
                    }
                    placeholder="Ej. Laura López"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                    Parentesco
                  </label>
                  <input
                    type="text"
                    value={editingMember.emergencyContactRelationship || ''}
                    onChange={(e) =>
                      setEditingMember((p) => ({
                        ...p,
                        emergencyContactRelationship: e.target.value,
                      }))
                    }
                    placeholder="Ej. Mamá, Papá, Tutor"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                    Teléfono de emergencia
                  </label>
                  <input
                    type="tel"
                    value={editingMember.emergencyContactPhone || ''}
                    onChange={(e) =>
                      setEditingMember((p) => ({ ...p, emergencyContactPhone: e.target.value }))
                    }
                    placeholder="Ej. 614 987 6543"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Alergias / cuidados especiales
                </label>
                <textarea
                  rows={2}
                  value={editingMember.allergies || ''}
                  onChange={(e) =>
                    setEditingMember((p) => ({ ...p, allergies: e.target.value }))
                  }
                  placeholder="Alergias, medicamentos o cuidados médicos especiales"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs resize-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingMember}
                onClick={() => setEditingMember(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingMember}
                className="rounded-xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-40 text-white px-5 py-2 text-xs font-extrabold shadow-sm"
              >
                {savingMember ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Configuración del Aviso de Privacidad */}
      <Modal
        open={privacyModalOpen}
        onClose={() => setPrivacyModalOpen(false)}
        title="Aviso de Privacidad · Directorio MJS"
        maxWidth="max-w-xl"
      >
        <div className="space-y-4">
          <label className="flex items-start gap-3 rounded-2xl bg-slate-50 border border-slate-200 p-3.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={draftPrivacyEnabled}
              onChange={(e) => setDraftPrivacyEnabled(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-pastoral focus:ring-pastoral shrink-0"
            />
            <div>
              <div className="text-xs font-black text-slate-800">
                Mostrar Aviso de Privacidad y casilla de aceptación en el registro
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Puedes activarlo o desactivarlo en cualquier momento según lo que necesites.
              </p>
            </div>
          </label>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-extrabold text-slate-700 uppercase">
                Texto del Aviso de Privacidad
              </label>
              <button
                type="button"
                onClick={() => setDraftPrivacyText(DEFAULT_MJS_PRIVACY_TEXT)}
                className="text-[11px] font-extrabold text-pastoral hover:underline"
              >
                Restaurar texto sugerido
              </button>
            </div>
            <textarea
              rows={9}
              value={draftPrivacyText}
              onChange={(e) => setDraftPrivacyText(e.target.value)}
              placeholder="Escribe o pega aquí el Aviso de Privacidad institucional..."
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white p-3 text-xs text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPrivacyModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                onSavePrivacyConfig?.({
                  enabled: draftPrivacyEnabled,
                  text: draftPrivacyText.trim(),
                });
                setPrivacyModalOpen(false);
              }}
              className="rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-5 py-2 text-xs font-extrabold shadow-sm"
            >
              Guardar configuración
            </button>
          </div>
        </div>
      </Modal>

      {/* Ventana flotante: Generador de Tarjeta de Cumpleaños */}
      <MjsBirthdayCardModal
        open={Boolean(birthdayCardMember)}
        onClose={() => setBirthdayCardMember(null)}
        member={birthdayCardMember}
        onToast={onToast}
      />

      {/* Modal Revisar y Limpiar Duplicados */}
      <Modal
        open={duplicatesOpen}
        onClose={() => setDuplicatesOpen(false)}
        title={`Posibles Duplicados en Directorio MJS (${duplicateGroups.length})`}
        maxWidth="max-w-2xl"
      >
        {duplicateGroups.length === 0 ? (
          <div className="py-8 text-center text-sm font-bold text-emerald-700">
            ✓ ¡Excelente! No quedan registros duplicados en el Directorio MJS.
          </div>
        ) : (
          <div className="space-y-4">
            {duplicateGroups.map((grp) => (
              <div
                key={grp.key}
                className="rounded-2xl border border-amber-200 bg-amber-50/40 p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-black text-slate-900">{grp.title}</div>
                    <div className="text-[11px] font-bold text-amber-800">
                      {grp.reason} · {grp.items.length} registros encontrados
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={cleaningDupes}
                    onClick={() => handleKeepNewestInGroup(grp)}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-[11px] px-3 py-1.5"
                  >
                    Conservar más reciente y limpiar
                  </button>
                </div>

                <div className="space-y-1.5">
                  {grp.items.map((item, idx) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-white border border-slate-200 p-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-black text-slate-900">{item.fullName}</span>
                          {idx === 0 && (
                            <span className="rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-extrabold">
                              Más reciente
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {item.plantel} · {(item.associations || []).join(', ') || 'Sin asociación'}{' '}
                          {item.phone ? `· Tel: ${item.phone}` : ''}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Registrado:{' '}
                          {item.createdAt
                            ? new Date(item.createdAt).toLocaleString('es-MX')
                            : 'Sin fecha'}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={cleaningDupes}
                        onClick={async () => {
                          if (!window.confirm(`¿Eliminar este registro de "${item.fullName}"?`))
                            return;
                          setCleaningDupes(true);
                          try {
                            await mjsDirectoryService.deleteMember(item.id);
                            setMembers((prev) => prev.filter((m) => m.id !== item.id));
                            onToast?.('Registro duplicado eliminado', 'info');
                          } finally {
                            setCleaningDupes(false);
                          }
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                        title="Eliminar este registro"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Proyector QR en pantalla completa */}
      {projectorOpen &&
        (typeof document !== 'undefined'
          ? createPortal(
              <div
                className="no-print fixed inset-0 z-[100] bg-gradient-to-br from-[#0F173D] via-[#1A235A] to-[#2B3890] text-white flex flex-col p-6 overflow-y-auto"
                onClick={() => setProjectorOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => setProjectorOpen(false)}
                  className="fixed top-4 right-4 z-10 inline-flex items-center gap-1.5 rounded-2xl bg-white/15 hover:bg-white/25 px-4 py-2 text-xs font-extrabold text-white"
                >
                  <X className="h-4 w-4" />
                  <span>Cerrar proyector</span>
                </button>
                <div
                  className="my-auto mx-auto max-w-xl w-full text-center space-y-5 py-8"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="inline-flex items-center gap-2.5 bg-white/95 rounded-full px-5 py-2 shadow-lg">
                    <LogoImage type="esfer" className="h-7 w-auto" />
                    <span className="h-4 w-px bg-slate-200" />
                    <LogoImage type="pastoral" className="h-7 w-auto" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-extrabold uppercase tracking-widest text-pastoral-gold">
                      Escanea para registrarte · Movimiento Juvenil Salesiano
                    </div>
                    <h2 className="text-2xl sm:text-4xl font-black">Directorio Oficial del MJS</h2>
                  </div>
                  <div className="inline-block bg-white p-5 rounded-3xl shadow-2xl">
                    <img
                      src={buildQrImageUrl(registerUrl, 360)}
                      alt="QR Registro Directorio MJS"
                      className="h-64 w-64 sm:h-80 sm:w-80 object-contain"
                    />
                  </div>
                  <div className="text-xs font-bold text-indigo-200">
                    {members.length} persona(s) registradas hasta ahora
                  </div>
                </div>
              </div>,
              document.body
            )
          : null)}
    </div>
  );
}
