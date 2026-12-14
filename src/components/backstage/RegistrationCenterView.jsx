import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ClipboardList,
  RefreshCw,
  Download,
  Printer,
  Plus,
  QrCode,
  Trash2,
  Search,
  CheckCircle2,
  Circle,
  FileCheck2,
  BadgeDollarSign,
  Phone,
  AlertTriangle,
  Users,
  Sparkles,
  Lock,
  ScanLine,
  X,
  Car,
  MessageCircle,
  Archive,
  ArchiveRestore,
} from 'lucide-react';
import {
  registrationService,
  buildPublicPassLink,
  REGISTRATION_LEVEL_OPTIONS,
  REGISTRATION_MJS_OPTIONS,
} from '../../services/registrationService';
import { buildTransportPermitLink } from '../../services/transportPermitService';
import { automationService } from '../../services/automationService';
import { authService } from '../../services/authService';
import { passLookupService } from '../../services/passLookupService';
import {
  gateManifestService,
  buildManifestGateLink,
} from '../../services/gateManifestService';
import { PLANTELES, PLANTEL_BADGE_STYLES } from '../../constants/config';
import { Modal } from '../common/Modal';
import { AccessPassScannerModal } from './AccessPassScannerModal';
import { TransportPermitsPanel } from './TransportPermitsPanel';

