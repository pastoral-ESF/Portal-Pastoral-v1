import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus,
  Search,
  CalendarDays,
  CheckSquare,
  Mic,
  Sparkles,
  MonitorPlay,
  Printer,
  Archive,
  ArchiveRestore,
  Trash2,
  Edit3,
  Save,
  Users,
  Clock,
  MapPin,
  Wand2,
  Copy,
  Check,
  Send,
  FileText,
  ListChecks,
  ChevronDown,
  ChevronUp,
  Upload,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { PLANTELES, PLANTEL_BADGE_STYLES, ROLES } from '../../constants/config';
import { authService } from '../../services/authService';
import {
  minutesService,
  createBlankMinute,
  getSuggestedMonthlyMeetingTitle,
} from '../../services/minutesService';
import { automationService } from '../../services/automationService';
import {
  buildMeetingMinutesPrompt,
  normalizeMeetingAiResult,
  buildFallbackSlidesFromMinute,
} from '../../services/meetingAiHelpers';
import { MeetingAudioRecorder } from './MeetingAudioRecorder';
import { MeetingPresentationModal } from './MeetingPresentationModal';
import { openPrintableMeetingMinute } from './PrintableMeetingMinute';

const EDITOR_TABS = [
  { id: 'datos', label: '1. Datos y Asistentes' },
  { id: 'agenda', label: '2. Agenda y Calendario' },
  { id: 'grabacion', label: '3. Grabadora e IA' },
  { id: 'minuta', label: '4. Minuta y Diapositivas' },
];

