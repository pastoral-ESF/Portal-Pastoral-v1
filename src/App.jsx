import React, { useState, useMemo, useCallback, useEffect, useRef, Suspense, lazy } from 'react';
import { ROLES, isFullAdminRole, isPastoralTeamRole } from './constants/config';
import { storageService, buildUnifiedCalendarEvents } from './services/storageService';
import { authService } from './services/authService';
import { biometricLockService, BIOMETRIC_AUTO_LOCK_MS } from './services/biometricLockService';
import { auditService } from './services/auditService';
import { pushService } from './services/pushService';
import { automationService } from './services/automationService';
import { automationConfigService } from './services/automationConfigService';
import { publicInboxService } from './services/publicInboxService';
import { buildQrImageUrl } from './services/evaluationService';
import { ToastContainer } from './components/common/ToastContainer';
import { AppUpdateBanner } from './components/common/AppUpdateBanner';
import { PrintableLayer } from './components/backstage/PrintableLayer';
import { PublicRouteRenderer } from './components/public/PublicRouteRenderer';
import { BackstageRouter } from './components/backstage/BackstageRouter';
import { BiometricLockScreen } from './components/backstage/BiometricLockScreen';
import { parseAllHashRoutes, resolveInitialMode } from './utils/hashRouter';
import {
  DEFAULT_ACTIVE_CYCLE,
  getItemCycle,
  collectAvailableCycles,
} from './utils/schoolCycle';

const lazyNamed = (loader, exportName) =>
  lazy(() => loader().then((m) => ({ default: m[exportName] })));

function LazyViewFallback() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center p-6">
      <div className="flex items-center gap-3 rounded-2xl bg-white border border-slate-200 px-4 py-3 shadow-sm">
        <div className="h-5 w-5 rounded-full border-2 border-pastoral/20 border-t-pastoral animate-spin" />
        <span className="text-xs font-bold text-slate-600">Cargando módulo...</span>
      </div>
    </div>
  );
}

const BackstageGate = lazyNamed(() => import('./components/backstage/BackstageGate'), 'BackstageGate');
const NewCycleWizardModal = lazyNamed(
  () => import('./components/backstage/NewCycleWizardModal'),
  'NewCycleWizardModal'
);