export function RegistrationCenterView({
  unifiedEvents = [],
  customRegistrations = [],
  eventRegistrationConfigs = {},
  portalSettings = null,
  onSavePortalSettings,
  initialEventId = '',
  onClearInitialEvent,
  canManageAll = false,
  restrictedPlantel = null,
  onCreateCustomRegistration,
  onDeleteCustomRegistration,
  onDeleteEventRegistration,
  onOpenRegistration,
  onPrintAttendanceList,
  onToast,
}) {
  const [centerTab, setCenterTab] = useState('inscripciones'); // 'inscripciones' | 'traslados'
  const [showArchivedEvents, setShowArchivedEvents] = useState(false);
  const [targetPermitCampaignId, setTargetPermitCampaignId] = useState('');
  const [masterPinOpen, setMasterPinOpen] = useState(false);
  const [masterPinDraft, setMasterPinDraft] = useState(() => portalSettings?.masterGatePin || '');
  const [rebuildingLookup, setRebuildingLookup] = useState(false);
  const [rebuildProgress, setRebuildProgress] = useState(null);
  const [publishingAccessManifestId, setPublishingAccessManifestId] = useState('');
  const selectedSectionRef = useRef(null);
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [eventFilter, setEventFilter] = useState(initialEventId || '');
  const [plantelFilter, setPlantelFilter] = useState(restrictedPlantel || 'Todos');
  const [levelFilter, setLevelFilter] = useState('Todos');
  const [mjsFilter, setMjsFilter] = useState('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingId, setUpdatingId] = useState('');

  // Modal protegido con contraseña para eliminar toda una inscripción y sus registros
  const [deleteTargetEvent, setDeleteTargetEvent] = useState(null);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deletingEvent, setDeletingEvent] = useState(false);

  // Modal Escáner de Control de Acceso en Puerta
  const [scannerTarget, setScannerTarget] = useState(null); // { event, config }

  // Modal para crear Inscripción Libre / Institucional (sin calendario)
  const [newOpen, setNewOpen] = useState(false);
  const [newForm, setNewForm] = useState({
    title: '',
    plantel: restrictedPlantel || 'General',
    date: new Date().toISOString().slice(0, 10),
    location: '',
  });

  const loadRegistrations = async () => {
    setLoading(true);
    try {
      const list = await registrationService.listAllRegistrations();
      setRegistrations(list);
    } catch (err) {
      console.warn('No se pudieron cargar las inscripciones:', err);
      if (onToast) {
        onToast(
          'No se pudieron leer las inscripciones. Verifica las reglas de Firestore para la colección "registrations".',
          'error'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRegistrations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRebuildPassLookup = async () => {
    if (!canManageAll || rebuildingLookup) return;
    setRebuildingLookup(true);
    setRebuildProgress({ processed: 0, totalRecords: 0 });
    try {
      const res = await passLookupService.rebuildPassLookupIndex({
        onProgress: (p) => setRebuildProgress(p),
      });
      onToast?.(
        `Índice de Mis pases actualizado: ${res.createdEntries} entrada(s) nuevas (${res.totalRecords} registros revisados, ${res.skippedExisting} ya existían).`,
        'success'
      );
    } catch (err) {
      console.error('Error reconstruyendo índice passLookup:', err);
      onToast?.('No se pudo reconstruir el índice de Mis pases.', 'error');
    } finally {
      setRebuildingLookup(false);
      setRebuildProgress(null);
    }
  };

  const handlePublishAccessPassManifest = async (ev, cfg, { regenerate = false } = {}) => {
    if (!ev?.id || !onSavePortalSettings) return;
    setPublishingAccessManifestId(ev.id);
    try {
      const existingToken = portalSettings?.accessPassManifestTokens?.[ev.id] || '';
      const eventRegs = registrations.filter(
        (r) =>
          (r.eventId === ev.id || (ev.linkedQuickEventId && r.eventId === ev.linkedQuickEventId)) &&
          r.approvalStatus !== 'rejected'
      );
      const res = await gateManifestService.publishManifest({
        existingToken,
        forceNewToken: regenerate,
        kind: 'access_pass',
        scopeId: ev.id,
        eventTitle: ev.title || 'Evento ESFER',
        sessions: cfg?.accessPass?.sessions || [],
        entries: eventRegs,
      });
      onSavePortalSettings({
        ...(portalSettings || {}),
        accessPassManifestTokens: {
          ...(portalSettings?.accessPassManifestTokens || {}),
          [ev.id]: res.token,
        },
      });
      const url = buildManifestGateLink(res.token);
      navigator.clipboard?.writeText(url).catch(() => {});
      onToast?.(
        regenerate
          ? `Nuevo enlace secreto de puerta generado y copiado (${res.totalEntries} pases). El anterior fue invalidado.`
          : `Lista de puerta actualizada (${res.totalEntries} pases) y enlace copiado.`,
        'success'
      );
    } catch (err) {
      console.error('Error publicando manifiesto de pases:', err);
      onToast?.('No se pudo generar el enlace secreto de puerta.', 'error');
    } finally {
      setPublishingAccessManifestId('');
    }
  };

  const allKnownEvents = useMemo(
    () => [...unifiedEvents, ...customRegistrations],
    [unifiedEvents, customRegistrations]
  );

  // Eventos con inscripción activa, configurada o con inscritos ya registrados
  const configuredEvents = useMemo(() => {
    const regEventIds = new Set(registrations.map((r) => r.eventId).filter(Boolean));
    const known = allKnownEvents.filter(
      (ev) =>
        Boolean(eventRegistrationConfigs[ev.id]) ||
        Boolean(ev.linkedQuickEventId && eventRegistrationConfigs[ev.linkedQuickEventId]) ||
        regEventIds.has(ev.id) ||
        (ev.linkedQuickEventId && regEventIds.has(ev.linkedQuickEventId))
    );
    const knownIds = new Set(
      known.flatMap((ev) => [ev.id, ev.linkedQuickEventId].filter(Boolean))
    );
    const orphanMap = new Map();
    registrations.forEach((r) => {
      if (r.eventId && !knownIds.has(r.eventId) && !orphanMap.has(r.eventId)) {
        orphanMap.set(r.eventId, {
          id: r.eventId,
          title: r.eventTitle || r.eventId,
          date: r.eventDate || '',
          plantel: r.eventPlantel || 'General',
        });
      }
    });
    return [...known, ...Array.from(orphanMap.values())];
  }, [allKnownEvents, eventRegistrationConfigs, registrations]);

  const archivedRegsMap = portalSettings?.archivedRegistrations || {};
  const isEventArchived = (ev) =>
    Boolean(
      ev &&
        (archivedRegsMap[ev.id] ||
          (ev.linkedQuickEventId && archivedRegsMap[ev.linkedQuickEventId]))
    );

  const activeConfiguredEvents = useMemo(
    () => configuredEvents.filter((ev) => !isEventArchived(ev)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [configuredEvents, portalSettings]
  );

  const archivedConfiguredEvents = useMemo(
    () => configuredEvents.filter((ev) => isEventArchived(ev)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [configuredEvents, portalSettings]
  );

  const visibleConfiguredEvents = showArchivedEvents
    ? archivedConfiguredEvents
    : activeConfiguredEvents;

  useEffect(() => {
    if (initialEventId) {
      const targetEv = configuredEvents.find((e) => e.id === initialEventId);
      if (targetEv && isEventArchived(targetEv)) {
        setShowArchivedEvents(true);
      }
      setEventFilter(initialEventId);
      if (onClearInitialEvent) onClearInitialEvent();
      setTimeout(() => {
        selectedSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEventId, onClearInitialEvent, configuredEvents]);

  const handleToggleArchiveEvent = (ev) => {
    if (!ev?.id || !onSavePortalSettings) return;
    const currentlyArchived = isEventArchived(ev);
    const nextMap = { ...(portalSettings?.archivedRegistrations || {}) };
    if (currentlyArchived) {
      delete nextMap[ev.id];
      if (ev.linkedQuickEventId) delete nextMap[ev.linkedQuickEventId];
    } else {
      const nowIso = new Date().toISOString();
      nextMap[ev.id] = nowIso;
      if (ev.linkedQuickEventId) nextMap[ev.linkedQuickEventId] = nowIso;
    }
    onSavePortalSettings({
      ...(portalSettings || {}),
      archivedRegistrations: nextMap,
    });
    if (!currentlyArchived && eventFilter === ev.id) {
      setEventFilter('');
    }
    onToast?.(
      currentlyArchived
        ? `"${ev.title}" restaurado a inscripciones activas`
        : `"${ev.title}" archivado (disponible en Archivados)`,
      currentlyArchived ? 'success' : 'info'
    );
  };

  // Respuestas visibles (si es Auxiliar, solo su plantel)
  const scopedRegistrations = useMemo(() => {
    if (!restrictedPlantel) return registrations;
    return registrations.filter(
      (r) => r.plantel === restrictedPlantel || r.eventPlantel === restrictedPlantel
    );
  }, [registrations, restrictedPlantel]);

  const distinctEvents = useMemo(() => {
    const map = new Map();
    configuredEvents.forEach((ev) => {
      map.set(ev.id, { id: ev.id, title: ev.title, date: ev.date || '', plantel: ev.plantel || 'General' });
    });
    scopedRegistrations.forEach((r) => {
      if (r.eventId && !map.has(r.eventId)) {
        map.set(r.eventId, {
          id: r.eventId,
          title: r.eventTitle || r.eventId,
          date: r.eventDate || '',
          plantel: r.eventPlantel || 'General',
        });
      }
    });
    return Array.from(map.values());
  }, [configuredEvents, scopedRegistrations]);

  const selectedEventObj = useMemo(() => {
    if (!eventFilter || eventFilter === 'Todos') return null;
    return (
      configuredEvents.find((e) => e.id === eventFilter) ||
      distinctEvents.find((e) => e.id === eventFilter) ||
      null
    );
  }, [eventFilter, configuredEvents, distinctEvents]);

  const handleSelectEvent = (evId) => {
    setEventFilter(evId);
    setSearchQuery('');
    if (!restrictedPlantel) setPlantelFilter('Todos');
    setLevelFilter('Todos');
    setMjsFilter('Todos');
    if (evId) {
      setTimeout(() => {
        selectedSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const filteredRegistrations = useMemo(() => {
    if (!eventFilter) return [];
    const q = searchQuery.trim().toLowerCase();
    const selectedEvObj =
      eventFilter !== 'Todos' ? configuredEvents.find((e) => e.id === eventFilter) : null;
    return scopedRegistrations.filter((r) => {
      if (eventFilter !== 'Todos') {
        const matchesEvent =
          r.eventId === eventFilter ||
          (selectedEvObj?.linkedQuickEventId && r.eventId === selectedEvObj.linkedQuickEventId);
        if (!matchesEvent) return false;
      } else {
        const regArchived = Boolean(archivedRegsMap[r.eventId]);
        if (regArchived !== showArchivedEvents) return false;
      }
      if (plantelFilter !== 'Todos' && r.plantel !== plantelFilter) return false;
      if (levelFilter !== 'Todos' && r.level !== levelFilter) return false;
      if (mjsFilter !== 'Todos' && r.mjsGroup !== mjsFilter) return false;
      if (q) {
        const normQ = q.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const hay = [
          r.fullName,
          r.studentName,
          r.passCode,
          r.visitorType,
          r.gradeGroup,
          r.phone,
          r.email,
          r.mjsGroup,
          r.eventTitle,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        if (!hay.includes(normQ)) return false;
      }
      return true;
    });
  }, [
    scopedRegistrations,
    configuredEvents,
    eventFilter,
    archivedRegsMap,
    showArchivedEvents,
    plantelFilter,
    levelFilter,
    mjsFilter,
    searchQuery,
  ]);

  const attendedCount = useMemo(
    () => filteredRegistrations.filter((r) => r.attended).length,
    [filteredRegistrations]
  );

  const activeConfig =
    eventFilter && eventFilter !== 'Todos'
      ? eventRegistrationConfigs[eventFilter] ||
        (selectedEventObj?.linkedQuickEventId
          ? eventRegistrationConfigs[selectedEventObj.linkedQuickEventId]
          : null)
      : null;
  const showPermissionCol =
    Boolean(activeConfig?.fields?.trackPermission) ||
    filteredRegistrations.some((r) => r.permissionSigned);
  const showPaymentCol =
    Boolean(activeConfig?.fields?.trackPayment) ||
    filteredRegistrations.some((r) => r.paid);

  const handleToggleFlag = async (reg, field) => {
    const nextVal = !reg[field];
    setUpdatingId(`${reg.id}-${field}`);
    // Optimistic UI update
    setRegistrations((prev) =>
      prev.map((item) => (item.id === reg.id ? { ...item, [field]: nextVal } : item))
    );
    try {
      await registrationService.updateRegistration(reg.id, { [field]: nextVal });
    } catch (err) {
      console.error(err);
      // Rollback
      setRegistrations((prev) =>
        prev.map((item) => (item.id === reg.id ? { ...item, [field]: !nextVal } : item))
      );
      if (onToast) onToast('No se pudo actualizar el registro en Firestore.', 'error');
    } finally {
      setUpdatingId('');
    }
  };

  const handleDeleteReg = async (reg) => {
    if (!window.confirm(`¿Eliminar la inscripción de "${reg.fullName}"?`)) return;
    try {
      await registrationService.deleteRegistration(reg.id);
      setRegistrations((prev) => prev.filter((item) => item.id !== reg.id));
      if (onToast) onToast('Inscripción eliminada', 'info');
    } catch (err) {
      console.error(err);
      if (onToast) onToast('No se pudo eliminar la inscripción.', 'error');
    }
  };

  const handleConfirmDeleteEventRegistration = async (e) => {
    e.preventDefault();
    if (!deleteTargetEvent) return;
    setDeleteError('');
    setDeletingEvent(true);
    try {
      await authService.verifyCurrentPassword(confirmPassword);

      const toDelete = registrations.filter((r) => r.eventId === deleteTargetEvent.id);
      for (const item of toDelete) {
        await registrationService.deleteRegistration(item.id);
      }

      setRegistrations((prev) => prev.filter((r) => r.eventId !== deleteTargetEvent.id));
      if (onDeleteEventRegistration) {
        onDeleteEventRegistration(deleteTargetEvent.id);
      } else if (deleteTargetEvent.source === 'custom-reg' && onDeleteCustomRegistration) {
        onDeleteCustomRegistration(deleteTargetEvent.id);
      }
      if (eventFilter === deleteTargetEvent.id) {
        setEventFilter('Todos');
      }
      setDeleteTargetEvent(null);
      setConfirmPassword('');
      if (onToast) {
        onToast(
          `Inscripción de "${deleteTargetEvent.title}" eliminada (${toDelete.length} registro(s) borrados)`,
          'info'
        );
      }
    } catch (err) {
      setDeleteError(err?.message || 'No se pudo eliminar la inscripción.');
    } finally {
      setDeletingEvent(false);
    }
  };

  const handleCreateCustom = (e) => {
    e.preventDefault();
    if (!newForm.title.trim() || !onCreateCustomRegistration) return;
    const created = onCreateCustomRegistration({
      title: newForm.title.trim(),
      plantel: newForm.plantel || 'General',
      date: newForm.date || '',
      location: newForm.location.trim(),
    });
    setNewOpen(false);
    setNewForm({
      title: '',
      plantel: restrictedPlantel || 'General',
      date: new Date().toISOString().slice(0, 10),
      location: '',
    });
    if (created && onOpenRegistration) {
      onOpenRegistration(created);
    }
  };

  const exportCsv = () => {
    const headers = [
      'Fecha registro',
      'Evento',
      'Nombre completo',
      'Edad',
      'Plantel',
      'Perfil',
      'Nivel educativo',
      'Grado y Grupo',
      'Asociación MJS',
      'Teléfono',
      'Correo',
      'Contacto emergencia',
      'Tel. emergencia',
      'Indicaciones médicas',
      'Talla playera',
      'Asistió',
      'Permiso firmado',
      'Cuota / Pago',
      'Folio Pase',
      'Tipo Visitante',
      'Alumno',
      'Parentesco',
      'Eventos Autorizados',
      'Estatus Aprobación',
      'Respuestas extra',
    ];
    const rows = filteredRegistrations.map((r) => {
      const extras = (r.customAnswers || [])
        .map((c) => `${c.label}: ${c.value}`)
        .join(' | ');
      return [
        r.registeredAt || '',
        r.eventTitle || '',
        r.fullName || '',
        r.age || '',
        r.plantel || '',
        r.audience || '',
        r.level || '',
        r.gradeGroup || '',
        r.mjsGroup || '',
        r.phone || '',
        r.email || '',
        r.emergencyContact || '',
        r.emergencyPhone || '',
        r.medicalNotes || '',
        r.shirtSize || '',
        r.attended ? 'Sí' : 'No',
        r.permissionSigned ? 'Sí' : 'No',
        r.paid ? 'Sí' : 'No',
        r.passCode || '',
        r.visitorType || '',
        r.studentName || '',
        r.visitorRelationship || '',
        (r.allowedSessionLabels || []).join(' | '),
        r.approvalStatus || '',
        extras,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',');
    });
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inscripciones-pastoral-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    if (onToast) onToast('Lista exportada a CSV para Excel');
  };

  const pendingApprovalPasses = useMemo(() => {
    const source = eventFilter ? filteredRegistrations : scopedRegistrations;
    return source.filter((r) => r.approvalStatus === 'pending');
  }, [eventFilter, filteredRegistrations, scopedRegistrations]);

  const passesByStudent = useMemo(() => {
    const map = new Map();
    filteredRegistrations.forEach((r) => {
      if (!r.isAccessPass || !r.studentName || r.approvalStatus === 'rejected') return;
      const key =
        r.studentValidationKey ||
        `${String(r.studentName).trim().toLowerCase()}|${String(r.plantel || '').trim().toLowerCase()}`;
      if (!map.has(key)) {
        const cfg = eventRegistrationConfigs[r.eventId];
        map.set(key, {
          key,
          studentName: r.studentName,
          plantel: r.plantel || '',
          gradeGroup: r.gradeGroup || '',
          maxPasses: Number(cfg?.accessPass?.maxPassesPerStudent || 0),
          passes: [],
        });
      }
      map.get(key).passes.push(r);
    });
    return Array.from(map.values()).sort(
      (a, b) => b.passes.length - a.passes.length || a.studentName.localeCompare(b.studentName)
    );
  }, [filteredRegistrations, eventRegistrationConfigs]);

  const handleSetPassApproval = async (reg, nextStatus) => {
    setUpdatingId(reg.id);
    try {
      await registrationService.updateRegistration(reg.id, { approvalStatus: nextStatus });
      setRegistrations((prev) =>
        prev.map((r) => (r.id === reg.id ? { ...r, approvalStatus: nextStatus } : r))
      );

      if (nextStatus === 'approved') {
        const passUrl = buildPublicPassLink(reg.id);
        let emailSent = false;
        if (reg.email && automationService.isConfigured(portalSettings)) {
          try {
            await automationService.sendRegistrationConfirmation(portalSettings, {
              event: {
                id: reg.eventId || '',
                title: `${reg.eventTitle || 'Evento ESFER'} · ¡Pase Aprobado! (${reg.passCode || ''})`,
                date: reg.eventDate || '',
                startTime: '',
                endTime: '',
                location: `Descarga tu Pase Digital con QR aquí: ${passUrl}`,
                plantel: reg.plantel || 'General',
              },
              registration: {
                ...reg,
                fullName: reg.fullName || '',
                email: reg.email,
                customAnswers: [
                  { id: 'folio', label: 'Folio del Pase', value: reg.passCode || '' },
                  { id: 'enlace', label: 'Enlace para descargar tu Pase Digital', value: passUrl },
                  { id: 'wallet', label: 'Todos tus pases vigentes (Mis Pases)', value: `${window.location.origin}/#mis-pases` },
                ],
              },
              config: {
                instructions: `¡Tu pase de acceso ha sido aprobado! Abre el siguiente enlace para ver y guardar tu Pase Digital con QR: ${passUrl} — También puedes consultar todos tus pases en cualquier momento en ${window.location.origin}/#mis-pases`,
              },
            });
            emailSent = true;
          } catch (mailErr) {
            console.warn('No se pudo enviar correo de aprobación del pase:', mailErr);
          }
        }
        onToast?.(
          emailSent
            ? `Pase de ${reg.fullName} aprobado y enviado por correo a ${reg.email}`
            : `Pase de ${reg.fullName} aprobado (${reg.passCode || ''})`,
          'success'
        );
      } else {
        onToast?.(`Pase de ${reg.fullName} rechazado`, 'info');
      }
    } catch {
      onToast?.('No se pudo actualizar el estatus del pase.', 'error');
    } finally {
      setUpdatingId('');
    }
  };

  const handlePrintList = () => {
    if (!onPrintAttendanceList || filteredRegistrations.length === 0) return;
    const selectedEv = distinctEvents.find((e) => e.id === eventFilter);
    const filterParts = [];
    if (plantelFilter !== 'Todos') filterParts.push(`Plantel: ${plantelFilter}`);
    if (levelFilter !== 'Todos') filterParts.push(`Nivel: ${levelFilter}`);
    if (mjsFilter !== 'Todos') filterParts.push(`MJS: ${mjsFilter}`);

    onPrintAttendanceList({
      title: selectedEv ? selectedEv.title : 'Lista Consolidada de Inscripciones',
      date: selectedEv?.date || '',
      plantel: selectedEv?.plantel || (plantelFilter === 'Todos' ? 'Todos los planteles' : plantelFilter),
      registrations: filteredRegistrations,
      trackPermission: showPermissionCol,
      trackPayment: showPaymentCol,
      filterNote: filterParts.join(' · '),
    });
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-pastoral">
            Registro de Participantes y Pase de Lista
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
            Centro de Inscripciones
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Administra inscritos por evento, controla cupos, pasa lista en vivo desde tu celular y
            exporta listas para imprimir o Excel.
          </p>
        </div>

        {centerTab === 'inscripciones' && onCreateCustomRegistration && (
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white px-4 py-2.5 text-xs sm:text-sm font-extrabold shadow-sm self-start"
          >
            <Plus className="h-4 w-4" />
            <span>Nueva Inscripción Libre</span>
          </button>
        )}
      </div>

      {/* Selector de sección principal + Acceso Universal NFC (#puerta) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl bg-white border border-slate-200/90 p-1.5 shadow-sm">
          <button
            type="button"
            onClick={() => setCenterTab('inscripciones')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition ${
              centerTab === 'inscripciones'
                ? 'bg-pastoral text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            <span>Inscripciones y Pases</span>
          </button>
          <button
            type="button"
            onClick={() => setCenterTab('traslados')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition ${
              centerTab === 'traslados'
                ? 'bg-indigo-700 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FileCheck2 className="h-4 w-4" />
            <span>Permisos</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const url = `${window.location.origin}/#puerta`;
              navigator.clipboard?.writeText(url);
              onToast?.('Enlace fijo de Escáner Universal (#puerta) copiado para tus tarjetas NFC');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-extrabold shadow-sm"
            title="Copia la URL fija para grabar en tus tarjetas NFC"
          >
            <ScanLine className="h-3.5 w-3.5 text-pastoral-gold" />
            <span>Copiar enlace NFC (#puerta)</span>
          </button>
          <a
            href={`${window.location.origin}/#puerta`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 px-3 py-2 text-xs font-bold"
          >
            <span>Abrir #puerta</span>
          </a>
          {onSavePortalSettings && (
            <button
              type="button"
              onClick={() => {
                setMasterPinDraft(portalSettings?.masterGatePin || '');
                setMasterPinOpen((v) => !v);
              }}
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-extrabold ${
                portalSettings?.masterGatePin
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
              title="Configura un PIN Maestro para desbloquear cualquier evento desde #puerta"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>
                {portalSettings?.masterGatePin
                  ? `PIN Puerta: ${portalSettings.masterGatePin}`
                  : 'Configurar PIN Puerta'}
              </span>
            </button>
          )}
          {canManageAll && (
            <button
              type="button"
              disabled={rebuildingLookup}
              onClick={handleRebuildPassLookup}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 disabled:opacity-60 px-3 py-2 text-xs font-extrabold"
              title="Genera las entradas faltantes en el índice seguro de Mis pases para registros anteriores"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${rebuildingLookup ? 'animate-spin' : ''}`} />
              <span>
                {rebuildingLookup
                  ? `Reconstruyendo (${rebuildProgress?.processed || 0}/${rebuildProgress?.totalRecords || '...'})`
                  : 'Reconstruir índice de Mis pases'}
              </span>
            </button>
          )}
        </div>
      </div>

      {masterPinOpen && onSavePortalSettings && (
        <div className="rounded-2xl bg-indigo-50/80 border border-indigo-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-black text-indigo-950">
              PIN Maestro del Escáner Universal (#puerta)
            </div>
            <p className="text-[11px] text-indigo-900/80">
              Con este PIN podrás abrir el escáner de cualquier evento activo desde tus tarjetas NFC
              en <span className="font-mono font-bold">{window.location.origin}/#puerta</span>.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={masterPinDraft}
              onChange={(e) => setMasterPinDraft(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
              placeholder="Ej. 2027"
              className="w-28 rounded-xl border border-indigo-300 bg-white px-3 py-2 text-xs font-mono font-black text-center"
            />
            <button
              type="button"
              onClick={() => {
                onSavePortalSettings({
                  ...(portalSettings || {}),
                  masterGatePin: masterPinDraft.trim(),
                });
                setMasterPinOpen(false);
                onToast?.(
                  masterPinDraft.trim()
                    ? `PIN Maestro de Puerta guardado (${masterPinDraft.trim()})`
                    : 'PIN Maestro de Puerta eliminado'
                );
              }}
              className="rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-3.5 py-2 text-xs font-extrabold"
            >
              Guardar PIN
            </button>
          </div>
        </div>
      )}

      {centerTab === 'traslados' ? (
        <TransportPermitsPanel
          portalSettings={portalSettings}
          onSavePortalSettings={onSavePortalSettings}
          initialCampaignId={targetPermitCampaignId}
          registrations={scopedRegistrations}
          eventRegistrationConfigs={eventRegistrationConfigs}
          configuredEvents={configuredEvents}
          onToast={onToast}
        />
      ) : (
        <>
          {/* Bandeja de Pases Pendientes de Aprobación (exalumnos o excepciones manuales) */}
      {pendingApprovalPasses.length > 0 && (
        <section className="rounded-3xl bg-amber-50/80 border-2 border-amber-300 p-4 sm:p-5 shadow-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-black text-amber-950 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <span>Pases pendientes de aprobación ({pendingApprovalPasses.length})</span>
              </h2>
              <p className="text-xs text-amber-900/80">
                Mientras no se aprueben, el Escáner de Puerta los bloqueará automáticamente.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {pendingApprovalPasses.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl bg-white border border-amber-200 p-3.5 space-y-2.5 shadow-xs"
              >
                <div className="flex items-start gap-2.5">
                  {r.photoDataUrl && (
                    <img
                      src={r.photoDataUrl}
                      alt={r.fullName}
                      className="h-12 w-12 rounded-xl object-cover shrink-0 border border-amber-200"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-black">
                        {r.visitorType || r.audience}
                      </span>
                      {r.passCode && (
                        <span className="text-[10px] font-mono font-bold text-slate-500">
                          {r.passCode}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-black text-slate-900 truncate mt-0.5">
                      {r.fullName}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-500">
                      {r.studentName
                        ? `${r.visitorRelationship || 'Familiar'} de ${r.studentName} (${r.plantel} ${r.gradeGroup || ''})`
                        : r.alumniGeneration
                          ? `Gen. ${r.alumniGeneration} · ${r.plantel}`
                          : r.plantel}
                    </div>
                    {r.reviewReason && (
                      <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        <span>{r.reviewReason}</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={updatingId === r.id}
                    onClick={() => handleSetPassApproval(r, 'approved')}
                    className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold py-1.5"
                  >
                    ✓ Aprobar pase
                  </button>
                  <button
                    type="button"
                    disabled={updatingId === r.id}
                    onClick={() => handleSetPassApproval(r, 'rejected')}
                    className="rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-xs font-bold px-3 py-1.5 transition-colors"
                  >
                    Rechazar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Eventos con inscripción configurada + Histórico */}
      {configuredEvents.length > 0 && (
        <section className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-black text-pastoral-deep">
                {showArchivedEvents
                  ? `Histórico · Inscripciones Archivadas (${archivedConfiguredEvents.length})`
                  : `Eventos con Registro Configurado (${activeConfiguredEvents.length})`}
              </h2>
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200/80">
                <button
                  type="button"
                  onClick={() => {
                    setShowArchivedEvents(false);
                    setEventFilter('');
                  }}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                    !showArchivedEvents
                      ? 'bg-white text-pastoral-deep shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Activos ({activeConfiguredEvents.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowArchivedEvents(true);
                    setEventFilter('');
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                    showArchivedEvents
                      ? 'bg-slate-800 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Archive className="h-3 w-3" />
                  <span>Archivados ({archivedConfiguredEvents.length})</span>
                </button>
              </div>
            </div>
            <span className="text-xs font-semibold text-slate-400">
              Haz clic en un evento para filtrar su lista
            </span>
          </div>

          {visibleConfiguredEvents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center space-y-2">
              <p className="text-xs sm:text-sm font-bold text-slate-600">
                {showArchivedEvents
                  ? 'Aún no hay inscripciones archivadas.'
                  : 'No hay eventos de inscripción activos mostrados.'}
              </p>
              {!showArchivedEvents && archivedConfiguredEvents.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowArchivedEvents(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 px-3 py-1.5 text-xs font-extrabold text-slate-700"
                >
                  <Archive className="h-3.5 w-3.5" />
                  <span>Ver {archivedConfiguredEvents.length} archivado(s)</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleConfiguredEvents.map((ev) => {
                const archived = isEventArchived(ev);
                const cfg =
                  eventRegistrationConfigs[ev.id] ||
                  (ev.linkedQuickEventId ? eventRegistrationConfigs[ev.linkedQuickEventId] : null);
                const count = scopedRegistrations.filter(
                  (r) =>
                    r.eventId === ev.id ||
                    (ev.linkedQuickEventId && r.eventId === ev.linkedQuickEventId)
                ).length;
                const cap = Number(cfg?.maxCapacity || 0);
                const isSelected = eventFilter === ev.id;
                return (
                  <div
                    key={ev.id}
                    onClick={() => handleSelectEvent(ev.id)}
                    className={`cursor-pointer rounded-2xl border p-3.5 flex flex-col justify-between gap-3 transition-all ${
                      isSelected
                        ? 'bg-pastoral/10 border-pastoral ring-2 ring-pastoral/20 shadow-sm'
                        : 'bg-slate-50 border-slate-200 hover:border-pastoral/50 hover:bg-white'
                    }`}
                  >
                    <div className="text-left min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                              PLANTEL_BADGE_STYLES[ev.plantel] || PLANTEL_BADGE_STYLES.General
                            }`}
                          >
                            {ev.plantel || 'General'}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              archived
                                ? 'bg-amber-100 text-amber-800'
                                : cfg?.enabled
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {archived ? 'Archivado' : cfg?.enabled ? 'Abierta' : 'Cerrada'}
                          </span>
                          <span className="rounded-full bg-pastoral/10 text-pastoral px-2 py-0.5 text-[10px] font-extrabold">
                            {cap > 0 ? `${count} / ${cap}` : `${count} inscritos`}
                          </span>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            isSelected
                              ? 'bg-pastoral text-white'
                              : 'bg-white border border-slate-200 text-slate-500'
                          }`}
                        >
                          {isSelected ? '✓ Seleccionada' : 'Ver lista →'}
                        </span>
                      </div>
                      <div className="text-sm font-extrabold text-slate-900 truncate mt-1.5">
                        {ev.title}
                      </div>
                      {ev.date && (
                        <div className="text-[11px] font-semibold text-slate-400 mt-0.5">
                          {ev.date}
                        </div>
                      )}
                    </div>

                    <div
                      className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-200/70"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        {onOpenRegistration && (
                          <button
                            type="button"
                            onClick={() => onOpenRegistration(ev)}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-[11px] font-extrabold"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            <span>Configurar / QR</span>
                          </button>
                        )}
                        {cfg?.accessPass?.enabled && (
                          <>
                            <button
                              type="button"
                              onClick={() => setScannerTarget({ event: ev, config: cfg })}
                              className="inline-flex items-center gap-1 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-2.5 py-1.5 text-[11px] font-extrabold shadow-xs"
                            >
                              <ScanLine className="h-3.5 w-3.5" />
                              <span>Escáner Puerta</span>
                            </button>
                            <a
                              href={`${window.location.origin}/#guia-familias`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 px-2.5 py-1.5 text-[11px] font-extrabold"
                              title="Abrir Guía para Familias / Guardar PDF"
                            >
                              <FileCheck2 className="h-3.5 w-3.5" />
                              <span>Guía Familias</span>
                            </a>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {onSavePortalSettings && (
                          <button
                            type="button"
                            onClick={() => handleToggleArchiveEvent(ev)}
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                              archived
                                ? 'border-emerald-200 bg-emerald-50 hover:bg-emerald-600 text-emerald-800 hover:text-white'
                                : 'border-amber-200 bg-amber-50 hover:bg-amber-600 text-amber-800 hover:text-white'
                            }`}
                            title={
                              archived
                                ? 'Restaurar inscripción a activas'
                                : 'Archivar inscripción pasada (conserva lista e historial)'
                            }
                          >
                            {archived ? (
                              <ArchiveRestore className="h-3.5 w-3.5" />
                            ) : (
                              <Archive className="h-3.5 w-3.5" />
                            )}
                            <span>{archived ? 'Restaurar' : 'Archivar'}</span>
                          </button>
                        )}
                        {canManageAll && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteTargetEvent({ ...ev, count });
                              setConfirmPassword('');
                              setDeleteError('');
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white px-2.5 py-1.5 text-[11px] font-bold transition-colors"
                            title="Eliminar configuración y todos los inscritos de este evento (requiere contraseña)"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Eliminar</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Encabezado de Actividad Seleccionada */}
      <div ref={selectedSectionRef} className="scroll-mt-4" />
      {eventFilter && (
        <div className="rounded-3xl bg-gradient-to-r from-[#1A235A] to-[#2B3890] text-white p-4 sm:p-5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-pastoral-gold">
              Actividad Seleccionada
            </div>
            <h2 className="text-lg sm:text-xl font-black truncate">
              {eventFilter === 'Todos'
                ? 'Todas las actividades (Vista Consolidada)'
                : selectedEventObj?.title || eventFilter}
            </h2>
            <div className="text-xs text-indigo-100 mt-0.5">
              {eventFilter === 'Todos'
                ? `${filteredRegistrations.length} registro(s) en total`
                : [
                    selectedEventObj?.plantel || 'General',
                    selectedEventObj?.date || '',
                    `${filteredRegistrations.length} inscrito(s)`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeConfig?.linkedPermitCampaignId && (
              <button
                type="button"
                onClick={() => {
                  setTargetPermitCampaignId(activeConfig.linkedPermitCampaignId);
                  setCenterTab('traslados');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral-gold hover:bg-amber-400 text-pastoral-deep px-3 py-2 text-xs font-black shadow-sm"
              >
                <FileCheck2 className="h-3.5 w-3.5" />
                <span>Ver permisos →</span>
              </button>
            )}
            {selectedEventObj && onOpenRegistration && (
              <button
                type="button"
                onClick={() => onOpenRegistration(selectedEventObj)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white px-3 py-2 text-xs font-extrabold"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>Configurar / QR</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleSelectEvent('')}
              className="inline-flex items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white px-3 py-2 text-xs font-bold"
            >
              <X className="h-3.5 w-3.5" />
              <span>Cambiar actividad</span>
            </button>
          </div>
        </div>
      )}

      {/* Resumen de Pases por Alumno */}
      {passesByStudent.length > 0 && (
        <section className="rounded-3xl bg-white border border-indigo-200 p-4 sm:p-5 shadow-card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-black text-pastoral-deep flex items-center gap-2">
                <Users className="h-4 w-4 text-pastoral" />
                <span>Control de Pases por Alumno ({passesByStudent.length} alumno(s))</span>
              </h2>
              <p className="text-xs text-slate-500">
                Haz clic en cualquier alumno para filtrar sus pases familiares en la lista de abajo.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-80 overflow-y-auto pr-1">
            {passesByStudent.map((group) => {
              const atLimit = group.maxPasses > 0 && group.passes.length >= group.maxPasses;
              return (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => setSearchQuery(group.studentName)}
                  className={`text-left rounded-2xl border p-3 space-y-2 transition-all hover:border-pastoral ${
                    atLimit
                      ? 'bg-amber-50/70 border-amber-300'
                      : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 truncate">
                        {group.studentName}
                      </div>
                      <div className="text-[10px] font-bold text-slate-500">
                        {[group.plantel, group.gradeGroup].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-black shrink-0 ${
                        atLimit
                          ? 'bg-amber-500 text-white'
                          : 'bg-pastoral/10 text-pastoral-deep'
                      }`}
                    >
                      {group.maxPasses > 0
                        ? `${group.passes.length} / ${group.maxPasses} pases`
                        : `${group.passes.length} pase(s)`}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {group.passes.map((p) => (
                      <span
                        key={p.id}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold border ${
                          p.attended
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        {p.attended ? '✓ ' : ''}
                        {p.visitorRelationship ? `${p.visitorRelationship}: ` : ''}
                        {p.fullName}
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card">
          <div className="text-xs font-bold text-slate-400 uppercase">Inscritos (filtro actual)</div>
          <div className="text-3xl font-black text-pastoral mt-1">
            {filteredRegistrations.length}
          </div>
        </div>
        <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card">
          <div className="text-xs font-bold text-slate-400 uppercase">Asistencia confirmada</div>
          <div className="text-3xl font-black text-emerald-600 mt-1 flex items-baseline gap-2">
            <span>{attendedCount}</span>
            <span className="text-xs font-bold text-slate-400">
              (
              {filteredRegistrations.length > 0
                ? Math.round((attendedCount / filteredRegistrations.length) * 100)
                : 0}
              %)
            </span>
          </div>
        </div>
        <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card">
          <div className="text-xs font-bold text-slate-400 uppercase">Eventos con inscritos</div>
          <div className="text-3xl font-black text-slate-900 mt-1">{distinctEvents.length}</div>
        </div>
      </div>

      {/* Filtros y acciones */}
      <div className="rounded-3xl bg-white border border-slate-200 p-4 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              name="pastoral-reg-search"
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nombre, alumno, folio, grupo o teléfono..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white pl-9 pr-8 py-2 text-xs font-semibold focus:outline-none focus:border-pastoral"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-600 p-0.5 rounded-md"
                title="Limpiar búsqueda"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadRegistrations}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 text-xs font-bold"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            {onPrintAttendanceList && (
              <button
                type="button"
                onClick={handlePrintList}
                disabled={filteredRegistrations.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral/10 hover:bg-pastoral text-pastoral hover:text-white disabled:opacity-40 px-3.5 py-2 text-xs font-extrabold transition-colors"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Lista PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={exportCsv}
              disabled={filteredRegistrations.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-40 text-white px-3.5 py-2 text-xs font-extrabold shadow-sm"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={eventFilter}
            onChange={(e) => handleSelectEvent(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 max-w-xs"
          >
            <option value="">Selecciona un evento...</option>
            <option value="Todos">Evento: Todos (consolidado)</option>
            {distinctEvents.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>

          {!restrictedPlantel && (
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
          )}

          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
          >
            <option value="Todos">Nivel: Todos</option>
            {REGISTRATION_LEVEL_OPTIONS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>

          <select
            value={mjsFilter}
            onChange={(e) => setMjsFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
          >
            <option value="Todos">MJS: Todas</option>
            {REGISTRATION_MJS_OPTIONS.map((grp) => (
              <option key={grp} value={grp}>
                {grp}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Lista de inscritos y pase de lista en vivo */}
      {!eventFilter ? (
        <div className="rounded-3xl bg-white border border-dashed border-slate-300 p-10 text-center space-y-2">
          <ClipboardList className="h-10 w-10 text-pastoral/50 mx-auto" />
          <h3 className="font-extrabold text-slate-800">
            Selecciona una actividad arriba para ver sus inscritos
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
            Haz clic en cualquiera de las tarjetas de <strong>Eventos con Registro Configurado</strong>{' '}
            para consultar su lista, pasar asistencia, revisar pases por alumno o exportar a Excel.
          </p>
        </div>
      ) : filteredRegistrations.length === 0 ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-2">
          <ClipboardList className="h-10 w-10 text-slate-300 mx-auto" />
          <h3 className="font-extrabold text-slate-800">
            {selectedEventObj
              ? `Sin inscripciones registradas aún en «${selectedEventObj.title}»`
              : 'Sin inscripciones registradas con los filtros actuales'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
            {selectedEventObj
              ? 'Comparte el enlace o QR desde «Configurar / QR» para empezar a recibir registros aquí en tiempo real.'
              : 'Abre cualquier evento en Calendarios o Carta Descriptiva y pulsa Inscripción para activar el formulario, generar su QR y recibir registros aquí en tiempo real.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredRegistrations.map((reg, idx) => (
            <div
              key={reg.id}
              className={`rounded-2xl bg-white border p-4 shadow-card transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                reg.attended ? 'border-emerald-300 bg-emerald-50/30' : 'border-slate-200'
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-black text-slate-400">#{idx + 1}</span>
                  <span className="text-sm font-black text-slate-900">{reg.fullName}</span>
                  {reg.age && (
                    <span className="rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-[10px] font-bold">
                      {reg.age} años
                    </span>
                  )}
                  {reg.plantel && (
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                        PLANTEL_BADGE_STYLES[reg.plantel] || PLANTEL_BADGE_STYLES.General
                      }`}
                    >
                      {reg.plantel}
                    </span>
                  )}
                  {reg.audience && (
                    <span className="rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-bold">
                      {reg.audience}
                    </span>
                  )}
                  {reg.mjsGroup && reg.mjsGroup !== 'No participa' && (
                    <span className="rounded-full bg-indigo-100 text-indigo-800 px-2 py-0.5 text-[10px] font-extrabold">
                      MJS: {reg.mjsGroup}
                    </span>
                  )}
                  {(() => {
                    const linkedCid =
                      eventRegistrationConfigs[reg.eventId]?.linkedPermitCampaignId ||
                      activeConfig?.linkedPermitCampaignId ||
                      '';
                    if (!linkedCid) return null;
                    if (reg.permissionSigned || reg.permitCode) {
                      return (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 text-emerald-800 px-2 py-0.5 text-[10px] font-black">
                          ✓ Permiso firmado{reg.permitCode ? ` · ${reg.permitCode}` : ''}
                        </span>
                      );
                    }
                    return (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 text-amber-900 px-2 py-0.5 text-[10px] font-black">
                        ⏳ Falta firma de permiso
                      </span>
                    );
                  })()}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                  {eventFilter === 'Todos' && (
                    <span className="font-bold text-pastoral">{reg.eventTitle}</span>
                  )}
                  {(reg.level || reg.gradeGroup) && (
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      {[reg.level, reg.gradeGroup].filter(Boolean).join(' · ')}
                    </span>
                  )}
                  {reg.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      {reg.phone}
                    </span>
                  )}
                  {reg.shirtSize && (
                    <span className="font-semibold text-slate-500">Talla {reg.shirtSize}</span>
                  )}
                </div>

                {(reg.emergencyPhone || reg.medicalNotes || (reg.customAnswers || []).length > 0) && (
                  <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                    {reg.emergencyPhone && (
                      <span className="rounded-lg bg-amber-50 border border-amber-200 text-amber-900 px-2 py-0.5 font-semibold">
                        Emergencia: {reg.emergencyContact ? `${reg.emergencyContact} · ` : ''}
                        {reg.emergencyPhone}
                      </span>
                    )}
                    {reg.medicalNotes && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 px-2 py-0.5 font-bold">
                        <AlertTriangle className="h-3 w-3" />
                        {reg.medicalNotes}
                      </span>
                    )}
                    {(reg.customAnswers || [])
                      .filter((c) => c.value)
                      .map((c) => (
                        <span
                          key={c.id}
                          className="rounded-lg bg-slate-100 text-slate-700 px-2 py-0.5 font-semibold"
                        >
                          <strong>{c.label}:</strong> {c.value}
                        </span>
                      ))}
                  </div>
                )}
              </div>

              {/* Controles de pase de lista en vivo */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {reg.isAccessPass && reg.approvalStatus !== 'rejected' && (
                  <a
                    href={buildPublicPassLink(reg.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 px-3 py-2 text-xs font-extrabold transition-colors"
                    title="Abrir o copiar enlace del Pase Digital"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>Ver Pase</span>
                  </a>
                )}
                <button
                  type="button"
                  disabled={updatingId === `${reg.id}-attended`}
                  onClick={() => handleToggleFlag(reg, 'attended')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold border transition-all ${
                    reg.attended
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-emerald-500 hover:text-emerald-700'
                  }`}
                >
                  {reg.attended ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <Circle className="h-4 w-4" />
                  )}
                  <span>{reg.attended ? 'Asistió' : 'Marcar asistencia'}</span>
                </button>

                {(() => {
                  const linkedCid =
                    eventRegistrationConfigs[reg.eventId]?.linkedPermitCampaignId ||
                    activeConfig?.linkedPermitCampaignId ||
                    '';
                  if (!linkedCid || reg.permissionSigned || reg.permitCode) return null;
                  const ageNum = Number(reg.age || 0);
                  const audLow = String(reg.audience || '').toLowerCase();
                  const isAdult =
                    ageNum > 0
                      ? ageNum >= 18
                      : audLow.includes('docente') ||
                        audLow.includes('padre') ||
                        audLow.includes('madre');
                  const link = buildTransportPermitLink(linkedCid, {
                    reg: reg.id,
                    n: reg.fullName || '',
                    a: reg.age || '',
                    p: reg.plantel || '',
                    g: reg.gradeGroup || '',
                    t: isAdult ? 'adult' : 'minor',
                    alg: reg.medicalNotes || '',
                    ec: reg.emergencyContact || '',
                    ep: reg.emergencyPhone || '',
                  });
                  const waText = `Hola, te compartimos el enlace prellenado para firmar el permiso de *${reg.fullName}* para *${reg.eventTitle || selectedEventObj?.title || 'la actividad'}*:\n\n${link}`;
                  const digits = String(reg.emergencyPhone || reg.phone || '').replace(/\D/g, '');
                  const waHref =
                    digits.length === 10
                      ? `https://wa.me/52${digits}?text=${encodeURIComponent(waText)}`
                      : `https://wa.me/?text=${encodeURIComponent(waText)}`;
                  return (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white px-2.5 py-2 text-xs font-extrabold transition-colors"
                      title="Enviar enlace prellenado del permiso por WhatsApp"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Enviar permiso</span>
                    </a>
                  );
                })()}
                {showPermissionCol && (
                  <button
                    type="button"
                    disabled={updatingId === `${reg.id}-permissionSigned`}
                    onClick={() => handleToggleFlag(reg, 'permissionSigned')}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-bold border transition-all ${
                      reg.permissionSigned
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-sky-400'
                    }`}
                  >
                    <FileCheck2 className="h-3.5 w-3.5" />
                    <span>Permiso</span>
                  </button>
                )}

                {showPaymentCol && (
                  <button
                    type="button"
                    disabled={updatingId === `${reg.id}-paid`}
                    onClick={() => handleToggleFlag(reg, 'paid')}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-bold border transition-all ${
                      reg.paid
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-amber-400'
                    }`}
                  >
                    <BadgeDollarSign className="h-3.5 w-3.5" />
                    <span>Cuota</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleDeleteReg(reg)}
                  className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                  title="Eliminar inscripción"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal para crear Inscripción Libre */}
      <Modal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="Nueva Inscripción Libre (Sin calendario)"
        subtitle="Ideal para campañas, grupos MJS, voluntariado o registros independientes"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateCustom} className="space-y-4">
          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
              Nombre del registro o actividad *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={newForm.title}
              onChange={(e) => setNewForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="Ej. Inscripción MJS Ciclo 2026–2027"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-pastoral"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                Plantel
              </label>
              <select
                value={newForm.plantel}
                onChange={(e) => setNewForm((p) => ({ ...p, plantel: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              >
                {PLANTELES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                Fecha de referencia
              </label>
              <input
                type="date"
                value={newForm.date}
                onChange={(e) => setNewForm((p) => ({ ...p, date: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
              Lugar (opcional)
            </label>
            <input
              type="text"
              value={newForm.location}
              onChange={(e) => setNewForm((p) => ({ ...p, location: e.target.value }))}
              placeholder="Ej. Gimnasio Glandorff / Templo San Juan Bosco"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-pastoral"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-5 py-2 text-xs font-extrabold shadow-sm"
            >
              Crear y configurar QR
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal protegido con contraseña para eliminar inscripción completa de un evento */}
      <Modal
        open={Boolean(deleteTargetEvent)}
        onClose={() => !deletingEvent && setDeleteTargetEvent(null)}
        title="Eliminar Inscripción y Registros del Evento"
        subtitle={
          deleteTargetEvent
            ? `${deleteTargetEvent.title} (${deleteTargetEvent.count || 0} inscrito(s))`
            : ''
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmDeleteEventRegistration} className="space-y-4">
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 space-y-1">
            <div className="font-extrabold flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Acción permanente</span>
            </div>
            <p className="leading-relaxed">
              Se eliminará el registro de <strong>{deleteTargetEvent?.title}</strong> junto con sus{' '}
              <strong>{deleteTargetEvent?.count || 0} persona(s) inscrita(s)</strong> en Firebase.
              Esta acción no se puede deshacer.
            </p>
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
              Confirma tu contraseña de Pastoral *
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                autoFocus
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Tu contraseña actual"
                className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>

          {deleteError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700">
              {deleteError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={deletingEvent}
              onClick={() => setDeleteTargetEvent(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={deletingEvent}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white px-4 py-2 text-xs font-extrabold shadow-sm"
            >
              {deletingEvent ? 'Eliminando...' : 'Confirmar eliminación'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Escáner de Control de Acceso en Puerta */}
      <Modal
        open={Boolean(scannerTarget)}
        onClose={() => setScannerTarget(null)}
        title={`Control de Acceso en Puerta · ${scannerTarget?.event?.title || ''}`}
        maxWidth="max-w-3xl"
      >
        {scannerTarget && (
          <div className="space-y-4">
            {onSavePortalSettings && (
              <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-black text-emerald-950">
                      Enlace confidencial para voluntarios sin cuenta (Manifiesto)
                    </div>
                    <p className="text-[11px] text-emerald-900/80">
                      Búsqueda manual segura por nombre o folio sin exponer correos ni fotos hasta escanear.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={publishingAccessManifestId === scannerTarget.event.id}
                      onClick={() =>
                        handlePublishAccessPassManifest(scannerTarget.event, scannerTarget.config, {
                          regenerate: false,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-extrabold px-3 py-1.5 text-[11px]"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${
                          publishingAccessManifestId === scannerTarget.event.id ? 'animate-spin' : ''
                        }`}
                      />
                      <span>
                        {portalSettings?.accessPassManifestTokens?.[scannerTarget.event.id]
                          ? 'Actualizar lista'
                          : 'Generar enlace secreto'}
                      </span>
                    </button>
                    {portalSettings?.accessPassManifestTokens?.[scannerTarget.event.id] && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const url = buildManifestGateLink(
                              portalSettings.accessPassManifestTokens[scannerTarget.event.id]
                            );
                            navigator.clipboard?.writeText(url);
                            onToast?.('Enlace secreto de puerta copiado');
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-white border border-emerald-300 text-emerald-900 font-bold px-2.5 py-1.5 text-[11px]"
                        >
                          <span>Copiar</span>
                        </button>
                        <button
                          type="button"
                          disabled={publishingAccessManifestId === scannerTarget.event.id}
                          onClick={() =>
                            handlePublishAccessPassManifest(
                              scannerTarget.event,
                              scannerTarget.config,
                              { regenerate: true }
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold px-2.5 py-1.5 text-[11px]"
                        >
                          <span>Regenerar</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {portalSettings?.accessPassManifestTokens?.[scannerTarget.event.id] && (
                  <div className="rounded-xl bg-white border border-emerald-200 px-3 py-1.5 text-[11px] font-mono text-emerald-900 truncate">
                    {buildManifestGateLink(
                      portalSettings.accessPassManifestTokens[scannerTarget.event.id]
                    )}
                  </div>
                )}
              </div>
            )}

            <AccessPassScannerModal
              embedded
              open
              event={scannerTarget.event}
              config={scannerTarget.config}
              registrations={registrations.filter(
                (r) =>
                  r.eventId === scannerTarget.event.id ||
                  (scannerTarget.event.linkedQuickEventId &&
                    r.eventId === scannerTarget.event.linkedQuickEventId)
              )}
              onRegistrationUpdated={(updated) => {
                setRegistrations((prev) =>
                  prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r))
                );
              }}
              onToast={onToast}
            />
          </div>
        )}
      </Modal>
        </>
      )}
    </div>
  );
}
