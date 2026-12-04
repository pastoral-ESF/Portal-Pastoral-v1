import React, { useState, useEffect, useMemo } from 'react';
import {
  History,
  RefreshCw,
  Download,
  Search,
  User,
  Clock,
  ShieldCheck,
  CalendarDays,
  ChevronDown,
} from 'lucide-react';
import { auditService } from '../../services/auditService';
import { PLANTELES, PLANTEL_BADGE_STYLES } from '../../constants/config';

function getActionBadgeStyle(action = '') {
  const lower = String(action).toLowerCase();
  if (lower.includes('elimin')) return 'bg-rose-100 text-rose-800 border-rose-200';
  if (lower.includes('aprob') || lower.includes('cre') || lower.includes('agreg')) {
    return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  }
  if (lower.includes('respaldo') || lower.includes('import') || lower.includes('clon')) {
    return 'bg-purple-100 text-purple-800 border-purple-200';
  }
  if (lower.includes('visibilidad') || lower.includes('configur') || lower.includes('abri') || lower.includes('cerr')) {
    return 'bg-amber-100 text-amber-900 border-amber-200';
  }
  return 'bg-sky-100 text-sky-800 border-sky-200';
}

function getLocalDateKey(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return 'sin-fecha';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDayHeading(dateKey) {
  if (!dateKey || dateKey === 'sin-fecha') return { tag: '', label: 'Sin fecha' };
  const todayKey = getLocalDateKey(new Date());
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterday);

  const [y, m, d] = dateKey.split('-').map(Number);
  const localDate = new Date(y, m - 1, d);
  const pretty = localDate.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const capitalized = pretty.charAt(0).toUpperCase() + pretty.slice(1);

  if (dateKey === todayKey) return { tag: 'Hoy', label: capitalized };
  if (dateKey === yesterdayKey) return { tag: 'Ayer', label: capitalized };
  return { tag: '', label: capitalized };
}