export function MeetingsMinutesView({
  currentUser,
  portalSettings = null,
  unifiedEvents = [],
  tasks = [],
  onAddTask,
  onToast,
  embeddedInResources = false,
}) {
  const [minutes, setMinutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [teamMembers, setTeamMembers] = useState([]);

  // Filtros de listado
  const [searchQuery, setSearchQuery] = useState('');
  const [plantelFilter, setPlantelFilter] = useState('Todos');
  const [viewMode, setViewMode] = useState('activas'); // 'activas' | 'archivadas'

  // Editor y modales
  const [editingMinute, setEditingMinute] = useState(null);
  const [editorTab, setEditorTab] = useState('datos');
  const [saving, setSaving] = useState(false);
  const [presentingMinute, setPresentingMinute] = useState(null);

  // Importador de Calendario / Pendientes
  const [showImportDrawer, setShowImportDrawer] = useState(false);
  const [importMonth, setImportMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [selectedImportEventIds, setSelectedImportEventIds] = useState([]);
  const [selectedImportTaskIds, setSelectedImportTaskIds] = useState([]);

  // Generación IA de Minuta
  const [generatingAi, setGeneratingAi] = useState(false);
  const [showManualAiBox, setShowManualAiBox] = useState(false);
  const [manualAiJson, setManualAiJson] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Procesador de texto / Importador Word (.docx / .txt)
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importFileName, setImportFileName] = useState('');
  const [importingDoc, setImportingDoc] = useState(false);
  const docFileInputRef = useRef(null);

  const appsScriptReady = automationService.isStaffConfigured(portalSettings);

  useEffect(() => {
    setLoading(true);
    const unsub = minutesService.subscribe((list) => {
      setMinutes(list || []);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    authService
      .listUsers()
      .then((users) => {
        const team = (users || []).filter(
          (u) =>
            u.role === ROLES.SDB ||
            u.role === ROLES.COORDINADOR ||
            u.role === ROLES.AUXILIAR
        );
        setTeamMembers(team);
      })
      .catch(() => {});
  }, []);

  const openNewMinute = () => {
    const blank = createBlankMinute(currentUser);
    setEditingMinute(blank);
    setImportMonth((blank.date || new Date().toISOString().slice(0, 10)).slice(0, 7));
    setEditorTab('datos');
    setShowImportDrawer(false);
    setShowManualAiBox(false);
    setManualAiJson('');
  };

  const openEditMinute = (minute) => {
    setEditingMinute(JSON.parse(JSON.stringify(minute)));
    setImportMonth((minute.date || new Date().toISOString().slice(0, 10)).slice(0, 7));
    setEditorTab('datos');
    setShowImportDrawer(false);
    setShowManualAiBox(false);
    setManualAiJson('');
  };

  const filteredMinutes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (minutes || []).filter((m) => {
      const isArchived = Boolean(m.archived);
      if (viewMode === 'activas' && isArchived) return false;
      if (viewMode === 'archivadas' && !isArchived) return false;
      if (embeddedInResources && m.status !== 'Finalizada' && viewMode === 'activas') {
        // En Recursos Pastoral priorizamos también borradores o finalizadas del equipo; mostramos todas activas
      }
      if (plantelFilter !== 'Todos' && (m.plantel || 'General') !== plantelFilter) return false;
      if (!q) return true;
      const haystack = [
        m.title,
        m.date,
        m.plantel,
        m.executiveSummary,
        m.needsText,
        ...(m.keyTopics || []),
        ...(m.agreements || []).map((a) => `${a.title} ${a.responsible}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [minutes, viewMode, plantelFilter, searchQuery, embeddedInResources]);

  // Eventos del mes elegido y pendientes abiertos para el importador
  const importableMonthEvents = useMemo(() => {
    if (!importMonth) return [];
    return (unifiedEvents || [])
      .filter((ev) => String(ev.date || '').startsWith(importMonth))
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  }, [unifiedEvents, importMonth]);

  const importableOpenTasks = useMemo(() => {
    return (tasks || []).filter((t) => !t.done).slice(0, 40);
  }, [tasks]);

  const openCalendarImport = () => {
    const existingIds = new Set(
      (editingMinute?.agendaPoints || []).map((pt) => pt.sourceId).filter(Boolean)
    );
    setSelectedImportEventIds(
      importableMonthEvents.filter((ev) => !existingIds.has(ev.id)).map((ev) => ev.id)
    );
    setSelectedImportTaskIds([]);
    setShowImportDrawer(true);
  };

  const handleImportSelectedToAgenda = () => {
    if (!editingMinute) return;
    const existingIds = new Set(
      (editingMinute.agendaPoints || []).map((pt) => pt.sourceId).filter(Boolean)
    );

    const newPoints = [];
    importableMonthEvents.forEach((ev) => {
      if (!selectedImportEventIds.includes(ev.id) || existingIds.has(ev.id)) return;
      newPoints.push({
        id: `pt-ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: ev.title || 'Evento sin título',
        sourceType: 'calendar',
        sourceId: ev.id,
        date: ev.date || '',
        plantel: ev.plantel || 'General',
        notes: [ev.startTime ? `${ev.startTime} hrs` : '', ev.location || '']
          .filter(Boolean)
          .join(' · '),
        done: false,
      });
    });

    importableOpenTasks.forEach((tk) => {
      if (!selectedImportTaskIds.includes(tk.id) || existingIds.has(tk.id)) return;
      newPoints.push({
        id: `pt-tk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: `Pendiente: ${tk.title}`,
        sourceType: 'task',
        sourceId: tk.id,
        date: tk.dueDate || '',
        plantel: tk.plantel || 'General',
        notes: tk.assignedToName ? `Responsable: ${tk.assignedToName}` : tk.notes || '',
        done: false,
      });
    });

    if (newPoints.length === 0) {
      onToast?.('No seleccionaste elementos nuevos para agregar.', 'info');
      return;
    }

    setEditingMinute((prev) => ({
      ...prev,
      agendaPoints: [...(prev.agendaPoints || []), ...newPoints],
    }));
    setShowImportDrawer(false);
    onToast?.(`${newPoints.length} punto(s) cargados a la agenda de la reunión.`, 'success');
  };

  const toggleAttendee = (name) => {
    setEditingMinute((prev) => {
      const cur = Array.isArray(prev.attendees) ? prev.attendees : [];
      const exists = cur.includes(name);
      return {
        ...prev,
        attendees: exists ? cur.filter((x) => x !== name) : [...cur, name],
      };
    });
  };

  const addManualAgendaPoint = () => {
    setEditingMinute((prev) => ({
      ...prev,
      agendaPoints: [
        ...(prev.agendaPoints || []),
        {
          id: `pt-man-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          title: '',
          sourceType: 'manual',
          sourceId: '',
          date: prev.date || '',
          plantel: prev.plantel || 'General',
          notes: '',
          done: false,
        },
      ],
    }));
  };

  const updateAgendaPoint = (idx, field, value) => {
    setEditingMinute((prev) => {
      const next = [...(prev.agendaPoints || [])];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, agendaPoints: next };
    });
  };

  const removeAgendaPoint = (idx) => {
    setEditingMinute((prev) => ({
      ...prev,
      agendaPoints: (prev.agendaPoints || []).filter((_, i) => i !== idx),
    }));
  };

  const addAgreement = () => {
    setEditingMinute((prev) => ({
      ...prev,
      agreements: [
        ...(prev.agreements || []),
        {
          id: `agr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          title: '',
          responsible: 'Equipo Pastoral',
          dueDate: '',
          plantel: prev.plantel || 'General',
          sentToTasks: false,
          taskId: '',
        },
      ],
    }));
  };

  const updateAgreement = (idx, field, value) => {
    setEditingMinute((prev) => {
      const next = [...(prev.agreements || [])];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, agreements: next };
    });
  };

  const removeAgreement = (idx) => {
    setEditingMinute((prev) => ({
      ...prev,
      agreements: (prev.agreements || []).filter((_, i) => i !== idx),
    }));
  };

  const buildTaskPayloadFromAgreement = (minuteObj, agr) => {
    const plantel = ['Glandorff', 'Kennedy', 'Cordilleras', 'General'].includes(agr.plantel)
      ? agr.plantel
      : ['Glandorff', 'Kennedy', 'Cordilleras', 'General'].includes(minuteObj.plantel)
      ? minuteObj.plantel
      : 'General';

    const matchedUser = teamMembers.find(
      (u) =>
        u.name &&
        agr.responsible &&
        u.name.toLowerCase().includes(agr.responsible.trim().toLowerCase().split(' ')[0])
    );

    return {
      title: agr.title.trim(),
      notes: `Acuerdo de reunión: ${minuteObj.title || 'Reunión Pastoral'} (${
        minuteObj.date || ''
      })`,
      scope: plantel === 'General' ? 'general' : 'plantel',
      plantel,
      priority: 'Media',
      dueDate: agr.dueDate || '',
      sourceMinuteId: minuteObj.id || '',
      sourceAgreementId: agr.id || '',
      assignees: matchedUser
        ? [
            {
              uid: matchedUser.uid,
              email: matchedUser.email || '',
              name: matchedUser.name || '',
              plantel: matchedUser.plantel || 'General',
            },
          ]
        : [],
      assignedToUid: matchedUser?.uid || '',
      assignedToEmail: matchedUser?.email || '',
      assignedToName: matchedUser?.name || agr.responsible || 'Equipo Pastoral',
      ownerUid: currentUser?.uid || 'local-user',
      ownerEmail: currentUser?.email || '',
      ownerName: currentUser?.name || 'Equipo Pastoral',
    };
  };

  const findLinkedTask = (minuteObj, agr) => {
    if (!agr?.title) return null;
    const titleLower = agr.title.trim().toLowerCase();
    return (tasks || []).find(
      (t) =>
        (agr.id && t.sourceAgreementId && t.sourceAgreementId === agr.id) ||
        (String(t.title || '').trim().toLowerCase() === titleLower &&
          (!minuteObj?.title || String(t.notes || '').includes(minuteObj.title)))
    );
  };

  const handleSendAgreementToTasks = (idx) => {
    if (!onAddTask || !editingMinute) return;
    const agr = editingMinute.agreements?.[idx];
    if (!agr?.title?.trim()) {
      onToast?.('Escribe el acuerdo antes de enviarlo a Pendientes.', 'error');
      return;
    }
    if (agr.sentToTasks || findLinkedTask(editingMinute, agr)) {
      updateAgreement(idx, 'sentToTasks', true);
      onToast?.('Este acuerdo ya está en Pendientes.', 'info');
      return;
    }

    onAddTask(buildTaskPayloadFromAgreement(editingMinute, agr));
    updateAgreement(idx, 'sentToTasks', true);
  };

  const handleSendAllAgreementsToTasks = () => {
    if (!onAddTask || !editingMinute) return;
    const list = editingMinute.agreements || [];
    let count = 0;
    const updatedAgreements = list.map((agr) => {
      if (!agr?.title?.trim()) return agr;
      if (agr.sentToTasks || findLinkedTask(editingMinute, agr)) {
        return { ...agr, sentToTasks: true };
      }
      onAddTask(buildTaskPayloadFromAgreement(editingMinute, agr));
      count += 1;
      return { ...agr, sentToTasks: true };
    });
    setEditingMinute((prev) => ({ ...prev, agreements: updatedAgreements }));
    if (count > 0) {
      onToast?.(`${count} acuerdo(s) convertidos en tareas reales en Pendientes`, 'success');
    } else {
      onToast?.('Todos los acuerdos ya estaban enviados a Pendientes.', 'info');
    }
  };

  const handleSendMinuteCardAgreementsToTasks = async (minuteObj) => {
    if (!onAddTask || !minuteObj) return;
    const list = Array.isArray(minuteObj.agreements) ? minuteObj.agreements : [];
    let count = 0;
    const nextAgreements = list.map((agr) => {
      if (!agr?.title?.trim()) return agr;
      if (agr.sentToTasks || findLinkedTask(minuteObj, agr)) {
        return { ...agr, sentToTasks: true };
      }
      onAddTask(buildTaskPayloadFromAgreement(minuteObj, agr));
      count += 1;
      return { ...agr, sentToTasks: true };
    });
    if (count > 0) {
      try {
        await minutesService.saveMinute({ ...minuteObj, agreements: nextAgreements });
      } catch {
        // non-blocking
      }
      onToast?.(`${count} acuerdo(s) enviados a Pendientes`, 'success');
    } else {
      onToast?.('Todos los acuerdos de esta minuta ya están en Pendientes.', 'info');
    }
  };

  const applyAiMinuteResult = (res) => {
    setEditingMinute((prev) => {
      const existingTopics = Array.isArray(prev.keyTopics) ? prev.keyTopics : [];
      const existingAgreements = Array.isArray(prev.agreements)
        ? prev.agreements.filter((a) => a.title?.trim())
        : [];
      return {
        ...prev,
        executiveSummary: res.executiveSummary || prev.executiveSummary || '',
        keyTopics: res.keyTopics?.length > 0 ? res.keyTopics : existingTopics,
        agreements:
          res.agreements?.length > 0
            ? [...existingAgreements, ...res.agreements]
            : existingAgreements,
        needsText: res.needsText || prev.needsText || '',
        nextMeetingFocus: res.nextMeetingFocus || prev.nextMeetingFocus || '',
        slides: res.slides?.length > 0 ? res.slides : prev.slides || [],
      };
    });
    setEditorTab('minuta');
  };

  const handleGenerateMinuteWithAi = async () => {
    if (!editingMinute) return;
    const hasContent = Boolean(
      editingMinute.transcriptText?.trim() ||
        editingMinute.manualNotes?.trim() ||
        (editingMinute.agendaPoints || []).length > 0
    );
    if (!hasContent) {
      onToast?.(
        'Primero captura audio, escribe apuntes manuales o carga puntos del calendario.',
        'error'
      );
      return;
    }

    setGeneratingAi(true);
    try {
      const res = await automationService.generateMeetingMinutes(portalSettings, editingMinute);
      applyAiMinuteResult(res);
      onToast?.(
        `Minuta y ${res.slides?.length || 0} diapositiva(s) generadas con Gemini.`,
        'success'
      );
    } catch (err) {
      onToast?.(
        err?.message || 'No se pudo generar la minuta con Gemini. Usa el modo manual abajo.',
        'error'
      );
      setShowManualAiBox(true);
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleCopyPrompt = async () => {
    if (!editingMinute) return;
    try {
      await navigator.clipboard.writeText(buildMeetingMinutesPrompt(editingMinute));
      setCopiedPrompt(true);
      onToast?.('Prompt copiado. Pégalo en Gemini y pega aquí el JSON resultante.', 'info');
      setTimeout(() => setCopiedPrompt(false), 2500);
    } catch {
      onToast?.('No se pudo copiar al portapapeles.', 'error');
    }
  };

  const handleParseManualAiJson = () => {
    if (!manualAiJson.trim()) return;
    try {
      const parsed = normalizeMeetingAiResult(manualAiJson);
      applyAiMinuteResult(parsed);
      setManualAiJson('');
      setShowManualAiBox(false);
      onToast?.('Minuta y diapositivas cargadas desde JSON.', 'success');
    } catch (err) {
      onToast?.(err?.message || 'JSON inválido. Revisa que esté completo entre { y }.', 'error');
    }
  };

  const openTextImporterModal = () => {
    setImportModalOpen(true);
  };

  const handleLoadMinuteFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportingDoc(true);
    try {
      const { extractTextFromMinuteFile } = await import('../../utils/docxMinuteImporter');
      const rawText = await extractTextFromMinuteFile(file);
      setImportText(rawText);
      setImportFileName(file.name);
      onToast?.(`Documento "${file.name}" cargado en el procesador. Revísalo y aplícalo.`, 'success');
    } catch (err) {
      onToast?.(err?.message || 'No se pudo leer el archivo Word o texto.', 'error');
    } finally {
      setImportingDoc(false);
    }
  };

  const handleApplyImportedText = async ({ runGemini = false } = {}) => {
    if (!importText.trim()) {
      onToast?.('Escribe, pega o sube una minuta en el procesador primero.', 'error');
      return;
    }
    setImportingDoc(true);
    try {
      const { parseMinuteFromText } = await import('../../utils/docxMinuteImporter');
      const parsed = parseMinuteFromText(importText, importFileName);
      const base = editingMinute || createBlankMinute(currentUser);
      const merged = {
        ...base,
        title: parsed.title || base.title,
        date: parsed.date || base.date,
        plantel: parsed.plantel || base.plantel,
        location: parsed.location || base.location,
        customAttendees: [base.customAttendees, parsed.customAttendees]
          .filter(Boolean)
          .join(', '),
        agendaPoints:
          parsed.agendaPoints?.length > 0
            ? [...(base.agendaPoints || []), ...parsed.agendaPoints]
            : base.agendaPoints || [],
        agreements:
          parsed.agreements?.length > 0
            ? [...(base.agreements || []), ...parsed.agreements]
            : base.agreements || [],
        needsText: [base.needsText, parsed.needsText].filter(Boolean).join('\n'),
        executiveSummary: parsed.executiveSummary || base.executiveSummary || '',
        manualNotes: [base.manualNotes, parsed.manualNotes].filter(Boolean).join('\n'),
        nextMeetingFocus: parsed.nextMeetingFocus || base.nextMeetingFocus || '',
        transcriptText: [base.transcriptText, parsed.rawText].filter(Boolean).join('\n\n'),
      };

      setEditingMinute(merged);
      setImportModalOpen(false);

      if (runGemini && appsScriptReady) {
        setGeneratingAi(true);
        try {
          const aiRes = await automationService.generateMeetingMinutes(portalSettings, merged);
          setEditingMinute((prev) => {
            if (!prev) return prev;
            const prevAgreements = (prev.agreements || []).filter((a) => a.title?.trim());
            return {
              ...prev,
              executiveSummary: aiRes.executiveSummary || prev.executiveSummary || '',
              keyTopics: aiRes.keyTopics?.length > 0 ? aiRes.keyTopics : prev.keyTopics || [],
              agreements:
                aiRes.agreements?.length > 0 ? aiRes.agreements : prevAgreements,
              needsText: aiRes.needsText || prev.needsText || '',
              nextMeetingFocus: aiRes.nextMeetingFocus || prev.nextMeetingFocus || '',
              slides: aiRes.slides?.length > 0 ? aiRes.slides : prev.slides || [],
            };
          });
          setEditorTab('minuta');
          onToast?.('Minuta importada, estructurada y convertida a diapositivas con Gemini.', 'success');
        } catch (aiErr) {
          setEditorTab('datos');
          onToast?.(
            aiErr?.message ||
              'Se importó el texto al editor, pero Gemini no respondió. Ya puedes editarlo manual.',
            'info'
          );
        } finally {
          setGeneratingAi(false);
        }
      } else {
        setEditorTab('datos');
        onToast?.('Minuta importada al editor. Revisa las pestañas antes de guardar.', 'success');
      }
    } catch (err) {
      onToast?.(err?.message || 'No se pudo procesar el texto de la minuta.', 'error');
    } finally {
      setImportingDoc(false);
    }
  };

  const handleSaveMinute = async (e) => {
    e?.preventDefault?.();
    if (!editingMinute?.title?.trim()) {
      onToast?.('Escribe un título para la reunión.', 'error');
      return;
    }
    setSaving(true);
    try {
      const cleaned = {
        ...editingMinute,
        title: editingMinute.title.trim(),
        agendaPoints: (editingMinute.agendaPoints || []).filter(
          (p) => p.title?.trim() || p.notes?.trim()
        ),
        agreements: (editingMinute.agreements || []).filter((a) => a.title?.trim()),
        keyTopics: (editingMinute.keyTopics || []).map((t) => String(t || '').trim()).filter(Boolean),
        slides:
          Array.isArray(editingMinute.slides) && editingMinute.slides.length > 0
            ? editingMinute.slides
            : buildFallbackSlidesFromMinute(editingMinute),
        createdByUid: editingMinute.createdByUid || currentUser?.uid || '',
        createdByName: editingMinute.createdByName || currentUser?.name || '',
        createdByEmail: editingMinute.createdByEmail || currentUser?.email || '',
      };

      await minutesService.save(cleaned);
      setEditingMinute(null);
      onToast?.(cleaned.id ? 'Minuta actualizada' : 'Reunión y minuta guardadas', 'success');
    } catch (err) {
      console.error('Error guardando minuta:', err);
      onToast?.('No se pudo guardar la minuta en Firestore.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = async (minute) => {
    try {
      await minutesService.toggleArchive(minute.id, !minute.archived);
      onToast?.(minute.archived ? 'Minuta restaurada a activas' : 'Minuta archivada', 'info');
    } catch {
      onToast?.('No se pudo cambiar el estado de archivo.', 'error');
    }
  };

  const handleDelete = async (minute) => {
    if (
      !window.confirm(
        `¿Eliminar la minuta "${minute.title}"? Esta acción no se puede deshacer.`
      )
    ) {
      return;
    }
    try {
      await minutesService.remove(minute.id);
      onToast?.('Minuta eliminada', 'info');
    } catch {
      onToast?.('No se pudo eliminar la minuta.', 'error');
    }
  };

  const activeCount = useMemo(
    () => (minutes || []).filter((m) => !m.archived).length,
    [minutes]
  );
  const archivedCount = useMemo(
    () => (minutes || []).filter((m) => Boolean(m.archived)).length,
    [minutes]
  );

  return (
    <div className="space-y-5">
      {/* Barra superior */}
      <section className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[10px] font-extrabold text-indigo-800 uppercase">
              <Users className="h-3 w-3" />
              <span>Uso Interno · Solo Equipo Pastoral (oculto a Animadores)</span>
            </div>
            {!embeddedInResources && (
              <p className="text-xs text-slate-500 mt-1">
                Organiza la agenda mensual desde el Calendario, graba la reunión por bloques con
                Gemini, genera acuerdos a Pendientes, proyecta diapositivas y descarga la Minuta PDF.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openTextImporterModal}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 px-3.5 py-2.5 text-xs font-extrabold"
            >
              <Upload className="h-4 w-4" />
              <span>Procesador / Importar Word</span>
            </button>
            <button
              type="button"
              onClick={openNewMinute}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white px-4 py-2.5 text-xs font-extrabold shadow-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Nueva Reunión</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por título, fecha, tema o acuerdo..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white pl-9 pr-3 py-2 text-xs font-semibold"
            />
          </div>

          <select
            value={plantelFilter}
            onChange={(e) => setPlantelFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700"
          >
            <option value="Todos">Todos los planteles</option>
            {PLANTELES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode('activas')}
              className={`rounded-lg px-3 py-1 text-xs font-extrabold transition-colors ${
                viewMode === 'activas' ? 'bg-white text-pastoral shadow-xs' : 'text-slate-600'
              }`}
            >
              Activas ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('archivadas')}
              className={`rounded-lg px-3 py-1 text-xs font-extrabold transition-colors ${
                viewMode === 'archivadas' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Archivadas ({archivedCount})
            </button>
          </div>
        </div>
      </section>

      {/* Listado de minutas */}
      {loading ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center text-xs font-bold text-slate-500">
          Cargando minutas del equipo...
        </div>
      ) : filteredMinutes.length === 0 ? (
        <div className="rounded-3xl bg-white border border-dashed border-slate-300 p-10 text-center space-y-3">
          <FileText className="h-9 w-9 text-slate-300 mx-auto" />
          <div className="text-sm font-extrabold text-slate-700">
            {viewMode === 'archivadas'
              ? 'No hay minutas archivadas'
              : 'Aún no hay reuniones o minutas registradas'}
          </div>
          {viewMode === 'activas' && (
            <button
              type="button"
              onClick={openNewMinute}
              className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral text-white px-4 py-2 text-xs font-extrabold"
            >
              <Plus className="h-4 w-4" />
              <span>Crear primera reunión</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredMinutes.map((m) => {
            const pBadge = PLANTEL_BADGE_STYLES[m.plantel] || PLANTEL_BADGE_STYLES.General;
            const agreementsCount = Array.isArray(m.agreements) ? m.agreements.length : 0;
            const agendaCount = Array.isArray(m.agendaPoints) ? m.agendaPoints.length : 0;
            const unsentCardCount = (m.agreements || []).filter(
              (agr) => agr?.title?.trim() && !agr.sentToTasks && !findLinkedTask(m, agr)
            ).length;
            const doneCardCount = (m.agreements || []).filter(
              (agr) => findLinkedTask(m, agr)?.done
            ).length;

            return (
              <article
                key={m.id}
                className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                          m.status === 'Finalizada'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {m.status || 'Borrador'}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${pBadge}`}>
                        {m.plantel || 'General'}
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5 text-pastoral" />
                      <span>{m.date}</span>
                    </span>
                  </div>

                  <h3 className="text-base sm:text-lg font-black text-slate-900 leading-snug">
                    {m.title}
                  </h3>

                  {m.executiveSummary ? (
                    <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                      {m.executiveSummary}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-400 italic">
                      Sin resumen ejecutivo todavía — abre la reunión para grabar, redactar o
                      generar con Gemini.
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-500 pt-1">
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1">
                      {agendaCount} punto(s) agenda
                    </span>
                    <span className="rounded-lg bg-indigo-50 text-indigo-800 px-2.5 py-1">
                      {agreementsCount} acuerdo(s)
                      {doneCardCount > 0 ? ` · ${doneCardCount} completado(s)` : ''}
                    </span>
                    {m.attendees?.length > 0 && (
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 truncate max-w-[200px]">
                        {m.attendees.length} asistente(s)
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditMinute(m)}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-1.5 text-xs font-extrabold"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPresentingMinute(m)}
                      className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-extrabold"
                    >
                      <MonitorPlay className="h-3.5 w-3.5" />
                      <span>Presentar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openPrintableMeetingMinute(m)}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 px-3 py-1.5 text-xs font-extrabold"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Minuta PDF</span>
                    </button>
                    {onAddTask && unsentCardCount > 0 && (
                      <button
                        type="button"
                        onClick={() => handleSendMinuteCardAgreementsToTasks(m)}
                        className="inline-flex items-center gap-1 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 px-3 py-1.5 text-xs font-extrabold"
                        title="Convertir los acuerdos pendientes de esta minuta en tareas reales"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>A Pendientes ({unsentCardCount})</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleArchive(m)}
                      className="rounded-xl text-slate-500 hover:bg-slate-100 p-1.5"
                      title={m.archived ? 'Restaurar' : 'Archivar'}
                    >
                      {m.archived ? (
                        <ArchiveRestore className="h-4 w-4" />
                      ) : (
                        <Archive className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(m)}
                      className="rounded-xl text-rose-500 hover:bg-rose-50 p-1.5"
                      title="Eliminar minuta"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* MODAL EDITOR DE REUNIÓN Y MINUTA */}
      <Modal
        open={Boolean(editingMinute)}
        onClose={() => setEditingMinute(null)}
        title={editingMinute?.id ? 'Editar Reunión y Minuta' : 'Nueva Reunión de Pastoral'}
        maxWidth="max-w-5xl"
      >
        {editingMinute && (
          <form onSubmit={handleSaveMinute} className="space-y-4">
            {/* Pestañas internas */}
            <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1.5 rounded-2xl">
              {EDITOR_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setEditorTab(t.id)}
                  className={`flex-1 min-w-[140px] rounded-xl px-3 py-2 text-xs font-extrabold transition-all ${
                    editorTab === t.id
                      ? 'bg-white text-pastoral shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* TAB 1: DATOS Y ASISTENTES */}
            {editorTab === 'datos' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-8">
                    <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                      Título de la reunión *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingMinute.title}
                      onChange={(e) =>
                        setEditingMinute((p) => ({ ...p, title: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs sm:text-sm font-bold"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                      Estatus
                    </label>
                    <select
                      value={editingMinute.status || 'Borrador'}
                      onChange={(e) =>
                        setEditingMinute((p) => ({ ...p, status: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-extrabold"
                    >
                      <option value="Borrador">Borrador (en curso)</option>
                      <option value="Finalizada">Finalizada (lista en Recursos)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                      Fecha *
                    </label>
                    <input
                      type="date"
                      required
                      value={editingMinute.date}
                      onChange={(e) => {
                        const nextDate = e.target.value;
                        setImportMonth(nextDate.slice(0, 7));
                        setEditingMinute((p) => ({
                          ...p,
                          date: nextDate,
                          title:
                            !p.id && p.title.startsWith('Reunión Mensual de Pastoral')
                              ? getSuggestedMonthlyMeetingTitle(nextDate)
                              : p.title,
                        }));
                      }}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                      Hora inicio
                    </label>
                    <input
                      type="time"
                      value={editingMinute.startTime || ''}
                      onChange={(e) =>
                        setEditingMinute((p) => ({ ...p, startTime: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                      Hora fin
                    </label>
                    <input
                      type="time"
                      value={editingMinute.endTime || ''}
                      onChange={(e) =>
                        setEditingMinute((p) => ({ ...p, endTime: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                      Plantel / Alcance
                    </label>
                    <select
                      value={editingMinute.plantel || 'General'}
                      onChange={(e) =>
                        setEditingMinute((p) => ({ ...p, plantel: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                    >
                      {PLANTELES.map((pl) => (
                        <option key={pl} value={pl}>
                          {pl}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                    Lugar / Sala
                  </label>
                  <div className="relative">
                    <MapPin className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={editingMinute.location || ''}
                      onChange={(e) =>
                        setEditingMinute((p) => ({ ...p, location: e.target.value }))
                      }
                      placeholder="Ej. Sala de juntas · Plantel Kennedy"
                      className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 p-4 space-y-2.5 bg-slate-50/50">
                  <div className="text-xs font-black uppercase tracking-wider text-pastoral flex items-center gap-1.5">
                    <Users className="h-4 w-4" />
                    <span>Asistentes del Equipo</span>
                  </div>
                  {teamMembers.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {teamMembers.map((u) => {
                        const label = u.name || u.email;
                        const active = (editingMinute.attendees || []).includes(label);
                        return (
                          <button
                            key={u.uid || label}
                            type="button"
                            onClick={() => toggleAttendee(label)}
                            className={`rounded-full border px-3 py-1 text-xs font-bold transition-all ${
                              active
                                ? 'bg-pastoral text-white border-pastoral shadow-xs'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-pastoral/40'
                            }`}
                          >
                            {label} {u.plantel && u.plantel !== 'General' ? `(${u.plantel})` : ''}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <input
                    type="text"
                    value={editingMinute.customAttendees || ''}
                    onChange={(e) =>
                      setEditingMinute((p) => ({ ...p, customAttendees: e.target.value }))
                    }
                    placeholder="Otros asistentes o invitados (separados por coma)"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}

            {/* TAB 2: AGENDA Y CALENDARIO */}
            {editorTab === 'agenda' && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-indigo-50/80 border border-indigo-200 p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-indigo-950">
                    <strong className="font-black">Jalar fechas del Calendario y Pendientes:</strong>{' '}
                    importa eventos del mes y tareas abiertas para revisarlos en la junta (luego
                    puedes editarlos libremente).
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={openCalendarImport}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 text-xs font-extrabold"
                    >
                      <CalendarDays className="h-3.5 w-3.5" />
                      <span>Traer del Calendario y Pendientes</span>
                    </button>
                    <button
                      type="button"
                      onClick={addManualAgendaPoint}
                      className="inline-flex items-center gap-1 rounded-xl bg-white border border-slate-300 hover:border-pastoral text-slate-800 px-3 py-2 text-xs font-extrabold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Punto manual</span>
                    </button>
                  </div>
                </div>

                {showImportDrawer && (
                  <div className="rounded-2xl border border-indigo-300 bg-white p-4 space-y-3 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <div className="text-xs font-black text-indigo-900">
                        Selecciona qué incluir en la Orden del Día
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="text-[11px] font-bold text-slate-600">Mes del calendario:</label>
                        <input
                          type="month"
                          value={importMonth}
                          onChange={(e) => {
                            const nextM = e.target.value;
                            setImportMonth(nextM);
                            const nextEvs = (unifiedEvents || []).filter((ev) =>
                              String(ev.date || '').startsWith(nextM)
                            );
                            setSelectedImportEventIds(nextEvs.map((ev) => ev.id));
                          }}
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-64 overflow-y-auto pr-1">
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-black uppercase text-slate-600">
                          Eventos del calendario ({importableMonthEvents.length})
                        </div>
                        {importableMonthEvents.length === 0 ? (
                          <div className="text-xs text-slate-400">Sin eventos en {importMonth}.</div>
                        ) : (
                          importableMonthEvents.map((ev) => {
                            const checked = selectedImportEventIds.includes(ev.id);
                            return (
                              <label
                                key={ev.id}
                                className="flex items-start gap-2 rounded-xl border border-slate-200 p-2 text-xs cursor-pointer hover:bg-slate-50"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedImportEventIds((prev) =>
                                      checked ? prev.filter((x) => x !== ev.id) : [...prev, ev.id]
                                    )
                                  }
                                  className="mt-0.5"
                                />
                                <div>
                                  <div className="font-bold text-slate-800">{ev.title}</div>
                                  <div className="text-[10px] text-slate-500">
                                    {ev.date} · {ev.plantel || 'General'}
                                  </div>
                                </div>
                              </label>
                            );
                          })
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-black uppercase text-slate-600">
                          Pendientes abiertos ({importableOpenTasks.length})
                        </div>
                        {importableOpenTasks.length === 0 ? (
                          <div className="text-xs text-slate-400">No hay pendientes abiertos.</div>
                        ) : (
                          importableOpenTasks.map((tk) => {
                            const checked = selectedImportTaskIds.includes(tk.id);
                            return (
                              <label
                                key={tk.id}
                                className="flex items-start gap-2 rounded-xl border border-slate-200 p-2 text-xs cursor-pointer hover:bg-slate-50"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedImportTaskIds((prev) =>
                                      checked ? prev.filter((x) => x !== tk.id) : [...prev, tk.id]
                                    )
                                  }
                                  className="mt-0.5"
                                />
                                <div>
                                  <div className="font-bold text-slate-800">{tk.title}</div>
                                  <div className="text-[10px] text-slate-500">
                                    {tk.plantel || 'General'}
                                    {tk.dueDate ? ` · Vence ${tk.dueDate}` : ''}
                                  </div>
                                </div>
                              </label>
                            );
                          })
                        )}
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setShowImportDrawer(false)}
                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600"
                      >
                        Cerrar
                      </button>
                      <button
                        type="button"
                        onClick={handleImportSelectedToAgenda}
                        className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1.5 text-xs font-extrabold"
                      >
                        Agregar seleccionados a la agenda
                      </button>
                    </div>
                  </div>
                )}

                {(editingMinute.agendaPoints || []).length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                    No hay puntos todavía. Usa <strong>Traer del Calendario y Pendientes</strong> o{' '}
                    <strong>Punto manual</strong>.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {editingMinute.agendaPoints.map((pt, idx) => (
                      <div
                        key={pt.id || idx}
                        className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 space-y-2"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                          <div className="sm:col-span-6">
                            <input
                              type="text"
                              value={pt.title}
                              onChange={(e) => updateAgendaPoint(idx, 'title', e.target.value)}
                              placeholder="Título del punto o evento..."
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <input
                              type="date"
                              value={pt.date || ''}
                              onChange={(e) => updateAgendaPoint(idx, 'date', e.target.value)}
                              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <select
                              value={pt.plantel || 'General'}
                              onChange={(e) => updateAgendaPoint(idx, 'plantel', e.target.value)}
                              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold"
                            >
                              {PLANTELES.map((pl) => (
                                <option key={pl} value={pl}>
                                  {pl}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => removeAgendaPoint(idx)}
                              className="rounded-lg text-rose-500 hover:bg-rose-50 p-1.5"
                              title="Quitar punto"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={pt.notes || ''}
                          onChange={(e) => updateAgendaPoint(idx, 'notes', e.target.value)}
                          placeholder="Notas, observaciones o cambios acordados sobre este punto..."
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: GRABADORA PRESENCIAL E IA */}
            {editorTab === 'grabacion' && (
              <div className="space-y-4">
                <MeetingAudioRecorder
                  meetingTitle={editingMinute.title}
                  portalSettings={portalSettings}
                  onTranscriptAppended={(blockText) => {
                    setEditingMinute((prev) => ({
                      ...prev,
                      transcriptText: prev.transcriptText
                        ? `${prev.transcriptText}\n\n${blockText}`
                        : blockText,
                    }));
                  }}
                  onToast={onToast}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-extrabold text-slate-700 uppercase">
                      Transcripción acumulada (editable)
                    </label>
                    <textarea
                      rows={7}
                      value={editingMinute.transcriptText || ''}
                      onChange={(e) =>
                        setEditingMinute((p) => ({ ...p, transcriptText: e.target.value }))
                      }
                      placeholder="Aquí irán apareciendo los bloques transcritos por Gemini (o puedes pegar una transcripción completa)."
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-xs leading-relaxed"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-extrabold text-slate-700 uppercase">
                      Apuntes rápidos / Observaciones manuales
                    </label>
                    <textarea
                      rows={7}
                      value={editingMinute.manualNotes || ''}
                      onChange={(e) =>
                        setEditingMinute((p) => ({ ...p, manualNotes: e.target.value }))
                      }
                      placeholder="Escribe ideas rápidas o acuerdos clave durante la reunión para que Gemini los integre en la minuta..."
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-xs leading-relaxed"
                    />
                  </div>
                </div>

                {/* Botón principal IA */}
                <div className="rounded-2xl bg-gradient-to-r from-violet-50 via-indigo-50 to-sky-50 border border-violet-200 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-700">
                    <div className="font-black text-slate-900">
                      ¿Listo para armar la Minuta y las Diapositivas?
                    </div>
                    <p className="text-slate-600 mt-0.5">
                      Gemini sintetiza la transcripción + notas + calendario en resumen, acuerdos,
                      necesidades y diapositivas para presentar.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={generatingAi || !appsScriptReady}
                    onClick={handleGenerateMinuteWithAi}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 disabled:opacity-45 text-white px-5 py-2.5 text-xs font-extrabold shadow-sm"
                  >
                    <Wand2 className={`h-4 w-4 ${generatingAi ? 'animate-spin' : ''}`} />
                    <span>
                      {generatingAi
                        ? 'Redactando minuta y presentación...'
                        : 'Generar Minuta + Presentación con Gemini'}
                    </span>
                  </button>
                </div>

                {/* Alternativa manual prompt/JSON */}
                <div>
                  <button
                    type="button"
                    onClick={() => setShowManualAiBox((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800"
                  >
                    {showManualAiBox ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                    <span>Modo alternativo: copiar prompt y pegar JSON manual</span>
                  </button>
                  {showManualAiBox && (
                    <div className="mt-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-[11px] text-slate-600">
                          Copia el prompt, pídelo en Gemini y pega abajo la respuesta JSON:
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
                        value={manualAiJson}
                        onChange={(e) => setManualAiJson(e.target.value)}
                        placeholder='Pega aquí el JSON devuelto ({"executiveSummary": ...})'
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-mono"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handleParseManualAiJson}
                          className="rounded-xl bg-slate-800 text-white px-3.5 py-1.5 text-xs font-extrabold"
                        >
                          Leer propuesta JSON
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: MINUTA, ACUERDOS Y DIAPOSITIVAS */}
            {editorTab === 'minuta' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-extrabold text-slate-700 uppercase">
                    Resumen Ejecutivo de la Reunión
                  </label>
                  <textarea
                    rows={3}
                    value={editingMinute.executiveSummary || ''}
                    onChange={(e) =>
                      setEditingMinute((p) => ({ ...p, executiveSummary: e.target.value }))
                    }
                    placeholder="Resumen general de acuerdos, enfoque pastoral del mes y conclusiones..."
                    className="w-full rounded-2xl border border-slate-200 px-3.5 py-2.5 text-xs leading-relaxed"
                  />
                </div>

                {/* Acuerdos con botón 1-clic a Pendientes */}
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-black uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                      <ListChecks className="h-4 w-4 text-emerald-600" />
                      <span>Acuerdos y Compromisos ({(editingMinute.agreements || []).length})</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {onAddTask &&
                        (editingMinute.agreements || []).some(
                          (agr) =>
                            agr?.title?.trim() &&
                            !agr.sentToTasks &&
                            !findLinkedTask(editingMinute, agr)
                        ) && (
                          <button
                            type="button"
                            onClick={handleSendAllAgreementsToTasks}
                            className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-extrabold shadow-sm"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>
                              Enviar todos a Pendientes (
                              {
                                (editingMinute.agreements || []).filter(
                                  (agr) =>
                                    agr?.title?.trim() &&
                                    !agr.sentToTasks &&
                                    !findLinkedTask(editingMinute, agr)
                                ).length
                              }
                              )
                            </span>
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={addAgreement}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-extrabold"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Agregar acuerdo</span>
                      </button>
                    </div>
                  </div>

                  {(editingMinute.agreements || []).length === 0 ? (
                    <div className="text-xs text-slate-500">
                      Agrega acuerdos manuales o genéralos con Gemini desde la pestaña anterior.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {editingMinute.agreements.map((agr, idx) => (
                        <div
                          key={agr.id || idx}
                          className="rounded-xl bg-white border border-slate-200 p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                        >
                          <div className="sm:col-span-5">
                            <input
                              type="text"
                              value={agr.title}
                              onChange={(e) => updateAgreement(idx, 'title', e.target.value)}
                              placeholder="Acuerdo / tarea..."
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <input
                              type="text"
                              value={agr.responsible || ''}
                              onChange={(e) =>
                                updateAgreement(idx, 'responsible', e.target.value)
                              }
                              placeholder="Responsable"
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <input
                              type="date"
                              value={agr.dueDate || ''}
                              onChange={(e) => updateAgreement(idx, 'dueDate', e.target.value)}
                              className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                            />
                          </div>
                          <div className="sm:col-span-3 flex items-center justify-end gap-1.5">
                            {onAddTask && (() => {
                              const linked = findLinkedTask(editingMinute, agr);
                              const alreadySent = Boolean(agr.sentToTasks || linked);
                              return (
                                <button
                                  type="button"
                                  disabled={alreadySent}
                                  onClick={() => handleSendAgreementToTasks(idx)}
                                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold ${
                                    linked?.done
                                      ? 'bg-emerald-600 text-white'
                                      : alreadySent
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800'
                                  }`}
                                  title="Crear tarea real en Pendientes"
                                >
                                  {linked?.done ? (
                                    <>
                                      <Check className="h-3 w-3" />
                                      <span>Completado</span>
                                    </>
                                  ) : alreadySent ? (
                                    <>
                                      <Check className="h-3 w-3" />
                                      <span>En Pendientes</span>
                                    </>
                                  ) : (
                                    <>
                                      <Send className="h-3 w-3" />
                                      <span>A Pendientes</span>
                                    </>
                                  )}
                                </button>
                              );
                            })()}
                            <button
                              type="button"
                              onClick={() => removeAgreement(idx)}
                              className="rounded-lg text-rose-500 hover:bg-rose-50 p-1.5"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                      Necesidades detectadas (material, personal, presupuesto)
                    </label>
                    <textarea
                      rows={3}
                      value={editingMinute.needsText || ''}
                      onChange={(e) =>
                        setEditingMinute((p) => ({ ...p, needsText: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="space-y-2">
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                        Próxima reunión tentativa
                      </label>
                      <input
                        type="date"
                        value={editingMinute.nextMeetingDate || ''}
                        onChange={(e) =>
                          setEditingMinute((p) => ({ ...p, nextMeetingDate: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                        Temas a retomar en la próxima junta
                      </label>
                      <input
                        type="text"
                        value={editingMinute.nextMeetingFocus || ''}
                        onChange={(e) =>
                          setEditingMinute((p) => ({ ...p, nextMeetingFocus: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Vista previa rápida Presentación + PDF */}
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-indigo-950">
                    <strong>
                      {(editingMinute.slides || []).length > 0
                        ? `${editingMinute.slides.length} diapositiva(s) listas`
                        : 'Diapositivas automáticas desde tu agenda y acuerdos'}
                    </strong>{' '}
                    · Puedes proyectarlas en pantalla completa o imprimir la minuta en PDF.
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setPresentingMinute(editingMinute)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 text-xs font-extrabold"
                    >
                      <MonitorPlay className="h-3.5 w-3.5" />
                      <span>Proyectar Presentación</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openPrintableMeetingMinute(editingMinute)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 px-3.5 py-2 text-xs font-extrabold"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Vista previa / PDF</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Pie del modal */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <div className="text-[11px] text-slate-400">
                Solo visible para Equipo Pastoral (SDB, Coordinación y Auxiliares).
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditingMinute(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-45 text-white px-5 py-2 text-xs font-extrabold shadow-sm"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{saving ? 'Guardando...' : 'Guardar Reunión y Minuta'}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      <MeetingPresentationModal
        open={Boolean(presentingMinute)}
        onClose={() => setPresentingMinute(null)}
        minute={presentingMinute}
        onPrintMinute={openPrintableMeetingMinute}
      />

      {/* MODAL PROCESADOR DE TEXTO / IMPORTAR MINUTA EXISTENTE (.docx / texto) */}
      <Modal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Procesador de Texto · Importar Minuta Existente"
        maxWidth="max-w-4xl"
      >
        <div className="space-y-4">
          <div className="rounded-2xl bg-indigo-50/80 border border-indigo-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-indigo-950 max-w-xl">
              <strong className="font-black">¿Ya tienes minutas en Word o Google Docs?</strong>{' '}
              Sube un archivo <code>.docx</code> / <code>.txt</code> o pega aquí el texto completo
              para editarlo y cargarlo automáticamente al historial privado del equipo.
            </div>
            <div>
              <input
                ref={docFileInputRef}
                type="file"
                accept=".docx,.txt,.md"
                onChange={handleLoadMinuteFile}
                className="hidden"
              />
              <button
                type="button"
                disabled={importingDoc}
                onClick={() => docFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-4 py-2 text-xs font-extrabold shadow-xs"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{importingDoc ? 'Leyendo archivo...' : 'Subir Word (.docx / .txt)'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: '+ Título:', insert: 'Título: ' },
                  { label: '+ Fecha:', insert: 'Fecha: ' },
                  { label: '+ Asistentes:', insert: 'Asistentes: ' },
                  { label: '+ Orden del día:', insert: '\nOrden del día:\n- ' },
                  { label: '+ Acuerdos:', insert: '\nAcuerdos:\n- ' },
                  { label: '+ Necesidades:', insert: '\nNecesidades:\n- ' },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => setImportText((prev) => `${prev}${prev ? '\n' : ''}${chip.insert}`)}
                    className="rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-900 px-2.5 py-1 text-[11px] font-bold transition-colors"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-bold text-slate-400">
                {importText.trim() ? `${importText.trim().split(/\s+/).length} palabras` : '0 palabras'}
              </span>
            </div>

            <textarea
              rows={13}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={`Pega o redacta aquí la minuta completa...\n\nEjemplo:\nReunión Mensual de Pastoral — Noviembre 2026\nFecha: 12 de noviembre de 2026\nAsistentes: P. Paco, Enrique, Liz, Paola\n\nOrden del día:\n- Revisión Posada MJS\n- Permisos de Semana Cultural\n\nAcuerdos:\n- Abrir inscripciones el lunes 16`}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white p-4 text-xs sm:text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-pastoral/20"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setImportText('');
                setImportFileName('');
              }}
              className="rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 px-3 py-2"
            >
              Limpiar texto
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={importingDoc || !importText.trim()}
                onClick={() => handleApplyImportedText({ runGemini: false })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-45 text-white px-4 py-2 text-xs font-extrabold"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Extraer directo al editor</span>
              </button>
              <button
                type="button"
                disabled={importingDoc || generatingAi || !importText.trim() || !appsScriptReady}
                onClick={() => handleApplyImportedText({ runGemini: true })}
                title={
                  appsScriptReady
                    ? 'Extrae el texto y usa Gemini para redactar resumen, acuerdos y diapositivas'
                    : 'Requiere Apps Script y Gemini configurados'
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 disabled:opacity-45 text-white px-4 py-2 text-xs font-extrabold shadow-xs"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>Importar + organizar con Gemini</span>
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
