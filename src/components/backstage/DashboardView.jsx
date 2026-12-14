import React, { useState, useMemo, useEffect } from 'react';
import {
  CalendarClock,
  FileText,
  ClipboardCheck,
  Inbox,
  Plus,
  CalendarPlus,
  Printer,
  Edit3,
  Eye,
  Lock,
  Sparkles,
  BookOpen,
  Clock,
  CheckSquare,
  Circle,
  UserCheck,
  ArrowRight,
  AlertTriangle,
  ClipboardList,
  BarChart3,
  Car,
  ShieldAlert,
} from 'lucide-react';
import {
  PLANTELES,
  PLANTEL_BADGE_STYLES,
  STATUS_STYLES,
  AGUINALDO_ACTUAL,
  isFullAdminRole,
} from '../../constants/config';
import { Modal } from '../common/Modal';
import { registrationService } from '../../services/registrationService';
import { evaluationService } from '../../services/evaluationService';
import {
  transportPermitService,
  getAllPermitCampaigns,
} from '../../services/transportPermitService';

function getLocalTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isPastEvent(ev, todayIso) {
  const effectiveEnd = ev?.endDate || ev?.date || '';
  if (!effectiveEnd) return false;
  return effectiveEnd < todayIso;
}

function normText(str = '') {
  return String(str || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function namesMatch(a = '', b = '') {
  const na = normText(a);
  const nb = normText(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

export function DashboardView({
  cartas,
  unifiedEvents,
  tasks = [],
  messages,
  eventRegistrationConfigs = {},
  eventEvaluationConfigs = {},
  portalSettings = null,
  currentUser = null,
  onNewCarta,
  onEditCarta,
  onPrintCarta,
  onToggleTaskDone,
  onQuickEventClick,
  onGoToTasks,
  onGoToCartas,
  onGoToRegistrations,
  onGoToEvaluation,
  onGoToInbox,
}) {
  const [plantelFilter, setPlantelFilter] = useState('Todos');
  const [onlyCurrentMonth, setOnlyCurrentMonth] = useState(true);
  const [showPastEvents, setShowPastEvents] = useState(false);
  const [showAllPlanningCartas, setShowAllPlanningCartas] = useState(false);
  const [aguinaldoOpen, setAguinaldoOpen] = useState(false);
  const [liveStats, setLiveStats] = useState({
    pendingPasses: 0,
    totalRegistrations: 0,
    pendingPermits: 0,
    totalPermits: 0,
    evaluatedEventIds: new Set(),
  });

  useEffect(() => {
    let active = true;
    Promise.all([
      registrationService.listAllRegistrations().catch(() => []),
      transportPermitService.listAllPermits().catch(() => []),
      evaluationService.listAllResponses().catch(() => []),
    ]).then(([regs, perms, evalResps]) => {
      if (!active) return;
      const evalSet = new Set((evalResps || []).map((r) => r.eventId).filter(Boolean));
      setLiveStats({
        totalRegistrations: (regs || []).length,
        pendingPasses: (regs || []).filter((r) => r.approvalStatus === 'pending').length,
        totalPermits: (perms || []).filter((p) => p.approvalStatus !== 'rejected').length,
        pendingPermits: (perms || []).filter((p) => p.approvalStatus === 'pending').length,
        evaluatedEventIds: evalSet,
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const isFullAdmin = isFullAdminRole(currentUser?.role);
  const myUid = currentUser?.uid || '';
  const myEmail = (currentUser?.email || '').trim().toLowerCase();
  const myName = (currentUser?.name || '').trim().toLowerCase();

  const now = new Date();
  const currentHour = now.getHours();
  const timeGreeting =
    currentHour < 12 ? 'Buenos días' : currentHour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const userDisplayName = (currentUser?.name || '').trim();
  const todayFormatted = now.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const todayIso = getLocalTodayIso();
  const currentMonthKey = todayIso.slice(0, 7);
  const currentMonthLabel = now.toLocaleDateString('es-MX', {
    month: 'long',
    year: 'numeric',
  });

  const kpis = useMemo(() => {
    const upcomingCount = unifiedEvents.filter((e) => !isPastEvent(e, todayIso)).length;
    const activeCartas = cartas.filter((c) => !c.archived);
    const inPlanningCount = activeCartas.filter((c) => c.status === 'En planeación').length;
    const approvedCount = activeCartas.filter(
      (c) => c.status === 'Aprobado' || c.status === 'Realizado'
    ).length;
    const newMessagesCount = messages.filter((m) => m.status === 'Nuevo').length;
    const openTasksCount = (tasks || []).filter((t) => !t.done).length;

    const archivedRegsMap = portalSettings?.archivedRegistrations || {};
    const archivedEvalsMap = portalSettings?.archivedEvaluations || {};
    const openRegsCount = Object.entries(eventRegistrationConfigs || {}).filter(
      ([evId, c]) => c?.enabled && !archivedRegsMap[evId]
    ).length;

    const openEvalsCount = Object.entries(eventEvaluationConfigs || {}).filter(
      ([evId, c]) => c?.enabled && !archivedEvalsMap[evId]
    ).length;
    const cartasPendingEval = activeCartas.filter((c) => {
      if (!(c.status === 'Aprobado' || c.status === 'Realizado')) return false;
      if (!isPastEvent(c, todayIso)) return false;
      if (c.evaluation?.evaluatedAt) return false;
      if (archivedEvalsMap[c.id]) return false;
      if (liveStats.evaluatedEventIds.has(c.id)) return false;
      if (c.linkedQuickEventId && liveStats.evaluatedEventIds.has(c.linkedQuickEventId)) return false;
      return true;
    }).length;

    const permitCampaigns = getAllPermitCampaigns(portalSettings);
    const openPermitsCount = permitCampaigns.filter((c) => c?.enabled && !c?.archived).length;

    const totalPendingApprovals = liveStats.pendingPasses + liveStats.pendingPermits;

    return [
      {
        label: 'Eventos Próximos',
        value: upcomingCount,
        sub: `${unifiedEvents.length} en total`,
        icon: CalendarClock,
        color: 'bg-pastoral/10 text-pastoral',
        onClick: onQuickEventClick,
      },
      {
        label: 'Cartas en Planeación',
        value: inPlanningCount,
        sub: `${approvedCount} aprobadas o realizadas`,
        icon: FileText,
        color: 'bg-amber-100 text-amber-800',
        onClick: onGoToCartas,
      },
      {
        label: 'Pendientes Activos',
        value: openTasksCount,
        sub: 'Tareas del equipo pastoral',
        icon: CheckSquare,
        color: 'bg-indigo-100 text-indigo-700',
        onClick: onGoToTasks,
      },
      {
        label: 'Mensajes Nuevos (Buzón)',
        value: newMessagesCount,
        sub: 'Acompañamiento privado',
        icon: Inbox,
        color: 'bg-pastoral-cyan/15 text-sky-700',
        onClick: onGoToInbox,
      },
      {
        label: 'Inscripciones Abiertas',
        value: openRegsCount,
        sub: `${liveStats.totalRegistrations} registros totales`,
        icon: ClipboardList,
        color: 'bg-emerald-100 text-emerald-700',
        onClick: onGoToRegistrations,
      },
      {
        label: 'Pendientes de Evaluar',
        value: cartasPendingEval,
        sub: `${openEvalsCount} encuestas QR abiertas`,
        icon: BarChart3,
        color: cartasPendingEval > 0 ? 'bg-rose-100 text-rose-700' : 'bg-violet-100 text-violet-700',
        onClick: onGoToEvaluation,
      },
      {
        label: 'Permisos Activos',
        value: openPermitsCount,
        sub: `${liveStats.totalPermits} cartas firmadas`,
        icon: Car,
        color: 'bg-blue-100 text-blue-700',
        onClick: onGoToRegistrations,
      },
      {
        label: 'Por Aprobar (Pases / Permisos)',
        value: totalPendingApprovals,
        sub:
          totalPendingApprovals > 0
            ? `${liveStats.pendingPasses} pases · ${liveStats.pendingPermits} permisos`
            : 'Sin solicitudes pendientes',
        icon: ShieldAlert,
        color:
          totalPendingApprovals > 0
            ? 'bg-amber-100 text-amber-800'
            : 'bg-slate-100 text-slate-500',
        onClick: onGoToRegistrations,
      },
    ];
  }, [
    cartas,
    unifiedEvents,
    tasks,
    messages,
    eventRegistrationConfigs,
    eventEvaluationConfigs,
    portalSettings,
    liveStats,
    todayIso,
    onQuickEventClick,
    onGoToCartas,
    onGoToTasks,
    onGoToRegistrations,
    onGoToEvaluation,
    onGoToInbox,
  ]);

  const scopedEvents = useMemo(() => {
    return unifiedEvents.filter((e) => {
      if (plantelFilter !== 'Todos' && e.plantel !== plantelFilter) return false;
      if (onlyCurrentMonth) {
        const startsInMonth = (e.date || '').startsWith(currentMonthKey);
        const endsInMonth = (e.endDate || '').startsWith(currentMonthKey);
        if (!startsInMonth && !endsInMonth) return false;
      }
      return true;
    });
  }, [unifiedEvents, plantelFilter, onlyCurrentMonth, currentMonthKey]);

  const pastEventsCount = useMemo(
    () => scopedEvents.filter((e) => isPastEvent(e, todayIso)).length,
    [scopedEvents, todayIso]
  );

  const filteredEvents = useMemo(() => {
    if (showPastEvents) return scopedEvents;
    return scopedEvents.filter((e) => !isPastEvent(e, todayIso));
  }, [scopedEvents, showPastEvents, todayIso]);

  // Pendientes activos asignados al usuario actual o creados por él (si no fueron delegados a alguien más)
  const myAssignedTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        if (t.done) return false;
        const inAssigneesArray =
          Array.isArray(t.assignees) &&
          t.assignees.some(
            (a) =>
              (myUid && a.uid === myUid) ||
              (myEmail && normText(a.email) === myEmail) ||
              (myName && namesMatch(a.name, currentUser?.name))
          );
        const isAssignedToMe =
          inAssigneesArray ||
          (myUid && t.assignedToUid === myUid) ||
          (myEmail && normText(t.assignedToEmail) === myEmail) ||
          (myName &&
            String(t.assignedToName || '')
              .split(',')
              .some((part) => namesMatch(part, currentUser?.name)));

        if (isAssignedToMe) return true;

        const hasOtherAssignee =
          (Array.isArray(t.assignees) && t.assignees.length > 0) ||
          Boolean(t.assignedToUid || t.assignedToEmail || t.assignedToName);
        const isMine =
          (myUid && t.ownerUid === myUid) ||
          (myEmail && normText(t.ownerEmail) === myEmail) ||
          (myName && namesMatch(t.ownerName, currentUser?.name));

        return isMine && !hasOtherAssignee;
      })
      .sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31'));
  }, [tasks, myUid, myEmail, myName, currentUser]);

  // Cartas Descriptivas en planeación asignadas al usuario actual
  const allPlanningCartas = useMemo(
    () =>
      cartas
        .filter((c) => !c.archived && (c.status || 'En planeación') === 'En planeación')
        .sort((a, b) => (a.date || '9999-12-31').localeCompare(b.date || '9999-12-31')),
    [cartas]
  );

  const myPlanningCartas = useMemo(() => {
    if (!myName) return allPlanningCartas;
    return allPlanningCartas.filter((c) => {
      const respList =
        Array.isArray(c.responsibleNames) && c.responsibleNames.length > 0
          ? c.responsibleNames
          : c.responsibleName
          ? String(c.responsibleName).split(',').map((s) => s.trim()).filter(Boolean)
          : [];
      if (respList.length > 0) {
        return respList.some((name) => namesMatch(name, currentUser?.name));
      }
      if (c.designer && namesMatch(c.designer, currentUser?.name)) {
        return true;
      }
      // Si es Auxiliar de plantel y una carta de su plantel no tiene responsable específico, se la mostramos
      if (!isFullAdmin && currentUser?.plantel && c.plantel === currentUser.plantel) {
        return true;
      }
      return false;
    });
  }, [allPlanningCartas, myName, isFullAdmin, currentUser]);

  const displayedPlanningCartas =
    isFullAdmin && showAllPlanningCartas ? allPlanningCartas : myPlanningCartas;

  return (
    <div className="space-y-6">
      {/* Saludo personalizado y acciones rápidas */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
            {userDisplayName ? `${timeGreeting}, ${userDisplayName}` : timeGreeting}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            <span className="capitalize">{todayFormatted}</span> · Panorama operativo de Pastoral ESFER
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onNewCarta}
            className="inline-flex items-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-extrabold text-xs sm:text-sm px-4 py-2.5 shadow-sm transition-all"
          >
            <Plus className="h-4 w-4" />
            <span>Planear actividad (Carta Descriptiva)</span>
          </button>
          <button
            type="button"
            onClick={onQuickEventClick}
            className="inline-flex items-center gap-2 rounded-2xl bg-white hover:bg-slate-50 text-pastoral-deep border border-slate-200 font-bold text-xs sm:text-sm px-4 py-2.5 shadow-sm transition-all"
          >
            <CalendarPlus className="h-4 w-4 text-pastoral-cyan" />
            <span>Añadir evento rápido al calendario</span>
          </button>
        </div>
      </div>

      {/* Banner Aguinaldo 2027 */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3F4DAE] text-white p-5 sm:p-6 shadow-soft">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-pastoral-gold/20 blur-3xl"
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-pastoral-gold/20 border border-pastoral-gold/40 px-3 py-0.5 text-[11px] font-extrabold text-pastoral-gold uppercase tracking-wider">
                <Sparkles className="h-3.5 w-3.5" />
                Aguinaldo {AGUINALDO_ACTUAL.year}
              </span>
              <span className="text-[11px] font-semibold text-blue-200">
                {AGUINALDO_ACTUAL.subtitle}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black tracking-tight">
              {AGUINALDO_ACTUAL.title}
            </h2>
            <p className="text-xs sm:text-sm font-bold text-pastoral-gold">
              {AGUINALDO_ACTUAL.motto}
            </p>
            <p className="text-xs text-blue-100/95 italic leading-relaxed">
              “{AGUINALDO_ACTUAL.quote}”
            </p>
          </div>

          <button
            type="button"
            onClick={() => setAguinaldoOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white text-pastoral-deep hover:bg-amber-50 font-extrabold text-xs sm:text-sm px-4 py-2.5 shadow-sm transition-all shrink-0 self-start lg:self-center"
          >
            <BookOpen className="h-4 w-4 text-pastoral" />
            <span>Ver claves del Aguinaldo {AGUINALDO_ACTUAL.year}</span>
          </button>
        </div>
      </section>

      {/* KPIs rápidos */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          const Wrapper = kpi.onClick ? 'button' : 'div';
          return (
            <Wrapper
              key={kpi.label}
              type={kpi.onClick ? 'button' : undefined}
              onClick={kpi.onClick}
              className={`text-left rounded-3xl bg-white border border-slate-200 p-5 shadow-card transition-all ${
                kpi.onClick ? 'hover:border-pastoral/40 hover:shadow-soft cursor-pointer' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div
                  className={`h-10 w-10 rounded-2xl flex items-center justify-center ${kpi.color}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <span className="text-3xl font-black text-slate-900">{kpi.value}</span>
              </div>
              <div className="mt-3">
                <div className="text-xs sm:text-sm font-extrabold text-slate-800">{kpi.label}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{kpi.sub}</div>
              </div>
            </Wrapper>
          );
        })}
      </div>

      {/* Resumen Personal: Mis Pendientes Asignados + Mis Cartas Descriptivas en Planeación */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. Mis Pendientes Asignados */}
        <section className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="h-9 w-9 rounded-2xl bg-pastoral/10 text-pastoral flex items-center justify-center shrink-0">
                  <CheckSquare className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-black text-slate-900">
                      Mis Pendientes Asignados
                    </h2>
                    <span className="rounded-full bg-pastoral/10 text-pastoral px-2 py-0.5 text-xs font-extrabold">
                      {myAssignedTasks.length}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Tareas asignadas a {currentUser?.name || 'ti'} y tus pendientes personales
                  </p>
                </div>
              </div>
              {onGoToTasks && (
                <button
                  type="button"
                  onClick={onGoToTasks}
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-pastoral hover:text-pastoral-deep shrink-0"
                >
                  <span>Ver todos</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {myAssignedTasks.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-6 text-center text-xs text-slate-500">
                No tienes pendientes asignados activos por el momento. ¡Todo al día!
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {myAssignedTasks.map((t) => {
                  const isOverdue = Boolean(t.dueDate && t.dueDate < todayIso);
                  const isAssigned =
                    (myUid && t.assignedToUid === myUid) ||
                    (myEmail && normText(t.assignedToEmail) === myEmail) ||
                    (myName && namesMatch(t.assignedToName, currentUser?.name));
                  return (
                    <div
                      key={t.id}
                      className={`rounded-2xl border p-3 flex items-start gap-2.5 transition-colors ${
                        isOverdue
                          ? 'bg-rose-50/60 border-rose-200'
                          : 'bg-slate-50/70 border-slate-200/80 hover:bg-white'
                      }`}
                    >
                      {onToggleTaskDone && (
                        <button
                          type="button"
                          onClick={() => onToggleTaskDone(t.id)}
                          className="mt-0.5 text-slate-300 hover:text-emerald-600 transition-colors shrink-0"
                          title="Marcar como completado"
                        >
                          <Circle className="h-5 w-5" />
                        </button>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isAssigned && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-extrabold">
                              <UserCheck className="h-2.5 w-2.5" />
                              Asignado
                            </span>
                          )}
                          {isOverdue && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 px-2 py-0.5 text-[10px] font-extrabold">
                              <AlertTriangle className="h-2.5 w-2.5" />
                              Vencido
                            </span>
                          )}
                          {t.dueDate && (
                            <span className="text-[11px] font-bold text-slate-500">
                              {t.dueDate}
                            </span>
                          )}
                          <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            {t.priority || 'Media'}
                          </span>
                        </div>
                        <div className="text-xs sm:text-sm font-extrabold text-slate-900 leading-snug">
                          {t.title}
                        </div>
                        {t.notes && (
                          <div className="text-[11px] text-slate-500 line-clamp-1">{t.notes}</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 2. Mis Cartas Descriptivas en Planeación */}
        <section className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="h-9 w-9 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-black text-slate-900">
                      {isFullAdmin && showAllPlanningCartas
                        ? 'Cartas en Planeación (Equipo)'
                        : 'Mis Cartas en Planeación'}
                    </h2>
                    <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-xs font-extrabold">
                      {displayedPlanningCartas.length}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Cartas Descriptivas asignadas a tu seguimiento pendientes de aprobar
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isFullAdmin && allPlanningCartas.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAllPlanningCartas((prev) => !prev)}
                    className="rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 px-2.5 py-1 text-[10px] font-extrabold"
                  >
                    {showAllPlanningCartas
                      ? `Solo mías (${myPlanningCartas.length})`
                      : `Ver todas (${allPlanningCartas.length})`}
                  </button>
                )}
                {onGoToCartas && (
                  <button
                    type="button"
                    onClick={onGoToCartas}
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-pastoral hover:text-pastoral-deep shrink-0"
                  >
                    <span>Ver todas</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {displayedPlanningCartas.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-6 text-center text-xs text-slate-500">
                No tienes Cartas Descriptivas en planeación asignadas por el momento.
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {displayedPlanningCartas.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl border border-amber-200/80 border-l-4 border-l-amber-400 bg-amber-50/30 hover:bg-white p-3 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            PLANTEL_BADGE_STYLES[c.plantel] || PLANTEL_BADGE_STYLES.General
                          }`}
                        >
                          {c.plantel === 'Otro' && c.customPlantel ? c.customPlantel : c.plantel}
                        </span>
                        <span className="text-[11px] font-extrabold text-pastoral">{c.date}</span>
                      </div>
                      <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                        {c.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        Responsable:{' '}
                        <strong className="text-slate-700">
                          {c.responsibleName || c.designer || 'Sin asignar'}
                        </strong>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditCarta(c)}
                        className="inline-flex items-center gap-1 rounded-xl bg-white border border-slate-200 hover:border-pastoral/40 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:text-pastoral"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onPrintCarta(c)}
                        className="p-1.5 rounded-xl bg-pastoral/10 hover:bg-pastoral text-pastoral hover:text-white transition-colors"
                        title="Imprimir Carta"
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Lista de eventos próximos filtrable por plantel */}
      <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold text-slate-900 capitalize">
                {onlyCurrentMonth
                  ? `Agenda de ${currentMonthLabel}`
                  : 'Agenda y Cartas Descriptivas (Todo el ciclo)'}
              </h2>
              <span className="rounded-full bg-pastoral/10 text-pastoral px-2.5 py-0.5 text-xs font-extrabold">
                {filteredEvents.length}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {onlyCurrentMonth
                ? showPastEvents
                  ? 'Mostrando todo el mes en curso (eventos pasados en gris).'
                  : 'Mostrando los eventos del mes en curso a partir de hoy.'
                : showPastEvents
                ? 'Mostrando todo el ciclo (eventos pasados en gris).'
                : 'Mostrando los eventos próximos de todo el ciclo a partir de hoy.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {pastEventsCount > 0 && (
              <button
                type="button"
                onClick={() => setShowPastEvents((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                  showPastEvents
                    ? 'bg-slate-600 text-white border-slate-600'
                    : 'bg-slate-100 text-slate-600 border-slate-200 hover:border-slate-400'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>
                  {showPastEvents
                    ? `Ocultar pasados (${pastEventsCount})`
                    : `Ver pasados en gris (${pastEventsCount})`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setOnlyCurrentMonth((prev) => !prev)}
              className={`px-3 py-1.5 rounded-full text-xs font-extrabold border transition-all ${
                onlyCurrentMonth
                  ? 'bg-pastoral-gold/20 text-amber-950 border-pastoral-gold/60'
                  : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
              }`}
            >
              {onlyCurrentMonth ? 'Ver todo el ciclo' : 'Solo mes actual'}
            </button>
            {['Todos', ...PLANTELES].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPlantelFilter(p)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                  plantelFilter === p
                    ? 'bg-pastoral text-white border-pastoral'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-pastoral/30'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {filteredEvents.map((ev) => {
            const linkedCarta =
              ev.source === 'carta' ? cartas.find((c) => c.id === ev.cartaId) : null;
            const past = isPastEvent(ev, todayIso);
            return (
              <div
                key={`${ev.source}-${ev.id}`}
                className={`rounded-2xl border p-4 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  past
                    ? 'border-slate-200/70 bg-slate-100/70 opacity-60 saturate-50'
                    : 'border-slate-200/80 bg-slate-50/60 hover:bg-white'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {past && (
                      <span className="inline-flex items-center rounded-full bg-slate-200 text-slate-600 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                        Pasado
                      </span>
                    )}
                    {ev.date === todayIso && (
                      <span className="inline-flex items-center rounded-full bg-pastoral-gold text-pastoral-deep px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                        HOY
                      </span>
                    )}
                    <span className={`text-xs font-extrabold ${past ? 'text-slate-500' : 'text-pastoral'}`}>
                      {ev.date}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        PLANTEL_BADGE_STYLES[ev.plantel] || PLANTEL_BADGE_STYLES.General
                      }`}
                    >
                      {ev.plantel}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        STATUS_STYLES[ev.status] || STATUS_STYLES.Aprobado
                      }`}
                    >
                      {ev.status}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        ev.visibility === 'publico'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-200/70 text-slate-600'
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
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900">{ev.title}</h3>
                  <p className="text-xs text-slate-500">
                    {ev.location || 'Lugar por confirmar'} ·{' '}
                    {ev.source === 'carta' ? 'Con Carta Descriptiva' : 'Evento rápido'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {linkedCarta && (
                    <>
                      <button
                        type="button"
                        onClick={() => onEditCarta(linkedCarta)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 hover:border-pastoral/40 px-3 py-1.5 text-xs font-bold text-slate-700 hover:text-pastoral transition-colors"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Editar Carta
                      </button>
                      <button
                        type="button"
                        onClick={() => onPrintCarta(linkedCarta)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral/10 hover:bg-pastoral text-pastoral hover:text-white px-3 py-1.5 text-xs font-bold transition-colors"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Imprimir
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {filteredEvents.length === 0 && (
            <div className="text-center py-8 text-sm text-slate-500">
              No hay eventos registrados para este plantel.
            </div>
          )}
        </div>
      </section>

      {/* Modal Claves del Aguinaldo 2027 */}
      <Modal
        open={aguinaldoOpen}
        onClose={() => setAguinaldoOpen(false)}
        title={`Aguinaldo ${AGUINALDO_ACTUAL.year} · ${AGUINALDO_ACTUAL.title}`}
        subtitle={`${AGUINALDO_ACTUAL.motto} — ${AGUINALDO_ACTUAL.subtitle}`}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-5">
          <div className="rounded-2xl bg-pastoral/5 border border-pastoral/15 p-4 text-sm text-slate-700 italic leading-relaxed">
            “{AGUINALDO_ACTUAL.quote}”
            <div className="not-italic text-xs font-bold text-pastoral mt-1.5">
              — {AGUINALDO_ACTUAL.reference}
            </div>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-pastoral">
              {AGUINALDO_ACTUAL.part1.title}
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              {AGUINALDO_ACTUAL.part1.summary}
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Parte II · El Sistema Preventivo y sus tres pilares
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {AGUINALDO_ACTUAL.pillars.map((pillar) => (
                <div
                  key={pillar.name}
                  className="rounded-2xl bg-white border border-slate-200 p-4 shadow-card space-y-1.5"
                >
                  <div className="text-sm font-black text-pastoral-deep">{pillar.name}</div>
                  <div className="text-xs font-bold text-pastoral-cyan">{pillar.subtitle}</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{pillar.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs sm:text-sm text-amber-950 leading-relaxed">
            <strong>Conclusión:</strong> {AGUINALDO_ACTUAL.conclusion}
          </div>
        </div>
      </Modal>
    </div>
  );
}