function formatTimeOnly(iso = '') {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AuditLogView({ onToast }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [moduleFilter, setModuleFilter] = useState('Todos');
  const [userFilter, setUserFilter] = useState('Todos');
  const [plantelFilter, setPlantelFilter] = useState('Todos');
  const [dateFilter, setDateFilter] = useState(''); // '' = todos, 'TODAY', '7D', o 'YYYY-MM-DD'
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedDays, setCollapsedDays] = useState({});

  const loadLogs = async () => {
    setLoading(true);
    try {
      const list = await auditService.listLogs(300);
      setLogs(list);
    } catch (err) {
      console.warn('No se pudo cargar la bitácora:', err);
      if (onToast) {
        onToast('No se pudo cargar la bitácora de cambios.', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const distinctModules = useMemo(() => {
    return Array.from(new Set(logs.map((l) => l.module).filter(Boolean))).sort();
  }, [logs]);

  const distinctUsers = useMemo(() => {
    return Array.from(new Set(logs.map((l) => l.actorName).filter(Boolean))).sort();
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const todayKey = getLocalDateKey(new Date());
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    const sevenDaysKey = getLocalDateKey(sevenDaysAgo);

    return logs.filter((l) => {
      if (moduleFilter !== 'Todos' && l.module !== moduleFilter) return false;
      if (userFilter !== 'Todos' && l.actorName !== userFilter) return false;
      if (plantelFilter !== 'Todos' && l.plantel !== plantelFilter) return false;
      if (dateFilter) {
        const logDay = getLocalDateKey(l.createdAt);
        if (dateFilter === 'TODAY' && logDay !== todayKey) return false;
        if (dateFilter === '7D' && logDay < sevenDaysKey) return false;
        if (dateFilter !== 'TODAY' && dateFilter !== '7D' && logDay !== dateFilter) return false;
      }
      if (q) {
        const hay = [l.actorName, l.actorEmail, l.module, l.action, l.targetTitle, l.details]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, moduleFilter, userFilter, plantelFilter, dateFilter, searchQuery]);

  const groupedByDay = useMemo(() => {
    const map = new Map();
    filteredLogs.forEach((log) => {
      const key = getLocalDateKey(log.createdAt);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(log);
    });
    return Array.from(map.entries()).map(([dateKey, items]) => ({
      dateKey,
      ...formatDayHeading(dateKey),
      items,
    }));
  }, [filteredLogs]);

  const todayCount = useMemo(() => {
    const todayKey = getLocalDateKey(new Date());
    return logs.filter((l) => getLocalDateKey(l.createdAt) === todayKey).length;
  }, [logs]);

  const exportCsv = () => {
    const headers = [
      'Fecha y hora',
      'Usuario',
      'Correo',
      'Rol',
      'Módulo',
      'Acción',
      'Elemento',
      'Detalle',
      'Plantel',
    ];
    const rows = filteredLogs.map((l) =>
      [
        l.createdAt || '',
        l.actorName || '',
        l.actorEmail || '',
        l.actorRole || '',
        l.module || '',
        l.action || '',
        l.targetTitle || '',
        l.details || '',
        l.plantel || '',
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bitacora-pastoral-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    if (onToast) onToast('Bitácora exportada a CSV para Excel');
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-pastoral">
            Auditoría y Trazabilidad del Equipo
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
            Bitácora de Cambios
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Historial automático e inmutable de altas, ediciones, aprobaciones y eliminaciones en el
            Portal Pastoral.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-bold text-emerald-800 self-start">
          <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>Historial protegido (solo lectura)</span>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card">
          <div className="text-xs font-bold text-slate-400 uppercase">Movimientos registrados</div>
          <div className="text-3xl font-black text-pastoral mt-1">{filteredLogs.length}</div>
        </div>
        <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card">
          <div className="text-xs font-bold text-slate-400 uppercase">Actividad de hoy</div>
          <div className="text-3xl font-black text-emerald-600 mt-1">{todayCount}</div>
        </div>
        <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card">
          <div className="text-xs font-bold text-slate-400 uppercase">Usuarios con actividad</div>
          <div className="text-3xl font-black text-slate-900 mt-1">{distinctUsers.length}</div>
        </div>
      </div>

      {/* Filtros y acciones */}
      <div className="rounded-3xl bg-white border border-slate-200 p-4 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por usuario, evento, carta o acción..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white pl-9 pr-3 py-2 text-xs font-semibold focus:outline-none focus:border-pastoral"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadLogs}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 text-xs font-bold"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={exportCsv}
              disabled={filteredLogs.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-40 text-white px-3.5 py-2 text-xs font-extrabold shadow-sm"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
          >
            <option value="Todos">Módulo: Todos</option>
            {distinctModules.map((mod) => (
              <option key={mod} value={mod}>
                {mod}
              </option>
            ))}
          </select>

          <select
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
          >
            <option value="Todos">Usuario: Todos</option>
            {distinctUsers.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            value={plantelFilter}
            onChange={(e) => setPlantelFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
          >
            <option value="Todos">Plantel: Todos</option>
            {[...PLANTELES, 'TSJB (Templo San Juan Bosco)'].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDateFilter(dateFilter === 'TODAY' ? '' : 'TODAY')}
              className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-colors ${
                dateFilter === 'TODAY'
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-emerald-400'
              }`}
            >
              Solo hoy
            </button>
            <button
              type="button"
              onClick={() => setDateFilter(dateFilter === '7D' ? '' : '7D')}
              className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-colors ${
                dateFilter === '7D'
                  ? 'bg-pastoral border-pastoral text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-pastoral/40'
              }`}
            >
              Últimos 7 días
            </button>
            <input
              type="date"
              value={dateFilter && dateFilter !== 'TODAY' && dateFilter !== '7D' ? dateFilter : ''}
              onChange={(e) => setDateFilter(e.target.value)}
              title="Filtrar por un día específico"
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="text-xs font-bold text-slate-500 hover:text-pastoral px-1"
              >
                Ver todos
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Listado agrupado por día */}
      {groupedByDay.length === 0 ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-2">
          <History className="h-10 w-10 text-slate-300 mx-auto" />
          <h3 className="font-extrabold text-slate-800">
            {loading ? 'Cargando bitácora...' : 'No hay movimientos para los filtros seleccionados'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
            Cada cambio en Cartas Descriptivas, Calendarios, Inscripciones, Evaluaciones,
            Pendientes y Avisos queda registrado automáticamente aquí por día.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedByDay.map((dayGroup) => {
            const isCollapsed = Boolean(collapsedDays[dayGroup.dateKey]);
            return (
              <section key={dayGroup.dateKey} className="space-y-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedDays((prev) => ({
                      ...prev,
                      [dayGroup.dateKey]: !prev[dayGroup.dateKey],
                    }))
                  }
                  className="w-full flex items-center justify-between gap-2 rounded-2xl bg-slate-100/90 hover:bg-slate-200/70 border border-slate-200 px-4 py-2.5 text-left transition-colors"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <CalendarDays className="h-4 w-4 text-pastoral shrink-0" />
                    {dayGroup.tag && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                          dayGroup.tag === 'Hoy'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-pastoral text-white'
                        }`}
                      >
                        {dayGroup.tag}
                      </span>
                    )}
                    <span className="text-xs sm:text-sm font-black text-slate-800 truncate">
                      {dayGroup.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-[11px] font-extrabold text-slate-600">
                      {dayGroup.items.length}{' '}
                      {dayGroup.items.length === 1 ? 'movimiento' : 'movimientos'}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-slate-500 transition-transform ${
                        isCollapsed ? '-rotate-90' : ''
                      }`}
                    />
                  </div>
                </button>

                {!isCollapsed && (
                  <div className="space-y-2 pl-0 sm:pl-3 border-l-0 sm:border-l-2 sm:border-pastoral/20">
                    {dayGroup.items.map((log) => (
                      <div
                        key={log.id}
                        className="rounded-2xl bg-white border border-slate-200 p-4 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${getActionBadgeStyle(
                                log.action
                              )}`}
                            >
                              {log.action}
                            </span>
                            <span className="rounded-full bg-pastoral/10 text-pastoral px-2.5 py-0.5 text-[10px] font-extrabold">
                              {log.module}
                            </span>
                            {log.plantel && (
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                  PLANTEL_BADGE_STYLES[log.plantel] || PLANTEL_BADGE_STYLES.General
                                }`}
                              >
                                {log.plantel}
                              </span>
                            )}
                          </div>

                          <div className="text-sm font-extrabold text-slate-900">
                            {log.targetTitle || 'Actualización del sistema'}
                          </div>

                          {log.details && (
                            <p className="text-xs text-slate-600 leading-relaxed">{log.details}</p>
                          )}

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 pt-0.5">
                            <span className="inline-flex items-center gap-1 font-bold text-slate-700">
                              <User className="h-3.5 w-3.5 text-pastoral" />
                              {log.actorName}
                            </span>
                            {log.actorRole && <span>· {log.actorRole}</span>}
                          </div>
                        </div>

                        <div className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1 shrink-0 self-start sm:self-center">
                          <Clock className="h-3.5 w-3.5 text-pastoral" />
                          <span>{formatTimeOnly(log.createdAt)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
