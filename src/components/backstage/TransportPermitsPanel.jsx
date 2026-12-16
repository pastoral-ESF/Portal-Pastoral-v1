import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Car,
  Bus,
  Users,
  Copy,
  MessageCircle,
  ExternalLink,
  RefreshCw,
  Download,
  FileText,
  Printer,
  Trash2,
  ScanLine,
  Search,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  LogIn,
  LogOut,
  Power,
  QrCode,
  Settings2,
  Plus,
  Archive,
  ArchiveRestore,
  Columns3,
  List,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import {
  TransportPassCard,
  openWindshieldPlacardPrint,
} from '../common/TransportPassCard';
import { openSignedTransportLetterPrint } from './PrintableTransportLetter';
import { TransportScannerCore } from './TransportScannerCore';
import {
  transportPermitService,
  TRANSPORT_MODES,
  DEFAULT_TRANSPORT_SETTINGS,
  DEFAULT_RETIRO_CAMPAIGN,
  getAllPermitCampaigns,
  getPermitCampaignId,
  getTransportModeMeta,
  buildTransportPermitLink,
  buildTransportGateLink,
  buildFamilyGuideLink,
  getPermitPermanenceDates,
  formatPermanenceLabel,
} from '../../services/transportPermitService';
import { buildQrImageUrl } from '../../services/evaluationService';
import { automationService } from '../../services/automationService';
import {
  gateManifestService,
  buildManifestGateLink,
} from '../../services/gateManifestService';