export default function App() {
  const [db, setDb] = useState(() => storageService.getAllData());
  const [remoteLoaded, setRemoteLoaded] = useState(false);
  const [routes, setRoutes] = useState(() => parseAllHashRoutes());
  const [publicInboxMessages, setPublicInboxMessages] = useState([]);
  const [mode, setMode] = useState(() => resolveInitialMode()); // 'gate' | 'backstage' | 'public' | 'evaluate' | 'register' | 'study'
  const [publicTab, setPublicTab] = useState('home');
  const [currentUser, setCurrentUser] = useState(null);
  const [backstageTab, setBackstageTab] = useState('dashboard');
  const [editingCartaIntent, setEditingCartaIntent] = useState(null);
  const [taskEventIntent, setTaskEventIntent] = useState(null);
  const [evaluatingEvent, setEvaluatingEvent] = useState(null);
  const [registeringEvent, setRegisteringEvent] = useState(null);
  const [registrationCenterEventId, setRegistrationCenterEventId] = useState('');
  const [activeCycle, setActiveCycle] = useState(DEFAULT_ACTIVE_CYCLE);
  const [cycleWizardOpen, setCycleWizardOpen] = useState(false);
  const [printJob, setPrintJob] = useState(null); // { type: 'carta' | 'plantaFisica', data }
  const [toasts, setToasts] = useState([]);
  const [privateAutomation, setPrivateAutomation] = useState({});
  const [biometricLocked, setBiometricLocked] = useState(false);
  const passwordAuthJustCompletedRef = useRef(false);
  const currentUserRef = useRef(null);
  const hiddenAtRef = useRef(0);

  const backstageRole = currentUser?.role || null;
  const isFullAdmin = isFullAdminRole(backstageRole);
  const isCoordinatorOnly = backstageRole === ROLES.COORDINADOR;
  const isPastoralTeam = isPastoralTeamRole(backstageRole);
  // Si es Auxiliar/Agente de Pastoral con plantel asignado, su alcance se enfoca en su propio plantel
  const auxPlantel =
    backstageRole === ROLES.AUXILIAR &&
    currentUser?.plantel &&
    currentUser.plantel !== 'General'
      ? currentUser.plantel
      : null;

  // Suscripción a Firebase Auth (o sesión local) y sincronización con Firestore
  useEffect(() => {
    const unsubAuth = authService.subscribe((user) => {
      if (user) {
        if (user.role === ROLES.SIN_ACCESO) {
          setCurrentUser(null);
          authService.logout().catch(() => {});
          if (!user.pendingEmailVerification) {
            addToast(
              'Tu cuenta aún no tiene acceso. Pide a Coordinación de Pastoral que la active.',
              'error'
            );
          }
          return;
        }
        setCurrentUser(user);
        currentUserRef.current = user;
        if (
          !passwordAuthJustCompletedRef.current &&
          biometricLockService.isEnrolledForUser(user.uid)
        ) {
          setBiometricLocked(true);
        }
        pushService.syncUserTags(user).catch(() => {});
        setBackstageTab((prev) =>
          user.role === ROLES.ANIMADOR ? 'repositorio' : prev || 'dashboard'
        );
        setMode((prev) => (prev === 'gate' ? 'backstage' : prev));
      } else {
        setCurrentUser(null);
        currentUserRef.current = null;
        setBiometricLocked(false);
      }
    });

    const unsubRemote = storageService.subscribeRemote((remoteDb, meta) => {
      setDb(remoteDb);
      if (!meta?.fromCache) {
        setRemoteLoaded(true);
      }
    });
    const remoteFallbackTimer = setTimeout(() => {
      setRemoteLoaded(true);
    }, 12000);

    const handleHashChange = () => {
      const nextRoutes = parseAllHashRoutes();
      setRoutes(nextRoutes);
      const nextMode = resolveInitialMode(nextRoutes);
      if (nextMode !== 'gate') {
        setMode(nextMode);
      }
    };
    window.addEventListener('hashchange', handleHashChange);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
        return;
      }
      const user = currentUserRef.current;
      if (
        hiddenAtRef.current &&
        Date.now() - hiddenAtRef.current >= BIOMETRIC_AUTO_LOCK_MS &&
        user?.uid &&
        biometricLockService.isEnrolledForUser(user.uid)
      ) {
        setBiometricLocked(true);
      }
      hiddenAtRef.current = 0;
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      unsubAuth();
      unsubRemote();
      clearTimeout(remoteFallbackTimer);
      window.removeEventListener('hashchange', handleHashChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const addToast = useCallback((message, type = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const effectivePortalSettings = useMemo(() => {
    const base = db.portalSettings || {};
    if (!currentUser || currentUser.role === ROLES.SIN_ACCESO) return base;
    return {
      ...base,
      ...(privateAutomation?.googleAutomationUrl
        ? { googleAutomationUrl: privateAutomation.googleAutomationUrl }
        : {}),
      ...(privateAutomation?.googleAutomationSecret
        ? { googleAutomationSecret: privateAutomation.googleAutomationSecret }
        : {}),
      ...(privateAutomation?.googlePublicMailerSecret
        ? { googlePublicMailerSecret: privateAutomation.googlePublicMailerSecret }
        : {}),
      ...(privateAutomation?.calendarFeedToken
        ? { calendarFeedToken: privateAutomation.calendarFeedToken }
        : {}),
    };
  }, [db.portalSettings, currentUser, privateAutomation]);

  useEffect(() => {
    if (!currentUser || currentUser.role === ROLES.SIN_ACCESO) {
      setPrivateAutomation({});
      return undefined;
    }
    return automationConfigService.subscribe(setPrivateAutomation);
  }, [currentUser]);

  useEffect(() => {
    if (!isFullAdmin || !db?.portalSettings?.googleAutomationSecret) return;
    automationConfigService
      .savePrivateConfig({
        googleAutomationUrl:
          privateAutomation?.googleAutomationUrl || db.portalSettings?.googleAutomationUrl || '',
        googleAutomationSecret:
          privateAutomation?.googleAutomationSecret || db.portalSettings.googleAutomationSecret,
        googlePublicMailerSecret:
          privateAutomation?.googlePublicMailerSecret ||
          db.portalSettings?.googlePublicMailerSecret ||
          '',
      })
      .catch(() => {});
  }, [isFullAdmin, db?.portalSettings, privateAutomation]);

  const publicEvents = useMemo(
    () => buildUnifiedCalendarEvents(db, { onlyPublic: true }),
    [db]
  );

  const allUnifiedEvents = useMemo(
    () => buildUnifiedCalendarEvents(db, { onlyPublic: false }),
    [db]
  );

  const availableCycles = useMemo(
    () => collectAvailableCycles(db.cartasDescriptivas, db.quickEvents),
    [db.cartasDescriptivas, db.quickEvents]
  );

  // Helper para saber si una Carta Descriptiva está asignada al usuario actual (por responsable o diseñador)
  const isCartaAssignedToCurrentUser = useCallback(
    (carta) => {
      if (!carta || !currentUser) return false;
      const norm = (s = '') =>
        String(s || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
      const myName = norm(currentUser.name);
      if (!myName) return false;
      const myFirstTwo = myName.split(' ').slice(0, 2).join(' ');
      const matchesName = (candidate = '') => {
        const cn = norm(candidate);
        if (!cn) return false;
        return cn === myName || cn.includes(myName) || myName.includes(cn) || (myFirstTwo.length >= 5 && cn.includes(myFirstTwo));
      };
      if (Array.isArray(carta.responsibleNames) && carta.responsibleNames.some(matchesName)) {
        return true;
      }
      if (
        carta.responsibleName &&
        String(carta.responsibleName)
          .split(',')
          .some((part) => matchesName(part))
      ) {
        return true;
      }
      if (carta.designer && matchesName(carta.designer)) {
        return true;
      }
      return false;
    },
    [currentUser]
  );

  // Colecciones filtradas por ciclo escolar y por perfil/plantel cuando el usuario es Auxiliar / Agente de Pastoral
  const scopedCartas = useMemo(() => {
    const byCycle =
      activeCycle === 'Todos'
        ? db.cartasDescriptivas || []
        : (db.cartasDescriptivas || []).filter((c) => getItemCycle(c) === activeCycle);
    if (!auxPlantel) return byCycle;
    return byCycle.filter((c) => c.plantel === auxPlantel || isCartaAssignedToCurrentUser(c));
  }, [db.cartasDescriptivas, auxPlantel, activeCycle, isCartaAssignedToCurrentUser]);

  const scopedUnifiedEvents = useMemo(() => {
    const byCycle =
      activeCycle === 'Todos'
        ? allUnifiedEvents
        : allUnifiedEvents.filter((e) => getItemCycle(e) === activeCycle);
    if (!auxPlantel) return byCycle;
    const assignedCartaIds = new Set(
      (db.cartasDescriptivas || [])
        .filter((c) => isCartaAssignedToCurrentUser(c))
        .flatMap((c) => [c.id, c.linkedQuickEventId].filter(Boolean))
    );
    return byCycle.filter(
      (e) =>
        e.plantel === auxPlantel ||
        e.plantel === 'General' ||
        assignedCartaIds.has(e.id) ||
        (e.linkedQuickEventId && assignedCartaIds.has(e.linkedQuickEventId))
    );
  }, [allUnifiedEvents, db.cartasDescriptivas, auxPlantel, activeCycle, isCartaAssignedToCurrentUser]);

  const scopedQuickEvents = useMemo(() => {
    const byCycle =
      activeCycle === 'Todos'
        ? db.quickEvents || []
        : (db.quickEvents || []).filter((e) => getItemCycle(e) === activeCycle);
    if (!auxPlantel) return byCycle;
    return byCycle.filter((e) => e.plantel === auxPlantel);
  }, [db.quickEvents, auxPlantel, activeCycle]);

  const scopedNotices = useMemo(() => {
    if (!auxPlantel) return db.notices || [];
    return (db.notices || []).filter((n) => n.plantel === auxPlantel || n.plantel === 'General');
  }, [db.notices, auxPlantel]);

  // Cargar mensajes del buzón público desde /publicInbox cuando el equipo tiene sesión activa
  useEffect(() => {
    if (!isPastoralTeam) {
      setPublicInboxMessages([]);
      return;
    }
    let active = true;
    publicInboxService
      .listMessages()
      .then((list) => {
        if (active) setPublicInboxMessages(Array.isArray(list) ? list : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isPastoralTeam]);

  const scopedMessages = useMemo(() => {
    const combined = [
      ...publicInboxMessages,
      ...(db.accompanimentMessages || []),
    ].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    if (!auxPlantel) return combined;
    return combined.filter((m) => m.plantel === auxPlantel);
  }, [publicInboxMessages, db.accompanimentMessages, auxPlantel]);

  const unreadInboxCount = useMemo(
    () => scopedMessages.filter((m) => m.status === 'Nuevo').length,
    [scopedMessages]
  );

  const pendingTasksCount = useMemo(() => {
    const userPlantel = currentUser?.plantel || 'General';
    const myUid = currentUser?.uid || '';
    const myEmail = (currentUser?.email || '').trim().toLowerCase();
    return (db.tasks || []).filter((t) => {
      if (t.done) return false;
      const isMine =
        (myUid && t.ownerUid === myUid) ||
        (myEmail && (t.ownerEmail || '').trim().toLowerCase() === myEmail);
      const inAssigneesArray =
        Array.isArray(t.assignees) &&
        t.assignees.some(
          (a) =>
            (myUid && a.uid === myUid) ||
            (myEmail && (a.email || '').trim().toLowerCase() === myEmail)
        );
      const isAssignedToMe =
        inAssigneesArray ||
        (myUid && t.assignedToUid === myUid) ||
        (myEmail && (t.assignedToEmail || '').trim().toLowerCase() === myEmail);
      const hasSpecificAssignee =
        (Array.isArray(t.assignees) && t.assignees.length > 0) ||
        Boolean(t.assignedToUid || t.assignedToEmail);

      if (isFullAdmin) {
        if (
          t.scope === 'personal' &&
          !isMine &&
          !isAssignedToMe &&
          (t.ownerRole === ROLES.SDB || t.ownerRole === ROLES.COORDINADOR)
        ) {
          return false;
        }
        return true;
      }

      if (isMine || isAssignedToMe) return true;
      if (hasSpecificAssignee) return false;
      if (t.scope === 'plantel') return t.plantel === userPlantel;
      if (t.scope === 'general') return true;
      return false;
    }).length;
  }, [db.tasks, currentUser, isFullAdmin]);

  // --- Navegación y Autenticación Backstage ---
  const handleOpenBackstage = () => {
    if (backstageRole) {
      setMode('backstage');
    } else {
      setMode('gate');
    }
  };

  const handleAuthenticated = (user) => {
    passwordAuthJustCompletedRef.current = true;
    setTimeout(() => {
      passwordAuthJustCompletedRef.current = false;
    }, 2000);
    setBiometricLocked(false);
    setCurrentUser(user);
    currentUserRef.current = user;
    setBackstageTab(user.role === ROLES.ANIMADOR ? 'repositorio' : 'dashboard');
    setMode('backstage');
    addToast(
      `Bienvenido, ${user.name} (${user.plantel})`,
      'info'
    );
  };

  const handleLogout = async () => {
    passwordAuthJustCompletedRef.current = false;
    setBiometricLocked(false);
    await authService.logout();
    setCurrentUser(null);
    currentUserRef.current = null;
    setMode('gate');
    addToast('Sesión cerrada correctamente', 'info');
  };

  // --- Impresión (Carta Descriptiva o Solicitud de Planta Física) ---
  const handlePrintCarta = (carta) => {
    setPrintJob({ type: 'carta', data: carta });
    setTimeout(() => {
      window.print();
    }, 120);
  };

  const handlePrintPlantaFisica = (solicitud) => {
    setPrintJob({ type: 'plantaFisica', data: solicitud });
    setTimeout(() => {
      window.print();
    }, 120);
  };

  const handlePrintEvaluationReport = (reportData) => {
    setPrintJob({ type: 'evalReport', data: reportData });
    setTimeout(() => {
      window.print();
    }, 160);
  };

  const handlePrintAttendanceList = (reportData) => {
    setPrintJob({ type: 'attendanceList', data: reportData });
    setTimeout(() => {
      window.print();
    }, 160);
  };

  const handlePrintPermissionSlip = (slipData) => {
    setPrintJob({ type: 'permissionSlip', data: slipData });
    setTimeout(() => {
      window.print();
    }, 140);
  };

  const handlePrintMarcoFormativo = (reportData) => {
    setPrintJob({ type: 'marcoFormativo', data: reportData });
    setTimeout(() => {
      window.print();
    }, 160);
  };

  const handlePrintMjsSession = (sessionData) => {
    setPrintJob({ type: 'mjsSession', data: sessionData });
    setTimeout(() => {
      window.print();
    }, 180);
  };

  const handleToggleMarcoFormativoOpen = (nextOpen) => {
    const updated = storageService.savePortalSettings({
      ...(db.portalSettings || {}),
      marcoFormativoOpen: nextOpen,
    });
    setDb(updated);
    recordAudit(
      'Marco Formativo',
      nextOpen ? 'Abrió' : 'Cerró',
      'Estudio de Caracterización de Destinatarios',
      '',
      'General'
    );
    addToast(
      nextOpen
        ? 'Estudio del Marco Formativo abierto para el personal ESFER'
        : 'Estudio del Marco Formativo cerrado'
    );
  };

  const handleToggleMjsDirectoryOpen = (nextOpen) => {
    const updated = storageService.savePortalSettings({
      ...(db.portalSettings || {}),
      mjsDirectoryOpen: nextOpen,
    });
    setDb(updated);
    recordAudit(
      'Gestión MJS',
      nextOpen ? 'Abrió' : 'Cerró',
      'Autorregistro Directorio MJS',
      '',
      'General'
    );
    addToast(
      nextOpen
        ? 'Autorregistro al Directorio MJS abierto'
        : 'Autorregistro al Directorio MJS cerrado'
    );
  };

  const handleToggleMjsStudyOpen = (nextOpen) => {
    const updated = storageService.savePortalSettings({
      ...(db.portalSettings || {}),
      mjsStudyOpen: nextOpen,
    });
    setDb(updated);
    recordAudit(
      'Gestión MJS',
      nextOpen ? 'Abrió' : 'Cerró',
      'Estudio sobre el MJS',
      '',
      'General'
    );
    addToast(
      nextOpen
        ? 'Estudio sobre el MJS abierto para respuestas'
        : 'Estudio sobre el MJS cerrado'
    );
  };

  const handleSaveMjsPrivacyConfig = ({ enabled, text }) => {
    const updated = storageService.savePortalSettings({
      ...(db.portalSettings || {}),
      mjsDirectoryPrivacyEnabled: enabled,
      mjsDirectoryPrivacyText: text,
    });
    setDb(updated);
    recordAudit(
      'Gestión MJS',
      'Configuró',
      'Aviso de Privacidad Directorio MJS',
      enabled ? 'Activo' : 'Oculto',
      'General'
    );
    addToast(
      enabled
        ? 'Aviso de Privacidad activado y guardado'
        : 'Aviso de Privacidad desactivado en el formulario'
    );
  };

  const handlePrintQrPoster = (posterData) => {
    setPrintJob({ type: 'qrPoster', data: posterData });
    let printed = false;
    const triggerPrint = () => {
      if (printed) return;
      printed = true;
      setTimeout(() => window.print(), 120);
    };
    // Precargar la imagen del código QR antes de abrir el diálogo de impresión
    const img = new Image();
    img.onload = triggerPrint;
    img.onerror = triggerPrint;
    img.src = buildQrImageUrl(posterData.url, 420);
    setTimeout(triggerPrint, 1200);
  };

  // --- Registro automático en Bitácora de Cambios ---
  const recordAudit = useCallback(
    (module, action, targetTitle, details = '', plantel = '') => {
      auditService
        .logActivity({
          actor: currentUser,
          module,
          action,
          targetTitle,
          details,
          plantel,
        })
        .catch(() => {});
    },
    [currentUser]
  );

  // --- Handlers de Persistencia ---
  const mapCartaToCalendarPayload = (c) =>
    c
      ? {
          id: c.id,
          title: c.name || 'Actividad Pastoral',
          date: c.date || '',
          endDate: c.endDate || '',
          startTime: c.startTime || '',
          endTime: c.endTime || '',
          plantel: c.plantel === 'Otro' && c.customPlantel ? c.customPlantel : c.plantel || 'General',
          location: c.location || '',
          category: c.category || 'Pastoral',
          visibility: c.visibility || 'interno',
          description: c.objective || '',
        }
      : null;

  const syncEventToGoogleCalendarInBg = (operation, eventPayload) => {
    if (
      !automationService.isGoogleCalendarInstantConfigured(effectivePortalSettings) ||
      effectivePortalSettings?.googleTeamCalendarAutoSync === false ||
      !eventPayload?.id
    ) {
      return;
    }
    automationService
      .syncGoogleCalendarEvent(effectivePortalSettings, {
        operation,
        event: eventPayload,
      })
      .catch((err) => {
        console.warn('Error en sincronización instantánea con Google Calendar:', err);
      });
  };

  const handleSaveCarta = (carta) => {
    const isEdit = Boolean(carta.id);
    const updated = storageService.saveCarta(carta);
    setDb(updated);
    const savedCarta = carta.id
      ? (updated.cartasDescriptivas || []).find((c) => c.id === carta.id)
      : updated.cartasDescriptivas?.[0];
    if (savedCarta) {
      syncEventToGoogleCalendarInBg('upsert', mapCartaToCalendarPayload(savedCarta));
      if (savedCarta.linkedQuickEventId) {
        syncEventToGoogleCalendarInBg('delete', { id: savedCarta.linkedQuickEventId });
      }
    }
    recordAudit(
      'Carta Descriptiva',
      isEdit ? 'Editó' : 'Creó',
      carta.name || 'Sin título',
      `Estatus: ${carta.status || 'En planeación'} · Visibilidad: ${carta.visibility || 'interno'}`,
      carta.plantel === 'Otro' && carta.customPlantel ? carta.customPlantel : carta.plantel
    );
    addToast(
      carta.visibility === 'publico'
        ? 'Carta Descriptiva guardada y publicada en el Calendario Público'
        : 'Carta Descriptiva guardada en el Calendario Interno'
    );
  };

  const handleSavePepsalDoc = (pepsalDoc) => {
    const updated = storageService.savePepsalDoc(pepsalDoc);
    setDb(updated);
    addToast('Configuración del documento PEPSAL guardada');
  };

  const handleSavePortalSettings = (settings) => {
    const {
      googleAutomationSecret,
      calendarFeedToken,
      ...publicSafeSettings
    } = settings || {};

    if (
      isFullAdmin &&
      (typeof googleAutomationSecret === 'string' ||
        typeof calendarFeedToken === 'string' ||
        typeof publicSafeSettings.googleAutomationUrl === 'string' ||
        typeof publicSafeSettings.googlePublicMailerSecret === 'string')
    ) {
      automationConfigService
        .savePrivateConfig({
          googleAutomationUrl:
            publicSafeSettings.googleAutomationUrl ??
            privateAutomation?.googleAutomationUrl ??
            db.portalSettings?.googleAutomationUrl ??
            '',
          googleAutomationSecret:
            googleAutomationSecret ?? privateAutomation?.googleAutomationSecret ?? '',
          googlePublicMailerSecret:
            publicSafeSettings.googlePublicMailerSecret ??
            privateAutomation?.googlePublicMailerSecret ??
            db.portalSettings?.googlePublicMailerSecret ??
            '',
          calendarFeedToken:
            calendarFeedToken ?? privateAutomation?.calendarFeedToken ?? '',
        })
        .then((savedPrivate) => setPrivateAutomation(savedPrivate))
        .catch(() => {});
    }

    const updated = storageService.savePortalSettings(publicSafeSettings);
    setDb(updated);
    addToast('Configuración general del Portal Público actualizada');
  };

  const handleSaveMjsGroups = (groups) => {
    const updated = storageService.saveMjsGroups(groups);
    setDb(updated);
    addToast('Grupos MJS y WhatsApp actualizados en el Portal Público');
  };

  const handleSaveSacraments = (sacraments) => {
    const updated = storageService.saveSacraments(sacraments);
    setDb(updated);
    addToast('Información de Sacramentos actualizada en el Portal Público');
  };

  const handleSaveMultimedia = (multimedia) => {
    const updated = storageService.saveMultimedia(multimedia);
    setDb(updated);
    addToast('Catálogo Multimedia actualizado en el Portal Público');
  };

  const handleDeleteCarta = (id) => {
    const target = (db.cartasDescriptivas || []).find((c) => c.id === id);
    const updated = storageService.deleteCarta(id);
    setDb(updated);
    syncEventToGoogleCalendarInBg('delete', { id });
    recordAudit(
      'Carta Descriptiva',
      'Eliminó',
      target?.name || id,
      '',
      target?.plantel || ''
    );
    addToast('Carta Descriptiva eliminada', 'info');
  };

  const handleBackupCartaToDrive = async (carta) => {
    if (!carta) return;
    if (!automationService.isStaffConfigured(effectivePortalSettings)) {
      addToast('Configura primero Google Drive en Gestión → Avisos y Buzón → Respaldo', 'info');
      return;
    }
    try {
      addToast(`Respaldando "${carta.name}" en Google Drive...`, 'info');
      const res = await automationService.backupCartaPdf(effectivePortalSettings, carta);
      recordAudit(
        'Carta Descriptiva',
        'Respaldó en Drive',
        carta.name || carta.id,
        res.plantaFileName ? 'PDF Carta + Planta Física' : 'PDF Carta',
        carta.plantel || ''
      );
      addToast(
        res.plantaFileName
          ? 'PDFs de Carta y Planta Física guardados en Google Drive'
          : 'PDF de Carta Descriptiva guardado en Google Drive',
        'success'
      );
    } catch (err) {
      addToast(err?.message || 'No se pudo respaldar la carta en Google Drive', 'error');
    }
  };

  const handleSendCartaEmail = async (
    carta,
    { recipients = '', plantaRecipients = '', customMessage = '' } = {}
  ) => {
    if (!carta) return;
    if (!automationService.isStaffConfigured(effectivePortalSettings)) {
      addToast('Configura primero Google Apps Script en Gestión → Avisos y Buzón → Respaldo', 'info');
      return;
    }
    try {
      const res = await automationService.sendCartaEmail(effectivePortalSettings, carta, {
        recipients,
        plantaRecipients,
        customMessage,
      });
      recordAudit(
        'Carta Descriptiva',
        'Envió por correo',
        carta.name || carta.id,
        res.message || '',
        carta.plantel || ''
      );
      addToast(res.message || 'Correo enviado correctamente con PDF adjunto', 'success');
    } catch (err) {
      addToast(err?.message || 'No se pudo enviar el correo de la carta', 'error');
      throw err;
    }
  };

  const handleApproveCarta = (id) => {
    const target = (db.cartasDescriptivas || []).find((c) => c.id === id);
    const approver = currentUser?.name || 'Departamento de Pastoral';
    const updated = storageService.approveCarta(id, approver);
    setDb(updated);
    recordAudit(
      'Carta Descriptiva',
      'Aprobó',
      target?.name || id,
      `Aprobada por ${approver}`,
      target?.plantel || ''
    );
    addToast(`Carta Descriptiva aprobada por ${approver}`);

    const approvedCarta = (updated.cartasDescriptivas || []).find((c) => c.id === id) || target;
    if (approvedCarta) {
      syncEventToGoogleCalendarInBg('upsert', mapCartaToCalendarPayload(approvedCarta));
    }
    if (approvedCarta && automationService.isStaffConfigured(effectivePortalSettings)) {
      if (effectivePortalSettings?.autoBackupCartaOnApprove !== false) {
        automationService
          .backupCartaPdf(effectivePortalSettings, approvedCarta)
          .then((res) => {
            addToast(
              res.plantaFileName
                ? 'Respaldo automático en Google Drive listo (Carta + Planta Física)'
                : 'Respaldo automático en Google Drive listo (PDF)',
              'success'
            );
          })
          .catch((err) => {
            console.warn('Error en respaldo automático a Drive al aprobar carta:', err);
          });
      }

      if (effectivePortalSettings?.autoEmailCartaOnApprove) {
        const pKey =
          approvedCarta.plantel === 'Otro' && approvedCarta.customPlantel
            ? 'General'
            : approvedCarta.plantel || 'General';
        const recipients = [
          effectivePortalSettings?.plantelNotificationEmails?.[pKey] || '',
          effectivePortalSettings?.reminderTeamEmails || '',
        ]
          .map((s) => String(s || '').trim())
          .filter(Boolean)
          .join(', ');
        const plantaRecipients = effectivePortalSettings?.plantaFisicaEmails?.[pKey] || '';
        if (recipients || plantaRecipients) {
          automationService
            .sendCartaEmail(effectivePortalSettings, approvedCarta, {
              recipients,
              plantaRecipients,
              customMessage: `Carta Descriptiva aprobada por ${approver}.`,
            })
            .then((res) => {
              addToast(`Envío automático: ${res.message}`, 'success');
            })
            .catch((err) => {
              console.warn('Error en envío automático por correo al aprobar carta:', err);
            });
        }
      }
    }
  };

  const handleSavePlantaFisica = (cartaId, plantaFisica) => {
    const updated = storageService.saveCartaPlantaFisica(cartaId, plantaFisica);
    setDb(updated);
    addToast('Solicitud de Planta Física guardada correctamente');
  };

  const handleAddTask = (task) => {
    const updated = storageService.addTask(task);
    setDb(updated);
    recordAudit('Pendientes', 'Creó', task.title || 'Pendiente', '', task.plantel || '');
    addToast('Pendiente guardado correctamente');
  };

  const handleUpdateTask = (id, updates) => {
    const target = (db.tasks || []).find((t) => t.id === id);
    const updated = storageService.updateTask(id, updates);
    setDb(updated);
    recordAudit(
      'Pendientes',
      'Editó',
      updates.title || target?.title || id,
      '',
      updates.plantel || target?.plantel || ''
    );
    addToast('Pendiente actualizado correctamente');
  };

  const handleToggleTaskDone = (id) => {
    const target = (db.tasks || []).find((t) => t.id === id);
    const updated = storageService.toggleTaskDone(id);
    setDb(updated);
    recordAudit(
      'Pendientes',
      target?.done ? 'Reabrió' : 'Completó',
      target?.title || id,
      '',
      target?.plantel || ''
    );
  };

  const handleDeleteTask = (id) => {
    const target = (db.tasks || []).find((t) => t.id === id);
    const updated = storageService.deleteTask(id);
    setDb(updated);
    recordAudit('Pendientes', 'Eliminó', target?.title || id, '', target?.plantel || '');
    addToast('Pendiente eliminado', 'info');
  };

  const handleSaveEvaluation = (cartaId, evaluation) => {
    const updated = storageService.saveCartaEvaluation(cartaId, evaluation);
    setDb(updated);
    addToast('Evaluación ESA registrada correctamente');
  };

  const handleSaveEvaluationTemplates = (templates) => {
    const updated = storageService.saveEvaluationTemplates(templates);
    setDb(updated);
    recordAudit('Evaluaciones', 'Editó', 'Plantillas de Evaluación', `${templates.length} plantilla(s)`);
    addToast('Plantillas de evaluación guardadas correctamente');
  };

  const handleSaveEventEvaluationConfig = (eventId, config) => {
    const ev = [...allUnifiedEvents, ...(db.customEvaluations || [])].find((e) => e.id === eventId);
    const updated = storageService.saveEventEvaluationConfig(eventId, config);
    setDb(updated);
    recordAudit(
      'Evaluaciones',
      config?.enabled ? 'Abrió / Configuró' : 'Cerró',
      ev?.title || eventId,
      '',
      ev?.plantel || ''
    );
  };

  const handleCreateCustomEvaluation = (item) => {
    const id = `eval-inst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newItem = {
      ...item,
      id,
      source: 'custom-eval',
      category: 'Institucional / PEPSAL',
    };
    const updated = storageService.saveCustomEvaluation(newItem);
    setDb(updated);
    recordAudit('Evaluaciones', 'Creó', newItem.title || id, 'Evaluación institucional', newItem.plantel || '');
    addToast('Evaluación institucional creada. Configura destinatarios y QR.');
    return newItem;
  };

  const handleDeleteCustomEvaluation = (evalId) => {
    const target = (db.customEvaluations || []).find((e) => e.id === evalId);
    const updated = storageService.deleteCustomEvaluation(evalId);
    setDb(updated);
    recordAudit('Evaluaciones', 'Eliminó', target?.title || evalId, '', target?.plantel || '');
    addToast('Evaluación institucional eliminada de la lista', 'info');
  };

  const handleSaveEventRegistrationConfig = (eventId, config) => {
    const ev = [...allUnifiedEvents, ...(db.customRegistrations || [])].find((e) => e.id === eventId);
    const updated = storageService.saveEventRegistrationConfig(eventId, config);
    setDb(updated);
    recordAudit(
      'Inscripciones',
      config?.enabled ? 'Abrió / Configuró' : 'Cerró',
      ev?.title || eventId,
      config?.maxCapacity ? `Cupo: ${config.maxCapacity}` : '',
      ev?.plantel || ''
    );
  };

  const handleCreateCustomRegistration = (item) => {
    const id = `reg-inst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newItem = {
      ...item,
      id,
      source: 'custom-reg',
      category: 'Inscripción / Evento',
    };
    const updated = storageService.saveCustomRegistration(newItem);
    setDb(updated);
    recordAudit('Inscripciones', 'Creó', newItem.title || id, 'Inscripción libre', newItem.plantel || '');
    addToast('Registro creado. Configura campos, cupo y QR.');
    return newItem;
  };

  const handleUpdateCustomRegistration = (item) => {
    if (!item?.id) return;
    let updated = null;
    if (item.source === 'custom-reg') {
      updated = storageService.saveCustomRegistration(item);
    } else if (item.source === 'quick') {
      const existingQuick = (db.quickEvents || []).find((e) => e.id === item.id);
      if (existingQuick) {
        updated = storageService.saveQuickEvent({
          ...existingQuick,
          title: item.title,
          plantel: item.plantel,
          date: item.date,
          location: item.location,
        });
      }
    } else if (item.source === 'carta') {
      const existingCarta = (db.cartasDescriptivas || []).find((c) => c.id === item.id);
      if (existingCarta) {
        updated = storageService.saveCarta({
          ...existingCarta,
          name: item.title,
          plantel: item.plantel,
          date: item.date,
          location: item.location,
        });
      }
    } else {
      updated = storageService.saveCustomRegistration(item);
    }
    if (updated) {
      setDb(updated);
      setRegisteringEvent((prev) => (prev && prev.id === item.id ? { ...prev, ...item } : prev));
      recordAudit('Inscripciones', 'Editó', item.title || item.id, 'Datos básicos del evento', item.plantel || '');
    }
  };

  const handleDeleteCustomRegistration = (regEventId) => {
    const target = (db.customRegistrations || []).find((e) => e.id === regEventId);
    const updated = storageService.deleteCustomRegistration(regEventId);
    setDb(updated);
    recordAudit('Inscripciones', 'Eliminó', target?.title || regEventId, '', target?.plantel || '');
    addToast('Inscripción libre eliminada de la lista', 'info');
  };

  const handleDeleteEventRegistration = (eventId) => {
    const ev = [...allUnifiedEvents, ...(db.customRegistrations || [])].find((e) => e.id === eventId);
    const updated = storageService.deleteEventRegistrationConfig(eventId);
    setDb(updated);
    recordAudit('Inscripciones', 'Eliminó', ev?.title || eventId, 'Eliminó configuración e inscritos', ev?.plantel || '');
  };

  const handleSaveQuickEvent = (event) => {
    const isEdit = Boolean(event.id);
    const updated = storageService.saveQuickEvent(event);
    setDb(updated);
    const savedEv = event.id
      ? (updated.quickEvents || []).find((e) => e.id === event.id)
      : updated.quickEvents?.[0];
    if (savedEv) {
      syncEventToGoogleCalendarInBg('upsert', savedEv);
    }
    recordAudit(
      'Calendario',
      isEdit ? 'Editó' : 'Creó',
      event.title || 'Evento',
      event.date || '',
      event.plantel || ''
    );
    addToast('Evento de calendario guardado');
  };

  const handleDeleteQuickEvent = (id) => {
    const target = (db.quickEvents || []).find((e) => e.id === id);
    const updated = storageService.deleteQuickEvent(id);
    setDb(updated);
    syncEventToGoogleCalendarInBg('delete', { id });
    recordAudit('Calendario', 'Eliminó', target?.title || id, target?.date || '', target?.plantel || '');
    addToast('Evento eliminado del calendario', 'info');
  };

  const handleToggleQuickVisibility = (id) => {
    const target = (db.quickEvents || []).find((e) => e.id === id);
    const updated = storageService.toggleQuickEventVisibility(id);
    setDb(updated);
    const toggledEv = (updated.quickEvents || []).find((e) => e.id === id);
    if (toggledEv) {
      syncEventToGoogleCalendarInBg('upsert', toggledEv);
    }
    recordAudit(
      'Calendario',
      'Cambió visibilidad',
      target?.title || id,
      target?.visibility === 'publico' ? 'Pasó a Interno' : 'Pasó a Público',
      target?.plantel || ''
    );
    addToast('Visibilidad del evento actualizada', 'info');
  };

  const handleCloneCartasToCycle = (clonedItems, targetCycle) => {
    const { db: updated, addedCount } = storageService.cloneCartasToCycle(clonedItems);
    setDb(updated);
    recordAudit(
      'Ciclo Escolar',
      'Clonó Cartas',
      `Ciclo ${targetCycle}`,
      `${addedCount} carta(s) descriptiva(s) clonadas`,
      'General'
    );
    addToast(`¡Se clonaron ${addedCount} Carta(s) Descriptiva(s) al Ciclo ${targetCycle}!`, 'success');
  };

  const handleImportCycleEvents = (events, targetCycle) => {
    const { db: updated, addedCount } = storageService.importCycleQuickEvents(events, targetCycle);
    setDb(updated);
    recordAudit(
      'Ciclo Escolar',
      'Importó Calendario',
      `Ciclo ${targetCycle}`,
      `${addedCount} evento(s) agregados`,
      'General'
    );
    addToast(
      addedCount > 0
        ? `¡Se importaron ${addedCount} evento(s) al Ciclo ${targetCycle}!`
        : 'Esos eventos ya estaban registrados en el calendario',
      addedCount > 0 ? 'success' : 'info'
    );
  };

  const handleImportNotionCalendar = async () => {
    const { NOTION_CALENDAR_2026_2027 } = await import('./data/notionCalendar2026');
    const { db: updated, addedCount } = storageService.importNotionEvents(
      NOTION_CALENDAR_2026_2027
    );
    setDb(updated);
    addToast(
      addedCount > 0
        ? `¡Se cargaron ${addedCount} eventos del Calendario ESFER 2026-2027 a Firestore!`
        : 'Los 401 eventos de Notion ya estaban cargados',
      'success'
    );
  };

  const hasPendingNotionImport = useMemo(() => {
    const quick = db.quickEvents || [];
    const loadedNotionCount = quick.filter((e) =>
      String(e.id || '').startsWith('notion-2627-')
    ).length;
    // Solo ofrecer la carga inicial si aún no existe ningún evento de Notion en Firestore
    return loadedNotionCount === 0;
  }, [db.quickEvents]);

  const handleAddNotice = (notice) => {
    const updated = storageService.addNotice(notice);
    setDb(updated);
    recordAudit('Avisos', 'Creó', notice.title || 'Aviso', '', notice.plantel || '');
    addToast('Aviso oficial publicado en el Portal Público');
  };

  const handleDeleteNotice = (id) => {
    const target = (db.notices || []).find((n) => n.id === id);
    const updated = storageService.deleteNotice(id);
    setDb(updated);
    recordAudit('Avisos', 'Eliminó', target?.title || id, '', target?.plantel || '');
    addToast('Aviso eliminado', 'info');
  };

  const handleToggleNoticePin = (id) => {
    const updated = storageService.toggleNoticePin(id);
    setDb(updated);
  };

  const handleAddMjsResource = (resource) => {
    const updated = storageService.addMjsResource(resource);
    setDb(updated);
    recordAudit('Recursos Pastoral', 'Agregó', resource.title || 'Recurso', resource.group || '');
    addToast('Recurso agregado al Repositorio MJS');
  };

  const handleDeleteMjsResource = (id) => {
    const target = (db.mjsResources || []).find((r) => r.id === id);
    const updated = storageService.deleteMjsResource(id);
    setDb(updated);
    recordAudit('Recursos Pastoral', 'Eliminó', target?.title || id, target?.group || '');
    addToast('Recurso eliminado', 'info');
  };

  const handleSubmitAccompaniment = async (msg) => {
    try {
      const saved = await publicInboxService.submitMessage(msg);
      if (isPastoralTeam) {
        setPublicInboxMessages((prev) => [saved, ...prev]);
      }
      addToast('Tu mensaje confidencial fue enviado a Pastoral');
    } catch (err) {
      console.error('Error enviando buzón confidencial:', err);
      addToast('No se pudo enviar tu mensaje. Intenta de nuevo en un momento.', 'error');
    }
  };

  const handleToggleMessageStatus = async (id) => {
    const inboxTarget = publicInboxMessages.find((m) => m.id === id);
    if (inboxTarget) {
      const nextStatus = inboxTarget.status === 'Atendida' ? 'Nuevo' : 'Atendida';
      await publicInboxService.updateMessageStatus(id, nextStatus);
      setPublicInboxMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, status: nextStatus } : m))
      );
      addToast('Estatus de solicitud actualizado', 'info');
      return;
    }
    const updated = storageService.toggleMessageStatus(id);
    setDb(updated);
    addToast('Estatus de solicitud actualizado', 'info');
  };

  const handleDeleteMessage = async (id) => {
    const inboxTarget = publicInboxMessages.find((m) => m.id === id);
    if (inboxTarget) {
      await publicInboxService.deleteMessage(id);
      setPublicInboxMessages((prev) => prev.filter((m) => m.id !== id));
      addToast('Solicitud eliminada del buzón', 'info');
      return;
    }
    const updated = storageService.deleteAccompanimentMessage(id);
    setDb(updated);
    addToast('Solicitud eliminada del buzón', 'info');
  };

  const handlePublicNavigate = (tabId) => {
    setPublicTab(tabId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const backstageHandlers = {
    handlePrintCarta,
    handlePrintPlantaFisica,
    handlePrintQrPoster,
    handlePrintEvaluationReport,
    handlePrintAttendanceList,
    handlePrintPermissionSlip,
    handlePrintMarcoFormativo,
    handlePrintMjsSession,
    handleAddTask,
    handleUpdateTask,
    handleToggleTaskDone,
    handleDeleteTask,
    handleSaveCarta,
    handleApproveCarta,
    handleSavePlantaFisica,
    handleDeleteCarta,
    handleBackupCartaToDrive,
    handleSendCartaEmail,
    handleSavePepsalDoc,
    handleToggleMarcoFormativoOpen,
    handleImportNotionCalendar,
    handleToggleQuickVisibility,
    handleSaveQuickEvent,
    handleDeleteQuickEvent,
    handleSavePortalSettings,
    handleCreateCustomRegistration,
    handleDeleteCustomRegistration,
    handleDeleteEventRegistration,
    handleSaveEventRegistrationConfig,
    handleUpdateCustomRegistration,
    handleSaveEvaluationTemplates,
    handleCreateCustomEvaluation,
    handleDeleteCustomEvaluation,
    handleSaveEventEvaluationConfig,
    handleAddMjsResource,
    handleDeleteMjsResource,
    handleToggleMjsDirectoryOpen,
    handleToggleMjsStudyOpen,
    handleSaveMjsPrivacyConfig,
    handleAddNotice,
    handleDeleteNotice,
    handleToggleNoticePin,
    handleToggleMessageStatus,
    handleDeleteMessage,
    handleSaveMjsGroups,
    handleSaveSacraments,
    handleSaveMultimedia,
    handleImportBackupDb: (importedDb) => {
      const updated = storageService.importFullDb(importedDb);
      setDb(updated);
    },
  };

  return (
    <>
      <PrintableLayer printJob={printJob} />

      {/* Interfaz principal oculta durante @media print */}
      <div className="no-print min-h-screen">
        <AppUpdateBanner />
        <Suspense fallback={<LazyViewFallback />}>
          <div key={mode} className="v11-view-enter">
            <PublicRouteRenderer
              mode={mode}
              routes={routes}
              db={db}
              allUnifiedEvents={allUnifiedEvents}
              publicEvents={publicEvents}
              remoteLoaded={remoteLoaded}
              currentUser={currentUser}
              onAuthenticatedUser={(user) => setCurrentUser(user)}
              isPastoralTeam={isPastoralTeam}
              backstageRole={backstageRole}
              publicTab={publicTab}
              onPublicNavigate={handlePublicNavigate}
              onOpenBackstage={handleOpenBackstage}
              onSubmitAccompaniment={handleSubmitAccompaniment}
              onPrintPermissionSlip={handlePrintPermissionSlip}
              onReturnToPublic={() => {
                window.location.hash = '';
                setMode('public');
              }}
              onToast={addToast}
            />

            {mode === 'gate' && (
              <BackstageGate
                onAuthenticated={handleAuthenticated}
                onCancel={() => setMode('public')}
              />
            )}

            {mode === 'backstage' &&
              backstageRole &&
              (biometricLocked ? (
                <BiometricLockScreen
                  currentUser={currentUser}
                  onUnlocked={() => setBiometricLocked(false)}
                  onFallbackPassword={handleLogout}
                />
              ) : (
                <BackstageRouter
                  backstageRole={backstageRole}
                  currentUser={currentUser}
                  onCurrentUserUpdated={(updatedUser) => {
                    setCurrentUser(updatedUser);
                    currentUserRef.current = updatedUser;
                  }}
                  backstageTab={backstageTab}
                  setBackstageTab={setBackstageTab}
                  onExitToPublic={() => setMode('public')}
                  onLogout={handleLogout}
                  onLockBiometrics={() => setBiometricLocked(true)}
                  unreadInboxCount={unreadInboxCount}
                pendingTasksCount={pendingTasksCount}
                activeCycle={activeCycle}
                availableCycles={availableCycles}
                setActiveCycle={setActiveCycle}
                onOpenCycleWizard={() => setCycleWizardOpen(true)}
                isPastoralTeam={isPastoralTeam}
                isFullAdmin={isFullAdmin}
                isCoordinatorOnly={isCoordinatorOnly}
                auxPlantel={auxPlantel}
                db={{ ...db, portalSettings: effectivePortalSettings }}
                scopedCartas={scopedCartas}
                scopedUnifiedEvents={scopedUnifiedEvents}
                scopedQuickEvents={scopedQuickEvents}
                scopedNotices={scopedNotices}
                scopedMessages={scopedMessages}
                editingCartaIntent={editingCartaIntent}
                setEditingCartaIntent={setEditingCartaIntent}
                taskEventIntent={taskEventIntent}
                setTaskEventIntent={setTaskEventIntent}
                evaluatingEvent={evaluatingEvent}
                setEvaluatingEvent={setEvaluatingEvent}
                registeringEvent={registeringEvent}
                setRegisteringEvent={setRegisteringEvent}
                registrationCenterEventId={registrationCenterEventId}
                setRegistrationCenterEventId={setRegistrationCenterEventId}
                hasPendingNotionImport={hasPendingNotionImport}
                handlers={backstageHandlers}
                automationConfigured={automationService.isStaffConfigured(effectivePortalSettings)}
                onToast={addToast}
              />
            ))}
          </div>

          {isFullAdmin && (
            <NewCycleWizardModal
              open={cycleWizardOpen}
              onClose={() => setCycleWizardOpen(false)}
              cartas={db.cartasDescriptivas || []}
              quickEvents={db.quickEvents || []}
              availableCycles={availableCycles}
              activeCycle={activeCycle}
              onCloneCartas={handleCloneCartasToCycle}
              onImportCycleEvents={handleImportCycleEvents}
              onSelectCycle={setActiveCycle}
              onToast={addToast}
            />
          )}
        </Suspense>

        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    </>
  );
}
