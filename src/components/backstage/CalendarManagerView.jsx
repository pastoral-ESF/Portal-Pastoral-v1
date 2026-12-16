import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarPlus,
  Edit3,
  Trash2,
  Eye,
  Lock,
  MapPin,
  Clock,
  FileText,
  LayoutGrid,
  CalendarDays,
  CalendarClock,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CheckSquare,
  ClipboardCheck,
  UserPlus,
  Search,
  UploadCloud,
  Plus,
  Presentation,
  X,
  SlidersHorizontal,
  ChevronDown,
  Sparkles,
  Share2,
  Copy,
  Check,
  Download,
  ExternalLink,
} from 'lucide-react';
import {
  PLANTELES,
  CARTA_PLANTEL_OPTIONS,
  EVENT_CATEGORIES,
  PLANTEL_BADGE_STYLES,
} from '../../constants/config';
import { CalendarExportMenu } from '../common/CalendarExportMenu';
import { Modal } from '../common/Modal';
import { LogoImage } from '../common/LogoImage';
import { CalendarAiAssistantModal } from './CalendarAiAssistantModal';
import { automationService } from '../../services/automationService';
import { downloadCalendarIcsFeed } from '../../utils/calendarExport';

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

const WEEKDAYS_MON = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const FULL_WEEKDAYS_MON = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

const PLANTEL_DOT_COLORS = {
  Glandorff: 'bg-pastoral',
  Kennedy: 'bg-pastoral-cyan',
  Cordilleras: 'bg-lime-600',
  General: 'bg-amber-500',
  'TSJB (Templo San Juan Bosco)': 'bg-purple-600',
  Otro: 'bg-slate-500',
};

const PLANTEL_TACTILE_STYLES = {
  Glandorff: {
    card: 'bg-[#F3F5FE] border-indigo-200/90 hover:border-indigo-400',
    noteChip: 'bg-[#E5EAFC] text-[#1A235A] border-indigo-200 hover:bg-[#D8E1FB]',
    pin: 'bg-[#2B3890] ring-indigo-200',
    accentBar: 'bg-[#2B3890]',
  },
  Kennedy: {
    card: 'bg-[#F0FAFF] border-sky-200/90 hover:border-sky-400',
    noteChip: 'bg-[#DFF4FF] text-sky-950 border-sky-200 hover:bg-[#CDEEFF]',
    pin: 'bg-[#00AEEF] ring-sky-200',
    accentBar: 'bg-[#00AEEF]',
  },
  Cordilleras: {
    card: 'bg-[#F3FCE9] border-lime-200/90 hover:border-lime-400',
    noteChip: 'bg-[#E3F7CC] text-lime-950 border-lime-200 hover:bg-[#D5F2B4]',
    pin: 'bg-lime-600 ring-lime-200',
    accentBar: 'bg-lime-600',
  },
  General: {
    card: 'bg-[#FFF9EB] border-amber-200/90 hover:border-amber-400',
    noteChip: 'bg-[#FDEFC7] text-amber-950 border-amber-300/70 hover:bg-[#FCE6A6]',
    pin: 'bg-[#FBB03B] ring-amber-200',
    accentBar: 'bg-[#FBB03B]',
  },
  'TSJB (Templo San Juan Bosco)': {
    card: 'bg-[#FAF5FF] border-purple-200/90 hover:border-purple-400',
    noteChip: 'bg-[#F3E8FF] text-purple-950 border-purple-200 hover:bg-[#E9D5FF]',
    pin: 'bg-purple-600 ring-purple-200',
    accentBar: 'bg-purple-600',
  },
  Otro: {
    card: 'bg-slate-50 border-slate-200/90 hover:border-slate-400',
    noteChip: 'bg-slate-100 text-slate-800 border-slate-300 hover:bg-slate-200',
    pin: 'bg-slate-500 ring-slate-200',
    accentBar: 'bg-slate-500',
  },
};

function getTactileStyle(plantel) {
  return PLANTEL_TACTILE_STYLES[plantel] || PLANTEL_TACTILE_STYLES.General;
}

function formatHumanDate(dateStr) {
  if (!dateStr) return 'Por confirmar';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `${d} de ${MONTH_NAMES[m - 1]} de ${y}`;
}

function getLocalTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoParts(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function dateToIso(dt) {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function shiftIsoDate(iso, deltaDays) {
  const dt = parseIsoParts(iso) || new Date();
  dt.setDate(dt.getDate() + deltaDays);
  return dateToIso(dt);
}

function getMondayOfWeekIso(iso) {
  const dt = parseIsoParts(iso) || new Date();
  const day = dt.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diff);
  return dateToIso(dt);
}

function doesEventFallOnIso(ev, iso) {
  if (!ev?.date) return false;
  if (ev.endDate && ev.endDate >= ev.date) {
    return iso >= ev.date && iso <= ev.endDate;
  }
  return ev.date === iso;
}

function sortEventsByTime(list = []) {
  return [...list].sort((a, b) => (a.startTime || '09:00').localeCompare(b.startTime || '09:00'));
}

function isPastEvent(ev, todayIso) {
  const effectiveEnd = ev?.endDate || ev?.date || '';
  if (!effectiveEnd) return false;
  return effectiveEnd < todayIso;
}

const BLANK_EVENT = {
  id: null,
  title: '',
  date: getLocalTodayIso(),
  endDate: '',
  startTime: '10:00',
  endTime: '11:30',
  plantel: 'Glandorff',
  location: '',
  category: 'Pastoral',
  visibility: 'publico',
  description: '',
};

export function CalendarManagerView({
  unifiedEvents,
  quickEvents,
  restrictedPlantel,
  canImportNotion = false,
  hasPendingNotionImport = false,
  onImportNotion,
  onToggleQuickVisibility,
  onSaveQuickEvent,
  onDeleteQuickEvent,
  onCreateCartaFromEvent,
  onOpenLinkedCarta,
  onDeleteCarta,
  onOpenEvaluation,
  eventEvaluationConfigs = {},
  onOpenRegistration,
  eventRegistrationConfigs = {},
  onDeriveTask,
  portalSettings = null,
  onToast,
}) {
  const [plantelFilter, setPlantelFilter] = useState('Todos');
  const [categoryFilter, setCategoryFilter] = useState('Todas');
  const [visibilityFilter, setVisibilityFilter] = useState('todos'); // 'todos' | 'publico' | 'interno'
  const [onlyPastoral, setOnlyPastoral] = useState(false);
  const [monthFilter, setMonthFilter] = useState(() => getLocalTodayIso().slice(0, 7)); // Por defecto: mes en curso ('YYYY-MM')
  const [showPastEvents, setShowPastEvents] = useState(false); // Por defecto oculta eventos pasados (se pueden ver en gris)
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(60);
  const [viewMode, setViewMode] = useState('month'); // 'month' | 'week' | 'day' | 'cards'
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [projectorOpen, setProjectorOpen] = useState(false);
  const [projectorView, setProjectorView] = useState('month'); // 'month' | 'week' | 'day'
  const [projectorFocusEvent, setProjectorFocusEvent] = useState(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [feedModalOpen, setFeedModalOpen] = useState(false);
  const [copiedFeedKey, setCopiedFeedKey] = useState('');
  const [feedCheckState, setFeedCheckState] = useState(null); // { testing, ok, message }
  const [gcalSyncState, setGcalSyncState] = useState(null); // { syncing, progress, message, ok }
  const [form, setForm] = useState(BLANK_EVENT);
  const [selectedDateIso, setSelectedDateIso] = useState(() => getLocalTodayIso());
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  useEffect(() => {
    if (!projectorOpen) return undefined;
    document.body.style.overflow = 'hidden';
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        if (projectorFocusEvent) {
          setProjectorFocusEvent(null);
        } else {
          setProjectorOpen(false);
        }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [projectorOpen, projectorFocusEvent]);

  const openProjector = () => {
    setProjectorView(viewMode === 'week' || viewMode === 'day' ? viewMode : 'month');
    setProjectorFocusEvent(null);
    setProjectorOpen(true);
  };

  const todayIso = getLocalTodayIso();
  const todayFormatted = new Date().toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const currentMonthKey = todayIso.slice(0, 7);

  const selectDateAndSync = (iso) => {
    setSelectedDateIso(iso);
    const dt = parseIsoParts(iso);
    if (dt) {
      setMonthCursor({ year: dt.getFullYear(), month: dt.getMonth() });
    }
  };

  const openNew = (presetDateIso = '') => {
    const targetDate =
      typeof presetDateIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(presetDateIso)
        ? presetDateIso
        : selectedDateIso || getLocalTodayIso();
    setForm({
      ...BLANK_EVENT,
      plantel: restrictedPlantel || 'Glandorff',
      date: targetDate,
      endDate: '',
    });
    setModalOpen(true);
  };

  const openEdit = (quickEvent) => {
    setSelectedEvent(null);
    setForm({ ...quickEvent, endDate: quickEvent.endDate || '' });
    setModalOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const cleanEndDate =
      form.endDate && form.endDate >= form.date ? form.endDate : '';
    onSaveQuickEvent({ ...form, endDate: cleanEndDate });
    setModalOpen(false);
  };

  const confirmAndDeleteQuickEvent = (evId, evTitle = '') => {
    if (!onDeleteQuickEvent || !evId) return;
    if (
      !window.confirm(
        `¿Eliminar el evento "${evTitle || 'sin título'}" del calendario? Esta acción no se puede deshacer.`
      )
    ) {
      return;
    }
    onDeleteQuickEvent(evId);
    setSelectedEvent(null);
    setModalOpen(false);
  };

  const confirmAndDeleteCartaEvent = (cartaId, evTitle = '') => {
    if (!onDeleteCarta || !cartaId) return;
    if (
      !window.confirm(
        `Este evento está vinculado a una Carta Descriptiva. ¿Eliminar "${evTitle || 'sin título'}" y su Carta Descriptiva? Esta acción no se puede deshacer.`
      )
    ) {
      return;
    }
    onDeleteCarta(cartaId);
    setSelectedEvent(null);
    setModalOpen(false);
  };

  const categories = useMemo(() => {
    const set = new Set();
    unifiedEvents.forEach((e) => {
      if (e.category) set.add(e.category);
    });
    return ['Todas', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'es'))];
  }, [unifiedEvents]);

  const availableMonths = useMemo(() => {
    const map = new Map();
    unifiedEvents.forEach((e) => {
      if (!e.date || e.date.length < 7) return;
      const key = e.date.slice(0, 7);
      if (!map.has(key)) {
        const [y, m] = key.split('-').map(Number);
        map.set(key, {
          key,
          label: `${MONTH_NAMES[(m || 1) - 1]} ${y}`,
          shortLabel: `${MONTH_NAMES[(m || 1) - 1]?.slice(0, 3)} ${String(y).slice(2)}`,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [unifiedEvents]);

  const PASTORAL_CATEGORIES = new Set([
    'Pastoral',
    'Misa',
    'MJS',
    'Retiro',
    'Sacramentos',
    'Formación / Pláticas',
    'TSJB / Liturgia',
    'CEP',
    'Comunidad SDB',
    'Inspectorial',
    'Actividad Pastoral',
    'Experiencia Pastoral',
  ]);

  // Filtro base (sin filtro de mes) usado por la Vista Calendario
  const baseFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedEvents.filter((e) => {
      if (plantelFilter !== 'Todos' && e.plantel !== plantelFilter) return false;
      if (categoryFilter !== 'Todas' && (e.category || '') !== categoryFilter) return false;
      if (visibilityFilter !== 'todos' && e.visibility !== visibilityFilter) return false;
      if (onlyPastoral && e.source !== 'carta' && !PASTORAL_CATEGORIES.has(e.category || '')) {
        return false;
      }
      if (q) {
        const hay = `${e.title || ''} ${e.description || ''} ${e.location || ''} ${e.category || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [unifiedEvents, plantelFilter, categoryFilter, visibilityFilter, onlyPastoral, searchQuery]);

  // Filtro completo (incluye mes) usado por la Vista Tarjetas
  const monthScopedEvents = useMemo(() => {
    if (monthFilter === 'Todos') return baseFiltered;
    return baseFiltered.filter(
      (e) =>
        (e.date || '').startsWith(monthFilter) ||
        (e.endDate || '').startsWith(monthFilter)
    );
  }, [baseFiltered, monthFilter]);

  // Si el usuario eligió un mes completamente pasado (ej. mes anterior), mostramos sus eventos en gris automáticamente
  const isViewingPastMonth = monthFilter !== 'Todos' && monthFilter < currentMonthKey;

  const pastEventsCount = useMemo(
    () => monthScopedEvents.filter((e) => isPastEvent(e, todayIso)).length,
    [monthScopedEvents, todayIso]
  );

  const filtered = useMemo(() => {
    if (showPastEvents || isViewingPastMonth) return monthScopedEvents;
    return monthScopedEvents.filter((e) => !isPastEvent(e, todayIso));
  }, [monthScopedEvents, showPastEvents, isViewingPastMonth, todayIso]);

  const groupedByMonth = useMemo(() => {
    const slice = filtered.slice(0, visibleLimit);
    const groups = [];
    const map = new Map();
    slice.forEach((ev) => {
      const key = ev.date && ev.date.length >= 7 ? ev.date.slice(0, 7) : 'sin-fecha';
      if (!map.has(key)) {
        let label = 'Sin fecha asignada';
        if (key !== 'sin-fecha') {
          const [y, m] = key.split('-').map(Number);
          label = `${MONTH_NAMES[(m || 1) - 1]} ${y}`;
        }
        const entry = { key, label, events: [] };
        map.set(key, entry);
        groups.push(entry);
      }
      map.get(key).events.push(ev);
    });
    return groups;
  }, [filtered, visibleLimit]);

  const calendarDays = useMemo(() => {
    const rawFirstDay = new Date(monthCursor.year, monthCursor.month, 1).getDay();
    const firstDayMon = (rawFirstDay + 6) % 7; // Lunes = 0 ... Domingo = 6
    const totalDays = new Date(monthCursor.year, monthCursor.month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDayMon; i += 1) cells.push(null);
    for (let d = 1; d <= totalDays; d += 1) {
      const iso = `${monthCursor.year}-${String(monthCursor.month + 1).padStart(2, '0')}-${String(
        d
      ).padStart(2, '0')}`;
      const dayEvents = sortEventsByTime(
        baseFiltered.filter((e) => doesEventFallOnIso(e, iso))
      );
      cells.push({ day: d, iso, events: dayEvents });
    }
    return cells;
  }, [monthCursor, baseFiltered]);

  const monthEvents = useMemo(() => {
    const monthPrefix = `${monthCursor.year}-${String(monthCursor.month + 1).padStart(2, '0')}`;
    return baseFiltered.filter((ev) => {
      if (!ev.date) return false;
      if (ev.date.startsWith(monthPrefix)) return true;
      if (ev.endDate && ev.endDate.startsWith(monthPrefix)) return true;
      return false;
    });
  }, [baseFiltered, monthCursor]);

  const selectedDayEvents = useMemo(
    () => sortEventsByTime(baseFiltered.filter((e) => doesEventFallOnIso(e, selectedDateIso))),
    [baseFiltered, selectedDateIso]
  );

  const selectedDateMeta = useMemo(() => {
    const dt = parseIsoParts(selectedDateIso) || new Date();
    const monIdx = (dt.getDay() + 6) % 7;
    return {
      day: dt.getDate(),
      monthName: MONTH_NAMES[dt.getMonth()],
      year: dt.getFullYear(),
      weekday: FULL_WEEKDAYS_MON[monIdx],
      isWeekend: monIdx >= 5,
    };
  }, [selectedDateIso]);

  const weekDays = useMemo(() => {
    const startIso = getMondayOfWeekIso(selectedDateIso);
    return Array.from({ length: 7 }, (_, idx) => {
      const iso = shiftIsoDate(startIso, idx);
      const dt = parseIsoParts(iso);
      const events = sortEventsByTime(baseFiltered.filter((e) => doesEventFallOnIso(e, iso)));
      return {
        idx,
        iso,
        day: dt.getDate(),
        monthShort: MONTH_NAMES[dt.getMonth()].slice(0, 3),
        monthName: MONTH_NAMES[dt.getMonth()],
        year: dt.getFullYear(),
        weekday: FULL_WEEKDAYS_MON[idx],
        shortWeekday: WEEKDAYS_MON[idx],
        isWeekend: idx >= 5,
        events,
      };
    });
  }, [selectedDateIso, baseFiltered]);

  const weekStats = useMemo(() => {
    const total = weekDays.reduce((sum, d) => sum + d.events.length, 0);
    const doneOrPast = weekDays.reduce(
      (sum, d) => sum + d.events.filter((ev) => isPastEvent(ev, todayIso)).length,
      0
    );
    const pct = total > 0 ? Math.round((doneOrPast / total) * 100) : 0;
    return { total, doneOrPast, pct };
  }, [weekDays, todayIso]);

  const monthMiniStats = useMemo(() => {
    const byPlantel = {};
    monthEvents.forEach((ev) => {
      const p = ev.plantel || 'General';
      byPlantel[p] = (byPlantel[p] || 0) + 1;
    });
    return Object.entries(byPlantel).sort((a, b) => b[1] - a[1]);
  }, [monthEvents]);

  const shiftMonth = (delta) => {
    setMonthCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      const nextIso = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`;
      setSelectedDateIso(nextIso);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const goToToday = () => {
    const iso = getLocalTodayIso();
    selectDateAndSync(iso);
  };

  const activeFilterCount =
    (plantelFilter !== 'Todos' ? 1 : 0) +
    (categoryFilter !== 'Todas' ? 1 : 0) +
    (visibilityFilter !== 'todos' ? 1 : 0) +
    (onlyPastoral ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  return (
    <div className="space-y-5">
      {/* Encabezado compacto con selector de vistas, filtros desplegables, proyector y Nuevo Evento */}
      <section className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <div className="inline-flex flex-wrap items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-pastoral-gold/20 border border-pastoral-gold/50 text-amber-950 px-3 py-0.5 text-[11px] font-extrabold capitalize">
                <CalendarDays className="h-3.5 w-3.5 text-amber-700" />
                <span>Hoy: {todayFormatted}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  goToToday();
                  setMonthFilter(currentMonthKey);
                }}
                className="rounded-full bg-pastoral/10 hover:bg-pastoral text-pastoral hover:text-white px-2.5 py-0.5 text-[11px] font-bold transition-colors"
              >
                Ver mes actual
              </button>
              <span className="text-[11px] font-bold text-slate-400">
                {viewMode === 'month'
                  ? `${monthEvents.length} en este mes · ${baseFiltered.length} totales`
                  : viewMode === 'week'
                  ? `${weekStats.total} en esta semana · ${baseFiltered.length} totales`
                  : viewMode === 'day'
                  ? `${selectedDayEvents.length} en este día · ${baseFiltered.length} totales`
                  : `Mostrando ${filtered.length} de ${unifiedEvents.length} eventos`}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900">Calendarios</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Selector de 4 Vistas: Mes | Semana | Día | Tarjetas */}
            <div className="inline-flex flex-wrap items-center bg-slate-100/90 border border-slate-200 rounded-2xl p-1 gap-0.5">
              {[
                { id: 'month', label: 'Mes', icon: CalendarDays },
                { id: 'week', label: 'Semana', icon: BookOpen },
                { id: 'day', label: 'Día', icon: CalendarClock },
                { id: 'cards', label: 'Tarjetas', icon: LayoutGrid },
              ].map((v) => {
                const Icon = v.icon;
                const active = viewMode === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setViewMode(v.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold transition-all ${
                      active
                        ? 'bg-pastoral text-white shadow-sm'
                        : 'text-slate-600 hover:text-pastoral hover:bg-white/80'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{v.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-2xl border font-extrabold text-xs px-3.5 py-2.5 transition-all shrink-0 ${
                filtersOpen || activeFilterCount > 0
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
              }`}
              title="Mostrar u ocultar buscador y filtros"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Buscar y filtros</span>
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-pastoral text-white px-1.5 py-0.2 text-[10px] font-black">
                  {activeFilterCount}
                </span>
              )}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  filtersOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => setAiModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white font-extrabold text-xs px-3.5 py-2.5 shadow-sm transition-all shrink-0"
              title="Consultar eventos de Pastoral, buscar fechas libres o planear con Gemini"
            >
              <Sparkles className="h-4 w-4" />
              <span>Asistente IA</span>
            </button>

            <button
              type="button"
              onClick={() => setFeedModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 font-extrabold text-xs px-3.5 py-2.5 transition-all shrink-0"
              title="Suscribirse en Google Calendar / Apple Calendar o descargar archivo .ics"
            >
              <Share2 className="h-3.5 w-3.5 text-pastoral" />
              <span>Sincronizar</span>
            </button>

            <button
              type="button"
              onClick={openProjector}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 font-extrabold text-xs px-3.5 py-2.5 transition-all shrink-0"
              title="Abrir calendario en pantalla completa para proyectar en reunión"
            >
              <Presentation className="h-4 w-4 text-pastoral" />
              <span>Proyector</span>
            </button>

            <button
              type="button"
              onClick={() => openNew()}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-extrabold text-xs sm:text-sm px-4 py-2.5 shadow-sm transition-all shrink-0"
            >
              <CalendarPlus className="h-4 w-4" />
              <span>Nuevo Evento</span>
            </button>
          </div>
        </div>

        {/* Buscador y Filtros desplegables dentro del encabezado */}
        {filtersOpen && (
          <div className="pt-3 border-t border-slate-100 space-y-3 v11-view-enter">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5 relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleLimit(40);
                  }}
                  placeholder="Buscar evento por nombre, lugar o descripción..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white pl-10 pr-3.5 py-2 text-xs sm:text-sm focus:outline-none focus:border-pastoral"
                />
              </div>

              <div className="md:col-span-4">
                <select
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setVisibleLimit(40);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 focus:outline-none focus:border-pastoral"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat === 'Todas' ? 'Categoría: Todas' : `Categoría: ${cat}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  value={visibilityFilter}
                  onChange={(e) => {
                    setVisibilityFilter(e.target.value);
                    setVisibleLimit(40);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 focus:outline-none focus:border-pastoral"
                >
                  <option value="todos">Visibilidad: Todos ({filtered.length})</option>
                  <option value="publico">Solo Públicos</option>
                  <option value="interno">Solo Internos</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {['Todos', ...PLANTELES].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setPlantelFilter(p);
                      setVisibleLimit(40);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all ${
                      plantelFilter === p
                        ? 'bg-pastoral text-white border-pastoral shadow-sm'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-pastoral/40'
                    }`}
                  >
                    {p !== 'Todos' && (
                      <span
                        className={`h-2 w-2 rounded-full ${
                          plantelFilter === p ? 'bg-white' : PLANTEL_DOT_COLORS[p] || 'bg-pastoral'
                        }`}
                      />
                    )}
                    <span>{p}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setOnlyPastoral((prev) => !prev);
                    setVisibleLimit(60);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition-all ${
                    onlyPastoral
                      ? 'bg-pastoral-gold text-pastoral-deep border-pastoral-gold shadow-sm'
                      : 'bg-amber-50/70 text-amber-900 border-amber-200 hover:border-pastoral-gold'
                  }`}
                  title="Filtrar solo actividades de Pastoral o con Carta Descriptiva"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>{onlyPastoral ? 'Solo Pastoral (Activo)' : 'Solo Pastoral'}</span>
                </button>
                {viewMode === 'cards' && !isViewingPastMonth && pastEventsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowPastEvents((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all ${
                      showPastEvents
                        ? 'bg-slate-600 text-white border-slate-600 shadow-sm'
                        : 'bg-slate-100 text-slate-600 border-slate-200 hover:border-slate-400'
                    }`}
                    title="Mostrar u ocultar eventos que ya pasaron (en gris)"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    <span>
                      {showPastEvents
                        ? `Ocultar pasados (${pastEventsCount})`
                        : `Ver pasados en gris (${pastEventsCount})`}
                    </span>
                  </button>
                )}
              </div>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPlantelFilter('Todos');
                    setCategoryFilter('Todas');
                    setVisibilityFilter('todos');
                    setOnlyPastoral(false);
                    setSearchQuery('');
                  }}
                  className="text-xs font-extrabold text-rose-600 hover:text-rose-700"
                >
                  Limpiar filtros
                </button>
              )}
            </div>

            {/* Selector rápido de mes para la Vista Tarjetas */}
            {viewMode === 'cards' && availableMonths.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setMonthFilter('Todos');
                    setVisibleLimit(60);
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap transition-all ${
                    monthFilter === 'Todos'
                      ? 'bg-pastoral-deep text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Todos los meses
                </button>
                {availableMonths.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => {
                      setMonthFilter(m.key);
                      setVisibleLimit(120);
                    }}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-all ${
                      monthFilter === m.key
                        ? 'bg-pastoral-cyan text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {m.shortLabel}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Banner de importación Notion -> Firestore (solo si faltan eventos por subir) */}
      {canImportNotion && hasPendingNotionImport && onImportNotion && (
        <div className="rounded-3xl bg-gradient-to-r from-pastoral-deep to-pastoral text-white p-4 sm:p-5 shadow-soft flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <UploadCloud className="h-5 w-5 text-pastoral-gold" />
            </div>
            <div>
              <div className="text-sm font-extrabold">
                Calendario ESFER 2026-2027 listo para cargar (401 eventos de Notion)
              </div>
              <p className="text-xs text-blue-100 mt-0.5">
                Todos se cargan inicialmente como <strong>Internos</strong> y se sincronizan directo
                a tu base de datos Firebase Firestore.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onImportNotion}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-pastoral-gold hover:bg-amber-400 text-pastoral-deep font-black text-xs sm:text-sm px-5 py-2.5 shadow-sm transition-all shrink-0"
          >
            <UploadCloud className="h-4 w-4" />
            <span>Cargar 401 eventos a Firestore</span>
          </button>
        </div>
      )}

      {/* VISTA 1: TARJETAS ESTILO TABLERO TÁCTIL (PINBOARD ESFER) */}
      {viewMode === 'cards' ? (
        <div className="space-y-6">
          {groupedByMonth.length === 0 && (
            <div className="rounded-3xl bg-[#FCFBF8] border border-slate-200 p-10 text-center text-sm text-slate-500">
              No hay eventos que coincidan con los filtros seleccionados.
            </div>
          )}

          {groupedByMonth.map((group) => (
            <section
              key={group.key}
              className="rounded-[2rem] bg-[#F6F2E9]/85 border border-amber-200/70 p-4 sm:p-5 space-y-4 shadow-card"
            >
              {/* Encabezado del Mes */}
              <div className="flex items-center justify-between gap-3 px-1">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-xl bg-pastoral text-white flex items-center justify-center shadow-sm">
                    <CalendarDays className="h-4 w-4" />
                  </div>
                  <h2 className="text-lg font-black text-pastoral-deep tracking-tight">
                    {group.label}
                  </h2>
                </div>
                <span className="rounded-full bg-white border border-amber-200/80 text-pastoral-deep px-3 py-1 text-xs font-extrabold shadow-xs">
                  {group.events.length} {group.events.length === 1 ? 'evento' : 'eventos'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {group.events.map((ev) => {
                  const isQuick = ev.source === 'quick';
                  const rawQuick = isQuick ? quickEvents.find((q) => q.id === ev.id) : null;
                  const past = isPastEvent(ev, todayIso);
                  const tactile = getTactileStyle(ev.plantel);

                  return (
                    <article
                      key={`${ev.source}-${ev.id}`}
                      className={`relative rounded-3xl border p-4 sm:p-5 flex flex-col justify-between gap-3.5 transition-all hover:-translate-y-0.5 hover:shadow-md ${
                        past
                          ? 'bg-slate-100/90 border-slate-200 text-slate-500'
                          : `${tactile.card} shadow-card`
                      }`}
                    >
                      {/* Chincheta decorativa superior + fila de fecha/hora */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`h-3 w-3 rounded-full ring-2 shrink-0 ${
                                past ? 'bg-slate-400 ring-slate-200' : tactile.pin
                              }`}
                              aria-hidden="true"
                            />
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${
                                ev.date === todayIso
                                  ? 'bg-pastoral-gold text-pastoral-deep'
                                  : past
                                  ? 'bg-slate-200 text-slate-600'
                                  : 'bg-white/90 text-pastoral-deep border border-slate-200/80'
                              }`}
                            >
                              {ev.date === todayIso ? 'HOY · ' : ''}
                              {ev.date}
                              {ev.endDate && ev.endDate > ev.date ? ` → ${ev.endDate}` : ''}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 bg-white/80 rounded-full px-2 py-0.5 border border-slate-200/70 shrink-0">
                            <Clock className="h-3 w-3 text-pastoral-cyan" />
                            {ev.startTime || '09:00'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                              PLANTEL_BADGE_STYLES[ev.plantel] || PLANTEL_BADGE_STYLES.General
                            }`}
                          >
                            {ev.plantel}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              ev.visibility === 'publico'
                                ? 'bg-emerald-100/80 text-emerald-800'
                                : 'bg-slate-200/80 text-slate-700'
                            }`}
                          >
                            {ev.visibility === 'publico' ? (
                              <>
                                <Eye className="h-2.5 w-2.5" /> Público
                              </>
                            ) : (
                              <>
                                <Lock className="h-2.5 w-2.5" /> Interno
                              </>
                            )}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/80 text-pastoral px-2 py-0.5 text-[10px] font-semibold border border-slate-200/60">
                            {isQuick ? ev.category || 'Rápido' : 'Carta Descriptiva'}
                          </span>
                        </div>

                        <div>
                          <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                            {ev.title}
                          </h3>
                          {ev.description && (
                            <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                              {ev.description}
                            </p>
                          )}
                        </div>

                        {ev.location && (
                          <div className="flex items-center gap-1 text-xs text-slate-500 font-medium">
                            <MapPin className="h-3.5 w-3.5 text-pastoral-red shrink-0" />
                            <span className="truncate">{ev.location}</span>
                          </div>
                        )}
                      </div>

                      <div className="pt-2.5 border-t border-slate-200/70 flex flex-wrap items-center gap-1.5">
                        {isQuick && onCreateCartaFromEvent && (
                          <button
                            type="button"
                            onClick={() => onCreateCartaFromEvent(ev)}
                            className="inline-flex items-center gap-1 rounded-xl bg-white hover:bg-pastoral text-pastoral hover:text-white border border-pastoral/20 px-2.5 py-1.5 text-[11px] font-extrabold transition-colors"
                            title="Vincular y planear la Carta Descriptiva de este evento"
                          >
                            <FileText className="h-3 w-3" />
                            <span>Crear Carta</span>
                          </button>
                        )}
                        {!isQuick && onOpenLinkedCarta && (
                          <button
                            type="button"
                            onClick={() => onOpenLinkedCarta(ev.cartaId)}
                            className="inline-flex items-center gap-1 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-2.5 py-1.5 text-[11px] font-extrabold transition-colors"
                            title="Abrir la Carta Descriptiva vinculada"
                          >
                            <FileText className="h-3 w-3" />
                            <span>Ver Carta</span>
                          </button>
                        )}
                        {isQuick && onToggleQuickVisibility && (
                          <button
                            type="button"
                            onClick={() => onToggleQuickVisibility(ev.id)}
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                              ev.visibility === 'publico'
                                ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
                                : 'bg-white hover:bg-emerald-50 border-slate-200 text-slate-700 hover:text-emerald-800'
                            }`}
                            title="Cambiar visibilidad en el Visor Público"
                          >
                            {ev.visibility === 'publico' ? (
                              <Eye className="h-3 w-3" />
                            ) : (
                              <Lock className="h-3 w-3" />
                            )}
                            <span>{ev.visibility === 'publico' ? 'Público' : 'Hacer Público'}</span>
                          </button>
                        )}
                        {onOpenRegistration && (
                          <button
                            type="button"
                            onClick={() => onOpenRegistration(ev)}
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                              eventRegistrationConfigs[ev.id]?.enabled ||
                              (ev.linkedQuickEventId &&
                                eventRegistrationConfigs[ev.linkedQuickEventId]?.enabled)
                                ? 'bg-teal-50 hover:bg-teal-100 border-teal-300 text-teal-800'
                                : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                            }`}
                            title="Configurar formulario de inscripción, cupo y QR"
                          >
                            <UserPlus className="h-3 w-3 text-teal-700" />
                            <span>
                              {eventRegistrationConfigs[ev.id]?.enabled ||
                              (ev.linkedQuickEventId &&
                                eventRegistrationConfigs[ev.linkedQuickEventId]?.enabled)
                                ? 'Inscripción ✓'
                                : 'Inscripción'}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenEvaluation && onOpenEvaluation(ev)}
                          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                            eventEvaluationConfigs[ev.id]?.enabled
                              ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800'
                              : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                          }`}
                          title="Configurar enlace, QR y resultados de evaluación"
                        >
                          <ClipboardCheck className="h-3 w-3 text-pastoral" />
                          <span>
                            {eventEvaluationConfigs[ev.id]?.enabled ? 'Evaluación ✓' : 'Evaluación'}
                          </span>
                        </button>
                        {onDeriveTask && (
                          <button
                            type="button"
                            onClick={() => onDeriveTask(ev)}
                            className="inline-flex items-center gap-1 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 px-2.5 py-1.5 text-[11px] font-bold transition-colors"
                            title="Crear un pendiente derivado de este evento"
                          >
                            <CheckSquare className="h-3 w-3" />
                            <span>Pendiente</span>
                          </button>
                        )}
                        <CalendarExportMenu event={ev} compact onToast={onToast} />
                        {isQuick && rawQuick && (
                          <div className="ml-auto flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(rawQuick)}
                              className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-pastoral hover:bg-slate-50"
                              title="Editar evento rápido"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => confirmAndDeleteQuickEvent(rawQuick.id, rawQuick.title)}
                              className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              title="Eliminar evento rápido"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                        {!isQuick && ev.cartaId && onDeleteCarta && (
                          <div className="ml-auto flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => confirmAndDeleteCartaEvent(ev.cartaId, ev.title)}
                              className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              title="Eliminar evento y Carta Descriptiva"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}

          {filtered.length > visibleLimit && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + 60)}
                className="inline-flex items-center justify-center rounded-2xl bg-white hover:bg-pastoral hover:text-white border border-slate-200 hover:border-pastoral px-6 py-2.5 text-xs font-extrabold text-pastoral shadow-card transition-all"
              >
                Mostrar más eventos ({filtered.length - visibleLimit} restantes)
              </button>
            </div>
          )}
        </div>
      ) : viewMode === 'month' ? (
        /* VISTA 2: MENSUAL TÁCTIL ESFER + PANEL LATERAL DEL DÍA */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Columna izquierda: Calendario Mensual tipo cuaderno espiral */}
          <div className="lg:col-span-8 rounded-[2rem] bg-[#FCFBF8] border border-slate-200/90 shadow-card overflow-hidden">
            {/* Barra de anillado metálico superior + Cabecera ESFER */}
            <div className="relative bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3B4EC0] text-white px-5 pt-6 pb-5 overflow-hidden">
              {/* Espiral metálica sutil arriba */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1.5 inset-x-8 flex justify-between"
              >
                {Array.from({ length: 12 }).map((_, i) => (
                  <span
                    key={i}
                    className="h-3.5 w-2 rounded-full bg-gradient-to-b from-slate-200 via-white to-slate-400 shadow-sm opacity-90"
                  />
                ))}
              </div>
              {/* Halo decorativo dorado ESFER */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -bottom-10 h-44 w-44 rounded-full bg-pastoral-gold/20 blur-2xl"
              />

              <div className="relative flex flex-wrap items-center justify-between gap-3 pt-1">
                <div>
                  <div className="text-[11px] font-black uppercase tracking-widest text-pastoral-gold">
                    {monthCursor.year} · Calendario Pastoral
                  </div>
                  <div className="flex items-center gap-3 mt-0.5">
                    <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                      {MONTH_NAMES[monthCursor.month]}
                    </h2>
                    <span className="rounded-full bg-white/15 border border-white/20 px-2.5 py-0.5 text-[11px] font-extrabold">
                      {monthEvents.length} evento(s)
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 bg-white/10 border border-white/15 rounded-2xl p-1">
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    className="h-8 w-8 rounded-xl hover:bg-white/20 flex items-center justify-center transition-colors"
                    aria-label="Mes anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={goToToday}
                    className="rounded-xl bg-pastoral-gold hover:bg-amber-400 text-pastoral-deep px-3 py-1.5 text-xs font-black transition-colors"
                  >
                    Hoy
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftMonth(1)}
                    className="h-8 w-8 rounded-xl hover:bg-white/20 flex items-center justify-center transition-colors"
                    aria-label="Mes siguiente"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            <div
              key={`${monthCursor.year}-${monthCursor.month}`}
              className="p-3 sm:p-5 space-y-3 v11-view-enter"
            >
              {/* Días de la semana Lunes a Domingo */}
              <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-black uppercase tracking-wider pb-2 border-b border-slate-200/80">
                {WEEKDAYS_MON.map((day, i) => (
                  <div key={day} className={i >= 5 ? 'text-rose-500' : 'text-slate-500'}>
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                {calendarDays.map((cell, idx) =>
                  !cell ? (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-[82px] sm:min-h-[108px] rounded-2xl bg-slate-100/45"
                    />
                  ) : (
                    <div
                      key={cell.iso}
                      role="button"
                      tabIndex={0}
                      onClick={() => selectDateAndSync(cell.iso)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          selectDateAndSync(cell.iso);
                        }
                      }}
                      className={`group min-h-[82px] sm:min-h-[108px] rounded-2xl border p-1.5 sm:p-2 flex flex-col justify-between gap-1 cursor-pointer transition-all ${
                        cell.iso === selectedDateIso
                          ? 'bg-white border-pastoral ring-2 ring-pastoral/25 shadow-sm'
                          : cell.iso === todayIso
                          ? 'bg-amber-50/70 border-pastoral-gold'
                          : cell.iso < todayIso
                          ? 'bg-slate-50/80 border-slate-200/60 hover:bg-white'
                          : 'bg-white/90 border-slate-200/80 hover:border-pastoral/40 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-xs font-black inline-flex items-center justify-center ${
                            cell.iso === todayIso
                              ? 'h-6 w-6 rounded-full bg-rose-500 text-white ring-2 ring-rose-200 shadow-xs'
                              : cell.iso === selectedDateIso
                              ? 'h-6 w-6 rounded-full bg-pastoral text-white'
                              : cell.iso < todayIso
                              ? 'text-slate-400'
                              : (idx % 7) >= 5
                              ? 'text-rose-600'
                              : 'text-slate-800'
                          }`}
                        >
                          {cell.day}
                        </span>
                        {cell.events.length > 0 && (
                          <span className="rounded-full bg-slate-100 text-slate-600 px-1.5 py-0.5 text-[9px] font-black">
                            {cell.events.length}
                          </span>
                        )}
                      </div>

                      {/* Notas tipo post-it dentro del día */}
                      <div className="space-y-1 flex-1 overflow-hidden">
                        {cell.events.slice(0, 2).map((ev, evIdx) => {
                          const pastCell = cell.iso < todayIso;
                          const tactile = getTactileStyle(ev.plantel);
                          return (
                            <button
                              key={`${ev.source}-${ev.id}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                selectDateAndSync(cell.iso);
                                setSelectedEvent(ev);
                              }}
                              title={`${ev.title} (${ev.plantel} · ${ev.startTime || '09:00'})`}
                              className={`w-full text-left rounded-lg border px-1.5 py-0.5 text-[10px] font-bold truncate transition-transform ${
                                evIdx % 2 === 0 ? '-rotate-[0.5deg]' : 'rotate-[0.5deg]'
                              } group-hover:rotate-0 ${
                                pastCell
                                  ? 'bg-slate-200/75 border-slate-300/60 text-slate-500'
                                  : ev.visibility === 'interno'
                                  ? 'bg-slate-800 border-slate-700 text-white shadow-2xs'
                                  : `${tactile.noteChip} shadow-2xs`
                              }`}
                            >
                              {ev.visibility === 'interno' ? '🔒 ' : ''}
                              {ev.title}
                            </button>
                          );
                        })}
                        {cell.events.length > 2 && (
                          <div className="text-[9px] font-extrabold text-pastoral pl-1">
                            +{cell.events.length - 2} más
                          </div>
                        )}
                      </div>

                      {/* Puntos de colores inferiores si hay eventos */}
                      {cell.events.length > 0 && (
                        <div className="flex items-center gap-0.5 pt-0.5">
                          {cell.events.slice(0, 4).map((ev, dotIdx) => (
                            <span
                              key={`${ev.id}-${dotIdx}`}
                              className={`h-1.5 w-1.5 rounded-full ${
                                PLANTEL_DOT_COLORS[ev.plantel] || 'bg-amber-500'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )
                )}
              </div>
            </div>
          </div>

          {/* Columna derecha: Tarjeta Lateral del Día Seleccionado + Resumen por Plantel */}
          <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-4">
            <div className="rounded-[2rem] bg-[#FFFDF9] border border-slate-200 shadow-card overflow-hidden">
              <div className="p-5 border-b border-slate-100 bg-gradient-to-r from-white to-amber-50/60 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`text-4xl font-black leading-none tracking-tighter ${
                      selectedDateIso === todayIso || selectedDateMeta.isWeekend
                        ? 'text-rose-500'
                        : 'text-pastoral-deep'
                    }`}
                  >
                    {selectedDateMeta.day}
                  </div>
                  <div className="min-w-0 leading-tight">
                    <div className="text-xs font-black uppercase tracking-wider text-pastoral-gold">
                      {selectedDateIso === todayIso ? 'Hoy' : selectedDateMeta.monthName}
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 truncate">
                      {selectedDateMeta.weekday}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {selectedDateMeta.monthName} {selectedDateMeta.year}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => selectDateAndSync(shiftIsoDate(selectedDateIso, -1))}
                    className="h-8 w-8 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center"
                    title="Día anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectDateAndSync(shiftIsoDate(selectedDateIso, 1))}
                    className="h-8 w-8 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center"
                    title="Día siguiente"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-extrabold text-slate-500">
                  <span>Agenda del día</span>
                  <span className="rounded-full bg-pastoral/10 text-pastoral px-2.5 py-0.5 text-[11px]">
                    {selectedDayEvents.length} actividad(es)
                  </span>
                </div>

                {selectedDayEvents.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 p-5 text-center text-xs text-slate-500">
                    Sin eventos programados para este día.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                    {selectedDayEvents.map((ev) => {
                      const tactile = getTactileStyle(ev.plantel);
                      return (
                        <button
                          key={`${ev.source}-${ev.id}`}
                          type="button"
                          onClick={() => setSelectedEvent(ev)}
                          className="w-full text-left rounded-2xl border border-slate-200/80 bg-white hover:border-pastoral/50 hover:shadow-xs p-3 flex items-start gap-2.5 transition-all"
                        >
                          <span
                            className={`w-1.5 self-stretch rounded-full shrink-0 ${tactile.accentBar}`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-500">
                              <span>
                                {ev.startTime || '09:00'}
                                {ev.endTime ? ` - ${ev.endTime}` : ''}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                {ev.visibility === 'interno' && <Lock className="h-2.5 w-2.5" />}
                                {ev.plantel}
                              </span>
                            </div>
                            <div className="text-xs font-extrabold text-slate-900 mt-0.5 leading-snug">
                              {ev.title}
                            </div>
                            {ev.location && (
                              <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                {ev.location}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openNew(selectedDateIso)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white py-2.5 px-3 text-xs font-extrabold shadow-xs transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Agregar evento</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('day')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 py-2.5 px-3 text-xs font-extrabold transition-colors"
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    <span>Abrir Día completo</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Mini resumen mensual por plantel */}
            <div className="rounded-3xl bg-white border border-slate-200 p-4 shadow-card space-y-2.5">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                Distribución en {MONTH_NAMES[monthCursor.month]}
              </div>
              {monthMiniStats.length === 0 ? (
                <p className="text-xs text-slate-400">Sin eventos este mes.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {monthMiniStats.map(([plantel, count]) => (
                    <span
                      key={plantel}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                        PLANTEL_BADGE_STYLES[plantel] || PLANTEL_BADGE_STYLES.General
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          PLANTEL_DOT_COLORS[plantel] || 'bg-amber-500'
                        }`}
                      />
                      <span>{plantel}:</span>
                      <span className="font-black">{count}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : viewMode === 'week' ? (
        /* VISTA 3: SEMANA EN FORMATO LIBRETA ABIERTA (LUN–JUE | VIE–DOM) */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white border border-slate-200 px-5 py-3.5 shadow-card">
            <div>
              <div className="text-[10px] font-black uppercase tracking-widest text-pastoral">
                Libreta Semanal ESFER
              </div>
              <h2 className="text-lg sm:text-2xl font-black text-slate-900">
                {weekDays[0].day} {weekDays[0].monthShort} – {weekDays[6].day}{' '}
                {weekDays[6].monthName} {weekDays[6].year}
              </h2>
            </div>

            <div className="flex items-center gap-1.5 rounded-2xl bg-slate-100 border border-slate-200 p-1">
              <button
                type="button"
                onClick={() => selectDateAndSync(shiftIsoDate(selectedDateIso, -7))}
                className="h-8 w-8 rounded-xl bg-white hover:bg-pastoral/10 text-slate-700 flex items-center justify-center shadow-2xs"
                aria-label="Semana anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={goToToday}
                className="rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-3.5 py-1.5 text-xs font-extrabold transition-colors"
              >
                Esta semana
              </button>
              <button
                type="button"
                onClick={() => selectDateAndSync(shiftIsoDate(selectedDateIso, 7))}
                className="h-8 w-8 rounded-xl bg-white hover:bg-pastoral/10 text-slate-700 flex items-center justify-center shadow-2xs"
                aria-label="Semana siguiente"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Libreta abierta de 2 páginas */}
          <div className="relative grid grid-cols-1 lg:grid-cols-2 rounded-[2rem] bg-[#FCFBF8] border border-slate-200 shadow-card overflow-hidden">
            {/* Espiral metálica central (solo escritorio) */}
            <div
              aria-hidden="true"
              className="hidden lg:flex pointer-events-none absolute inset-y-6 left-1/2 -translate-x-1/2 z-10 flex-col justify-between items-center"
            >
              {Array.from({ length: 11 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-3 w-7 rounded-full bg-gradient-to-r from-slate-300 via-white to-slate-400 border border-slate-300/80 shadow-sm"
                />
              ))}
            </div>

            {/* Página izquierda: Lunes a Jueves */}
            <div className="p-5 sm:p-7 lg:pr-10 space-y-5 border-b lg:border-b-0 lg:border-r border-slate-200/80">
              {weekDays.slice(0, 4).map((d) => {
                const isToday = d.iso === todayIso;
                return (
                  <div
                    key={d.iso}
                    className="pb-4 border-b border-dashed border-slate-200 last:border-b-0 last:pb-0 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          selectDateAndSync(d.iso);
                          setViewMode('day');
                        }}
                        className="flex items-center gap-2.5 group text-left"
                      >
                        <span
                          className={`text-xl font-black w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                            isToday
                              ? 'bg-rose-500 text-white ring-4 ring-rose-100'
                              : d.iso === selectedDateIso
                              ? 'bg-pastoral text-white'
                              : 'bg-white border border-slate-200 text-slate-800 group-hover:border-pastoral'
                          }`}
                        >
                          {d.day}
                        </span>
                        <div>
                          <div className="text-sm font-black text-slate-900 group-hover:text-pastoral">
                            {d.weekday}
                          </div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            {d.monthName}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => openNew(d.iso)}
                        className="h-7 w-7 rounded-full bg-white hover:bg-pastoral hover:text-white border border-slate-200 text-slate-500 flex items-center justify-center transition-colors"
                        title={`Agregar evento el ${d.weekday} ${d.day}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {d.events.length === 0 ? (
                      <div className="pl-11 text-xs italic text-slate-400 py-1 border-b border-slate-100">
                        Sin actividades agendadas
                      </div>
                    ) : (
                      <div className="pl-2 sm:pl-11 space-y-1.5">
                        {d.events.map((ev) => {
                          const tactile = getTactileStyle(ev.plantel);
                          const past = isPastEvent(ev, todayIso);
                          return (
                            <button
                              key={`${ev.source}-${ev.id}`}
                              type="button"
                              onClick={() => setSelectedEvent(ev)}
                              className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all ${
                                past
                                  ? 'bg-slate-100/70 border-slate-200/70 text-slate-400'
                                  : `${tactile.noteChip} hover:shadow-xs`
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-[11px] font-black shrink-0 opacity-80">
                                  {ev.startTime || '09:00'}
                                </span>
                                <span className="text-xs font-extrabold truncate">
                                  {ev.visibility === 'interno' ? '🔒 ' : ''}
                                  {ev.title}
                                </span>
                              </div>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-slate-700 shrink-0`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    PLANTEL_DOT_COLORS[ev.plantel] || 'bg-amber-500'
                                  }`}
                                />
                                {ev.plantel}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Página derecha: Viernes a Domingo + Progreso semanal */}
            <div className="p-5 sm:p-7 lg:pl-10 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                {weekDays.slice(4, 7).map((d) => {
                  const isToday = d.iso === todayIso;
                  return (
                    <div
                      key={d.iso}
                      className="pb-4 border-b border-dashed border-slate-200 last:border-b-0 last:pb-0 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            selectDateAndSync(d.iso);
                            setViewMode('day');
                          }}
                          className="flex items-center gap-2.5 group text-left"
                        >
                          <span
                            className={`text-xl font-black w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                              isToday
                                ? 'bg-rose-500 text-white ring-4 ring-rose-100'
                                : d.iso === selectedDateIso
                                ? 'bg-pastoral text-white'
                                : d.isWeekend
                                ? 'bg-rose-50 border border-rose-200 text-rose-600'
                                : 'bg-white border border-slate-200 text-slate-800 group-hover:border-pastoral'
                            }`}
                          >
                            {d.day}
                          </span>
                          <div>
                            <div
                              className={`text-sm font-black group-hover:text-pastoral ${
                                d.isWeekend ? 'text-rose-700' : 'text-slate-900'
                              }`}
                            >
                              {d.weekday}
                            </div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {d.monthName}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => openNew(d.iso)}
                          className="h-7 w-7 rounded-full bg-white hover:bg-pastoral hover:text-white border border-slate-200 text-slate-500 flex items-center justify-center transition-colors"
                          title={`Agregar evento el ${d.weekday} ${d.day}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {d.events.length === 0 ? (
                        <div className="pl-11 text-xs italic text-slate-400 py-1 border-b border-slate-100">
                          Sin actividades agendadas
                        </div>
                      ) : (
                        <div className="pl-2 sm:pl-11 space-y-1.5">
                          {d.events.map((ev) => {
                            const tactile = getTactileStyle(ev.plantel);
                            const past = isPastEvent(ev, todayIso);
                            return (
                              <button
                                key={`${ev.source}-${ev.id}`}
                                type="button"
                                onClick={() => setSelectedEvent(ev)}
                                className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all ${
                                  past
                                    ? 'bg-slate-100/70 border-slate-200/70 text-slate-400'
                                    : `${tactile.noteChip} hover:shadow-xs`
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="text-[11px] font-black shrink-0 opacity-80">
                                    {ev.startTime || '09:00'}
                                  </span>
                                  <span className="text-xs font-extrabold truncate">
                                    {ev.visibility === 'interno' ? '🔒 ' : ''}
                                    {ev.title}
                                  </span>
                                </div>
                                <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-slate-700 shrink-0">
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      PLANTEL_DOT_COLORS[ev.plantel] || 'bg-amber-500'
                                    }`}
                                  />
                                  {ev.plantel}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Anillo de progreso / resumen semanal estilo libreta */}
              <div className="rounded-2xl bg-white border border-slate-200/90 p-4 flex items-center justify-between gap-4 shadow-2xs">
                <div>
                  <div className="text-xs font-black text-slate-900">Resumen de la semana</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {weekStats.doneOrPast} de {weekStats.total} actividad(es) transcurrida(s)
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <div
                    className="h-12 w-12 rounded-full flex items-center justify-center text-xs font-black text-pastoral-deep"
                    style={{
                      background: `conic-gradient(#FBB03B ${weekStats.pct * 3.6}deg, #E2E8F0 0deg)`,
                    }}
                  >
                    <div className="h-9 w-9 rounded-full bg-white flex items-center justify-center">
                      {weekStats.pct}%
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* VISTA 4: DÍA (AGENDA PROTAGONISTA CRONOLÓGICA) */
        <div className="space-y-5">
          {/* Cabecera del día seleccionado */}
          <div className="rounded-[2rem] bg-gradient-to-r from-[#1A235A] via-[#2B3890] to-[#3B4EC0] text-white p-5 sm:p-6 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 rounded-3xl bg-white text-pastoral-deep flex flex-col items-center justify-center shadow-lg shrink-0">
                <span className="text-3xl font-black leading-none">{selectedDateMeta.day}</span>
                <span className="text-[10px] font-black uppercase text-pastoral">
                  {selectedDateMeta.monthName.slice(0, 3)}
                </span>
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-widest text-pastoral-gold">
                    Agenda del Día
                  </span>
                  {selectedDateIso === todayIso && (
                    <span className="rounded-full bg-rose-500 text-white px-2.5 py-0.5 text-[10px] font-black uppercase">
                      Hoy
                    </span>
                  )}
                </div>
                <h2 className="text-xl sm:text-2xl font-black leading-tight mt-0.5">
                  {selectedDateMeta.weekday}, {formatHumanDate(selectedDateIso)}
                </h2>
                <p className="text-xs text-blue-100 mt-0.5">
                  {selectedDayEvents.length} actividad(es) programadas para esta jornada
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex items-center gap-1 rounded-2xl bg-white/10 border border-white/15 p-1">
                <button
                  type="button"
                  onClick={() => selectDateAndSync(shiftIsoDate(selectedDateIso, -1))}
                  className="h-8 w-8 rounded-xl hover:bg-white/20 flex items-center justify-center"
                  aria-label="Día anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={goToToday}
                  className="rounded-xl bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-extrabold"
                >
                  Hoy
                </button>
                <button
                  type="button"
                  onClick={() => selectDateAndSync(shiftIsoDate(selectedDateIso, 1))}
                  className="h-8 w-8 rounded-xl hover:bg-white/20 flex items-center justify-center"
                  aria-label="Día siguiente"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => openNew(selectedDateIso)}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-pastoral-gold hover:bg-amber-400 text-pastoral-deep px-4 py-2.5 text-xs font-black shadow-sm transition-colors"
              >
                <Plus className="h-4 w-4" />
                <span>Agendar este día</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Timeline de eventos del día */}
            <div className="lg:col-span-8 space-y-3">
              {selectedDayEvents.length === 0 ? (
                <div className="rounded-3xl bg-[#FCFBF8] border border-dashed border-slate-300 p-10 text-center space-y-3">
                  <CalendarClock className="h-10 w-10 text-slate-300 mx-auto" />
                  <h3 className="text-base font-extrabold text-slate-800">
                    Jornada libre en el calendario
                  </h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    No hay eventos registrados para el {formatHumanDate(selectedDateIso)} con los
                    filtros actuales.
                  </p>
                  <button
                    type="button"
                    onClick={() => openNew(selectedDateIso)}
                    className="inline-flex items-center gap-1.5 rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white px-4 py-2.5 text-xs font-extrabold"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Agregar evento este día</span>
                  </button>
                </div>
              ) : (
                selectedDayEvents.map((ev) => {
                  const isQuick = ev.source === 'quick';
                  const rawQuick = isQuick ? quickEvents.find((q) => q.id === ev.id) : null;
                  const tactile = getTactileStyle(ev.plantel);
                  return (
                    <article
                      key={`${ev.source}-${ev.id}`}
                      className={`rounded-3xl border p-5 shadow-card space-y-3 ${tactile.card}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-3 py-1 text-xs font-black text-pastoral-deep">
                              <Clock className="h-3.5 w-3.5 text-pastoral-cyan" />
                              {ev.startTime || '09:00'}
                              {ev.endTime ? ` – ${ev.endTime}` : ''}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                PLANTEL_BADGE_STYLES[ev.plantel] || PLANTEL_BADGE_STYLES.General
                              }`}
                            >
                              {ev.plantel}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                ev.visibility === 'publico'
                                  ? 'bg-emerald-100/80 text-emerald-800'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {ev.visibility === 'publico' ? (
                                <>
                                  <Eye className="h-3 w-3" /> Público
                                </>
                              ) : (
                                <>
                                  <Lock className="h-3 w-3" /> Interno
                                </>
                              )}
                            </span>
                          </div>

                          <h3 className="text-lg font-black text-slate-900">{ev.title}</h3>
                          {ev.description && (
                            <p className="text-xs sm:text-sm text-slate-600">{ev.description}</p>
                          )}
                          {ev.location && (
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 pt-0.5">
                              <MapPin className="h-3.5 w-3.5 text-pastoral-red" />
                              <span>{ev.location}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-slate-200/70 flex flex-wrap items-center gap-2">
                        {isQuick && onCreateCartaFromEvent && (
                          <button
                            type="button"
                            onClick={() => onCreateCartaFromEvent(ev)}
                            className="inline-flex items-center gap-1 rounded-xl bg-white hover:bg-pastoral text-pastoral hover:text-white border border-pastoral/20 px-3 py-1.5 text-xs font-extrabold transition-colors"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            <span>Crear Carta</span>
                          </button>
                        )}
                        {!isQuick && onOpenLinkedCarta && (
                          <button
                            type="button"
                            onClick={() => onOpenLinkedCarta(ev.cartaId)}
                            className="inline-flex items-center gap-1 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-3 py-1.5 text-xs font-extrabold"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            <span>Ver / Editar Carta</span>
                          </button>
                        )}
                        {onOpenRegistration && (
                          <button
                            type="button"
                            onClick={() => onOpenRegistration(ev)}
                            className="inline-flex items-center gap-1 rounded-xl bg-white hover:bg-teal-50 border border-slate-200 text-slate-700 px-3 py-1.5 text-xs font-bold"
                          >
                            <UserPlus className="h-3.5 w-3.5 text-teal-700" />
                            <span>Inscripción</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenEvaluation && onOpenEvaluation(ev)}
                          className="inline-flex items-center gap-1 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 text-slate-700 px-3 py-1.5 text-xs font-bold"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5 text-pastoral" />
                          <span>Evaluación</span>
                        </button>
                        {onDeriveTask && (
                          <button
                            type="button"
                            onClick={() => onDeriveTask(ev)}
                            className="inline-flex items-center gap-1 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 px-3 py-1.5 text-xs font-bold"
                          >
                            <CheckSquare className="h-3.5 w-3.5" />
                            <span>Derivar pendiente</span>
                          </button>
                        )}
                        <CalendarExportMenu event={ev} compact onToast={onToast} />
                        {isQuick && rawQuick && (
                          <div className="ml-auto flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEdit(rawQuick)}
                              className="inline-flex items-center gap-1 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => confirmAndDeleteQuickEvent(rawQuick.id, rawQuick.title)}
                              className="inline-flex items-center gap-1 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 px-3 py-1.5 text-xs font-extrabold text-rose-700"
                              title="Eliminar evento rápido"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Eliminar</span>
                            </button>
                          </div>
                        )}
                        {!isQuick && ev.cartaId && onDeleteCarta && (
                          <div className="ml-auto flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => confirmAndDeleteCartaEvent(ev.cartaId, ev.title)}
                              className="inline-flex items-center gap-1 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 px-3 py-1.5 text-xs font-extrabold text-rose-700"
                              title="Eliminar evento y Carta Descriptiva"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Eliminar</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>

            {/* Columna derecha: Mini calendario selector de días del mes */}
            <div className="lg:col-span-4 rounded-3xl bg-[#FCFBF8] border border-slate-200 p-4 shadow-card space-y-3 lg:sticky lg:top-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-black text-pastoral-deep">
                  {MONTH_NAMES[monthCursor.month]} {monthCursor.year}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    className="h-7 w-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600"
                    aria-label="Mes anterior"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftMonth(1)}
                    className="h-7 w-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600"
                    aria-label="Mes siguiente"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-black text-slate-400">
                {WEEKDAYS_MON.map((w) => (
                  <div key={w}>{w.slice(0, 1)}</div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((cell, idx) =>
                  !cell ? (
                    <div key={`mini-empty-${idx}`} className="h-8" />
                  ) : (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => selectDateAndSync(cell.iso)}
                      className={`relative h-8 rounded-xl text-xs font-bold flex items-center justify-center transition-all ${
                        cell.iso === selectedDateIso
                          ? 'bg-pastoral text-white shadow-xs'
                          : cell.iso === todayIso
                          ? 'bg-rose-100 text-rose-700 font-black'
                          : cell.events.length > 0
                          ? 'bg-amber-50 text-pastoral-deep hover:bg-amber-100'
                          : 'text-slate-600 hover:bg-white'
                      }`}
                    >
                      <span>{cell.day}</span>
                      {cell.events.length > 0 && cell.iso !== selectedDateIso && (
                        <span className="absolute bottom-1 h-1 w-1 rounded-full bg-pastoral" />
                      )}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de detalle al hacer clic en un evento del calendario */}
      <Modal
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title={selectedEvent?.title || ''}
        subtitle={
          selectedEvent
            ? `${formatHumanDate(selectedEvent.date)} · Plantel ${selectedEvent.plantel}`
            : ''
        }
      >
        {selectedEvent && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${
                  PLANTEL_BADGE_STYLES[selectedEvent.plantel] || PLANTEL_BADGE_STYLES.General
                }`}
              >
                Plantel {selectedEvent.plantel}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                  selectedEvent.visibility === 'publico'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {selectedEvent.visibility === 'publico' ? (
                  <>
                    <Eye className="h-3.5 w-3.5" /> Público
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5" /> Interno
                  </>
                )}
              </span>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-sm text-slate-700">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-pastoral-cyan shrink-0" />
                <span>
                  <strong>Horario:</strong> {selectedEvent.startTime || '09:00'}
                  {selectedEvent.endTime ? ` - ${selectedEvent.endTime}` : ''}
                </span>
              </div>
              {selectedEvent.location && (
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-pastoral-red shrink-0" />
                  <span>
                    <strong>Lugar:</strong> {selectedEvent.location}
                  </span>
                </div>
              )}
            </div>

            {selectedEvent.description && (
              <p className="text-sm text-slate-600 leading-relaxed">{selectedEvent.description}</p>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {selectedEvent.source === 'quick' && onCreateCartaFromEvent && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedEvent;
                      setSelectedEvent(null);
                      onCreateCartaFromEvent(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-3.5 py-2 text-xs font-extrabold"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Crear Carta Descriptiva
                  </button>
                )}
                {selectedEvent.source === 'carta' && onOpenLinkedCarta && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = selectedEvent.cartaId;
                      setSelectedEvent(null);
                      onOpenLinkedCarta(id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-3.5 py-2 text-xs font-extrabold"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Ver / Editar Carta Descriptiva
                  </button>
                )}
                {selectedEvent.source === 'carta' && selectedEvent.cartaId && onDeleteCarta && (
                  <button
                    type="button"
                    onClick={() =>
                      confirmAndDeleteCartaEvent(selectedEvent.cartaId, selectedEvent.title)
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 px-3.5 py-2 text-xs font-extrabold"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedEvent;
                    setSelectedEvent(null);
                    if (onOpenEvaluation) onOpenEvaluation(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 px-3.5 py-2 text-xs font-extrabold"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  Evaluación (QR / Enlace)
                </button>
                {onDeriveTask && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedEvent;
                      setSelectedEvent(null);
                      onDeriveTask(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 px-3.5 py-2 text-xs font-bold"
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                    Derivar pendiente
                  </button>
                )}
                {selectedEvent.source === 'quick' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const raw = quickEvents.find((q) => q.id === selectedEvent.id);
                        if (raw) openEdit(raw);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 px-3.5 py-2 text-xs font-bold"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Editar evento rápido
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        confirmAndDeleteQuickEvent(selectedEvent.id, selectedEvent.title)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 px-3.5 py-2 text-xs font-extrabold"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Eliminar evento
                    </button>
                  </>
                ) : null}
              </div>
              <CalendarExportMenu event={selectedEvent} onToast={onToast} />
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Evento Rápido */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Editar Evento Rápido' : 'Nuevo Evento Rápido al Calendario'}
        subtitle="Para juntas, misas, recordatorios o actividades sin Carta Descriptiva."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
              Título del evento *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Ej. Misa de Inicio de Mes"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-pastoral"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                Fecha inicio *
              </label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    date: e.target.value,
                    endDate:
                      prev.endDate && prev.endDate < e.target.value ? e.target.value : prev.endDate,
                  }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                Fecha fin (si dura más de 1 día)
              </label>
              <input
                type="date"
                min={form.date || undefined}
                value={form.endDate || ''}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                Hora inicio
              </label>
              <input
                type="time"
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                Hora fin
              </label>
              <input
                type="time"
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                Plantel / Sede
              </label>
              <select
                value={form.plantel}
                onChange={(e) => setForm({ ...form, plantel: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
              >
                {(restrictedPlantel
                  ? [restrictedPlantel, 'TSJB (Templo San Juan Bosco)']
                  : CARTA_PLANTEL_OPTIONS.filter((p) => p !== 'Otro')
                ).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                Categoría
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
              >
                {EVENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
              Lugar
            </label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="Ej. Capilla del Plantel"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
              Visibilidad
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setForm({ ...form, visibility: 'publico' })}
                className={`rounded-xl border py-2.5 text-xs font-extrabold ${
                  form.visibility === 'publico'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                Público (visible en Portal)
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, visibility: 'interno' })}
                className={`rounded-xl border py-2.5 text-xs font-extrabold ${
                  form.visibility === 'interno'
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                Interno (solo Backstage)
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
              Descripción / Notas
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Detalles útiles para la comunidad o equipo..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div>
              {form.id && (
                <button
                  type="button"
                  onClick={() => confirmAndDeleteQuickEvent(form.id, form.title)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 px-3.5 py-2.5 text-xs font-extrabold"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Eliminar evento</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-5 py-2.5 text-xs font-extrabold shadow-sm"
              >
                Guardar Evento
              </button>
            </div>
          </div>
        </form>
      </Modal>

      <CalendarAiAssistantModal
        open={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        unifiedEvents={unifiedEvents}
        monthCursor={monthCursor}
        restrictedPlantel={restrictedPlantel}
        portalSettings={portalSettings}
        onSaveQuickEvent={onSaveQuickEvent}
        onCreateCartaFromEvent={onCreateCartaFromEvent}
        onSelectEventById={(evId) => {
          const found = unifiedEvents.find((e) => e.id === evId);
          if (found) setSelectedEvent(found);
        }}
        onToast={onToast}
      />

      <Modal
        open={feedModalOpen}
        onClose={() => setFeedModalOpen(false)}
        title="Sincronizar Calendario (.ics)"
        subtitle="Suscribe tu celular (Google Calendar, Apple Calendar u Outlook) o descarga el calendario completo."
        maxWidth="max-w-xl"
      >
        {(() => {
          const feedUrls = automationService.getCalendarFeedUrls(portalSettings, plantelFilter);
          const instantReady = automationService.isGoogleCalendarInstantConfigured(portalSettings);
          const copyUrl = async (key, url) => {
            try {
              await navigator.clipboard.writeText(url);
              setCopiedFeedKey(key);
              setTimeout(() => setCopiedFeedKey(''), 1800);
              onToast?.('Enlace .ics copiado', 'success');
            } catch {
              onToast?.('No se pudo copiar el enlace', 'error');
            }
          };
          const upcomingEventsList = unifiedEvents.filter(
            (ev) => ev && /^\d{4}-\d{2}-\d{2}$/.test(String(ev.date || '')) && ev.date >= todayIso
          );
          const handleRunFullGcalSync = async (onlyUpcoming = false) => {
            if (!instantReady) return;
            const validAll = unifiedEvents.filter(
              (ev) => ev && /^\d{4}-\d{2}-\d{2}$/.test(String(ev.date || ''))
            );
            // Prioriza los próximos eventos (hoy en adelante) primero
            const list = onlyUpcoming
              ? upcomingEventsList
              : [
                  ...validAll.filter((ev) => ev.date >= todayIso),
                  ...validAll.filter((ev) => ev.date < todayIso),
                ];
            const allValidIds = validAll.map((ev) => String(ev.id)).filter(Boolean);
            const batchSize = 20;
            const totals = { created: 0, updated: 0, unchanged: 0, deletedOrphans: 0 };
            setGcalSyncState({ syncing: true, ok: null, message: `Sincronizando 0 / ${list.length}...` });
            try {
              let hitRateLimit = false;
              for (let i = 0; i < list.length; i += batchSize) {
                const slice = list.slice(i, i + batchSize);
                const isLast = i + batchSize >= list.length;
                setGcalSyncState({
                  syncing: true,
                  ok: null,
                  message: `Sincronizando ${Math.min(i + slice.length, list.length)} / ${list.length} eventos...`,
                });
                const res = await automationService.syncGoogleCalendarBatch(portalSettings, {
                  events: slice,
                  purgeOrphans: !onlyUpcoming && isLast,
                  allValidIds: !onlyUpcoming && isLast ? allValidIds : [],
                });
                const st = res?.stats || {};
                totals.created += Number(st.created || 0);
                totals.updated += Number(st.updated || 0);
                totals.unchanged += Number(st.unchanged || 0);
                totals.deletedOrphans += Number(st.deletedOrphans || 0);
                if (res?.rateLimited) {
                  hitRateLimit = true;
                  break;
                }
                if (!isLast && (Number(st.created || 0) > 0 || Number(st.updated || 0) > 0)) {
                  await new Promise((r) => setTimeout(r, 900));
                }
              }
              if (hitRateLimit) {
                setGcalSyncState({
                  syncing: false,
                  ok: true,
                  message: `Avance guardado (${totals.created} creados, ${totals.updated} actualizados, ${totals.unchanged} ya estaban). Google pidió una pausa temporal por límite de creación rápida: lo que ya subió permanece guardado y el respaldo automático de cada 30 min terminará el resto sin perder nada.`,
                });
                onToast?.('Avance guardado en Google Calendar (pausa por cuota)', 'info');
              } else {
                setGcalSyncState({
                  syncing: false,
                  ok: true,
                  message: `Listo: ${totals.created} creados, ${totals.updated} actualizados, ${totals.unchanged} ya estaban sincronizados${
                    totals.deletedOrphans > 0 ? `, ${totals.deletedOrphans} eliminados` : ''
                  }.`,
                });
                onToast?.('Google Calendar sincronizado al instante', 'success');
              }
            } catch (err) {
              setGcalSyncState({
                syncing: false,
                ok: false,
                message:
                  err?.message ||
                  'No se pudo sincronizar con Google Calendar. Verifica Code.gs y el ID del calendario.',
              });
              onToast?.('Error al sincronizar con Google Calendar', 'error');
            }
          };
          return (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2.5">
                <div className="text-xs font-black text-emerald-950">
                  1. Sincronización Instantánea en Google Calendar (~2 segundos)
                </div>
                {instantReady ? (
                  <>
                    <p className="text-[11px] text-slate-700">
                      Cada vez que crees, muevas o borres un evento en el Portal, se actualiza al
                      instante en tu Google Calendar compartido. Para la carga inicial conviene
                      empezar por los eventos próximos ({upcomingEventsList.length}).
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={Boolean(gcalSyncState?.syncing)}
                        onClick={() => handleRunFullGcalSync(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 text-xs font-extrabold shadow-sm"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>
                          {gcalSyncState?.syncing
                            ? gcalSyncState.message
                            : `Solo próximos (${upcomingEventsList.length})`}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(gcalSyncState?.syncing)}
                        onClick={() => handleRunFullGcalSync(false)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-emerald-100 border border-emerald-300 disabled:opacity-50 text-emerald-900 px-3.5 py-2 text-xs font-extrabold"
                      >
                        <span>Sincronizar todos ({unifiedEvents.length})</span>
                      </button>
                    </div>
                    {gcalSyncState && !gcalSyncState.syncing && (
                      <div
                        className={`rounded-xl px-3 py-2 text-[11px] font-bold ${
                          gcalSyncState.ok
                            ? 'bg-white border border-emerald-300 text-emerald-900'
                            : 'bg-rose-50 border border-rose-200 text-rose-800'
                        }`}
                      >
                        {gcalSyncState.message}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-[11px] text-emerald-900">
                    Para tener actualizaciones en ~2 segundos sin esperar las 12–24 h de Google,
                    configura el <strong>ID de Google Calendar del Equipo</strong> en{' '}
                    <strong>Administración → Respaldos y Automatización</strong>.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <div className="text-xs font-black text-slate-900">
                  2. Descarga directa del calendario (.ics)
                </div>
                <p className="text-[11px] text-slate-600">
                  Descarga todos los eventos del ciclo ({baseFiltered.length}) o únicamente los visibles en el mes/vista actual ({filtered.length}).
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      downloadCalendarIcsFeed(
                        baseFiltered,
                        `calendario-pastoral-completo-${plantelFilter.toLowerCase()}.ics`,
                        `Pastoral ESFER (${plantelFilter})`
                      );
                      onToast?.(`Calendario completo descargado (${baseFiltered.length} eventos)`, 'success');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-4 py-2 text-xs font-extrabold"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Descargar ciclo completo ({baseFiltered.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadCalendarIcsFeed(
                        filtered,
                        `calendario-pastoral-vista-${plantelFilter.toLowerCase()}.ics`,
                        `Pastoral ESFER (${plantelFilter})`
                      );
                      onToast?.(`Vista actual descargada (${filtered.length} eventos)`, 'success');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 px-3.5 py-2 text-xs font-bold"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Solo vista actual ({filtered.length})</span>
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
                <div className="text-xs font-black text-pastoral-deep">
                  3. Enlace vivo de suscripción .ics (webcal / Apple Calendar / Google)
                </div>
                {feedUrls.teamHttps ? (
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-slate-700">
                      Feed Privado del Equipo (incluye eventos internos + Cartas Descriptivas):
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => copyUrl('team', feedUrls.teamHttps)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-indigo-200 text-pastoral px-3 py-1.5 text-xs font-extrabold"
                      >
                        {copiedFeedKey === 'team' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedFeedKey === 'team' ? 'Copiado' : 'Copiar enlace del equipo'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setFeedCheckState({ testing: true, ok: null, message: 'Probando enlace...' });
                          try {
                            const res = await fetch(`${feedUrls.teamHttps}&preview=1`);
                            const txt = await res.text();
                            const count = (txt.match(/BEGIN:VEVENT/g) || []).length;
                            if (txt.includes('BEGIN:VCALENDAR')) {
                              setFeedCheckState({
                                testing: false,
                                ok: true,
                                message: `Feed funcionando correctamente: ${count} evento(s) listos para sincronizar.`,
                              });
                            } else {
                              setFeedCheckState({
                                testing: false,
                                ok: false,
                                message: txt.slice(0, 220) || `Respuesta HTTP ${res.status}`,
                              });
                            }
                          } catch (err) {
                            setFeedCheckState({
                              testing: false,
                              ok: false,
                              message:
                                err?.message ||
                                'No se pudo conectar desde el navegador; prueba abrir Vista previa.',
                            });
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 px-3 py-1.5 text-xs font-bold"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>{feedCheckState?.testing ? 'Probando...' : 'Probar enlace'}</span>
                      </button>
                      <a
                        href={`${feedUrls.teamHttps}&preview=1`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 px-3 py-1.5 text-xs font-bold"
                      >
                        <span>Ver texto .ics</span>
                      </a>
                      <a
                        href={feedUrls.teamWebcal}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-3 py-1.5 text-xs font-extrabold"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Abrir en Apple / Outlook</span>
                      </a>
                    </div>
                    {feedCheckState && !feedCheckState.testing && (
                      <div
                        className={`rounded-xl px-3 py-2 text-[11px] font-bold ${
                          feedCheckState.ok
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                            : 'bg-rose-50 border border-rose-200 text-rose-800'
                        }`}
                      >
                        {feedCheckState.message}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                    Para activar el feed privado del equipo, genera el <strong>Token de Feed (.ics)</strong> en{' '}
                    <strong>Administración → Respaldos y Automatización</strong> y agrégalo a{' '}
                    <code>ICS_FEED_TOKEN</code> en Apps Script.
                  </p>
                )}

                {feedUrls.publicHttps && (
                  <div className="space-y-1.5 pt-2 border-t border-indigo-200/70">
                    <div className="text-[11px] font-bold text-slate-700">
                      Feed Público (solo eventos visibles para familias):
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => copyUrl('public', feedUrls.publicHttps)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 px-3 py-1.5 text-xs font-bold"
                      >
                        {copiedFeedKey === 'public' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedFeedKey === 'public' ? 'Copiado' : 'Copiar enlace público'}</span>
                      </button>
                    </div>
                  </div>
                )}

                <p className="text-[10px] text-slate-500">
                  En Google Calendar (web): menú izquierdo &quot;Otros calendarios (+)&quot; →{' '}
                  <strong>Desde URL</strong> → pega el enlace copiado.
                </p>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* MODO PROYECTOR PARA REUNIONES (Pantalla Completa en vivo) */}
      {projectorOpen &&
        (typeof document !== 'undefined'
          ? createPortal(
              <div
                data-fullscreen-overlay="true"
                className="no-print fixed inset-0 z-[100] bg-[#EEF2F7] flex flex-col overflow-hidden"
              >
                {/* Barra superior del Proyector de Reuniones */}
                <header className="shrink-0 bg-gradient-to-r from-[#141D4F] via-[#1E2A70] to-[#2B3890] text-white px-4 sm:px-6 py-3 shadow-md flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="inline-flex items-center gap-2 bg-white rounded-full px-3 py-1 shadow-sm shrink-0">
                      <LogoImage type="esfer" className="h-5 w-auto" />
                      <span className="h-3.5 w-px bg-slate-200" />
                      <LogoImage type="pastoral" className="h-5 w-auto" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-black uppercase tracking-widest text-pastoral-gold">
                        Modo Proyector · Reunión de Pastoral
                      </div>
                      <div className="text-sm sm:text-base font-black truncate">
                        {projectorView === 'month'
                          ? `${MONTH_NAMES[monthCursor.month]} ${monthCursor.year}`
                          : projectorView === 'week'
                          ? `Semana ${weekDays[0].day} ${weekDays[0].monthShort} – ${weekDays[6].day} ${weekDays[6].monthName}`
                          : `${selectedDateMeta.weekday}, ${formatHumanDate(selectedDateIso)}`}
                      </div>
                    </div>
                  </div>

                  {/* Controles rápidos dentro del Proyector */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center bg-white/10 border border-white/15 rounded-xl p-0.5">
                      {[
                        { id: 'month', label: 'Mes' },
                        { id: 'week', label: 'Semana' },
                        { id: 'day', label: 'Día' },
                      ].map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setProjectorView(v.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${
                            projectorView === v.id
                              ? 'bg-pastoral-gold text-pastoral-deep'
                              : 'text-blue-100 hover:bg-white/15'
                          }`}
                        >
                          {v.label}
                        </button>
                      ))}
                    </div>

                    <select
                      value={plantelFilter}
                      onChange={(e) => setPlantelFilter(e.target.value)}
                      className="rounded-xl bg-white/15 border border-white/20 text-white text-xs font-bold px-3 py-1.5 focus:outline-none"
                    >
                      <option value="Todos" className="text-slate-900">
                        Todos los planteles
                      </option>
                      {PLANTELES.map((p) => (
                        <option key={p} value={p} className="text-slate-900">
                          {p}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setOnlyPastoral((p) => !p)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-extrabold border transition-colors ${
                        onlyPastoral
                          ? 'bg-pastoral-gold text-pastoral-deep border-pastoral-gold'
                          : 'bg-white/10 border-white/20 text-white hover:bg-white/20'
                      }`}
                    >
                      Solo Pastoral
                    </button>

                    <div className="inline-flex items-center gap-1 rounded-xl bg-white/10 border border-white/15 p-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          projectorView === 'month'
                            ? shiftMonth(-1)
                            : projectorView === 'week'
                            ? selectDateAndSync(shiftIsoDate(selectedDateIso, -7))
                            : selectDateAndSync(shiftIsoDate(selectedDateIso, -1))
                        }
                        className="h-7 w-7 rounded-lg hover:bg-white/20 flex items-center justify-center"
                        aria-label="Anterior"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={goToToday}
                        className="px-2.5 py-1 rounded-lg hover:bg-white/20 text-xs font-extrabold"
                      >
                        Hoy
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          projectorView === 'month'
                            ? shiftMonth(1)
                            : projectorView === 'week'
                            ? selectDateAndSync(shiftIsoDate(selectedDateIso, 7))
                            : selectDateAndSync(shiftIsoDate(selectedDateIso, 1))
                        }
                        className="h-7 w-7 rounded-lg hover:bg-white/20 flex items-center justify-center"
                        aria-label="Siguiente"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setProjectorOpen(false)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/85 hover:bg-rose-600 px-3.5 py-1.5 text-xs font-black text-white shadow-xs"
                    >
                      <X className="h-4 w-4" />
                      <span>Salir (Esc)</span>
                    </button>
                  </div>
                </header>

                {/* Escenario principal del Proyector */}
                <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
                  {projectorView === 'month' && (
                    <div className="max-w-[1600px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                      <div className="lg:col-span-8 rounded-3xl bg-[#FCFBF8] border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
                        <div className="grid grid-cols-7 gap-2 text-center text-xs font-black uppercase tracking-wider pb-2 border-b border-slate-200">
                          {WEEKDAYS_MON.map((day, i) => (
                            <div key={day} className={i >= 5 ? 'text-rose-500' : 'text-slate-600'}>
                              {day}
                            </div>
                          ))}
                        </div>
                        <div className="grid grid-cols-7 gap-2">
                          {calendarDays.map((cell, idx) =>
                            !cell ? (
                              <div key={`p-empty-${idx}`} className="min-h-[112px] rounded-2xl bg-slate-100/50" />
                            ) : (
                              <div
                                key={cell.iso}
                                role="button"
                                tabIndex={0}
                                onClick={() => selectDateAndSync(cell.iso)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    selectDateAndSync(cell.iso);
                                  }
                                }}
                                className={`min-h-[112px] rounded-2xl border p-2 flex flex-col gap-1 cursor-pointer transition-all ${
                                  cell.iso === selectedDateIso
                                    ? 'bg-white border-pastoral ring-2 ring-pastoral/30 shadow-sm'
                                    : cell.iso === todayIso
                                    ? 'bg-amber-50 border-pastoral-gold'
                                    : 'bg-white border-slate-200/80 hover:border-pastoral/40'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <span
                                    className={`text-sm font-black inline-flex items-center justify-center ${
                                      cell.iso === todayIso
                                        ? 'h-7 w-7 rounded-full bg-rose-500 text-white'
                                        : cell.iso === selectedDateIso
                                        ? 'h-7 w-7 rounded-full bg-pastoral text-white'
                                        : (idx % 7) >= 5
                                        ? 'text-rose-600'
                                        : 'text-slate-800'
                                    }`}
                                  >
                                    {cell.day}
                                  </span>
                                  {cell.events.length > 0 && (
                                    <span className="text-[10px] font-black text-slate-400">
                                      {cell.events.length}
                                    </span>
                                  )}
                                </div>
                                <div className="space-y-1">
                                  {cell.events.slice(0, 3).map((ev) => {
                                    const tactile = getTactileStyle(ev.plantel);
                                    return (
                                      <button
                                        key={`${ev.source}-${ev.id}`}
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          selectDateAndSync(cell.iso);
                                          setProjectorFocusEvent(ev);
                                        }}
                                        className={`w-full text-left rounded-lg border px-2 py-1 text-[11px] font-extrabold truncate ${
                                          ev.visibility === 'interno'
                                            ? 'bg-slate-800 border-slate-700 text-white'
                                            : tactile.noteChip
                                        }`}
                                      >
                                        {ev.visibility === 'interno' ? '🔒 ' : ''}
                                        {ev.title}
                                      </button>
                                    );
                                  })}
                                  {cell.events.length > 3 && (
                                    <div className="text-[10px] font-black text-pastoral pl-1">
                                      +{cell.events.length - 3} más
                                    </div>
                                  )}
                                </div>
                              </div>
                            )
                          )}
                        </div>
                      </div>

                      <div className="lg:col-span-4 rounded-3xl bg-white border border-slate-200 p-5 shadow-card space-y-4">
                        <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                          <div className="text-4xl font-black text-rose-500 leading-none">
                            {selectedDateMeta.day}
                          </div>
                          <div>
                            <div className="text-xs font-black uppercase text-pastoral-gold">
                              {selectedDateIso === todayIso ? 'Hoy' : selectedDateMeta.monthName}
                            </div>
                            <div className="text-lg font-black text-slate-900">
                              {selectedDateMeta.weekday}
                            </div>
                          </div>
                        </div>

                        {selectedDayEvents.length === 0 ? (
                          <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                            Sin actividades para este día.
                          </div>
                        ) : (
                          <div className="space-y-2.5 max-h-[62vh] overflow-y-auto pr-1">
                            {selectedDayEvents.map((ev) => {
                              const tactile = getTactileStyle(ev.plantel);
                              return (
                                <button
                                  key={`${ev.source}-${ev.id}`}
                                  type="button"
                                  onClick={() => setProjectorFocusEvent(ev)}
                                  className={`w-full text-left rounded-2xl border p-4 space-y-1.5 transition-all hover:shadow-md ${tactile.card}`}
                                >
                                  <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-slate-600">
                                    <span>
                                      {ev.startTime || '09:00'}
                                      {ev.endTime ? ` – ${ev.endTime}` : ''}
                                    </span>
                                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 border border-slate-200 text-[11px]">
                                      {ev.visibility === 'interno' && <Lock className="h-3 w-3" />}
                                      {ev.plantel}
                                    </span>
                                  </div>
                                  <div className="text-base font-black text-slate-900 leading-snug">
                                    {ev.title}
                                  </div>
                                  {ev.location && (
                                    <div className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                                      <MapPin className="h-3.5 w-3.5 text-pastoral-red" />
                                      <span>{ev.location}</span>
                                    </div>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {projectorView === 'week' && (
                    <div className="max-w-[1550px] mx-auto grid grid-cols-1 lg:grid-cols-2 rounded-[2rem] bg-[#FCFBF8] border border-slate-200 shadow-card overflow-hidden">
                      {[weekDays.slice(0, 4), weekDays.slice(4, 7)].map((pageDays, pageIdx) => (
                        <div
                          key={pageIdx}
                          className={`p-5 sm:p-7 space-y-5 ${
                            pageIdx === 0 ? 'border-b lg:border-b-0 lg:border-r border-slate-200' : ''
                          }`}
                        >
                          {pageDays.map((d) => (
                            <div key={d.iso} className="pb-4 border-b border-dashed border-slate-200 last:border-b-0 space-y-2.5">
                              <div className="flex items-center gap-3">
                                <span
                                  className={`h-10 w-10 rounded-full flex items-center justify-center text-xl font-black ${
                                    d.iso === todayIso
                                      ? 'bg-rose-500 text-white'
                                      : d.isWeekend
                                      ? 'bg-rose-50 text-rose-600 border border-rose-200'
                                      : 'bg-pastoral text-white'
                                  }`}
                                >
                                  {d.day}
                                </span>
                                <div>
                                  <div className="text-base font-black text-slate-900">{d.weekday}</div>
                                  <div className="text-xs font-bold text-slate-400">
                                    {d.monthName} · {d.events.length} actividad(es)
                                  </div>
                                </div>
                              </div>
                              {d.events.length === 0 ? (
                                <p className="pl-12 text-xs italic text-slate-400">Sin actividades</p>
                              ) : (
                                <div className="pl-4 sm:pl-12 space-y-2">
                                  {d.events.map((ev) => {
                                    const tactile = getTactileStyle(ev.plantel);
                                    return (
                                      <button
                                        key={`${ev.source}-${ev.id}`}
                                        type="button"
                                        onClick={() => setProjectorFocusEvent(ev)}
                                        className={`w-full flex items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-left ${tactile.noteChip}`}
                                      >
                                        <div className="flex items-center gap-3 min-w-0">
                                          <span className="text-xs font-black shrink-0">
                                            {ev.startTime || '09:00'}
                                          </span>
                                          <span className="text-sm font-extrabold truncate">
                                            {ev.visibility === 'interno' ? '🔒 ' : ''}
                                            {ev.title}
                                          </span>
                                        </div>
                                        <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-extrabold text-slate-700 shrink-0">
                                          {ev.plantel}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}

                  {projectorView === 'day' && (
                    <div className="max-w-4xl mx-auto space-y-4">
                      {selectedDayEvents.length === 0 ? (
                        <div className="rounded-3xl bg-white border border-slate-200 p-12 text-center text-base font-bold text-slate-500">
                          No hay actividades registradas para el {formatHumanDate(selectedDateIso)}.
                        </div>
                      ) : (
                        selectedDayEvents.map((ev) => {
                          const tactile = getTactileStyle(ev.plantel);
                          return (
                            <button
                              key={`${ev.source}-${ev.id}`}
                              type="button"
                              onClick={() => setProjectorFocusEvent(ev)}
                              className={`w-full text-left rounded-3xl border p-6 shadow-card space-y-2.5 ${tactile.card}`}
                            >
                              <div className="flex flex-wrap items-center gap-2.5">
                                <span className="rounded-full bg-white border border-slate-200 px-3.5 py-1 text-sm font-black text-pastoral-deep">
                                  {ev.startTime || '09:00'}
                                  {ev.endTime ? ` – ${ev.endTime}` : ''}
                                </span>
                                <span
                                  className={`rounded-full border px-3 py-1 text-xs font-extrabold ${
                                    PLANTEL_BADGE_STYLES[ev.plantel] || PLANTEL_BADGE_STYLES.General
                                  }`}
                                >
                                  {ev.plantel}
                                </span>
                                <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-bold text-slate-700">
                                  {ev.visibility === 'publico' ? 'Público' : '🔒 Interno'}
                                </span>
                              </div>
                              <h3 className="text-2xl font-black text-slate-900">{ev.title}</h3>
                              {ev.description && (
                                <p className="text-sm sm:text-base text-slate-700">{ev.description}</p>
                              )}
                              {ev.location && (
                                <div className="flex items-center gap-1.5 text-sm font-bold text-slate-600">
                                  <MapPin className="h-4 w-4 text-pastoral-red" />
                                  <span>{ev.location}</span>
                                </div>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {/* Tarjeta detalle rápida dentro del Proyector */}
                {projectorFocusEvent && (
                  <div
                    className="fixed inset-0 z-20 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
                    onClick={() => setProjectorFocusEvent(null)}
                  >
                    <div
                      className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-xl w-full p-6 space-y-4"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-xs font-black uppercase text-pastoral">
                            {formatHumanDate(projectorFocusEvent.date)} ·{' '}
                            {projectorFocusEvent.startTime || '09:00'}
                            {projectorFocusEvent.endTime
                              ? ` – ${projectorFocusEvent.endTime}`
                              : ''}
                          </div>
                          <h3 className="text-xl font-black text-slate-900 mt-1">
                            {projectorFocusEvent.title}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setProjectorFocusEvent(null)}
                          className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        >
                          <X className="h-5 w-5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <span
                          className={`rounded-full border px-3 py-1 text-xs font-bold ${
                            PLANTEL_BADGE_STYLES[projectorFocusEvent.plantel] ||
                            PLANTEL_BADGE_STYLES.General
                          }`}
                        >
                          {projectorFocusEvent.plantel}
                        </span>
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                          {projectorFocusEvent.visibility === 'publico' ? 'Público' : '🔒 Interno'}
                        </span>
                        {projectorFocusEvent.location && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-800">
                            <MapPin className="h-3.5 w-3.5" />
                            {projectorFocusEvent.location}
                          </span>
                        )}
                      </div>
                      {projectorFocusEvent.description && (
                        <p className="text-sm text-slate-600 leading-relaxed">
                          {projectorFocusEvent.description}
                        </p>
                      )}
                      <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => setProjectorFocusEvent(null)}
                          className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          Seguir proyectando
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const ev = projectorFocusEvent;
                            setProjectorFocusEvent(null);
                            setProjectorOpen(false);
                            setSelectedEvent(ev);
                          }}
                          className="rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-4 py-2 text-xs font-extrabold"
                        >
                          Abrir acciones del evento
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>,
              document.body
            )
          : null)}
    </div>
  );
}