function normalizeFolio(val = '') {
  return String(val || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function csvEsc(v) {
  const s = String(v ?? '').replace(/\r?\n/g, ' ');
  return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function TransportPermitsPanel({
  portalSettings = null,
  onSavePortalSettings,
  initialCampaignId = '',
  registrations = [],
  eventRegistrationConfigs = {},
  configuredEvents = [],
  onToast,
}) {
  const [showArchived, setShowArchived] = useState(false);
  const campaigns = useMemo(() => getAllPermitCampaigns(portalSettings), [portalSettings]);
  const activeCampaigns = useMemo(() => campaigns.filter((c) => !c.archived), [campaigns]);
  const archivedCampaigns = useMemo(() => campaigns.filter((c) => Boolean(c.archived)), [campaigns]);
  const visibleCampaigns = showArchived ? archivedCampaigns : activeCampaigns;

  const [selectedCampaignId, setSelectedCampaignId] = useState(
    initialCampaignId || 'semana-cultural'
  );
  useEffect(() => {
    if (initialCampaignId) {
      setSelectedCampaignId(initialCampaignId);
      const target = campaigns.find((c) => c.id === initialCampaignId);
      if (target) setShowArchived(Boolean(target.archived));
    }
  }, [initialCampaignId, campaigns]);
  const settings = useMemo(
    () =>
      visibleCampaigns.find((c) => c.id === selectedCampaignId) ||
      visibleCampaigns[0] ||
      campaigns[0] ||
      DEFAULT_TRANSPORT_SETTINGS,
    [visibleCampaigns, campaigns, selectedCampaignId]
  );
  const isRetiro = settings.templateType === 'retiro';

  const [permits, setPermits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modeFilter, setModeFilter] = useState('Todos');
  const [statusFilter, setStatusFilter] = useState('Todos'); // 'Todos' | 'inside' | 'outside' | 'none'
  const [plantelFilter, setPlantelFilter] = useState('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [permitsLayout, setPermitsLayout] = useState('board'); // 'board' | 'list'
  const [mobileBoardTab, setMobileBoardTab] = useState('none'); // 'none' | 'inside' | 'outside'
  const [updatingId, setUpdatingId] = useState('');
  const [purgingIne, setPurgingIne] = useState(false);

  // Marcado masivo (Salida para todos / Regreso para todos)
  const [bulkDirection, setBulkDirection] = useState(null); // null | 'SALIDA' | 'ENTRADA'
  const [bulkScope, setBulkScope] = useState('pending_step'); // 'pending_step' | 'all_not_in_state'
  const [bulkSendEmail, setBulkSendEmail] = useState(true);
  const [bulkProgress, setBulkProgress] = useState(null); // null | { current, total }

  // Modales
  const [configOpen, setConfigOpen] = useState(false);
  const [draftSettings, setDraftSettings] = useState(settings);
  const [newOpen, setNewOpen] = useState(false);
  const [newDraft, setNewDraft] = useState({ ...DEFAULT_RETIRO_CAMPAIGN });
  const [viewingPass, setViewingPass] = useState(null);
  const [viewingIne, setViewingIne] = useState(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanInput, setScanInput] = useState('');
  const [scanResult, setScanResult] = useState(null);
  const [publishingManifest, setPublishingManifest] = useState(false);
  const scanInputRef = useRef(null);

  const permitUrl = useMemo(() => buildTransportPermitLink(settings.id), [settings.id]);
  const gateUrl = useMemo(() => buildTransportGateLink(settings.id), [settings.id]);
  const whatsappShareUrl = useMemo(() => {
    const msg = isRetiro
      ? `Estimados padres de familia: les compartimos el enlace oficial para llenar y firmar el *Permiso y Carta Responsiva (${settings.eventTitle})*.\n\n${permitUrl}`
      : `Estimados padres de familia: les compartimos el enlace oficial para llenar y firmar el *Permiso de Traslado (${settings.eventTitle})* (Auto propio, Auto de compañero o Transporte escolar).\n\n${permitUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }, [permitUrl, settings.eventTitle, isRetiro]);

  const loadPermits = async () => {
    setLoading(true);
    try {
      const list = await transportPermitService.listAllPermits();
      setPermits(list || []);
    } catch (err) {
      console.error('Error cargando permisos de traslado:', err);
      onToast?.('No se pudieron cargar los permisos de traslado', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPermits();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (scannerOpen) {
      loadPermits();
      setScanResult(null);
      setScanInput('');
      setTimeout(() => scanInputRef.current?.focus(), 180);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scannerOpen]);

  const campaignPermits = useMemo(
    () => permits.filter((p) => getPermitCampaignId(p) === settings.id),
    [permits, settings.id]
  );

  const pendingPermits = useMemo(
    () => campaignPermits.filter((p) => p.approvalStatus === 'pending'),
    [campaignPermits]
  );

  const filtered = useMemo(() => {
    const q = searchQuery
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    return campaignPermits.filter((p) => {
      if (modeFilter !== 'Todos' && p.mode !== modeFilter) return false;
      if (plantelFilter !== 'Todos' && p.plantel !== plantelFilter) return false;
      const lastType = p.lastMovement?.type || '';
      if (statusFilter === 'inside' && lastType !== 'ENTRADA') return false;
      if (statusFilter === 'outside' && lastType !== 'SALIDA') return false;
      if (statusFilter === 'none' && lastType) return false;

      if (q) {
        const hay = [
          p.studentName,
          p.parentName,
          p.permitCode,
          p.plate,
          p.driverName,
          p.gradeGroup,
          p.plantel,
          p.allergies,
          p.authorizedPickup,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [campaignPermits, modeFilter, plantelFilter, statusFilter, searchQuery]);

  const stats = useMemo(() => {
    const approved = campaignPermits.filter((p) => p.approvalStatus !== 'rejected');
    const withAllergies = approved.filter((p) => {
      const a = String(p.allergies || '').trim().toLowerCase();
      return a && a !== 'ninguna' && a !== 'no';
    }).length;
    return {
      total: approved.length,
      ownCar: approved.filter((p) => p.mode === 'own_car').length,
      peerCar: approved.filter((p) => p.mode === 'peer_car').length,
      bus: approved.filter((p) => p.mode === 'bus' || p.retiroTransport === 'bus_esfer').length,
      parents: approved.filter((p) => p.retiroTransport === 'parents').length,
      withAllergies,
      inside: approved.filter((p) => p.lastMovement?.type === 'ENTRADA').length,
      outside: approved.filter((p) => p.lastMovement?.type === 'SALIDA').length,
    };
  }, [campaignPermits]);

  const boardColumns = useMemo(() => {
    const registeredItems = [];
    const insideItems = [];
    const outsideItems = [];
    filtered.forEach((p) => {
      const t = p.lastMovement?.type || '';
      if (t === 'ENTRADA') insideItems.push(p);
      else if (t === 'SALIDA') outsideItems.push(p);
      else registeredItems.push(p);
    });

    const isExitReturn = settings.scanOrder === 'exit_return';
    const colNone = {
      id: 'none',
      title: 'Registrado',
      subtitle: 'Sin movimiento aún',
      items: registeredItems,
      headerCls: 'bg-slate-100 border-slate-200 text-slate-800',
      badgeCls: 'bg-slate-700 text-white',
      columnCls: 'bg-slate-50/70 border-slate-200',
    };
    const colInside = {
      id: 'inside',
      title: isExitReturn ? 'De regreso (Dentro)' : 'Dentro',
      subtitle: isExitReturn ? 'Ya regresaron al plantel' : 'Con entrada registrada',
      items: insideItems,
      headerCls: 'bg-emerald-50 border-emerald-200 text-emerald-950',
      badgeCls: 'bg-emerald-600 text-white',
      columnCls: 'bg-emerald-50/40 border-emerald-200/80',
    };
    const colOutside = {
      id: 'outside',
      title: isExitReturn ? 'En salida (Fuera)' : 'Fuera',
      subtitle: isExitReturn ? 'Salieron del plantel' : 'Ya marcaron salida',
      items: outsideItems,
      headerCls: 'bg-indigo-50 border-indigo-200 text-indigo-950',
      badgeCls: 'bg-indigo-600 text-white',
      columnCls: 'bg-indigo-50/40 border-indigo-200/80',
    };

    return isExitReturn ? [colNone, colOutside, colInside] : [colNone, colInside, colOutside];
  }, [filtered, settings.scanOrder]);

  const persistCampaign = (updatedCampaign) => {
    if (!onSavePortalSettings) return;
    if (updatedCampaign.id === 'semana-cultural') {
      onSavePortalSettings({
        ...(portalSettings || {}),
        transportPermits: updatedCampaign,
      });
      return;
    }
    const existing = Array.isArray(portalSettings?.transportPermitCampaigns)
      ? portalSettings.transportPermitCampaigns
      : [];
    const exists = existing.some((c) => c.id === updatedCampaign.id);
    const nextList = exists
      ? existing.map((c) => (c.id === updatedCampaign.id ? updatedCampaign : c))
      : [updatedCampaign, ...existing];
    onSavePortalSettings({
      ...(portalSettings || {}),
      transportPermitCampaigns: nextList,
    });
  };

  const handleCreateCampaign = (e) => {
    e.preventDefault();
    if (!newDraft.eventTitle.trim() || !onSavePortalSettings) return;
    const id = `perm-${Date.now().toString(36)}`;
    const created = {
      ...(newDraft.templateType === 'semana_cultural'
        ? DEFAULT_TRANSPORT_SETTINGS
        : DEFAULT_RETIRO_CAMPAIGN),
      ...newDraft,
      id,
      eventTitle: newDraft.eventTitle.trim(),
      eventDatesText: (newDraft.eventDatesText || '').trim(),
      locationText: (newDraft.locationText || '').trim(),
      scheduleText: (newDraft.scheduleText || '').trim(),
      enabled: true,
    };
    persistCampaign(created);
    setSelectedCampaignId(id);
    setModeFilter('Todos');
    setNewOpen(false);
    setNewDraft({ ...DEFAULT_RETIRO_CAMPAIGN });
    onToast?.(`Permiso "${created.eventTitle}" creado y listo para compartir`);
  };

  const handleDeleteCampaign = (campaign) => {
    if (!onSavePortalSettings || campaign.id === 'semana-cultural') return;
    if (
      !window.confirm(
        `¿Quitar la campaña de permiso "${campaign.eventTitle}" del listado? (Los registros ya firmados permanecen en Firestore).`
      )
    ) {
      return;
    }
    const existing = Array.isArray(portalSettings?.transportPermitCampaigns)
      ? portalSettings.transportPermitCampaigns
      : [];
    onSavePortalSettings({
      ...(portalSettings || {}),
      transportPermitCampaigns: existing.filter((c) => c.id !== campaign.id),
    });
    if (selectedCampaignId === campaign.id) {
      setSelectedCampaignId('semana-cultural');
    }
    onToast?.('Campaña de permiso eliminada', 'info');
  };

  const handleSaveConfig = () => {
    if (!onSavePortalSettings) return;
    persistCampaign({ ...draftSettings, id: settings.id });
    setConfigOpen(false);
    onToast?.('Configuración del permiso guardada');
  };

  const handleToggleOpen = () => {
    if (!onSavePortalSettings) return;
    const next = { ...settings, enabled: !settings.enabled };
    persistCampaign(next);
    onToast?.(
      next.enabled
        ? 'Formulario de permiso abierto a papás'
        : 'Formulario de permiso cerrado'
    );
  };

  const handleToggleArchiveCampaign = (campaign) => {
    if (!onSavePortalSettings || !campaign) return;
    const nextArchived = !campaign.archived;
    persistCampaign({
      ...campaign,
      archived: nextArchived,
      archivedAt: nextArchived ? new Date().toISOString() : null,
      enabled: nextArchived ? false : Boolean(campaign.enabled),
    });
    onToast?.(
      nextArchived
        ? `"${campaign.eventTitle}" archivado (disponible en Archivados)`
        : `"${campaign.eventTitle}" restaurado a permisos activos`,
      nextArchived ? 'info' : 'success'
    );
  };

  const handleSetApproval = async (permit, nextStatus) => {
    setUpdatingId(permit.id);
    try {
      await transportPermitService.updatePermit(permit.id, { approvalStatus: nextStatus });
      setPermits((prev) =>
        prev.map((p) => (p.id === permit.id ? { ...p, approvalStatus: nextStatus } : p))
      );
      onToast?.(
        nextStatus === 'approved'
          ? `Permiso de ${permit.studentName} aprobado`
          : `Permiso de ${permit.studentName} rechazado`,
        nextStatus === 'approved' ? 'success' : 'info'
      );
    } catch {
      onToast?.('No se pudo actualizar el permiso', 'error');
    } finally {
      setUpdatingId('');
    }
  };

  const linkedInscriptionInfo = useMemo(() => {
    const linkedEventIds = new Set();
    Object.entries(eventRegistrationConfigs || {}).forEach(([evId, cfg]) => {
      if (cfg?.linkedPermitCampaignId === settings.id) {
        linkedEventIds.add(evId);
      }
    });
    configuredEvents.forEach((ev) => {
      if (linkedEventIds.has(ev.id) && ev.linkedQuickEventId) {
        linkedEventIds.add(ev.linkedQuickEventId);
      }
      if (ev.linkedQuickEventId && linkedEventIds.has(ev.linkedQuickEventId)) {
        linkedEventIds.add(ev.id);
      }
    });
    if (linkedEventIds.size === 0) {
      return { total: 0, signed: 0, unsigned: [] };
    }
    const norm = (s = '') =>
      String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    const signedRegIds = new Set(
      campaignPermits.map((p) => p.linkedRegistrationId).filter(Boolean)
    );
    const signedNames = new Set(campaignPermits.map((p) => norm(p.studentName)).filter(Boolean));
    const enrolled = registrations.filter((r) => linkedEventIds.has(r.eventId));
    const unsigned = [];
    let signed = 0;
    enrolled.forEach((r) => {
      const hasSigned =
        Boolean(r.permissionSigned) ||
        Boolean(r.permitCode) ||
        signedRegIds.has(r.id) ||
        signedNames.has(norm(r.fullName));
      if (hasSigned) {
        signed += 1;
      } else {
        unsigned.push(r);
      }
    });
    return { total: enrolled.length, signed, unsigned };
  }, [eventRegistrationConfigs, configuredEvents, registrations, campaignPermits, settings.id]);

  const ineStats = useMemo(() => {
    const withPhoto = campaignPermits.filter((p) => Boolean(p.inePhotoDataUrl));
    const totalBytes = withPhoto.reduce((acc, p) => acc + String(p.inePhotoDataUrl || '').length, 0);
    return {
      count: withPhoto.length,
      sizeLabel:
        totalBytes >= 1024 * 1024
          ? `${(totalBytes / (1024 * 1024)).toFixed(2)} MB`
          : `${Math.max(1, Math.round(totalBytes / 1024))} KB`,
    };
  }, [campaignPermits]);

  const handlePurgeInePhotos = async () => {
    const targets = campaignPermits.filter((p) => Boolean(p.inePhotoDataUrl));
    if (targets.length === 0) return;
    if (
      !window.confirm(
        `¿Liberar ${targets.length} foto(s) de INE (${ineStats.sizeLabel}) de "${settings.eventTitle}"?\n\nSe conservarán intactos todos los datos, folios, firmas, alergias y asistencias. (Recomendación: realiza antes tu respaldo en Google Drive si deseas conservar las imágenes).`
      )
    ) {
      return;
    }
    setPurgingIne(true);
    try {
      const purgedAt = new Date().toISOString();
      for (const item of targets) {
        await transportPermitService.updatePermit(item.id, {
          inePhotoDataUrl: '',
          inePurgedAt: purgedAt,
        });
      }
      const purgedIds = new Set(targets.map((t) => t.id));
      setPermits((prev) =>
        prev.map((p) =>
          purgedIds.has(p.id) ? { ...p, inePhotoDataUrl: '', inePurgedAt: purgedAt } : p
        )
      );
      onToast?.(
        `Listo: se liberaron ${targets.length} foto(s) de INE (${ineStats.sizeLabel}) conservando todos los registros.`,
        'success'
      );
    } catch (err) {
      console.error(err);
      onToast?.('No se pudieron liberar algunas fotos de INE. Intenta de nuevo.', 'error');
    } finally {
      setPurgingIne(false);
    }
  };

  const handleRecordMovement = async (permit, forcedDir = null) => {
    setUpdatingId(permit.id);
    try {
      const res = await transportPermitService.recordMovement(
        permit.id,
        permit.movements || [],
        forcedDir,
        settings.scanOrder || 'entry_exit'
      );
      setPermits((prev) =>
        prev.map((p) => (p.id === permit.id ? { ...p, ...res } : p))
      );
      const mailPromise = automationService
        .notifyParentGateMovement(portalSettings, {
          permit,
          campaignSettings: settings,
          movement: res.lastMovement,
        })
        .then((mailRes) => {
          if (mailRes?.sent) {
            onToast?.(`Correo de aviso enviado a ${mailRes.email}`, 'success');
          }
          return mailRes;
        })
        .catch((err) => {
          console.warn('Error enviando aviso de entrada/salida:', err);
          return { sent: false, reason: err?.message || 'Error al conectar con Apps Script' };
        });
      onToast?.(`${res.lastMovement.type} registrada para ${permit.studentName}`);
      return { ...permit, ...res, _mailPromise: mailPromise };
    } catch {
      onToast?.('No se pudo registrar el movimiento', 'error');
      return null;
    } finally {
      setUpdatingId('');
    }
  };

  const approvedFiltered = useMemo(
    () =>
      filtered.filter(
        (p) => p.approvalStatus !== 'rejected' && p.approvalStatus !== 'pending'
      ),
    [filtered]
  );

  const getBulkCandidates = (direction) => {
    if (!direction) return { pendingStep: [], allNotInState: [] };
    const isExitReturn = settings.scanOrder === 'exit_return';
    const pendingStep = approvedFiltered.filter((p) => {
      const last = p.lastMovement?.type || '';
      if (direction === 'SALIDA') {
        return isExitReturn ? !last : last === 'ENTRADA';
      }
      return isExitReturn ? last === 'SALIDA' : !last;
    });
    const allNotInState = approvedFiltered.filter(
      (p) => (p.lastMovement?.type || '') !== direction
    );
    return { pendingStep, allNotInState };
  };

  const handlePublishGateManifest = async ({ regenerate = false } = {}) => {
    setPublishingManifest(true);
    try {
      const eligible = campaignPermits.filter((p) => p.approvalStatus !== 'rejected');
      const res = await gateManifestService.publishManifest({
        existingToken: settings.gateManifestToken || '',
        forceNewToken: regenerate,
        kind: 'permit',
        scopeId: settings.id,
        eventTitle: settings.eventTitle,
        scanOrder: settings.scanOrder || 'entry_exit',
        askTransportOption: settings.askTransportOption === true,
        entries: eligible,
      });
      persistCampaign({ ...settings, gateManifestToken: res.token });
      const url = buildManifestGateLink(res.token);
      navigator.clipboard?.writeText(url).catch(() => {});
      onToast?.(
        res.chunkCount > 1
          ? `Manifiesto dividido en ${res.chunkCount} bloques (${res.totalEntries} permisos) y enlace copiado.`
          : regenerate
            ? `Nuevo enlace secreto de puerta generado y copiado (${res.totalEntries} permisos). El anterior fue invalidado.`
            : `Lista de puerta actualizada (${res.totalEntries} permisos) y enlace copiado.`,
        'success'
      );
    } catch (err) {
      console.error('Error publicando manifiesto de puerta:', err);
      onToast?.('No se pudo publicar el enlace secreto de puerta.', 'error');
    } finally {
      setPublishingManifest(false);
    }
  };

  const gateManifestUrl = settings.gateManifestToken
    ? buildManifestGateLink(settings.gateManifestToken)
    : '';

  const openBulkMovementModal = (direction) => {
    const { pendingStep, allNotInState } = getBulkCandidates(direction);
    setBulkScope(
      pendingStep.length > 0 || allNotInState.length === 0
        ? 'pending_step'
        : 'all_not_in_state'
    );
    setBulkSendEmail(
      settings.notifyParentOnScan !== false && automationService.isConfigured(portalSettings)
    );
    setBulkDirection(direction);
  };

  const bulkCandidateGroups = useMemo(
    () => getBulkCandidates(bulkDirection),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bulkDirection, approvedFiltered, settings.scanOrder]
  );

  const activeBulkTargets =
    bulkScope === 'pending_step'
      ? bulkCandidateGroups.pendingStep
      : bulkCandidateGroups.allNotInState;

  const bulkEmailTargetsCount = useMemo(() => {
    return activeBulkTargets.filter((p) => {
      if (p.participantType === 'adult') return false;
      const email = String(p.parentEmail || '').trim();
      return Boolean(email && email.includes('@'));
    }).length;
  }, [activeBulkTargets]);

  const handleExecuteBulkMovement = async () => {
    if (!bulkDirection || activeBulkTargets.length === 0) return;
    const targetDir = bulkDirection;
    const shouldEmail =
      bulkSendEmail && automationService.isConfigured(portalSettings);
    const total = activeBulkTargets.length;
    let updatedCount = 0;
    let mailedCount = 0;

    setBulkProgress({ current: 0, total });
    try {
      for (let i = 0; i < activeBulkTargets.length; i += 1) {
        const permit = activeBulkTargets[i];
        setBulkProgress({ current: i + 1, total });
        const res = await transportPermitService.recordMovement(
          permit.id,
          permit.movements || [],
          targetDir,
          settings.scanOrder || 'entry_exit'
        );
        updatedCount += 1;
        setPermits((prev) =>
          prev.map((item) => (item.id === permit.id ? { ...item, ...res } : item))
        );

        if (shouldEmail) {
          try {
            const mailRes = await automationService.notifyParentGateMovement(
              portalSettings,
              {
                permit,
                campaignSettings: { ...settings, notifyParentOnScan: true },
                movement: res.lastMovement,
              }
            );
            if (mailRes?.sent) mailedCount += 1;
          } catch (mailErr) {
            console.warn('Error enviando correo masivo:', mailErr);
          }
        }
      }

      const actionLabel =
        settings.scanOrder === 'exit_return'
          ? targetDir === 'SALIDA'
            ? 'Salida del plantel'
            : 'Regreso al plantel'
          : targetDir === 'SALIDA'
            ? 'Salida'
            : 'Entrada';

      onToast?.(
        shouldEmail
          ? `${actionLabel} marcada para ${updatedCount} alumno(s) · ${mailedCount} correo(s) enviados a papás.`
          : `${actionLabel} marcada para ${updatedCount} alumno(s).`,
        'success'
      );
      setBulkDirection(null);
    } catch (err) {
      console.error('Error en marcado masivo:', err);
      onToast?.(
        `Se marcaron ${updatedCount} de ${total} antes de ocurrir un error.`,
        'error'
      );
    } finally {
      setBulkProgress(null);
    }
  };

  const handleScanSubmit = async (e) => {
    e.preventDefault();
    const raw = scanInput.trim();
    if (!raw) return;
    const norm = normalizeFolio(raw);
    setScanInput('');
    scanInputRef.current?.focus();

    let found = permits.find(
      (p) => normalizeFolio(p.permitCode) === norm || normalizeFolio(p.id) === norm
    );
    if (!found) {
      const fresh = await transportPermitService.listAllPermits();
      setPermits(fresh || []);
      found = (fresh || []).find(
        (p) => normalizeFolio(p.permitCode) === norm || normalizeFolio(p.id) === norm
      );
    }

    if (!found) {
      setScanResult({
        status: 'denied',
        title: 'SIN PERMISO AUTORIZADO',
        subtitle: `El folio "${raw}" no tiene permiso de traslado registrado.`,
        permit: null,
      });
      return;
    }
    if (found.approvalStatus === 'pending' || found.approvalStatus === 'rejected') {
      setScanResult({
        status: 'denied',
        title:
          found.approvalStatus === 'pending'
            ? 'PERMISO PENDIENTE DE APROBACIÓN'
            : 'PERMISO RECHAZADO',
        subtitle: 'Este alumno aún no tiene autorización aprobada por Pastoral.',
        permit: found,
      });
      return;
    }

    const updated = await handleRecordMovement(found);
    if (updated) {
      const dir = updated.lastMovement?.type || 'ENTRADA';
      setScanResult({
        status: dir === 'ENTRADA' ? 'in' : 'out',
        title: dir === 'ENTRADA' ? 'ENTRADA REGISTRADA' : 'SALIDA AUTORIZADA',
        subtitle: new Date(updated.lastMovement.at).toLocaleTimeString('es-MX', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        permit: updated,
      });
    }
  };

  const handleDelete = async (permit) => {
    if (!window.confirm(`¿Eliminar el permiso de traslado de "${permit.studentName}"?`)) return;
    try {
      await transportPermitService.deletePermit(permit.id);
      setPermits((prev) => prev.filter((p) => p.id !== permit.id));
      onToast?.('Permiso eliminado', 'info');
    } catch {
      onToast?.('No se pudo eliminar', 'error');
    }
  };

  const exportCsv = () => {
    if (filtered.length === 0) return;
    const headers = isRetiro
      ? [
          'Folio',
          'Fecha Registro',
          'Alumno',
          'Edad',
          'Tipo Participante',
          'Plantel',
          'Grupo',
          'Traslado',
          'Alergias / Cuidados',
          'Personas Autorizadas para Recoger',
          'Uso de Imagen',
          'Padre/Madre/Tutor',
          'Correo Padre/Madre',
          'Contacto Emergencia',
          'Tel. Emergencia',
          'Estatus Aprobación',
          'Último Movimiento',
          'Hora Último Movimiento',
        ]
      : [
          'Folio',
          'Fecha Registro',
          'Alumno',
          'Edad',
          'Tipo Participante',
          'Plantel',
          'Grupo',
          'Modalidad',
          'Placas',
          'Modelo/Color',
          'Conductor (Auto Compañero)',
          'Días Permanencia Autorizada',
          'Regreso / Quién Recoge',
          'Padre/Madre/Tutor',
          'Correo Padre/Madre',
          'Contacto Emergencia',
          'Tel. Emergencia',
          'Estatus Aprobación',
          'Último Movimiento',
          'Hora Último Movimiento',
        ];
    const rows = filtered.map((p) =>
      isRetiro
        ? [
            p.permitCode || '',
            p.createdAt ? new Date(p.createdAt).toLocaleString('es-MX') : '',
            p.studentName || '',
            p.studentAge || '',
            p.participantType === 'adult'
              ? `Mayor de edad (${p.participantProfile || 'Externo'})`
              : 'Menor de edad (Alumno)',
            p.plantel || '',
            p.gradeGroup || '',
            p.retiroTransport === 'parents' ? 'Padres / Tutores' : 'Transporte ESFER',
            p.allergies || 'Ninguna',
            p.authorizedPickup || '',
            p.imageConsent === false ? 'No autoriza' : 'Sí autoriza',
            p.parentName || '',
            p.parentEmail || '',
            p.emergencyContactName || '',
            p.emergencyPhone || '',
            p.approvalStatus || 'approved',
            p.lastMovement?.type || 'Sin movimiento',
            p.lastMovement?.at ? new Date(p.lastMovement.at).toLocaleString('es-MX') : '',
          ]
        : [
            p.permitCode || '',
            p.createdAt ? new Date(p.createdAt).toLocaleString('es-MX') : '',
            p.studentName || '',
            p.studentAge || '',
            p.participantType === 'adult'
              ? `Mayor de edad (${p.participantProfile || 'Externo'})`
              : 'Menor de edad (Alumno)',
            p.plantel || '',
            p.gradeGroup || '',
            getTransportModeMeta(p.mode).shortLabel,
            p.plate || '',
            p.carModelColor || '',
            p.driverName || '',
            formatPermanenceLabel(p),
            p.permanenceReturnPlan || '',
            p.parentName || '',
            p.parentEmail || '',
            p.emergencyContactName || '',
            p.emergencyPhone || '',
            p.approvalStatus || 'approved',
            p.lastMovement?.type || 'Sin movimiento',
            p.lastMovement?.at ? new Date(p.lastMovement.at).toLocaleString('es-MX') : '',
          ]
    );
    const csv =
      '\uFEFF' +
      [headers.map(csvEsc).join(','), ...rows.map((r) => r.map(csvEsc).join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `permisos-${settings.id}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Selector de Campañas / Permisos + Botón Nuevo Permiso + Histórico */}
      <section className="rounded-3xl bg-white border border-slate-200 p-4 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">
              {showArchived
                ? `Histórico · Permisos Archivados (${archivedCampaigns.length})`
                : `Permisos y Cartas Responsivas Activas (${activeCampaigns.length})`}
            </h2>
            <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200/80">
              <button
                type="button"
                onClick={() => setShowArchived(false)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                  !showArchived
                    ? 'bg-white text-pastoral-deep shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Activos ({activeCampaigns.length})
              </button>
              <button
                type="button"
                onClick={() => setShowArchived(true)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                  showArchived
                    ? 'bg-slate-800 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Archive className="h-3 w-3" />
                <span>Archivados ({archivedCampaigns.length})</span>
              </button>
            </div>
          </div>
          {onSavePortalSettings && (
            <button
              type="button"
              onClick={() => {
                setNewDraft({ ...DEFAULT_RETIRO_CAMPAIGN });
                setNewOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-3.5 py-2 text-xs font-extrabold shadow-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nuevo Permiso / Retiro</span>
            </button>
          )}
        </div>

        {visibleCampaigns.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center space-y-2">
            <p className="text-xs sm:text-sm font-bold text-slate-600">
              {showArchived
                ? 'Aún no hay permisos archivados.'
                : 'No hay permisos activos en este momento.'}
            </p>
            {!showArchived && archivedCampaigns.length > 0 && (
              <button
                type="button"
                onClick={() => setShowArchived(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 px-3 py-1.5 text-xs font-extrabold text-slate-700"
              >
                <Archive className="h-3.5 w-3.5" />
                <span>Ver {archivedCampaigns.length} permiso(s) archivado(s)</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {visibleCampaigns.map((c) => {
              const active = c.id === settings.id;
              const count = permits.filter(
                (p) => getPermitCampaignId(p) === c.id && p.approvalStatus !== 'rejected'
              ).length;
              return (
                <div
                  key={c.id}
                  onClick={() => {
                    setSelectedCampaignId(c.id);
                    setModeFilter('Todos');
                  }}
                  className={`cursor-pointer rounded-2xl border p-3 transition flex items-start justify-between gap-2 ${
                    active
                      ? c.archived
                        ? 'bg-amber-50/80 border-amber-400 ring-2 ring-amber-400/25'
                        : 'bg-indigo-50/80 border-pastoral ring-2 ring-pastoral/20'
                      : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                          c.templateType === 'retiro'
                            ? 'bg-violet-100 text-violet-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {c.templateType === 'retiro' ? 'Retiro / Experiencia' : 'Semana Cultural'}
                      </span>
                      <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                        {count} firmados
                      </span>
                      {c.archived && (
                        <span className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-black">
                          Archivado
                        </span>
                      )}
                    </div>
                    <div className="text-xs sm:text-sm font-black text-slate-900 mt-1 truncate">
                      {c.eventTitle}
                    </div>
                    {c.eventDatesText && (
                      <div className="text-[11px] text-slate-500 truncate">{c.eventDatesText}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {onSavePortalSettings && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleArchiveCampaign(c);
                        }}
                        className={`p-1 rounded-lg transition-colors ${
                          c.archived
                            ? 'text-emerald-700 hover:bg-emerald-100'
                            : 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                        }`}
                        title={
                          c.archived
                            ? 'Restaurar permiso a activos'
                            : 'Archivar permiso (mover a Histórico)'
                        }
                      >
                        {c.archived ? (
                          <ArchiveRestore className="h-3.5 w-3.5" />
                        ) : (
                          <Archive className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                    {c.id !== 'semana-cultural' && onSavePortalSettings && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCampaign(c);
                        }}
                        className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        title="Eliminar campaña permanentemente"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      {visibleCampaigns.length > 0 && (
        <>
      {/* Tarjeta superior: Enlace para papás + Escáner Entrada/Salida */}
      <section className="rounded-3xl bg-gradient-to-br from-[#141D4F] via-[#2B3890] to-[#3B4EC0] text-white p-5 shadow-card">
        <div className="flex flex-col md:flex-row items-center gap-5">
          <div className="bg-white p-2 rounded-2xl shadow-lg shrink-0">
            <img
              src={buildQrImageUrl(permitUrl, 160)}
              alt="QR Permisos de Traslado"
              className="h-24 w-24 object-contain"
            />
          </div>
          <div className="flex-1 space-y-2.5 text-center md:text-left min-w-0">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-bold text-pastoral-gold">
                <Car className="h-3.5 w-3.5" />
                <span>Permisos de Traslado y Salidas · {settings.eventTitle}</span>
              </span>
              {onSavePortalSettings && (
                <button
                  type="button"
                  onClick={handleToggleOpen}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-[11px] font-extrabold ${
                    settings.enabled
                      ? 'bg-emerald-500/25 text-emerald-200'
                      : 'bg-rose-500/25 text-rose-200'
                  }`}
                >
                  <Power className="h-3 w-3" />
                  <span>{settings.enabled ? 'Abierto a papás' : 'Cerrado'}</span>
                </button>
              )}
            </div>
            <p className="text-xs sm:text-sm text-indigo-100 leading-relaxed">
              Los papás firman digitalmente la carta responsiva con foto de INE y reciben su Pase
              Digital (y Tarjetón de Parabrisas si llevan Auto Propio).
            </p>
            <div className="flex flex-wrap justify-center md:justify-start gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(permitUrl);
                  onToast?.('Enlace de Permisos de Traslado copiado');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral-gold hover:bg-amber-400 text-pastoral-deep font-extrabold text-xs px-3.5 py-2"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copiar enlace papás</span>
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
                href={permitUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs px-3.5 py-2"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Abrir formulario</span>
              </a>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white text-pastoral-deep hover:bg-indigo-50 font-black text-xs px-3.5 py-2 shadow-sm"
              >
                <ScanLine className="h-3.5 w-3.5" />
                <span>Escáner Entradas / Salidas</span>
              </button>
              <a
                href={buildFamilyGuideLink(settings.id)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs px-3 py-2"
                title="Abrir Guía para Familias / Guardar PDF"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Guía Familias</span>
              </a>
              {onSavePortalSettings && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftSettings(settings);
                      setConfigOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs px-3 py-2"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    <span>Configurar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleArchiveCampaign(settings)}
                    className={`inline-flex items-center gap-1.5 rounded-xl font-bold text-xs px-3 py-2 ${
                      settings.archived
                        ? 'bg-emerald-500/30 hover:bg-emerald-500/45 text-emerald-100'
                        : 'bg-white/15 hover:bg-amber-500/35 text-white'
                    }`}
                  >
                    {settings.archived ? (
                      <ArchiveRestore className="h-3.5 w-3.5" />
                    ) : (
                      <Archive className="h-3.5 w-3.5" />
                    )}
                    <span>{settings.archived ? 'Restaurar' : 'Archivar'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Seguimiento de inscritos vinculados que aún no firman su permiso */}
      {linkedInscriptionInfo.total > 0 && (
        <section className="rounded-3xl bg-white border border-indigo-200 p-4 shadow-card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-indigo-950 flex items-center gap-2">
                <Users className="h-4 w-4 text-pastoral" />
                <span>
                  Inscritos vinculados desde Inscripciones ({linkedInscriptionInfo.signed} de{' '}
                  {linkedInscriptionInfo.total} ya firmaron)
                </span>
              </h3>
              <p className="text-xs text-slate-500">
                {linkedInscriptionInfo.unsigned.length > 0
                  ? `${linkedInscriptionInfo.unsigned.length} inscrito(s) aún no firman su permiso. Puedes reenviarles su enlace prellenado por WhatsApp.`
                  : '¡Todos los alumnos inscritos ya firmaron su permiso!'}
              </p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-[11px] font-black ${
                linkedInscriptionInfo.unsigned.length > 0
                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                  : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
              }`}
            >
              {linkedInscriptionInfo.unsigned.length > 0
                ? `${linkedInscriptionInfo.unsigned.length} pendiente(s) de firma`
                : '✓ 100% firmados'}
            </span>
          </div>

          {linkedInscriptionInfo.unsigned.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
              {linkedInscriptionInfo.unsigned.map((r) => {
                const ageNum = Number(r.age || 0);
                const audLow = String(r.audience || '').toLowerCase();
                const isAdult =
                  ageNum > 0
                    ? ageNum >= 18
                    : audLow.includes('docente') ||
                      audLow.includes('padre') ||
                      audLow.includes('madre');
                const link = buildTransportPermitLink(settings.id, {
                  reg: r.id,
                  n: r.fullName || '',
                  a: r.age || '',
                  p: r.plantel || '',
                  g: r.gradeGroup || '',
                  t: isAdult ? 'adult' : 'minor',
                  alg: r.medicalNotes || '',
                  ec: r.emergencyContact || '',
                  ep: r.emergencyPhone || '',
                });
                const waText = `Hola, te recordamos firmar el permiso digital de *${r.fullName}* para *${settings.eventTitle}* (sus datos ya van prellenados):\n\n${link}`;
                const digits = String(r.emergencyPhone || r.phone || '').replace(/\D/g, '');
                const waHref =
                  digits.length === 10
                    ? `https://wa.me/52${digits}?text=${encodeURIComponent(waText)}`
                    : `https://wa.me/?text=${encodeURIComponent(waText)}`;
                return (
                  <div
                    key={r.id}
                    className="rounded-2xl bg-amber-50/50 border border-amber-200 p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 truncate">{r.fullName}</div>
                      <div className="text-[11px] font-semibold text-slate-500 truncate">
                        {[r.plantel, r.gradeGroup, r.age ? `${r.age} años` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                      {(r.emergencyPhone || r.phone) && (
                        <div className="text-[10px] font-semibold text-slate-500">
                          Tel: {r.emergencyPhone || r.phone}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(link);
                          onToast?.(`Enlace prellenado de ${r.fullName} copiado`);
                        }}
                        className="rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 p-1.5"
                        title="Copiar enlace prellenado"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white px-2.5 py-1.5 text-[11px] font-extrabold"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Enviar</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Bandeja de pendientes de aprobación */}
      {pendingPermits.length > 0 && (
        <section className="rounded-3xl bg-amber-50/80 border-2 border-amber-300 p-4 space-y-3">
          <h3 className="text-sm font-black text-amber-950 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <span>Permisos pendientes de validación ({pendingPermits.length})</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingPermits.map((p) => (
              <div key={p.id} className="rounded-2xl bg-white border border-amber-200 p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-black text-slate-900">{p.studentName}</div>
                    <div className="text-[11px] font-semibold text-slate-500">
                      {p.plantel} · {p.gradeGroup} · {getTransportModeMeta(p.mode).shortLabel}
                      {p.plate ? ` (${p.plate})` : ''}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Autoriza: <strong>{p.parentName}</strong> ({p.parentEmail})
                    </div>
                    {p.reviewReason && (
                      <div className="mt-1 inline-block rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                        ⚠ {p.reviewReason}
                      </div>
                    )}
                  </div>
                  {p.inePhotoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setViewingIne(p)}
                      className="rounded-xl border border-indigo-200 overflow-hidden shrink-0"
                      title="Ver foto INE y firma"
                    >
                      <img src={p.inePhotoDataUrl} alt="INE" className="h-12 w-16 object-cover" />
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={updatingId === p.id}
                    onClick={() => handleSetApproval(p, 'approved')}
                    className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold py-1.5"
                  >
                    ✓ Aprobar permiso
                  </button>
                  <button
                    type="button"
                    disabled={updatingId === p.id}
                    onClick={() => handleSetApproval(p, 'rejected')}
                    className="rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-xs font-bold px-3 py-1.5"
                  >
                    Rechazar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* KPIs en vivo */}
      {isRetiro ? (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-sm">
            <div className="text-[10px] font-extrabold uppercase text-slate-400">Total Firmados</div>
            <div className="text-2xl font-black text-slate-900 mt-0.5">{stats.total}</div>
          </div>
          <div className="rounded-2xl bg-teal-50/70 border border-teal-200 p-3.5 shadow-sm">
            <div className="text-[10px] font-extrabold uppercase text-teal-700">Transp. ESFER</div>
            <div className="text-2xl font-black text-teal-950 mt-0.5">{stats.bus}</div>
          </div>
          <div className="rounded-2xl bg-blue-50/70 border border-blue-200 p-3.5 shadow-sm">
            <div className="text-[10px] font-extrabold uppercase text-blue-700">Traslado Papás</div>
            <div className="text-2xl font-black text-blue-950 mt-0.5">{stats.parents}</div>
          </div>
          <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-3.5 shadow-sm">
            <div className="text-[10px] font-extrabold uppercase text-amber-700">Con Alergias</div>
            <div className="text-2xl font-black text-amber-950 mt-0.5">{stats.withAllergies}</div>
          </div>
          <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-3.5 shadow-sm">
            <div className="text-[10px] font-extrabold uppercase text-emerald-700">
              {settings.scanOrder === 'exit_return' ? 'Ya regresaron' : 'Adentro ahorita'}
            </div>
            <div className="text-2xl font-black text-emerald-950 mt-0.5">{stats.inside}</div>
          </div>
          <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-3.5 shadow-sm">
            <div className="text-[10px] font-extrabold uppercase text-indigo-700">
              {settings.scanOrder === 'exit_return' ? 'En salida ahorita' : 'Ya salieron'}
            </div>
            <div className="text-2xl font-black text-indigo-950 mt-0.5">{stats.outside}</div>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-sm">
          <div className="text-[10px] font-extrabold uppercase text-slate-400">Total Permisos</div>
          <div className="text-2xl font-black text-slate-900 mt-0.5">{stats.total}</div>
        </div>
        <div className="rounded-2xl bg-blue-50/70 border border-blue-200 p-3.5 shadow-sm">
          <div className="text-[10px] font-extrabold uppercase text-blue-700">Auto Propio</div>
          <div className="text-2xl font-black text-blue-950 mt-0.5">{stats.ownCar}</div>
        </div>
        <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-3.5 shadow-sm">
          <div className="text-[10px] font-extrabold uppercase text-amber-700">Auto Compañero</div>
          <div className="text-2xl font-black text-amber-950 mt-0.5">{stats.peerCar}</div>
        </div>
        <div className="rounded-2xl bg-teal-50/70 border border-teal-200 p-3.5 shadow-sm">
          <div className="text-[10px] font-extrabold uppercase text-teal-700">Camión Escolar</div>
          <div className="text-2xl font-black text-teal-950 mt-0.5">{stats.bus}</div>
        </div>
        <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-3.5 shadow-sm">
          <div className="text-[10px] font-extrabold uppercase text-emerald-700">Adentro ahorita</div>
          <div className="text-2xl font-black text-emerald-950 mt-0.5">{stats.inside}</div>
        </div>
        <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-3.5 shadow-sm">
          <div className="text-[10px] font-extrabold uppercase text-indigo-700">Ya salieron</div>
          <div className="text-2xl font-black text-indigo-950 mt-0.5">{stats.outside}</div>
        </div>
      </section>
      )}

      {/* Filtros y acciones */}
      <section className="rounded-3xl bg-white border border-slate-200 p-4 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por alumno, placas, conductor, folio o papá..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white pl-9 pr-3 py-2 text-xs font-semibold focus:outline-none focus:border-pastoral"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {approvedFiltered.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => openBulkMovementModal('SALIDA')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 text-xs font-extrabold shadow-xs cursor-pointer"
                  title="Marcar Salida para todo el grupo visible"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Salida para todos</span>
                </button>
                <button
                  type="button"
                  onClick={() => openBulkMovementModal('ENTRADA')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 text-xs font-extrabold shadow-xs cursor-pointer"
                  title={
                    settings.scanOrder === 'exit_return'
                      ? 'Marcar Regreso al plantel para todo el grupo visible'
                      : 'Marcar Entrada / Regreso para todo el grupo visible'
                  }
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>
                    {settings.scanOrder === 'exit_return'
                      ? 'Regreso para todos'
                      : 'Entrada / Regreso para todos'}
                  </span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={loadPermits}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 text-xs font-bold"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={exportCsv}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-40 text-white px-3.5 py-2 text-xs font-extrabold"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar Excel</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
          >
            <option value="Todos">Modalidad: Todas</option>
            {TRANSPORT_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.shortLabel}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
          >
            <option value="Todos">Movimiento: Todos</option>
            <option value="inside">
              {settings.scanOrder === 'exit_return'
                ? 'Ya regresaron (REGRESO / ENTRADA)'
                : 'Adentro ahorita (ENTRADA)'}
            </option>
            <option value="outside">
              {settings.scanOrder === 'exit_return'
                ? 'En salida ahorita (SALIDA)'
                : 'Ya salieron (SALIDA)'}
            </option>
            <option value="none">Sin movimientos aún</option>
          </select>

          <select
            value={plantelFilter}
            onChange={(e) => setPlantelFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
          >
            <option value="Todos">Plantel: Todos</option>
            <option value="Cordilleras">Cordilleras</option>
            <option value="Kennedy">Kennedy</option>
            <option value="Glandorff">Glandorff</option>
          </select>

          <div className="ml-auto inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setPermitsLayout('board')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-all ${
                permitsLayout === 'board'
                  ? 'bg-white text-pastoral shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span>3 Columnas</span>
            </button>
            <button
              type="button"
              onClick={() => setPermitsLayout('list')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-all ${
                permitsLayout === 'list'
                  ? 'bg-white text-pastoral shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Lista</span>
            </button>
          </div>
        </div>
      </section>

      {/* Listado o Tablero 3 Columnas de permisos */}
      {(() => {
        const renderPermitCard = (p, compact = false) => {
          const meta = getTransportModeMeta(p.mode);
          const last = p.lastMovement;
          return (
            <div
              key={p.id}
              className={`rounded-2xl bg-white border border-slate-200 shadow-xs flex ${
                compact
                  ? 'flex-col gap-2.5 p-3.5'
                  : 'p-4 flex-col lg:flex-row lg:items-center justify-between gap-3'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black ${meta.badgeCls}`}
                  >
                    {meta.shortLabel}
                  </span>
                  <span className="rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-mono font-black">
                    {p.permitCode}
                  </span>
                  {last?.type && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                        last.type === 'ENTRADA'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-indigo-100 text-indigo-800'
                      }`}
                    >
                      {last.type} ·{' '}
                      {new Date(last.at).toLocaleTimeString('es-MX', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  )}
                </div>
                <div className="text-sm font-black text-slate-900">
                  {p.studentName}{' '}
                  <span className="text-xs font-semibold text-slate-500">
                    ({p.plantel}
                    {p.gradeGroup ? ` · ${p.gradeGroup}` : ''})
                  </span>
                </div>
                <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                  {p.plate && (
                    <span>
                      <strong>Placas:</strong>{' '}
                      <span className="font-mono font-bold">{p.plate}</span>
                      {p.carModelColor ? ` (${p.carModelColor})` : ''}
                    </span>
                  )}
                  {p.driverName && (
                    <span>
                      <strong>Conductor:</strong> {p.driverName}
                    </span>
                  )}
                  <span>
                    <strong>Autorizó:</strong> {p.parentName}
                  </span>
                </div>
                {p.templateType === 'retiro' ? (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {p.participantType === 'adult' && (
                      <span className="inline-flex items-center rounded-lg bg-indigo-100 border border-indigo-300 px-2 py-0.5 text-[10px] font-black text-indigo-900">
                        Mayor de edad · {p.participantProfile || 'Exalumno / Externo'}
                      </span>
                    )}
                    <span className="inline-flex items-center rounded-lg bg-violet-50 border border-violet-200 px-2 py-0.5 text-[11px] font-extrabold text-violet-800">
                      {p.retiroTransport === 'parents'
                        ? p.participantType === 'adult'
                          ? 'Traslado propio'
                          : 'Traslado Papás'
                        : 'Transporte ESFER'}
                    </span>
                    {p.authorizedPickup && (
                      <span className="text-[11px] font-semibold text-slate-600">
                        Recoge: <strong>{p.authorizedPickup}</strong>
                      </span>
                    )}
                    {p.allergies && (
                      <span
                        className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[10px] font-extrabold ${
                          String(p.allergies).toLowerCase() === 'ninguna'
                            ? 'bg-slate-100 text-slate-600'
                            : 'bg-amber-100 text-amber-900 border border-amber-300'
                        }`}
                      >
                        Alergias: {p.allergies}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                        p.imageConsent === false
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      Imagen: {p.imageConsent === false ? 'No' : 'Sí'}
                    </span>
                  </div>
                ) : (() => {
                  const pDates = getPermitPermanenceDates(p);
                  if (pDates.length > 0) {
                    return (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="inline-flex items-center rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800">
                          Permanencia: {pDates.join(' · ')}
                        </span>
                        {p.permanenceReturnPlan && (
                          <span className="text-[11px] font-semibold text-slate-600">
                            Regreso: <strong>{p.permanenceReturnPlan}</strong>
                          </span>
                        )}
                      </div>
                    );
                  }
                  return (
                    <div className="pt-0.5">
                      <span className="inline-flex items-center rounded-lg bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                        Sin permanencia vespertina
                      </span>
                    </div>
                  );
                })()}
              </div>

              <div
                className={`flex flex-wrap items-center gap-1.5 shrink-0 ${
                  compact ? 'pt-2 border-t border-slate-100' : ''
                }`}
              >
                <button
                  type="button"
                  disabled={updatingId === p.id}
                  onClick={() => handleRecordMovement(p)}
                  className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold text-white ${
                    last?.type === 'ENTRADA'
                      ? 'bg-indigo-600 hover:bg-indigo-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {last?.type === 'ENTRADA' ? (
                    <>
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Registrar Salida</span>
                    </>
                  ) : last?.type === 'SALIDA' ? (
                    <>
                      <LogIn className="h-3.5 w-3.5" />
                      <span>
                        {settings.scanOrder === 'exit_return'
                          ? 'Registrar Regreso'
                          : 'Registrar Entrada'}
                      </span>
                    </>
                  ) : settings.scanOrder === 'exit_return' ? (
                    <>
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Registrar Salida</span>
                    </>
                  ) : (
                    <>
                      <LogIn className="h-3.5 w-3.5" />
                      <span>Registrar Entrada</span>
                    </>
                  )}
                </button>

                {p.mode === 'own_car' && (
                  <button
                    type="button"
                    onClick={() => openWindshieldPlacardPrint(p)}
                    className="inline-flex items-center gap-1 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 px-2.5 py-1.5 text-xs font-extrabold"
                    title="Imprimir Tarjetón de Parabrisas"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Parabrisas</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => openSignedTransportLetterPrint(p, settings)}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 text-xs font-bold"
                  title="Imprimir Carta Responsiva firmada con INE"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Carta PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => setViewingPass(p)}
                  className="inline-flex items-center gap-1 rounded-xl bg-pastoral/10 hover:bg-pastoral text-pastoral hover:text-white px-2.5 py-1.5 text-xs font-extrabold"
                  title="Ver Pase Digital"
                >
                  <QrCode className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => handleDelete(p)}
                  className="ml-auto p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                  title="Eliminar permiso"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        };

        if (filtered.length === 0) {
          return (
            <div className="rounded-3xl bg-white border border-dashed border-slate-300 p-10 text-center text-xs text-slate-500">
              No hay permisos de traslado registrados con estos filtros todavía.
            </div>
          );
        }

        if (permitsLayout === 'list') {
          return <div className="space-y-2.5">{filtered.map((p) => renderPermitCard(p, false))}</div>;
        }

        return (
          <div className="space-y-3">
            {/* Pestañas rápidas en celular para cambiar entre Registrado / Dentro / Fuera */}
            <div className="grid grid-cols-3 gap-1.5 lg:hidden">
              {boardColumns.map((col) => {
                const active = mobileBoardTab === col.id;
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => setMobileBoardTab(col.id)}
                    className={`rounded-xl border px-2.5 py-2 text-center transition-all ${
                      active
                        ? 'bg-pastoral text-white border-pastoral shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    <div className="text-[11px] font-black truncate">{col.title}</div>
                    <div
                      className={`text-xs font-extrabold ${
                        active ? 'text-pastoral-gold' : 'text-slate-500'
                      }`}
                    >
                      {col.items.length}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Tablero de 3 columnas en escritorio / columna seleccionada en móvil */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              {boardColumns.map((col) => (
                <div
                  key={col.id}
                  className={`${
                    mobileBoardTab === col.id ? 'block' : 'hidden lg:block'
                  } rounded-3xl border p-3.5 space-y-3 ${col.columnCls}`}
                >
                  <div
                    className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 ${col.headerCls}`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black truncate">{col.title}</div>
                      <div className="text-[10px] font-semibold opacity-75 truncate">
                        {col.subtitle}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center justify-center min-w-[28px] h-7 rounded-full px-2 text-xs font-black shrink-0 ${col.badgeCls}`}
                    >
                      {col.items.length}
                    </span>
                  </div>

                  {col.items.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300/80 bg-white/60 p-6 text-center text-[11px] font-semibold text-slate-400">
                      Sin participantes en esta columna
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-[70vh] overflow-y-auto pr-0.5">
                      {col.items.map((p) => renderPermitCard(p, true))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })()}
        </>
      )}

      {/* Modal Confirmación Marcado Masivo (Salida / Regreso para todos) */}
      <Modal
        open={Boolean(bulkDirection)}
        onClose={() => {
          if (!bulkProgress) setBulkDirection(null);
        }}
        title={
          bulkDirection === 'SALIDA'
            ? settings.scanOrder === 'exit_return'
              ? 'Marcar Salida del Plantel para todos'
              : 'Marcar Salida para todos'
            : settings.scanOrder === 'exit_return'
              ? 'Marcar Regreso al Plantel para todos'
              : 'Marcar Entrada / Regreso para todos'
        }
        maxWidth="max-w-lg"
      >
        {bulkDirection && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
              Se aplicará únicamente a permisos <strong>aprobados</strong> dentro de tu filtro actual
              (Plantel: <strong>{plantelFilter}</strong> · Modalidad: <strong>{modeFilter}</strong>).
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                1. Alcance del marcado
              </div>
              <button
                type="button"
                disabled={Boolean(bulkProgress)}
                onClick={() => setBulkScope('pending_step')}
                className={`w-full flex items-center justify-between gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                  bulkScope === 'pending_step'
                    ? 'border-indigo-600 bg-indigo-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div>
                  <p className="text-xs font-extrabold text-slate-900">
                    {bulkDirection === 'SALIDA'
                      ? settings.scanOrder === 'exit_return'
                        ? 'Alumnos sin salida registrada aún'
                        : 'Alumnos que están adentro ahorita (con entrada)'
                      : settings.scanOrder === 'exit_return'
                        ? 'Alumnos que están en salida ahorita (falta regreso)'
                        : 'Alumnos sin entrada registrada aún'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Paso natural siguiente sin afectar a los demás
                  </p>
                </div>
                <span
                  className={`rounded-xl px-2.5 py-1 text-xs font-black shrink-0 ${
                    bulkScope === 'pending_step'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {bulkCandidateGroups.pendingStep.length}
                </span>
              </button>

              <button
                type="button"
                disabled={Boolean(bulkProgress)}
                onClick={() => setBulkScope('all_not_in_state')}
                className={`w-full flex items-center justify-between gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                  bulkScope === 'all_not_in_state'
                    ? 'border-indigo-600 bg-indigo-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div>
                  <p className="text-xs font-extrabold text-slate-900">
                    {bulkDirection === 'SALIDA'
                      ? 'Todos los aprobados del filtro actual que no tienen Salida'
                      : 'Todos los aprobados del filtro actual que no tienen Regreso/Entrada'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Útil si no se registró el paso anterior uno por uno
                  </p>
                </div>
                <span
                  className={`rounded-xl px-2.5 py-1 text-xs font-black shrink-0 ${
                    bulkScope === 'all_not_in_state'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {bulkCandidateGroups.allNotInState.length}
                </span>
              </button>
            </div>

            {automationService.isConfigured(portalSettings) && (
              <label className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={Boolean(bulkProgress)}
                  checked={bulkSendEmail}
                  onChange={(e) => setBulkSendEmail(e.target.checked)}
                  className="mt-0.5 rounded text-indigo-600"
                />
                <span className="text-xs text-slate-700">
                  <strong className="text-slate-900">
                    Enviar correo de aviso a papás al marcar
                  </strong>{' '}
                  ({bulkEmailTargetsCount} correo{bulkEmailTargetsCount === 1 ? '' : 's'} de
                  menores con email registrado). Desmarca si solo quieres actualizar el control interno.
                </span>
              </label>
            )}

            {bulkProgress && (
              <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-extrabold text-indigo-950">
                  <span>Registrando movimientos...</span>
                  <span>
                    {bulkProgress.current} / {bulkProgress.total}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-indigo-200 overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 transition-all"
                    style={{
                      width: `${Math.round((bulkProgress.current / bulkProgress.total) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={Boolean(bulkProgress)}
                onClick={() => setBulkDirection(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={Boolean(bulkProgress) || activeBulkTargets.length === 0}
                onClick={handleExecuteBulkMovement}
                className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-extrabold text-white shadow-sm disabled:opacity-50 cursor-pointer ${
                  bulkDirection === 'SALIDA'
                    ? 'bg-indigo-600 hover:bg-indigo-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {bulkDirection === 'SALIDA' ? (
                  <LogOut className="h-4 w-4" />
                ) : (
                  <LogIn className="h-4 w-4" />
                )}
                <span>
                  {bulkProgress
                    ? 'Procesando...'
                    : `Confirmar (${activeBulkTargets.length} alumno${
                        activeBulkTargets.length === 1 ? '' : 's'
                      })`}
                </span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Escáner de Entradas y Salidas */}
      <Modal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        title="Escáner de Entradas y Salidas · Permisos de Traslado"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          {settings.gatePinEnabled && settings.gatePin && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-indigo-50 border border-indigo-200 px-3.5 py-2.5 text-xs">
              <div>
                <span className="font-black text-indigo-950">Acceso Puerta externo activo</span>
                <span className="text-indigo-700 ml-2 font-mono font-bold">
                  PIN: {settings.gatePin}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(gateUrl);
                  onToast?.('Enlace de Escáner Puerta copiado');
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold px-2.5 py-1 text-[11px]"
              >
                <Copy className="h-3 w-3" />
                <span>Copiar enlace Puerta</span>
              </button>
            </div>
          )}

          {onSavePortalSettings && (
            <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-black text-emerald-950">
                    Enlace confidencial para voluntarios sin cuenta (Manifiesto)
                  </div>
                  <p className="text-[11px] text-emerald-900/80">
                    Permite buscar por nombre o folio en puerta sin exponer correos, teléfonos ni datos médicos.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={publishingManifest}
                    onClick={() => handlePublishGateManifest({ regenerate: false })}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-extrabold px-3 py-1.5 text-[11px]"
                  >
                    <RefreshCw className={`h-3 w-3 ${publishingManifest ? 'animate-spin' : ''}`} />
                    <span>
                      {gateManifestUrl ? 'Actualizar lista' : 'Generar enlace secreto'}
                    </span>
                  </button>
                  {gateManifestUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(gateManifestUrl);
                          onToast?.('Enlace secreto de puerta copiado');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-white border border-emerald-300 text-emerald-900 font-bold px-2.5 py-1.5 text-[11px]"
                      >
                        <Copy className="h-3 w-3" />
                        <span>Copiar</span>
                      </button>
                      <button
                        type="button"
                        disabled={publishingManifest}
                        onClick={() => handlePublishGateManifest({ regenerate: true })}
                        className="inline-flex items-center gap-1 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold px-2.5 py-1.5 text-[11px]"
                        title="Invalida el enlace anterior y crea uno nuevo"
                      >
                        <span>Regenerar enlace</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
              {gateManifestUrl && (
                <div className="rounded-xl bg-white border border-emerald-200 px-3 py-1.5 text-[11px] font-mono text-emerald-900 truncate">
                  {gateManifestUrl}
                </div>
              )}
            </div>
          )}

          <TransportScannerCore
            permits={campaignPermits}
            scanOrder={settings.scanOrder || 'entry_exit'}
            askTransportOption={settings.askTransportOption === true}
            active={scannerOpen}
            onRefreshPermits={async () => {
              const fresh = await transportPermitService.listAllPermits();
              setPermits(fresh || []);
              return (fresh || []).filter((p) => getPermitCampaignId(p) === settings.id);
            }}
            onRecordMovement={handleRecordMovement}
          />
        </div>
      </Modal>

      {/* Modal Ver Pase Digital */}
      <Modal
        open={Boolean(viewingPass)}
        onClose={() => setViewingPass(null)}
        title={`Pase de Traslado · ${viewingPass?.studentName || ''}`}
        maxWidth="max-w-md"
      >
        {viewingPass && <TransportPassCard permit={viewingPass} />}
      </Modal>

      {/* Modal Ver INE y Firma */}
      <Modal
        open={Boolean(viewingIne)}
        onClose={() => setViewingIne(null)}
        title={`Verificación de INE y Firma · ${viewingIne?.parentName || ''}`}
        maxWidth="max-w-lg"
      >
        {viewingIne && (
          <div className="space-y-4">
            {viewingIne.inePhotoDataUrl && (
              <div>
                <div className="text-[11px] font-extrabold uppercase text-slate-500 mb-1">
                  Foto de INE adjunta
                </div>
                <img
                  src={viewingIne.inePhotoDataUrl}
                  alt="INE"
                  className="w-full rounded-2xl border border-slate-200 max-h-64 object-contain bg-slate-50"
                />
              </div>
            )}
            {viewingIne.signatureDataUrl && (
              <div>
                <div className="text-[11px] font-extrabold uppercase text-slate-500 mb-1">
                  Firma digital
                </div>
                <img
                  src={viewingIne.signatureDataUrl}
                  alt="Firma"
                  className="w-full rounded-2xl border border-slate-200 max-h-36 object-contain bg-white"
                />
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal Configurar Permiso / Carta Responsiva */}
      <Modal
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        title={
          draftSettings.templateType === 'retiro'
            ? 'Configurar Permiso / Carta Responsiva'
            : 'Configurar Permiso de Traslado'
        }
        maxWidth="max-w-xl"
      >
        <div className="space-y-3.5">
          {/* Estado abierto / cerrado */}
          <label className="flex items-center justify-between gap-2 rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 cursor-pointer">
            <div>
              <div className="text-xs font-black text-slate-800">
                Formulario público abierto
              </div>
              <div className="text-[11px] text-slate-500">
                Desmarca para cerrar el enlace cuando termine el evento.
              </div>
            </div>
            <input
              type="checkbox"
              checked={draftSettings.enabled !== false}
              onChange={(e) => setDraftSettings((p) => ({ ...p, enabled: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-pastoral"
            />
          </label>

          <div>
            <label className="block text-[11px] font-extrabold uppercase text-slate-700 mb-1">
              Nombre del evento o actividad
            </label>
            <input
              type="text"
              value={draftSettings.eventTitle || ''}
              onChange={(e) => setDraftSettings((p) => ({ ...p, eventTitle: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
            />
          </div>

          {draftSettings.templateType === 'retiro' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-extrabold uppercase text-slate-700 mb-1">
                    Fecha(s) (texto en la carta)
                  </label>
                  <input
                    type="text"
                    value={draftSettings.eventDatesText || ''}
                    onChange={(e) =>
                      setDraftSettings((p) => ({ ...p, eventDatesText: e.target.value }))
                    }
                    placeholder="Ej. Sábado 19 de diciembre de 2026"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold uppercase text-slate-700 mb-1">
                    Horario (opc.)
                  </label>
                  <input
                    type="text"
                    value={draftSettings.scheduleText || ''}
                    onChange={(e) =>
                      setDraftSettings((p) => ({ ...p, scheduleText: e.target.value }))
                    }
                    placeholder="Ej. 4:00 pm a 8:30 pm"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-extrabold uppercase text-slate-700 mb-1">
                  Lugar / Sede
                </label>
                <input
                  type="text"
                  value={draftSettings.locationText || ''}
                  onChange={(e) =>
                    setDraftSettings((p) => ({ ...p, locationText: e.target.value }))
                  }
                  placeholder="Ej. Templo San Juan Bosco / Casa de Retiros"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold uppercase text-slate-700 mb-1">
                  Indicaciones / Qué llevar (aparece en la Guía para Familias)
                </label>
                <textarea
                  rows={2}
                  value={draftSettings.guideNotes || ''}
                  onChange={(e) => setDraftSettings((p) => ({ ...p, guideNotes: e.target.value }))}
                  placeholder="Ej. Llevar ropa cómoda, botella de agua, lunch y sudadera..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold uppercase text-slate-700 mb-1">
                  Cláusula o nota adicional en la Carta Responsiva (opc.)
                </label>
                <textarea
                  rows={2}
                  value={draftSettings.customLegalNote || ''}
                  onChange={(e) =>
                    setDraftSettings((p) => ({ ...p, customLegalNote: e.target.value }))
                  }
                  placeholder="Ej. Autorizo la participación en actividades deportivas/alberca o el reglamento específico del campamento..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              {/* Orden de escaneo en puerta */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                <div className="text-[10px] font-black uppercase text-slate-500">
                  Orden del Escáner y avisos por correo
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDraftSettings((p) => ({ ...p, scanOrder: 'entry_exit' }))}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      (draftSettings.scanOrder || 'entry_exit') === 'entry_exit'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <div className="text-xs font-black">Llegada a sede (Entrada → Salida)</div>
                    <div className="text-[10px] mt-0.5">
                      Ej. Posada o Retiro: 1.º llega a la actividad, 2.º sale.
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftSettings((p) => ({ ...p, scanOrder: 'exit_return' }))}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      draftSettings.scanOrder === 'exit_return'
                        ? 'bg-indigo-50 border-indigo-500 text-indigo-950'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <div className="text-xs font-black">Salida escolar (Salida → Regreso)</div>
                    <div className="text-[10px] mt-0.5">
                      Ej. Misa Virgen de Guadalupe: 1.º sale del plantel, 2.º regresa.
                    </div>
                  </button>
                </div>
              </div>

              {/* Campos configurables de la Carta Responsiva */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                <div className="text-[10px] font-black uppercase text-slate-500">
                  Opciones y campos del formulario
                </div>
                {[
                  ['allowAdultSelfSign', 'Permitir firma propia a mayores de edad (18+: exalumnos, animadores)'],
                  ['askAllergies', 'Pedir alergias, medicamentos o cuidados médicos'],
                  ['askAuthorizedPickup', 'Pedir personas autorizadas para recoger al menor'],
                  ['askImageConsent', 'Pedir autorización de uso de imagen institucional'],
                  ['askTransportOption', 'Habrá camión escolar (preguntar Transporte ESFER vs. traslado propio)'],
                  ['requireInePhoto', 'Solicitar foto de INE / identificación oficial'],
                  ['notifyParentOnScan', 'Avisar por correo a papás al registrar Entrada y Salida'],
                  ['requireStudentRoster', 'Validar alumnos contra el Padrón CSV cargado'],
                ].map(([key, label]) => {
                  const checked =
                    key === 'askTransportOption' || key === 'requireStudentRoster'
                      ? draftSettings[key] === true
                      : draftSettings[key] !== false;
                  return (
                    <label
                      key={key}
                      className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setDraftSettings((p) => ({ ...p, [key]: e.target.checked }))
                        }
                        className="h-3.5 w-3.5 rounded border-slate-300 text-pastoral shrink-0"
                      />
                      <span>{label}</span>
                    </label>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-[11px] font-extrabold uppercase text-slate-700 mb-1">
                  Días de preparación (texto legal)
                </label>
                <input
                  type="text"
                  value={draftSettings.prepDatesText || ''}
                  onChange={(e) =>
                    setDraftSettings((p) => ({ ...p, prepDatesText: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold uppercase text-slate-700 mb-1">
                  Días del evento (texto legal)
                </label>
                <input
                  type="text"
                  value={draftSettings.eventDatesText || ''}
                  onChange={(e) =>
                    setDraftSettings((p) => ({ ...p, eventDatesText: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold uppercase text-slate-700 mb-1">
                  Fechas habilitadas para permanencia vespertina (una por línea)
                </label>
                <textarea
                  rows={3}
                  value={
                    Array.isArray(draftSettings.permanenceDates)
                      ? draftSettings.permanenceDates.join('\n')
                      : DEFAULT_TRANSPORT_SETTINGS.permanenceDates.join('\n')
                  }
                  onChange={(e) =>
                    setDraftSettings((p) => ({
                      ...p,
                      permanenceDates: e.target.value
                        .split('\n')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    }))
                  }
                  placeholder={'Lunes 18 de enero de 2027\nViernes 22 de enero de 2027'}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftSettings.requireInePhoto !== false}
                  onChange={(e) =>
                    setDraftSettings((p) => ({ ...p, requireInePhoto: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-pastoral"
                />
                <span className="text-xs font-bold text-slate-700">
                  Solicitar foto de INE / identificación oficial
                </span>
              </label>
              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftSettings.notifyParentOnScan !== false}
                  onChange={(e) =>
                    setDraftSettings((p) => ({ ...p, notifyParentOnScan: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-pastoral"
                />
                <span className="text-xs font-bold text-slate-700">
                  Avisar por correo a papás al registrar Entrada y Salida
                </span>
              </label>
              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(draftSettings.requireStudentRoster)}
                  onChange={(e) =>
                    setDraftSettings((p) => ({ ...p, requireStudentRoster: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-pastoral"
                />
                <span className="text-xs font-bold text-slate-700">
                  Validar alumnos contra el Padrón CSV cargado
                </span>
              </label>
            </>
          )}

          {/* Mantenimiento / Privacidad: Liberar fotos de INE */}
          <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-amber-950">
                Almacenamiento y Privacidad (Fotos de INE)
              </div>
              <span className="rounded-full bg-white border border-amber-200 px-2 py-0.5 text-[10px] font-black text-amber-900">
                {ineStats.count > 0 ? `${ineStats.count} foto(s) · ~${ineStats.sizeLabel}` : '0 fotos guardadas'}
              </span>
            </div>
            <p className="text-[11px] text-amber-900/90 leading-snug">
              Al concluir el evento, puedes liberar las fotos de INE para ahorrar espacio y proteger datos personales. Los nombres, folios, firmas y asistencias se conservan intactos.
            </p>
            <button
              type="button"
              disabled={ineStats.count === 0 || purgingIne}
              onClick={handlePurgeInePhotos}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white px-3 py-2 text-xs font-extrabold"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>
                {purgingIne
                  ? 'Liberando fotos de INE...'
                  : `Liberar fotos de INE de esta campaña (${ineStats.count})`}
              </span>
            </button>
          </div>
          <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-3 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(draftSettings.gatePinEnabled)}
                onChange={(e) =>
                  setDraftSettings((p) => ({
                    ...p,
                    gatePinEnabled: e.target.checked,
                    gatePin: p.gatePin || String(Math.floor(1000 + Math.random() * 9000)),
                  }))
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-700"
              />
              <span className="text-xs font-extrabold text-indigo-950">
                Habilitar Escáner en Puerta externo (con PIN temporal)
              </span>
            </label>
            {draftSettings.gatePinEnabled && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-bold text-indigo-900">PIN de 4 dígitos:</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={draftSettings.gatePin || ''}
                    onChange={(e) =>
                      setDraftSettings((p) => ({
                        ...p,
                        gatePin: e.target.value.replace(/[^0-9]/g, '').slice(0, 6),
                      }))
                    }
                    className="w-24 rounded-lg border border-indigo-300 bg-white px-2.5 py-1 text-xs font-mono font-black text-center"
                  />
                </div>
                <p className="text-[10px] text-indigo-800">
                  Enlace para personal de puerta/camión:{' '}
                  <span className="font-mono font-bold break-all">{gateUrl}</span>
                </p>
              </div>
            )}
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
              Guardar
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal Crear Nuevo Permiso / Carta Responsiva */}
      <Modal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="Crear Nuevo Permiso / Carta Responsiva"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateCampaign} className="space-y-3.5">
          <div className="space-y-1.5">
            <label className="block text-[11px] font-extrabold uppercase text-slate-700">
              Tipo de plantilla
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  setNewDraft((p) => ({ ...DEFAULT_RETIRO_CAMPAIGN, eventTitle: p.eventTitle }))
                }
                className={`rounded-xl border p-2.5 text-left ${
                  newDraft.templateType === 'retiro'
                    ? 'bg-violet-50 border-violet-500 text-violet-950'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <div className="text-xs font-black">Retiro / Experiencia</div>
                <div className="text-[10px] mt-0.5">
                  Alergias, quién recoge, uso de imagen y traslado
                </div>
              </button>
              <button
                type="button"
                onClick={() =>
                  setNewDraft((p) => ({
                    ...DEFAULT_TRANSPORT_SETTINGS,
                    id: '',
                    eventTitle: p.eventTitle,
                    templateType: 'semana_cultural',
                  }))
                }
                className={`rounded-xl border p-2.5 text-left ${
                  newDraft.templateType === 'semana_cultural'
                    ? 'bg-blue-50 border-blue-500 text-blue-950'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <div className="text-xs font-black">Traslado (Tipo Semana Cultural)</div>
                <div className="text-[10px] mt-0.5">
                  Auto propio, compañero, camión y permanencia
                </div>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-extrabold uppercase text-slate-700 mb-1">
              Nombre del retiro o actividad *
            </label>
            <input
              type="text"
              required
              value={newDraft.eventTitle || ''}
              onChange={(e) => setNewDraft((p) => ({ ...p, eventTitle: e.target.value }))}
              placeholder="Ej. Retiro de Confirmaciones 2027 / Campamento ADS"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-extrabold uppercase text-slate-700 mb-1">
                Fecha(s)
              </label>
              <input
                type="text"
                value={newDraft.eventDatesText || ''}
                onChange={(e) => setNewDraft((p) => ({ ...p, eventDatesText: e.target.value }))}
                placeholder="Ej. 14 y 15 de marzo de 2027"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-extrabold uppercase text-slate-700 mb-1">
                Horario (opc.)
              </label>
              <input
                type="text"
                value={newDraft.scheduleText || ''}
                onChange={(e) => setNewDraft((p) => ({ ...p, scheduleText: e.target.value }))}
                placeholder="Ej. Salida 8:00 am · Regreso 5:00 pm"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-extrabold uppercase text-slate-700 mb-1">
              Lugar / Sede
            </label>
            <input
              type="text"
              value={newDraft.locationText || ''}
              onChange={(e) => setNewDraft((p) => ({ ...p, locationText: e.target.value }))}
              placeholder="Ej. Casa de Retiros / Plantel Cordilleras"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          {newDraft.templateType === 'retiro' && (
            <>
              <div>
                <label className="block text-[11px] font-extrabold uppercase text-slate-700 mb-1">
                  Indicaciones / Qué llevar (para la Guía de Familias, opc.)
                </label>
                <textarea
                  rows={2}
                  value={newDraft.guideNotes || ''}
                  onChange={(e) => setNewDraft((p) => ({ ...p, guideNotes: e.target.value }))}
                  placeholder="Ej. Ropa cómoda, botella de agua, lunch, llegada 7:45 am..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                <div className="text-[10px] font-black uppercase text-slate-500">
                  Orden del Escáner y avisos por correo
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewDraft((p) => ({ ...p, scanOrder: 'entry_exit' }))}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      (newDraft.scanOrder || 'entry_exit') === 'entry_exit'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <div className="text-xs font-black">Llegada a sede (Entrada → Salida)</div>
                    <div className="text-[10px] mt-0.5">
                      Posada o Retiro: 1.º llega, 2.º sale.
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewDraft((p) => ({ ...p, scanOrder: 'exit_return' }))}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      newDraft.scanOrder === 'exit_return'
                        ? 'bg-indigo-50 border-indigo-500 text-indigo-950'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <div className="text-xs font-black">Salida escolar (Salida → Regreso)</div>
                    <div className="text-[10px] mt-0.5">
                      Visita/Templo: 1.º sale del plantel, 2.º regresa.
                    </div>
                  </button>
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
                <div className="text-[10px] font-black uppercase text-slate-500">
                  Campos a solicitar en la responsiva (además de Firma digital)
                </div>
                {[
                  ['allowAdultSelfSign', 'Habrá exalumnos o mayores de edad (18+) con firma propia'],
                  ['requireInePhoto', 'Solicitar foto de INE / identificación oficial'],
                  ['askTransportOption', 'Habrá camión escolar (preguntar Transporte ESFER vs. traslado propio)'],
                  ['askAllergies', 'Alergias, medicamentos o cuidados médicos'],
                  ['askAuthorizedPickup', 'Personas autorizadas para recoger al alumno'],
                  ['askImageConsent', 'Autorización de uso de imagen institucional'],
                ].map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={
                        key === 'askTransportOption' || key === 'allowAdultSelfSign'
                          ? newDraft[key] === true
                          : newDraft[key] !== false
                      }
                      onChange={(e) => setNewDraft((p) => ({ ...p, [key]: e.target.checked }))}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-pastoral"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-4 py-2 text-xs font-extrabold"
            >
              Crear Permiso
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
