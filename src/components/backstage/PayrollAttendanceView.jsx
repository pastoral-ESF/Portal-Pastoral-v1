import React, { useState, useEffect, useMemo } from 'react';
import {
  Clock,
  Plus,
  Printer,
  Send,
  Download,
  Settings2,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Save,
  Users,
  BookOpen,
  FileWarning,
  X,
  History,
  Eye,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import {
  payrollAttendanceService,
  DEFAULT_PAYROLL_CONFIG,
  INCIDENT_TYPES,
  evaluateStaffQuincena,
  evaluateInterventionsForStaff,
  getSuggestedQuincenaDates,
} from '../../services/payrollAttendanceService';
import { automationService } from '../../services/automationService';
import {
  buildPayrollRowsForExport,
  openPayrollReportPrintWindow,
} from './PrintablePayrollReport';

function buildEntriesFromStaff(staff = [], existingEntries = []) {
  const byId = new Map((existingEntries || []).map((e) => [e.staffId, e]));
  return (staff || [])
    .filter((s) => s.active !== false)
    .map((s) => {
      const prev = byId.get(s.id);
      return {
        staffId: s.id,
        name: s.name,
        plantel: s.plantel || '',
        incidents: Array.isArray(prev?.incidents) ? prev.incidents : [],
        bonoOverride: prev?.bonoOverride || '',
        customComment: prev?.customComment || '',
        commitmentLetterSigned: Boolean(prev?.commitmentLetterSigned),
      };
    });
}

export function PayrollAttendanceView({
  portalSettings = null,
  currentUser = null,
  onToast,
}) {
  const [config, setConfig] = useState(DEFAULT_PAYROLL_CONFIG);
  const [reports, setReports] = useState([]);
  const [activeReport, setActiveReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState('current'); // 'current' | 'history'
  const [historyMonthFilter, setHistoryMonthFilter] = useState('Todos');

  // Modales
  const [incidentModalTarget, setIncidentModalTarget] = useState(null); // staff entry
  const [incidentDraft, setIncidentDraft] = useState({
    type: 'retardo',
    date: new Date().toISOString().slice(0, 10),
    minutes: '10',
    note: '',
  });
  const [configOpen, setConfigOpen] = useState(false);
  const [configDraft, setConfigDraft] = useState(DEFAULT_PAYROLL_CONFIG);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffPlantel, setNewStaffPlantel] = useState('Cordilleras');
  const [rulesOpen, setRulesOpen] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cfg, reps] = await Promise.all([
        payrollAttendanceService.getConfig(),
        payrollAttendanceService.listReports(),
      ]);
      setConfig(cfg);
      setReports(reps || []);
      if (reps && reps.length > 0) {
        setActiveReport({
          ...reps[0],
          entries: buildEntriesFromStaff(cfg.staff, reps[0].entries),
        });
      } else {
        const sug = getSuggestedQuincenaDates();
        setActiveReport({
          id: '',
          startDate: sug.startDate,
          endDate: sug.endDate,
          entries: buildEntriesFromStaff(cfg.staff, []),
          sentAt: '',
        });
      }
    } catch (err) {
      console.error('Error cargando módulo de puntualidad:', err);
      onToast?.('No se pudo cargar el módulo de Puntualidad y Nómina', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allReportsWithActive = useMemo(() => {
    if (!activeReport) return reports;
    const withoutActive = reports.filter((r) => r.id !== activeReport.id);
    return [activeReport, ...withoutActive];
  }, [reports, activeReport]);

  const availableHistoryMonths = useMemo(() => {
    const set = new Set();
    (reports || []).forEach((r) => {
      const m = String(r.startDate || '').slice(0, 7);
      if (m && m.length === 7) set.add(m);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [reports]);

  const filteredHistoryReports = useMemo(() => {
    if (historyMonthFilter === 'Todos') return reports || [];
    return (reports || []).filter((r) =>
      String(r.startDate || '').startsWith(historyMonthFilter)
    );
  }, [reports, historyMonthFilter]);

  const staffAccumulatedSummary = useMemo(() => {
    const map = new Map();
    (config.staff || []).forEach((s) => {
      map.set(s.id, {
        staffId: s.id,
        name: s.name,
        plantel: s.plantel || '',
        quincenas: 0,
        retardos: 0,
        retardoMinutes: 0,
        faltas: 0,
        justificadas: 0,
        conBono: 0,
        sinBono: 0,
      });
    });

    filteredHistoryReports.forEach((rep) => {
      (rep.entries || []).forEach((entry) => {
        if (!map.has(entry.staffId)) {
          map.set(entry.staffId, {
            staffId: entry.staffId,
            name: entry.name || 'Personal',
            plantel: entry.plantel || '',
            quincenas: 0,
            retardos: 0,
            retardoMinutes: 0,
            faltas: 0,
            justificadas: 0,
            conBono: 0,
            sinBono: 0,
          });
        }
        const row = map.get(entry.staffId);
        const ev = evaluateStaffQuincena(entry.incidents || [], entry.bonoOverride || null);
        row.quincenas += 1;
        row.retardos += ev.retardoCount;
        row.retardoMinutes += (entry.incidents || [])
          .filter((i) => i.type === 'retardo')
          .reduce((acc, i) => acc + Number(i.minutes || 0), 0);
        row.faltas += ev.faltaCount;
        row.justificadas += ev.justifiedCount || 0;
        if (ev.finalBono) row.conBono += 1;
        else row.sinBono += 1;
      });
    });

    return Array.from(map.values());
  }, [config.staff, filteredHistoryReports]);

  const kpis = useMemo(() => {
    const entries = activeReport?.entries || [];
    let withBono = 0;
    let withoutBono = 0;
    let withIncidents = 0;
    let alerts = 0;
    entries.forEach((e) => {
      const ev = evaluateStaffQuincena(e.incidents || [], e.bonoOverride || null);
      if (ev.finalBono) withBono += 1;
      else withoutBono += 1;
      if ((e.incidents || []).length > 0) withIncidents += 1;
      const inter = evaluateInterventionsForStaff(e.staffId, allReportsWithActive, activeReport?.id);
      if (inter.level === 'carta' || inter.level === 'rrhh') alerts += 1;
    });
    return { total: entries.length, withBono, withoutBono, withIncidents, alerts };
  }, [activeReport, allReportsWithActive]);

  const updateEntry = (staffId, updater) => {
    setActiveReport((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        entries: (prev.entries || []).map((e) =>
          e.staffId === staffId ? (typeof updater === 'function' ? updater(e) : { ...e, ...updater }) : e
        ),
      };
    });
  };

  const handleAddIncident = (e) => {
    e.preventDefault();
    if (!incidentModalTarget) return;
    const meta = INCIDENT_TYPES.find((t) => t.id === incidentDraft.type);
    const newItem = {
      id: `inc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      type: incidentDraft.type,
      date: incidentDraft.date || new Date().toISOString().slice(0, 10),
      minutes: meta?.needsMinutes ? Number(incidentDraft.minutes || 0) : 0,
      note: incidentDraft.note.trim(),
    };
    updateEntry(incidentModalTarget.staffId, (entry) => ({
      ...entry,
      incidents: [...(entry.incidents || []), newItem].sort((a, b) =>
        String(a.date || '').localeCompare(String(b.date || ''))
      ),
    }));
    setIncidentModalTarget(null);
    setIncidentDraft({
      type: 'retardo',
      date: new Date().toISOString().slice(0, 10),
      minutes: '10',
      note: '',
    });
  };

  const handleRemoveIncident = (staffId, incId) => {
    updateEntry(staffId, (entry) => ({
      ...entry,
      incidents: (entry.incidents || []).filter((i) => i.id !== incId),
    }));
  };

  const handleSaveReport = async () => {
    if (!activeReport) return null;
    if (!activeReport.startDate || !activeReport.endDate) {
      onToast?.('Indica las fechas Del y Al de la quincena', 'error');
      return null;
    }
    setSaving(true);
    try {
      const saved = await payrollAttendanceService.saveReport(activeReport);
      setActiveReport(saved);
      setReports((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
      onToast?.('Reporte de quincena guardado correctamente');
      return saved;
    } catch (err) {
      console.error(err);
      onToast?.('No se pudo guardar el reporte en Firestore', 'error');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleNewQuincena = () => {
    const sug = getSuggestedQuincenaDates();
    setActiveReport({
      id: '',
      startDate: sug.startDate,
      endDate: sug.endDate,
      entries: buildEntriesFromStaff(config.staff, []),
      generalNotes: '',
      sentAt: '',
    });
    setActiveSubTab('current');
    onToast?.('Nueva quincena lista para capturar', 'info');
  };

  const handleDeleteReport = async (rep) => {
    if (!rep?.id) return;
    if (
      !window.confirm(
        `¿Eliminar el reporte guardado del ${rep.startDate} al ${rep.endDate}? Esta acción no se puede deshacer.`
      )
    ) {
      return;
    }
    try {
      await payrollAttendanceService.deleteReport(rep.id);
      const next = reports.filter((r) => r.id !== rep.id);
      setReports(next);
      if (activeReport?.id === rep.id) {
        if (next.length > 0) {
          setActiveReport({
            ...next[0],
            entries: buildEntriesFromStaff(config.staff, next[0].entries),
          });
        } else {
          handleNewQuincena();
        }
      }
      onToast?.('Reporte eliminado del histórico', 'info');
    } catch (err) {
      console.error(err);
      onToast?.('No se pudo eliminar el reporte', 'error');
    }
  };

  const handleSendPdfEmail = async () => {
    if (!activeReport) return;
    const recipients = [config.accountingEmails, config.disciplineEmails]
      .map((s) => String(s || '').trim())
      .filter(Boolean)
      .join(', ');
    if (!recipients) {
      onToast?.(
        'Primero configura los correos de Contabilidad y Estudios/Disciplina en "Personal y Correos".',
        'error'
      );
      setConfigDraft(config);
      setConfigOpen(true);
      return;
    }
    if (!automationService.isStaffConfigured(portalSettings)) {
      onToast?.('Configura primero Google Apps Script en Administración → Automatización.', 'error');
      return;
    }
    if (
      !window.confirm(
        `¿Enviar el Reporte de Puntualidad y Asistencia (${activeReport.startDate} al ${activeReport.endDate}) en PDF por correo a:\n${recipients}?`
      )
    ) {
      return;
    }

    setSendingEmail(true);
    try {
      const saved = (await handleSaveReport()) || activeReport;
      const rows = buildPayrollRowsForExport(saved);
      await automationService.sendPayrollReportPdf(portalSettings, {
        report: {
          id: saved.id,
          startDate: saved.startDate,
          endDate: saved.endDate,
          coordinatorName: currentUser?.name || 'Coordinación de Pastoral',
          rows,
        },
        recipients,
      });
      const updated = await payrollAttendanceService.saveReport({
        ...saved,
        sentAt: new Date().toISOString(),
        sentTo: recipients,
      });
      setActiveReport(updated);
      setReports((prev) => [updated, ...prev.filter((r) => r.id !== updated.id)]);
      onToast?.(`Reporte PDF enviado por correo a ${recipients}`, 'success');
    } catch (err) {
      console.error(err);
      onToast?.(
        err?.message ||
          'No se pudo enviar el PDF. Verifica que actualizaste tu Google Apps Script con la acción sendPayrollReportPdf.',
        'error'
      );
    } finally {
      setSendingEmail(false);
    }
  };

  const handleExportCsv = (maybeReport) => {
    const targetReport = maybeReport && Array.isArray(maybeReport.entries) ? maybeReport : activeReport;
    if (!targetReport) return;
    const rows = buildPayrollRowsForExport(targetReport);
    const csvLines = [
      'Reporte de puntualidad y asistencia,,,,,,,,,',
      'Departamento de Pastoral,,,,,,,,,',
      ',,,,,,,,,',
      `,Fecha,Del,${targetReport.startDate},,Al,${targetReport.endDate},,,`,
      ',,,,,,,,,',
      'No.,Nombre,Plantel,Retardos,¿Cuándo?,Tiempo,Faltas,¿Cuándo?,Bono,Comentarios',
      ...rows.map((r) =>
        [
          r.no,
          r.name,
          r.plantel,
          r.retardos,
          r.cuandoRetardos,
          r.tiempo,
          r.faltas,
          r.cuandoFaltas,
          r.bono + (r.bonoNote ? ` ${r.bonoNote}` : ''),
          r.comentarios,
        ]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `puntualidad-pastoral-${targetReport.startDate}-a-${targetReport.endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast?.('Reporte exportado a CSV');
  };

  const handleSaveConfig = async () => {
    try {
      const saved = await payrollAttendanceService.saveConfig(configDraft);
      setConfig(saved);
      if (activeReport) {
        setActiveReport((prev) => ({
          ...prev,
          entries: buildEntriesFromStaff(saved.staff, prev.entries),
        }));
      }
      setConfigOpen(false);
      onToast?.('Personal y correos guardados');
    } catch {
      onToast?.('No se pudo guardar la configuración', 'error');
    }
  };

  if (loading) {
    return (
      <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
        Cargando módulo de Puntualidad y Nómina...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-pastoral">
            Solo Coordinación · Tiempo Completo
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
            Puntualidad y Asistencia (Nómina)
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Registra incidencias día a día o al cierre de quincena, calcula bonos automáticamente
            según los lineamientos oficiales y envía el PDF a Contabilidad y Estudios/Disciplina.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 px-3 py-2 text-xs font-extrabold"
          >
            <BookOpen className="h-3.5 w-3.5 text-pastoral" />
            <span>Lineamientos</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setConfigDraft(config);
              setConfigOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 px-3 py-2 text-xs font-extrabold"
          >
            <Settings2 className="h-3.5 w-3.5 text-pastoral" />
            <span>Personal y Correos</span>
          </button>
          <button
            type="button"
            onClick={handleNewQuincena}
            className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-3.5 py-2 text-xs font-extrabold shadow-sm"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nueva Quincena</span>
          </button>
        </div>
      </div>

      {/* Sub-pestañas: Quincena actual vs Histórico y Acumulado */}
      <div className="inline-flex rounded-2xl bg-white border border-slate-200 p-1 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveSubTab('current')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-all cursor-pointer ${
            activeSubTab === 'current'
              ? 'bg-[#1A235A] text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          <span>Quincena actual</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('history')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-all cursor-pointer ${
            activeSubTab === 'history'
              ? 'bg-[#1A235A] text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <History className="h-3.5 w-3.5" />
          <span>Histórico y Acumulado</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
              activeSubTab === 'history'
                ? 'bg-white/20 text-white'
                : 'bg-indigo-100 text-indigo-800'
            }`}
          >
            {reports.length}
          </span>
        </button>
      </div>

      {activeSubTab === 'history' ? (
        <div className="space-y-5">
          {/* Filtro por mes + Resumen acumulado por persona */}
          <section className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 shadow-card space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900">
                  Resumen Acumulado por Persona
                </h2>
                <p className="text-xs text-slate-500">
                  Totales de retardos, faltas, permisos justificados y bonos en las quincenas guardadas.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-extrabold text-slate-500 uppercase">
                  Periodo:
                </label>
                <select
                  value={historyMonthFilter}
                  onChange={(e) => setHistoryMonthFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
                >
                  <option value="Todos">Todo el historial ({reports.length} quincenas)</option>
                  {availableHistoryMonths.map((m) => (
                    <option key={m} value={m}>
                      Mes {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredHistoryReports.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
                Aún no hay quincenas guardadas en este periodo. Cuando guardes una quincena aparecerá aquí su acumulado.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] uppercase text-slate-500">
                      <th className="py-2.5 px-3 font-extrabold">Integrante</th>
                      <th className="py-2.5 px-3 font-extrabold text-center">Quincenas</th>
                      <th className="py-2.5 px-3 font-extrabold text-center">Retardos</th>
                      <th className="py-2.5 px-3 font-extrabold text-center">Faltas</th>
                      <th className="py-2.5 px-3 font-extrabold text-center">Justificadas</th>
                      <th className="py-2.5 px-3 font-extrabold text-center">Con Bono</th>
                      <th className="py-2.5 px-3 font-extrabold text-center">Sin Bono</th>
                      <th className="py-2.5 px-3 font-extrabold">Seguimiento</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {staffAccumulatedSummary.map((row) => {
                      const inter = evaluateInterventionsForStaff(row.staffId, reports);
                      return (
                        <tr key={row.staffId} className="hover:bg-slate-50/80">
                          <td className="py-2.5 px-3">
                            <div className="font-extrabold text-slate-900">{row.name}</div>
                            <div className="text-[11px] text-slate-500">{row.plantel}</div>
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold text-slate-700">
                            {row.quincenas}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className="font-bold text-amber-800">{row.retardos}</span>
                            {row.retardoMinutes > 0 && (
                              <span className="text-[10px] text-slate-500 block">
                                ({row.retardoMinutes} min)
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold text-rose-700">
                            {row.faltas}
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold text-emerald-700">
                            {row.justificadas}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className="inline-flex rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 font-extrabold">
                              {row.conBono}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 font-extrabold ${
                                row.sinBono > 0
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {row.sinBono}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            {inter.level === 'rrhh' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-900 px-2.5 py-0.5 text-[10px] font-extrabold">
                                <AlertTriangle className="h-3 w-3" />
                                {inter.label}
                              </span>
                            ) : inter.level === 'carta' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5 text-[10px] font-extrabold">
                                <FileWarning className="h-3 w-3" />
                                {inter.label}
                              </span>
                            ) : inter.level === 'watch' ? (
                              <span className="inline-flex rounded-full bg-sky-100 text-sky-900 px-2.5 py-0.5 text-[10px] font-bold">
                                1 quincena sin bono
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-0.5 text-[10px] font-bold">
                                <CheckCircle2 className="h-3 w-3" />
                                Al corriente
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Tabla de quincenas guardadas */}
          <section className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
            <div>
              <h2 className="text-base font-black text-slate-900">
                Quincenas Guardadas ({filteredHistoryReports.length})
              </h2>
              <p className="text-xs text-slate-500">
                Abre cualquier periodo para consultarlo, editarlo o volver a imprimir su PDF.
              </p>
            </div>

            {filteredHistoryReports.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
                No hay quincenas registradas todavía.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl overflow-hidden">
                {filteredHistoryReports.map((rep) => {
                  const entries = rep.entries || [];
                  let withB = 0;
                  let withoutB = 0;
                  let totalInc = 0;
                  entries.forEach((e) => {
                    const ev = evaluateStaffQuincena(e.incidents || [], e.bonoOverride || null);
                    if (ev.finalBono) withB += 1;
                    else withoutB += 1;
                    totalInc += (e.incidents || []).length;
                  });

                  return (
                    <div
                      key={rep.id}
                      className="p-3.5 sm:p-4 hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-black text-slate-900">
                            Del {rep.startDate} al {rep.endDate}
                          </span>
                          {rep.sentAt ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[10px] font-extrabold">
                              <CheckCircle2 className="h-3 w-3" />
                              Enviado ({new Date(rep.sentAt).toLocaleDateString('es-MX')})
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-slate-100 text-slate-600 px-2.5 py-0.5 text-[10px] font-bold">
                              Guardado (sin enviar)
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          <span className="font-bold text-emerald-700">{withB} con bono</span> ·{' '}
                          <span className="font-bold text-rose-700">{withoutB} sin bono</span> ·{' '}
                          <span>{totalInc} incidencia{totalInc === 1 ? '' : 's'}</span>
                          {rep.generalNotes ? ` · "${rep.generalNotes}"` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveReport({
                              ...rep,
                              entries: buildEntriesFromStaff(config.staff, rep.entries),
                            });
                            setActiveSubTab('current');
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-3 py-1.5 text-xs font-extrabold text-indigo-900 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Abrir / Editar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openPayrollReportPrintWindow(
                              rep,
                              currentUser?.name || 'Responsable de Pastoral'
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportCsv(rep)}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-800 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          CSV
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteReport(rep)}
                          className="inline-flex items-center rounded-xl border border-slate-200 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 p-1.5 text-slate-400 cursor-pointer"
                          title="Eliminar quincena"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        <>
      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="text-[10px] font-extrabold uppercase text-slate-400">Personal</div>
          <div className="text-2xl font-black text-slate-900 mt-0.5">{kpis.total}</div>
        </div>
        <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 shadow-xs">
          <div className="text-[10px] font-extrabold uppercase text-emerald-700">Con Bono (SÍ)</div>
          <div className="text-2xl font-black text-emerald-950 mt-0.5">{kpis.withBono}</div>
        </div>
        <div className="rounded-2xl bg-rose-50/70 border border-rose-200 p-4 shadow-xs">
          <div className="text-[10px] font-extrabold uppercase text-rose-700">Sin Bono (NO)</div>
          <div className="text-2xl font-black text-rose-950 mt-0.5">{kpis.withoutBono}</div>
        </div>
        <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 shadow-xs">
          <div className="text-[10px] font-extrabold uppercase text-amber-700">Con Incidencias</div>
          <div className="text-2xl font-black text-amber-950 mt-0.5">{kpis.withIncidents}</div>
        </div>
        <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-4 shadow-xs">
          <div className="text-[10px] font-extrabold uppercase text-indigo-700">Intervenciones</div>
          <div className="text-2xl font-black text-indigo-950 mt-0.5">{kpis.alerts}</div>
        </div>
      </div>

      {/* Selector de periodo y acciones principales */}
      {activeReport && (
        <section className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 shadow-card space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">
                  Quincena · Del
                </label>
                <input
                  type="date"
                  value={activeReport.startDate || ''}
                  onChange={(e) =>
                    setActiveReport((prev) => ({ ...prev, startDate: e.target.value }))
                  }
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">
                  Al
                </label>
                <input
                  type="date"
                  value={activeReport.endDate || ''}
                  onChange={(e) =>
                    setActiveReport((prev) => ({ ...prev, endDate: e.target.value }))
                  }
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold"
                />
              </div>
              {reports.length > 0 && (
                <div>
                  <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">
                    Historial ({reports.length})
                  </label>
                  <select
                    value={activeReport.id || ''}
                    onChange={(e) => {
                      const found = reports.find((r) => r.id === e.target.value);
                      if (found) {
                        setActiveReport({
                          ...found,
                          entries: buildEntriesFromStaff(config.staff, found.entries),
                        });
                      }
                    }}
                    className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold"
                  >
                    <option value="">Nueva / Sin guardar</option>
                    {reports.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.startDate} al {r.endDate} {r.sentAt ? '✓ Enviado' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveReport}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-3.5 py-2 text-xs font-extrabold"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Guardando...' : 'Guardar'}</span>
              </button>
              <button
                type="button"
                onClick={() => openPayrollReportPrintWindow(activeReport, currentUser?.name || '')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral/10 hover:bg-pastoral text-pastoral hover:text-white px-3.5 py-2 text-xs font-extrabold transition-colors"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Ver / Imprimir PDF</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 text-xs font-bold"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                disabled={sendingEmail}
                onClick={handleSendPdfEmail}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 text-xs font-extrabold shadow-sm"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{sendingEmail ? 'Enviando PDF...' : 'Enviar PDF por correo'}</span>
              </button>
            </div>
          </div>

          {activeReport.sentAt && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-bold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                Enviado el{' '}
                {new Date(activeReport.sentAt).toLocaleString('es-MX', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                {activeReport.sentTo ? ` a: ${activeReport.sentTo}` : ''}
              </span>
            </div>
          )}

          {/* Lista por integrante */}
          <div className="space-y-3">
            {(activeReport.entries || []).map((entry, idx) => {
              const ev = evaluateStaffQuincena(entry.incidents || [], entry.bonoOverride || null);
              const inter = evaluateInterventionsForStaff(
                entry.staffId,
                allReportsWithActive,
                activeReport.id
              );
              return (
                <div
                  key={entry.staffId}
                  className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-black text-slate-400">#{idx + 1}</span>
                        <span className="text-sm font-black text-slate-900">{entry.name}</span>
                        <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                          {entry.plantel}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                            ev.finalBono
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : 'bg-rose-100 text-rose-800 border border-rose-200'
                          }`}
                        >
                          Bono: {ev.finalBono ? 'SÍ' : 'NO'}
                          {ev.finalBono && ev.descuentoPesos > 0 ? ` (-$${ev.descuentoPesos})` : ''}
                        </span>
                        {ev.descuentoDias > 0 && (
                          <span className="rounded-full bg-rose-50 border border-rose-200 text-rose-700 px-2 py-0.5 text-[10px] font-extrabold">
                            Desc. {ev.descuentoDias} día(s)
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span>
                          <strong>Retardos:</strong> {ev.hasRetardos ? `SÍ (${ev.retardoDays})` : 'NO'}
                          {ev.tiempoText ? ` · ${ev.tiempoText}` : ''}
                        </span>
                        <span>
                          <strong>Faltas:</strong> {ev.hasFaltas ? `SÍ (${ev.faltaDays})` : 'NO'}
                        </span>
                      </div>

                      {/* Alerta de intervención */}
                      {inter.level !== 'ok' && (
                        <div
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                            inter.level === 'rrhh'
                              ? 'bg-rose-100 text-rose-900 border border-rose-300'
                              : inter.level === 'carta'
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                          }`}
                        >
                          <FileWarning className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {inter.label} ({inter.detail})
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setIncidentModalTarget(entry);
                          setIncidentDraft({
                            type: 'retardo',
                            date: new Date().toISOString().slice(0, 10),
                            minutes: '10',
                            note: '',
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-3 py-1.5 text-xs font-extrabold"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Incidencia</span>
                      </button>
                      <select
                        value={entry.bonoOverride || ''}
                        onChange={(e) =>
                          updateEntry(entry.staffId, { bonoOverride: e.target.value })
                        }
                        className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700"
                        title="Cálculo automático del bono o ajuste manual"
                      >
                        <option value="">Bono: Auto ({ev.autoBono ? 'SÍ' : 'NO'})</option>
                        <option value="SI">Forzar Bono: SÍ</option>
                        <option value="NO">Forzar Bono: NO</option>
                      </select>
                      {(inter.level === 'carta' || inter.level === 'rrhh' || entry.commitmentLetterSigned) && (
                        <label className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-amber-200 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(entry.commitmentLetterSigned)}
                            onChange={(e) =>
                              updateEntry(entry.staffId, {
                                commitmentLetterSigned: e.target.checked,
                              })
                            }
                            className="h-3.5 w-3.5 rounded text-amber-600"
                          />
                          <span>Carta compromiso</span>
                        </label>
                      )}
                    </div>
                  </div>

                  {/* Chips de incidencias registradas */}
                  {(entry.incidents || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {entry.incidents.map((inc) => {
                        const meta = INCIDENT_TYPES.find((t) => t.id === inc.type);
                        return (
                          <span
                            key={inc.id}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold ${
                              meta?.badgeCls || 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            <span>
                              {meta?.shortLabel || inc.type} · {inc.date}
                              {inc.minutes ? ` (${inc.minutes} min)` : ''}
                              {inc.note ? ` · ${inc.note}` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveIncident(entry.staffId, inc.id)}
                              className="hover:text-rose-700"
                              title="Quitar incidencia"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Comentario editable */}
                  <div>
                    <input
                      type="text"
                      value={entry.customComment || ''}
                      onChange={(e) =>
                        updateEntry(entry.staffId, { customComment: e.target.value })
                      }
                      placeholder={
                        ev.autoComment
                          ? `Se imprimirá en PDF: ${ev.autoComment} (agrega comentario adicional aquí si deseas)`
                          : 'Comentarios para el reporte impreso (ej. Permiso autorizado por P. Director, accidente fuera del trabajo...)'
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-pastoral"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Observaciones generales del periodo (aparecen al pie de la tabla en el PDF) */}
          <div className="pt-3 border-t border-slate-100">
            <label className="block text-[11px] font-extrabold uppercase text-slate-500 mb-1">
              Observaciones generales de la quincena (opcional · aparece en el reporte impreso)
            </label>
            <textarea
              rows={2}
              value={activeReport.generalNotes || ''}
              onChange={(e) =>
                setActiveReport((prev) => ({ ...prev, generalNotes: e.target.value }))
              }
              placeholder="Ej. Aclaraciones generales para Contabilidad o Estudios y Disciplina..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-700 focus:bg-white focus:outline-none focus:border-pastoral"
            />
          </div>
        </section>
      )}
        </>
      )}

      {/* Modal Agregar Incidencia */}
      <Modal
        open={Boolean(incidentModalTarget)}
        onClose={() => setIncidentModalTarget(null)}
        title={`Registrar Incidencia · ${incidentModalTarget?.name || ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddIncident} className="space-y-3.5">
          <div>
            <label className="block text-xs font-extrabold uppercase text-slate-700 mb-1">
              Tipo de incidencia *
            </label>
            <select
              value={incidentDraft.type}
              onChange={(e) => setIncidentDraft((p) => ({ ...p, type: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
            >
              {INCIDENT_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-extrabold uppercase text-slate-700 mb-1">
                Fecha *
              </label>
              <input
                type="date"
                required
                value={incidentDraft.date}
                onChange={(e) => setIncidentDraft((p) => ({ ...p, date: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              />
            </div>
            {INCIDENT_TYPES.find((t) => t.id === incidentDraft.type)?.needsMinutes && (
              <div>
                <label className="block text-xs font-extrabold uppercase text-slate-700 mb-1">
                  Minutos *
                </label>
                <input
                  type="number"
                  min="1"
                  max="240"
                  required
                  value={incidentDraft.minutes}
                  onChange={(e) => setIncidentDraft((p) => ({ ...p, minutes: e.target.value }))}
                  placeholder="Ej. 15"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-extrabold uppercase text-slate-700 mb-1">
              Nota / Justificante (opc.)
            </label>
            <input
              type="text"
              value={incidentDraft.note}
              onChange={(e) => setIncidentDraft((p) => ({ ...p, note: e.target.value }))}
              placeholder="Ej. Tráfico, constancia IMSS..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIncidentModalTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-4 py-2 text-xs font-extrabold"
            >
              Agregar incidencia
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Configurar Personal y Correos */}
      <Modal
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        title="Personal de Pastoral y Correos de Nómina"
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] font-extrabold uppercase text-slate-700 mb-1">
                Correo(s) de Contabilidad (separados por coma)
              </label>
              <input
                type="text"
                value={configDraft.accountingEmails || ''}
                onChange={(e) =>
                  setConfigDraft((p) => ({ ...p, accountingEmails: e.target.value }))
                }
                placeholder="contabilidad@esfersalesianos.edu.mx"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-extrabold uppercase text-slate-700 mb-1">
                Correo(s) de Estudios y Disciplina (separados por coma)
              </label>
              <input
                type="text"
                value={configDraft.disciplineEmails || ''}
                onChange={(e) =>
                  setConfigDraft((p) => ({ ...p, disciplineEmails: e.target.value }))
                }
                placeholder="estudios@esfersalesianos.edu.mx"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-200">
            <div className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-pastoral" />
              <span>Personal en el Reporte ({(configDraft.staff || []).length})</span>
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {(configDraft.staff || []).map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-extrabold text-slate-900">{st.name}</span>
                    <span className="text-slate-500 ml-2">({st.plantel})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setConfigDraft((p) => ({
                        ...p,
                        staff: (p.staff || []).filter((x) => x.id !== st.id),
                      }))
                    }
                    className="text-slate-400 hover:text-rose-600 p-1"
                    title="Quitar del reporte"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                placeholder="Nombre completo..."
                className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={newStaffPlantel}
                onChange={(e) => setNewStaffPlantel(e.target.value)}
                placeholder="Plantel"
                className="w-32 rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newStaffName.trim()) return;
                  setConfigDraft((p) => ({
                    ...p,
                    staff: [
                      ...(p.staff || []),
                      {
                        id: `staff-${Date.now()}`,
                        name: newStaffName.trim(),
                        plantel: newStaffPlantel.trim() || 'General',
                        active: true,
                      },
                    ],
                  }));
                  setNewStaffName('');
                }}
                className="rounded-xl bg-pastoral text-white px-3 py-1.5 text-xs font-extrabold"
              >
                + Agregar
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConfigOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSaveConfig}
              className="rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-4 py-2 text-xs font-extrabold"
            >
              Guardar configuración
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal Lineamientos Oficiales de Referencia */}
      <Modal
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        title="Lineamientos Oficiales · Tiempo Completo / Coordinación"
        maxWidth="max-w-lg"
      >
        <div className="space-y-3 text-xs text-slate-700 leading-relaxed">
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 space-y-1">
            <div className="font-black text-amber-950 uppercase">Retardos (1 min después de entrada)</div>
            <ul className="list-disc list-inside space-y-0.5">
              <li><strong>1 retardo:</strong> Descuento de $10.00 (conserva bono)</li>
              <li><strong>2 retardos:</strong> Descuento de $20.00 (conserva bono)</li>
              <li><strong>3 o más retardos:</strong> No se otorga el bono</li>
              <li><strong>30 minutos o más (&gt;29 min):</strong> No se otorga el bono</li>
            </ul>
          </div>
          <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3 space-y-1">
            <div className="font-black text-indigo-950 uppercase">Permisos, Salidas e IMSS</div>
            <ul className="list-disc list-inside space-y-0.5">
              <li><strong>Permiso Salesiano / Accidente externo / Estudios o Guardería IMSS:</strong> No descuenta bono</li>
              <li><strong>Permiso sin goce / 1 salida ≥30 min / 2+ salidas:</strong> Pierde bono</li>
              <li><strong>Falta / Incapacidad IMSS:</strong> Se descuenta día + pierde bono</li>
              <li><strong>Menos de media jornada:</strong> Descuento de medio día + pierde bono</li>
            </ul>
          </div>
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 space-y-1">
            <div className="font-black text-rose-950 uppercase">Acciones de Intervención</div>
            <ul className="list-disc list-inside space-y-0.5">
              <li><strong>1.ª pérdida de bono:</strong> Diálogo abierto con Coordinación</li>
              <li><strong>2 quincenas sin bono</strong> o <strong>2+ retardos de 30 min o más</strong> en la misma quincena: Carta Compromiso</li>
              <li><strong>2 Cartas Compromiso acumuladas:</strong> Notificar a Recursos Humanos</li>
            </ul>
          </div>
        </div>
      </Modal>
    </div>
  );
}
