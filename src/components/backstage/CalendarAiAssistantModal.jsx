import React, { useState, useMemo } from 'react';
import {
  Sparkles,
  Search,
  Wand2,
  FileText,
  Copy,
  Check,
  CalendarPlus,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Loader2,
  ClipboardCheck,
  CheckSquare,
  Download,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { CARTA_PLANTEL_OPTIONS, EVENT_CATEGORIES } from '../../constants/config';
import { automationService } from '../../services/automationService';
import { downloadDocxFile } from '../../utils/wordDocxExporter';
import {
  buildCalendarAiQueryPrompt,
  normalizeCalendarAiQueryResult,
  buildCalendarAiPlanPrompt,
  normalizeCalendarAiPlanResult,
  buildCalendarAiExtractPrompt,
  normalizeCalendarAiExtractResult,
  isPastoralEventHeuristic,
} from '../../utils/calendarAiHelpers';

const QUICK_QUERIES = [
  'Sácame únicamente los eventos de Pastoral de este mes ordenados por fecha y plantel.',
  '¿Qué retiros, misas y eventos de sacramentos tenemos próximamente?',
  '¿Qué días libres hay este mes (sin eventos grandes ni empalmes) para agendar una actividad?',
  'Dame un resumen ejecutivo de este mes por plantel listo para junta del equipo.',
];

const MONTHS_ES = [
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

export function CalendarAiAssistantModal({
  open,
  onClose,
  unifiedEvents = [],
  monthCursor = { year: new Date().getFullYear(), month: new Date().getMonth() },
  restrictedPlantel = null,
  portalSettings = null,
  onSaveQuickEvent,
  onCreateCartaFromEvent,
  onSelectEventById,
  onToast,
}) {
  const [tab, setTab] = useState('consultar'); // 'consultar' | 'planear' | 'extraer'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showManualBox, setShowManualBox] = useState(false);
  const [manualJson, setManualJson] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedWhatsapp, setCopiedWhatsapp] = useState(false);

  // Tab 1: Consultar / Sacar Pastoral
  const [question, setQuestion] = useState(QUICK_QUERIES[0]);
  const [queryScope, setQueryScope] = useState('month'); // 'month' | 'upcoming' | 'all'
  const [onlyPastoralHint, setOnlyPastoralHint] = useState(true);
  const [queryResult, setQueryResult] = useState(null);

  // Tab 2: Planear evento
  const defaultMonthKey = `${monthCursor.year}-${String(monthCursor.month + 1).padStart(2, '0')}`;
  const [planIdea, setPlanIdea] = useState('');
  const [planMonth, setPlanMonth] = useState(defaultMonthKey);
  const [planPlantel, setPlanPlantel] = useState(restrictedPlantel || 'General');
  const [planCategory, setPlanCategory] = useState('Pastoral');
  const [planResult, setPlanResult] = useState(null);

  // Tab 3: Extraer fechas desde texto
  const [rawText, setRawText] = useState('');
  const [extractPlantel, setExtractPlantel] = useState(restrictedPlantel || 'General');
  const [extractedEvents, setExtractedEvents] = useState([]);
  const [selectedExtractIdx, setSelectedExtractIdx] = useState(new Set());
  const [importingExtracted, setImportingExtracted] = useState(false);

  const monthKey = `${monthCursor.year}-${String(monthCursor.month + 1).padStart(2, '0')}`;
  const monthLabel = `${MONTHS_ES[monthCursor.month] || ''} ${monthCursor.year}`;
  const todayIso = new Date().toISOString().slice(0, 10);
  const appsScriptReady = automationService.isStaffConfigured(portalSettings);

  const scopedEventsForQuery = useMemo(() => {
    let list = unifiedEvents;
    if (queryScope === 'month') {
      list = list.filter((e) => String(e.date || '').startsWith(monthKey));
    } else if (queryScope === 'upcoming') {
      list = list.filter((e) => (e.date || '') >= todayIso);
    }
    if (onlyPastoralHint) {
      const pastoralOnly = list.filter((e) => isPastoralEventHeuristic(e));
      if (pastoralOnly.length > 0) list = pastoralOnly;
    }
    return list;
  }, [unifiedEvents, queryScope, monthKey, todayIso, onlyPastoralHint]);

  const eventsInPlanMonth = useMemo(() => {
    const key = planMonth || monthKey;
    return unifiedEvents.filter((e) => String(e.date || '').startsWith(key));
  }, [unifiedEvents, planMonth, monthKey]);

  const currentPrompt = useMemo(() => {
    if (tab === 'consultar') {
      return buildCalendarAiQueryPrompt({
        question,
        events: scopedEventsForQuery,
        referenceMonthLabel:
          queryScope === 'month'
            ? monthLabel
            : queryScope === 'upcoming'
            ? 'Próximos eventos'
            : 'Todo el calendario',
        plantelFilter: restrictedPlantel || 'Todos',
      });
    }
    if (tab === 'planear') {
      return buildCalendarAiPlanPrompt({
        idea: planIdea,
        targetMonth: planMonth || monthKey,
        plantel: planPlantel,
        category: planCategory,
        eventsInMonth: eventsInPlanMonth,
      });
    }
    return buildCalendarAiExtractPrompt({
      rawText,
      defaultYear: String(monthCursor.year),
      defaultPlantel: extractPlantel,
    });
  }, [
    tab,
    question,
    scopedEventsForQuery,
    queryScope,
    monthLabel,
    restrictedPlantel,
    planIdea,
    planMonth,
    monthKey,
    planPlantel,
    planCategory,
    eventsInPlanMonth,
    rawText,
    monthCursor.year,
    extractPlantel,
  ]);

  const handleRunAi = async () => {
    setError('');
    if (tab === 'planear' && !planIdea.trim()) {
      setError('Describe brevemente el evento que deseas planear.');
      return;
    }
    if (tab === 'extraer' && !rawText.trim()) {
      setError('Pega el texto o circular de donde extraer las fechas.');
      return;
    }
    if (!appsScriptReady) {
      setShowManualBox(true);
      setError(
        'Apps Script no está conectado aún. Puedes copiar el prompt y pegar la respuesta JSON abajo.'
      );
      return;
    }

    setLoading(true);
    try {
      if (tab === 'consultar') {
        const res = await automationService.runCalendarAiQuery(portalSettings, {
          question,
          events: scopedEventsForQuery,
          referenceMonthLabel: monthLabel,
          plantelFilter: restrictedPlantel || 'Todos',
        });
        setQueryResult(res.data);
      } else if (tab === 'planear') {
        const res = await automationService.runCalendarAiPlan(portalSettings, {
          idea: planIdea,
          targetMonth: planMonth || monthKey,
          plantel: planPlantel,
          category: planCategory,
          eventsInMonth: eventsInPlanMonth,
        });
        setPlanResult(res.data);
      } else {
        const res = await automationService.runCalendarAiExtract(portalSettings, {
          rawText,
          defaultYear: String(monthCursor.year),
          defaultPlantel: extractPlantel,
        });
        const list = res.events || [];
        setExtractedEvents(list);
        setSelectedExtractIdx(new Set(list.map((_, i) => i)));
      }
      setShowManualBox(false);
    } catch (err) {
      setError(
        err?.message ||
          'No se pudo obtener respuesta de Gemini. Verifica que Code.gs tenga la acción runAiJsonPrompt.'
      );
      setShowManualBox(true);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(currentPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      onToast?.('No se pudo copiar automáticamente.', 'error');
    }
  };

  const handleParseManualJson = () => {
    setError('');
    if (!manualJson.trim()) return;
    try {
      if (tab === 'consultar') {
        setQueryResult(normalizeCalendarAiQueryResult(manualJson));
      } else if (tab === 'planear') {
        setPlanResult(normalizeCalendarAiPlanResult(manualJson));
      } else {
        const list = normalizeCalendarAiExtractResult(manualJson);
        setExtractedEvents(list);
        setSelectedExtractIdx(new Set(list.map((_, i) => i)));
      }
      setManualJson('');
      setShowManualBox(false);
    } catch {
      setError('El JSON pegado no tiene un formato válido. Revísalo e intenta de nuevo.');
    }
  };

  const handleCopyWhatsapp = async (text) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWhatsapp(true);
      setTimeout(() => setCopiedWhatsapp(false), 1800);
      onToast?.('Texto copiado para WhatsApp', 'success');
    } catch {
      onToast?.('No se pudo copiar el texto.', 'error');
    }
  };

  const handleSavePlannedAsQuickEvent = () => {
    if (!planResult || !onSaveQuickEvent) return;
    onSaveQuickEvent({
      title: planResult.title,
      date: planResult.date || `${planMonth || monthKey}-15`,
      endDate: '',
      startTime: planResult.startTime || '09:00',
      endTime: planResult.endTime || '12:00',
      plantel: restrictedPlantel || planResult.plantel || 'General',
      category: planResult.category || 'Pastoral',
      location: planResult.location || '',
      description: [planResult.description, planResult.objective ? `Objetivo: ${planResult.objective}` : '']
        .filter(Boolean)
        .join('\n'),
      visibility: planResult.visibility || 'interno',
    });
    onClose();
  };

  const handleOpenPlannedAsCarta = () => {
    if (!planResult || !onCreateCartaFromEvent) return;
    onCreateCartaFromEvent({
      title: planResult.title,
      date: planResult.date || `${planMonth || monthKey}-15`,
      endDate: '',
      startTime: planResult.startTime || '09:00',
      endTime: planResult.endTime || '12:00',
      plantel: restrictedPlantel || planResult.plantel || 'General',
      category: planResult.category || 'Pastoral',
      location: planResult.location || '',
      description: planResult.objective || planResult.description || '',
      visibility: planResult.visibility || 'interno',
      aiPlan: planResult,
    });
    onClose();
  };

  const handleToggleExtractIdx = (idx) => {
    setSelectedExtractIdx((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleImportExtracted = () => {
    if (!onSaveQuickEvent || selectedExtractIdx.size === 0) return;
    setImportingExtracted(true);
    let count = 0;
    extractedEvents.forEach((ev, idx) => {
      if (!selectedExtractIdx.has(idx)) return;
      onSaveQuickEvent({
        ...ev,
        plantel: restrictedPlantel || ev.plantel || 'General',
        endDate: '',
      });
      count += 1;
    });
    setImportingExtracted(false);
    onToast?.(`${count} evento(s) agregado(s) al calendario`, 'success');
    onClose();
  };

  const handleExportQueryWord = () => {
    if (!queryResult) return;
    downloadDocxFile({
      fileName: `agenda-pastoral-${monthKey}.docx`,
      title: queryResult.headline || 'Consulta de Calendario Pastoral',
      subtitle: `Alcance: ${monthLabel} · ${queryResult.matchedEvents?.length || 0} evento(s)`,
      sections: [
        queryResult.answer ? { heading: 'Resumen', text: queryResult.answer } : null,
        queryResult.matchedEvents?.length > 0
          ? {
              heading: 'Eventos Detectados',
              table: {
                headers: ['Fecha', 'Horario', 'Actividad', 'Plantel', 'Categoría', 'Notas'],
                colWidths: [1400, 1400, 3180, 1300, 1300, 1500],
                rows: queryResult.matchedEvents.map((ev) => [
                  ev.date || '—',
                  ev.time || '—',
                  ev.title || '—',
                  ev.plantel || 'General',
                  ev.category || 'Pastoral',
                  ev.reason || '—',
                ]),
              },
            }
          : null,
        queryResult.freeSlots?.length > 0
          ? {
              heading: 'Fechas Libres Sugeridas',
              bullets: queryResult.freeSlots.map((s) => `${s.date}: ${s.note || 'Disponible'}`),
            }
          : null,
      ].filter(Boolean),
    });
    onToast?.('Documento Word (.docx) descargado', 'success');
  };

  const handleExportPlanWord = () => {
    if (!planResult) return;
    downloadDocxFile({
      fileName: `planeacion-${(planResult.title || 'evento').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}.docx`,
      title: planResult.title || 'Planeación de Evento Pastoral',
      subtitle: `${planResult.date || ''} · ${planResult.startTime || ''} - ${planResult.endTime || ''} · Plantel ${planResult.plantel || 'General'}`,
      sections: [
        {
          heading: 'Datos Generales',
          bullets: [
            `Categoría: ${planResult.category || 'Pastoral'}`,
            planResult.location ? `Lugar sugerido: ${planResult.location}` : null,
            planResult.objective ? `Objetivo: ${planResult.objective}` : null,
            planResult.description ? `Descripción: ${planResult.description}` : null,
            planResult.conflictNote ? `Revisión de agenda: ${planResult.conflictNote}` : null,
          ].filter(Boolean),
        },
        planResult.scheduleItems?.length > 0
          ? {
              heading: 'Cronograma Sugerido',
              table: {
                headers: ['Horario', 'Actividad', 'Responsable'],
                colWidths: [2000, 5580, 2500],
                rows: planResult.scheduleItems.map((s) => [s.time, s.activity, s.responsible]),
              },
            }
          : null,
        planResult.plantaItems?.length > 0
          ? {
              heading: 'Requerimientos de Planta Física',
              table: {
                headers: ['Material / Equipo', 'Cantidad'],
                colWidths: [7580, 2500],
                rows: planResult.plantaItems.map((p) => [p.material, p.quantity]),
              },
            }
          : null,
        planResult.commissions?.length > 0
          ? {
              heading: 'Comisiones Sugeridas',
              table: {
                headers: ['Comisión', 'Tareas / Proceso'],
                colWidths: [3200, 6880],
                rows: planResult.commissions.map((c) => [c.what, c.how]),
              },
            }
          : null,
      ].filter(Boolean),
    });
    onToast?.('Planeación exportada a Word (.docx)', 'success');
  };

  const handleExportExtractedWord = () => {
    const chosen = extractedEvents.filter((_, i) => selectedExtractIdx.has(i));
    const list = chosen.length > 0 ? chosen : extractedEvents;
    if (list.length === 0) return;
    downloadDocxFile({
      fileName: `eventos-extraidos-${monthKey}.docx`,
      title: 'Eventos Extraídos del Calendario',
      subtitle: `${list.length} evento(s) detectado(s) · Plantel base ${extractPlantel}`,
      sections: [
        {
          heading: 'Listado de Actividades',
          table: {
            headers: ['Fecha', 'Horario', 'Actividad', 'Plantel', 'Categoría', 'Lugar'],
            colWidths: [1400, 1400, 3280, 1300, 1300, 1400],
            rows: list.map((ev) => [
              ev.date || '—',
              [ev.startTime, ev.endTime].filter(Boolean).join(' - ') || '—',
              ev.title || '—',
              ev.plantel || 'General',
              ev.category || 'Pastoral',
              ev.location || '—',
            ]),
          },
        },
      ],
    });
    onToast?.('Eventos exportados a Word (.docx)', 'success');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Asistente IA del Calendario Pastoral"
      subtitle="Consulta eventos de Pastoral, detecta fechas libres, planea actividades nuevas o extrae fechas de una circular."
      maxWidth="max-w-4xl"
    >
      <div className="space-y-4">
        {/* Selector de modo */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {[
            { id: 'consultar', label: '1. Consultar / Sacar Pastoral', icon: Search },
            { id: 'planear', label: '2. Planear nuevo evento', icon: Wand2 },
            { id: 'extraer', label: '3. Extraer de texto / circular', icon: FileText },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError('');
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition-all ${
                  active
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: CONSULTAR / SACAR EVENTOS PASTORALES */}
        {tab === 'consultar' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold uppercase text-slate-500">Alcance:</span>
              {[
                { id: 'month', label: `Mes actual (${monthLabel})` },
                { id: 'upcoming', label: 'Próximos eventos' },
                { id: 'all', label: 'Todo el año' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setQueryScope(s.id)}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold border ${
                    queryScope === s.id
                      ? 'bg-pastoral text-white border-pastoral'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {s.label}
                </button>
              ))}
              <label className="ml-auto inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyPastoralHint}
                  onChange={(e) => setOnlyPastoralHint(e.target.checked)}
                  className="rounded border-slate-300 text-violet-600"
                />
                <span>Priorizar eventos de Pastoral ({scopedEventsForQuery.length})</span>
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_QUERIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuestion(q)}
                  className="text-left rounded-xl bg-violet-50 hover:bg-violet-100 border border-violet-200/80 text-violet-900 px-2.5 py-1.5 text-[11px] font-semibold transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                ¿Qué quieres consultar o extraer del calendario?
              </label>
              <textarea
                rows={2}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ej. Sácame todas las misas y retiros de Kennedy de este mes..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-500"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleRunAi}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white px-4 py-2.5 text-xs sm:text-sm font-extrabold shadow-sm"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>{loading ? 'Analizando calendario...' : 'Consultar con Gemini'}</span>
              </button>
            </div>

            {queryResult && (
              <div className="rounded-2xl border border-violet-200 bg-violet-50/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-black text-violet-950">{queryResult.headline}</h4>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportQueryWord}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-3 py-1.5 text-[11px] font-extrabold"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Exportar a Word (.docx)</span>
                    </button>
                    {queryResult.whatsappText && (
                      <button
                        type="button"
                        onClick={() => handleCopyWhatsapp(queryResult.whatsappText)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-[11px] font-extrabold"
                      >
                        {copiedWhatsapp ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedWhatsapp ? 'Copiado' : 'Copiar para WhatsApp'}</span>
                      </button>
                    )}
                  </div>
                </div>
                {queryResult.answer && (
                  <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                    {queryResult.answer}
                  </p>
                )}

                {queryResult.matchedEvents?.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-black uppercase text-slate-500">
                      Eventos detectados ({queryResult.matchedEvents.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                      {queryResult.matchedEvents.map((ev, i) => (
                        <div
                          key={`${ev.id || ev.title}-${i}`}
                          className="rounded-xl bg-white border border-slate-200 p-2.5 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-pastoral">{ev.date}</span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              {ev.plantel}
                            </span>
                          </div>
                          <div className="font-bold text-slate-900">{ev.title}</div>
                          {ev.time && <div className="text-[11px] text-slate-500">{ev.time}</div>}
                          {ev.reason && (
                            <div className="text-[11px] text-violet-700">{ev.reason}</div>
                          )}
                          {ev.id && onSelectEventById && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectEventById(ev.id);
                                onClose();
                              }}
                              className="text-[11px] font-extrabold text-pastoral hover:underline"
                            >
                              Abrir en calendario →
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {queryResult.freeSlots?.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-black uppercase text-emerald-700">
                      Fechas sugeridas sin empalmes
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {queryResult.freeSlots.map((slot, i) => (
                        <div
                          key={`${slot.date}-${i}`}
                          className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs"
                        >
                          <span className="font-black text-emerald-900">{slot.date}</span>
                          {slot.note ? (
                            <span className="text-emerald-800"> · {slot.note}</span>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PLANEAR UN EVENTO NUEVO */}
        {tab === 'planear' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Mes objetivo
                </label>
                <input
                  type="month"
                  value={planMonth}
                  onChange={(e) => setPlanMonth(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Plantel
                </label>
                <select
                  value={planPlantel}
                  disabled={Boolean(restrictedPlantel)}
                  onChange={(e) => setPlanPlantel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold bg-white"
                >
                  {CARTA_PLANTEL_OPTIONS.filter((p) => p !== 'Otro').map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Categoría
                </label>
                <select
                  value={planCategory}
                  onChange={(e) => setPlanCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold bg-white"
                >
                  {EVENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                Describe el evento que quieres planear
              </label>
              <textarea
                rows={3}
                value={planIdea}
                onChange={(e) => setPlanIdea(e.target.value)}
                placeholder="Ej. Retiro de Cuaresma para alumnos de 2° de secundaria (aprox 150 jóvenes), con 3 momentos, confesiones y comida ligera..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                Se revisarán {eventsInPlanMonth.length} evento(s) ya agendados en {planMonth} para
                evitar cruces.
              </span>
              <button
                type="button"
                onClick={handleRunAi}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white px-4 py-2.5 text-xs sm:text-sm font-extrabold shadow-sm"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4" />
                )}
                <span>{loading ? 'Diseñando propuesta...' : 'Planear con Gemini'}</span>
              </button>
            </div>

            {planResult && (
              <div className="rounded-2xl border border-violet-200 bg-violet-50/40 p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-black uppercase text-violet-700">
                      Propuesta lista · {planResult.date} ({planResult.startTime} -{' '}
                      {planResult.endTime}) · {planResult.plantel}
                    </div>
                    <h4 className="text-base font-black text-slate-900">{planResult.title}</h4>
                    {planResult.location && (
                      <div className="text-xs text-slate-600">Lugar: {planResult.location}</div>
                    )}
                  </div>
                </div>

                {planResult.conflictNote && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
                    <strong>Revisión de agenda:</strong> {planResult.conflictNote}
                  </div>
                )}

                {planResult.objective && (
                  <div className="text-xs text-slate-700">
                    <strong>Objetivo:</strong> {planResult.objective}
                  </div>
                )}

                {planResult.scheduleItems?.length > 0 && (
                  <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-1.5">
                    <div className="text-[11px] font-black uppercase text-slate-500">
                      Cronograma sugerido
                    </div>
                    {planResult.scheduleItems.map((s, idx) => (
                      <div key={idx} className="text-xs text-slate-700 flex gap-2">
                        <span className="font-bold text-pastoral shrink-0">{s.time}</span>
                        <span>{s.activity}</span>
                        {s.responsible && (
                          <span className="text-slate-400 ml-auto">({s.responsible})</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {planResult.plantaItems?.length > 0 && (
                    <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-1">
                      <div className="text-[11px] font-black uppercase text-slate-500">
                        Planta Física sugerida
                      </div>
                      <ul className="text-xs text-slate-700 space-y-0.5">
                        {planResult.plantaItems.map((p, idx) => (
                          <li key={idx}>
                            • {p.material} ({p.quantity})
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {planResult.commissions?.length > 0 && (
                    <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-1">
                      <div className="text-[11px] font-black uppercase text-slate-500">
                        Comisiones sugeridas
                      </div>
                      <ul className="text-xs text-slate-700 space-y-0.5">
                        {planResult.commissions.map((c, idx) => (
                          <li key={idx}>
                            <strong>{c.what}:</strong> {c.how}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-violet-200/70">
                  <button
                    type="button"
                    onClick={handleExportPlanWord}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 px-3.5 py-2 text-xs font-extrabold"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Exportar a Word (.docx)</span>
                  </button>
                  {onSaveQuickEvent && (
                    <button
                      type="button"
                      onClick={handleSavePlannedAsQuickEvent}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 px-3.5 py-2 text-xs font-extrabold"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      <span>Guardar como Evento Rápido</span>
                    </button>
                  )}
                  {onCreateCartaFromEvent && (
                    <button
                      type="button"
                      onClick={handleOpenPlannedAsCarta}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-4 py-2 text-xs font-extrabold shadow-sm"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>Abrir como Carta Descriptiva</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: EXTRAER EVENTOS DESDE TEXTO / CIRCULAR */}
        {tab === 'extraer' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Pega aquí el texto de una circular, mensaje o tabla de fechas
                </label>
                <textarea
                  rows={4}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Ej: 15 de enero: Misa de inicio Kennedy 8:00 am en gimnasio; 22 de enero: Retiro 3° Secu Glandorff de 9:00 a 13:00..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase">
                  Plantel por defecto
                </label>
                <select
                  value={extractPlantel}
                  disabled={Boolean(restrictedPlantel)}
                  onChange={(e) => setExtractPlantel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold bg-white"
                >
                  {CARTA_PLANTEL_OPTIONS.filter((p) => p !== 'Otro').map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleRunAi}
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white px-4 py-2.5 text-xs font-extrabold shadow-sm"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  <span>{loading ? 'Extrayendo...' : 'Detectar eventos'}</span>
                </button>
              </div>
            </div>

            {extractedEvents.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-800">
                    Eventos detectados ({extractedEvents.length})
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportExtractedWord}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-3.5 py-1.5 text-xs font-extrabold"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Exportar a Word (.docx)</span>
                    </button>
                    <button
                      type="button"
                      disabled={importingExtracted || selectedExtractIdx.size === 0}
                      onClick={handleImportExtracted}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white px-3.5 py-1.5 text-xs font-extrabold"
                    >
                      <CheckSquare className="h-3.5 w-3.5" />
                      <span>Importar seleccionados ({selectedExtractIdx.size})</span>
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {extractedEvents.map((ev, idx) => (
                    <label
                      key={idx}
                      className="flex items-start gap-2.5 rounded-xl bg-white border border-slate-200 p-2.5 cursor-pointer text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={selectedExtractIdx.has(idx)}
                        onChange={() => handleToggleExtractIdx(idx)}
                        className="mt-0.5 rounded border-slate-300 text-emerald-600"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-900">{ev.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {ev.date}
                          {ev.startTime ? ` · ${ev.startTime}` : ''} · {ev.plantel} · {ev.category}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Alternativa manual copiar prompt / pegar JSON */}
        <div className="pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={() => setShowManualBox((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800"
          >
            {showManualBox ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
            <span>Usar copiando prompt manualmente</span>
          </button>
          {showManualBox && (
            <div className="mt-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-600">
                  Copia el prompt, úsalo en Gemini y pega aquí el JSON resultante:
                </span>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="inline-flex items-center gap-1 rounded-xl bg-white border border-slate-300 px-3 py-1 text-xs font-bold"
                >
                  {copiedPrompt ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedPrompt ? 'Copiado' : 'Copiar prompt'}</span>
                </button>
              </div>
              <textarea
                rows={3}
                value={manualJson}
                onChange={(e) => setManualJson(e.target.value)}
                placeholder="Pega aquí la respuesta JSON..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-mono"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleParseManualJson}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 text-white px-3.5 py-1.5 text-xs font-extrabold"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  <span>Cargar respuesta JSON</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
