import React, { useState, useMemo, useCallback, useEffect, Suspense, lazy } from 'react';
import { ROLES, isFullAdminRole, isPastoralTeamRole } from './constants/config';
import { storageService, buildUnifiedCalendarEvents } from './services/storageService';
import { authService } from './services/authService';
import { auditService } from './services/auditService';
import { pushService } from './services/pushService';
import { automationService } from './services/automationService';
import { publicInboxService } from './services/publicInboxService';
import { NOTION_CALENDAR_2026_2027 } from './data/notionCalendar2026';
import { ToastContainer } from './components/common/ToastContainer';
import { AppUpdateBanner } from './components/common/AppUpdateBanner';
import { PublicHeader } from './components/layout/PublicHeader';
import { PublicMobileNav } from './components/layout/PublicMobileNav';
import { BackstageShell } from './components/layout/BackstageShell';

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

// Vistas Públicas principales (carga inmediata en móvil)
import { HomeView } from './components/public/HomeView';
import { PublicCalendarView } from './components/public/PublicCalendarView';
import { PublicRegistrationView } from './components/public/PublicRegistrationView';

// Vistas Públicas secundarias / pesadas (carga diferida)
const MjsDirectoryView = lazyNamed(() => import('./components/public/MjsDirectoryView'), 'MjsDirectoryView');
const SacramentsView = lazyNamed(() => import('./components/public/SacramentsView'), 'SacramentsView');
const MultimediaView = lazyNamed(() => import('./components/public/MultimediaView'), 'MultimediaView');
const AccompanimentBoxView = lazyNamed(() => import('./components/public/AccompanimentBoxView'), 'AccompanimentBoxView');
const VafejeView = lazyNamed(() => import('./components/public/VafejeView'), 'VafejeView');
const PublicEvaluationView = lazyNamed(() => import('./components/public/PublicEvaluationView'), 'PublicEvaluationView');
const PublicMarcoFormativoView = lazyNamed(() => import('./components/public/PublicMarcoFormativoView'), 'PublicMarcoFormativoView');
const PublicMjsDirectoryFormView = lazyNamed(() => import('./components/public/PublicMjsDirectoryFormView'), 'PublicMjsDirectoryFormView');
const PublicMjsStudyView = lazyNamed(() => import('./components/public/PublicMjsStudyView'), 'PublicMjsStudyView');
const PublicGateScannerView = lazyNamed(() => import('./components/public/PublicGateScannerView'), 'PublicGateScannerView');
const PublicPassViewerView = lazyNamed(() => import('./components/public/PublicPassViewerView'), 'PublicPassViewerView');
const PublicTransportPermitView = lazyNamed(() => import('./components/public/PublicTransportPermitView'), 'PublicTransportPermitView');
const PublicTransportGateView = lazyNamed(() => import('./components/public/PublicTransportGateView'), 'PublicTransportGateView');
const PublicFamilyGuideView = lazyNamed(() => import('./components/public/PublicFamilyGuideView'), 'PublicFamilyGuideView');
const PublicMyPassesView = lazyNamed(() => import('./components/public/PublicMyPassesView'), 'PublicMyPassesView');
const PublicUniversalGateView = lazyNamed(() => import('./components/public/PublicUniversalGateView'), 'PublicUniversalGateView');
const PublicManifestGateView = lazyNamed(() => import('./components/public/PublicManifestGateView'), 'PublicManifestGateView');

// Vistas Backstage (carga diferida)
const BackstageGate = lazyNamed(() => import('./components/backstage/BackstageGate'), 'BackstageGate');
const DashboardView = lazyNamed(() => import('./components/backstage/DashboardView'), 'DashboardView');
const TasksView = lazyNamed(() => import('./components/backstage/TasksView'), 'TasksView');
const CartaPlannerView = lazyNamed(() => import('./components/backstage/CartaPlannerView'), 'CartaPlannerView');
const PepsalView = lazyNamed(() => import('./components/backstage/PepsalView'), 'PepsalView');
const MarcoFormativoView = lazyNamed(() => import('./components/backstage/MarcoFormativoView'), 'MarcoFormativoView');
const MjsManagementView = lazyNamed(() => import('./components/backstage/MjsManagementView'), 'MjsManagementView');
const PayrollAttendanceView = lazyNamed(() => import('./components/backstage/PayrollAttendanceView'), 'PayrollAttendanceView');
const SacramentsAdminView = lazyNamed(() => import('./components/backstage/SacramentsAdminView'), 'SacramentsAdminView');
const PrintableCarta = lazyNamed(() => import('./components/backstage/PrintableCarta'), 'PrintableCarta');
const PrintablePlantaFisica = lazyNamed(() => import('./components/backstage/PrintablePlantaFisica'), 'PrintablePlantaFisica');
const PrintableEvaluationReport = lazyNamed(() => import('./components/backstage/PrintableEvaluationReport'), 'PrintableEvaluationReport');
const PrintableAttendanceList = lazyNamed(() => import('./components/backstage/PrintableAttendanceList'), 'PrintableAttendanceList');
const PrintablePermissionSlip = lazyNamed(() => import('./components/backstage/PrintablePermissionSlip'), 'PrintablePermissionSlip');
const PrintableMarcoFormativo = lazyNamed(() => import('./components/backstage/PrintableMarcoFormativo'), 'PrintableMarcoFormativo');
const PrintableMjsSession = lazyNamed(() => import('./components/backstage/PrintableMjsSession'), 'PrintableMjsSession');
const PrintableQrPoster = lazyNamed(() => import('./components/backstage/PrintableQrPoster'), 'PrintableQrPoster');
import { buildQrImageUrl } from './services/evaluationService';
const CalendarManagerView = lazyNamed(() => import('./components/backstage/CalendarManagerView'), 'CalendarManagerView');
const EvaluationCenterView = lazyNamed(() => import('./components/backstage/EvaluationCenterView'), 'EvaluationCenterView');
const EventEvaluationModal = lazyNamed(() => import('./components/backstage/EventEvaluationModal'), 'EventEvaluationModal');
const RegistrationCenterView = lazyNamed(() => import('./components/backstage/RegistrationCenterView'), 'RegistrationCenterView');
const EventRegistrationModal = lazyNamed(() => import('./components/backstage/EventRegistrationModal'), 'EventRegistrationModal');
const MjsRepositoryView = lazyNamed(() => import('./components/backstage/MjsRepositoryView'), 'MjsRepositoryView');
const AdminPanelView = lazyNamed(() => import('./components/backstage/AdminPanelView'), 'AdminPanelView');
const PortalContentEditorView = lazyNamed(() => import('./components/backstage/PortalContentEditorView'), 'PortalContentEditorView');
const UsersProfileView = lazyNamed(() => import('./components/backstage/UsersProfileView'), 'UsersProfileView');
const AuditLogView = lazyNamed(() => import('./components/backstage/AuditLogView'), 'AuditLogView');
const NewCycleWizardModal = lazyNamed(() => import('./components/backstage/NewCycleWizardModal'), 'NewCycleWizardModal');
import {
  DEFAULT_ACTIVE_CYCLE,
  getItemCycle,
  collectAvailableCycles,
} from './utils/schoolCycle';

function parseEvaluationHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  if (!rawHash.toLowerCase().startsWith('#evaluar=')) return null;
  const params = new URLSearchParams(rawHash.slice(1));
  const eventId = (params.get('evaluar') || '').trim().replace(/[.,;!?]+$/, '');
  if (!eventId) return null;
  return {
    eventId,
    templateId: (params.get('plantilla') || '').trim(),
    audience: (params.get('destinatario') || '').trim(),
  };
}

function parseRegistrationHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  if (!rawHash.toLowerCase().startsWith('#registro=')) return null;
  const params = new URLSearchParams(rawHash.slice(1));
  const eventId = (params.get('registro') || '').trim().replace(/[.,;!?]+$/, '');
  if (!eventId) return null;
  return { eventId };
}

function parseStudyHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  if (!rawHash.toLowerCase().startsWith('#estudio=')) return null;
  const params = new URLSearchParams(rawHash.slice(1));
  const studyId = (params.get('estudio') || '').trim().replace(/[.,;!?]+$/, '');
  if (!studyId) return null;
  return { studyId };
}

function parseMjsDirectoryHash() {
  if (typeof window === 'undefined') return false;
  const rawHash = (window.location.hash || '').trim().toLowerCase();
  return rawHash.startsWith('#directorio-mjs');
}

function parseMjsStudyHash() {
  if (typeof window === 'undefined') return false;
  const rawHash = (window.location.hash || '').trim().toLowerCase();
  return rawHash.startsWith('#estudio-mjs');
}

function parseGateHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  if (!rawHash.toLowerCase().startsWith('#puerta=')) return null;
  const params = new URLSearchParams(rawHash.slice(1));
  const eventId = (params.get('puerta') || '').trim().replace(/[.,;!?]+$/, '');
  if (!eventId) return null;
  return { eventId };
}

function parsePassHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  if (!rawHash.toLowerCase().startsWith('#pase=')) return null;
  const params = new URLSearchParams(rawHash.slice(1));
  const regId = (params.get('pase') || '').trim().replace(/[.,;!?]+$/, '');
  if (!regId) return null;
  return { regId };
}

function parseTransportPermitHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  const low = rawHash.toLowerCase();
  if (!low.startsWith('#permiso-traslado')) return null;
  const params = new URLSearchParams(rawHash.slice(1));
  const campaignId = (params.get('permiso-traslado') || '').trim() || 'semana-cultural';
  const prefill = {
    reg: (params.get('reg') || '').trim(),
    n: (params.get('n') || '').trim(),
    a: (params.get('a') || '').trim(),
    p: (params.get('p') || '').trim(),
    g: (params.get('g') || '').trim(),
    t: (params.get('t') || '').trim(),
    prof: (params.get('prof') || '').trim(),
    alg: (params.get('alg') || '').trim(),
    ec: (params.get('ec') || '').trim(),
    ep: (params.get('ep') || '').trim(),
  };
  return { campaignId, prefill };
}

function parseTransportGateHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  const low = rawHash.toLowerCase();
  if (!low.startsWith('#puerta-traslado')) return null;
  const eqIdx = rawHash.indexOf('=');
  const campaignId = eqIdx >= 0 ? decodeURIComponent(rawHash.slice(eqIdx + 1).trim()) : 'semana-cultural';
  return { campaignId: campaignId || 'semana-cultural' };
}

function parseFamilyGuideHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  const low = rawHash.toLowerCase();
  if (!low.startsWith('#guia-familias')) return null;
  const eqIdx = rawHash.indexOf('=');
  const campaignId = eqIdx >= 0 ? decodeURIComponent(rawHash.slice(eqIdx + 1).trim()) : 'semana-cultural';
  return { campaignId: campaignId || 'semana-cultural' };
}

function parseMyPassesHash() {
  if (typeof window === 'undefined') return false;
  const rawHash = (window.location.hash || '').trim().toLowerCase();
  return rawHash.startsWith('#mis-pases');
}

function parseUniversalGateHash() {
  if (typeof window === 'undefined') return false;
  const rawHash = (window.location.hash || '').trim().toLowerCase();
  return rawHash === '#puerta' || rawHash === '#escaner';
}

function parseManifestGateHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  const match = rawHash.match(/^#\/?puerta\/([A-Za-z0-9_-]{16,})\/?$/);
  if (!match || !match[1]) return null;
  return { token: match[1] };
}

export default function App() {
  const [db, setDb] = useState(() => storageService.getAllData());
  const [remoteLoaded, setRemoteLoaded] = useState(false);
  const [evalRoute, setEvalRoute] = useState(() => parseEvaluationHash());
  const [regRoute, setRegRoute] = useState(() => parseRegistrationHash());
  const [studyRoute, setStudyRoute] = useState(() => parseStudyHash());
  const [gateRoute, setGateRoute] = useState(() => parseGateHash());
  const [passRoute, setPassRoute] = useState(() => parsePassHash());
  const [transportPermitRoute, setTransportPermitRoute] = useState(() => parseTransportPermitHash());
  const [transportGateRoute, setTransportGateRoute] = useState(() => parseTransportGateHash());
  const [familyGuideRoute, setFamilyGuideRoute] = useState(() => parseFamilyGuideHash());
  const [manifestGateRoute, setManifestGateRoute] = useState(() => parseManifestGateHash());
  const [publicInboxMessages, setPublicInboxMessages] = useState([]);
  const [mode, setMode] = useState(() => {
    if (parseEvaluationHash()) return 'evaluate';
    if (parseRegistrationHash()) return 'register';
    if (parseStudyHash()) return 'study';
    if (parseMjsDirectoryHash()) return 'mjs-directory';
    if (parseMjsStudyHash()) return 'mjs-study';
    if (parseManifestGateHash()) return 'manifest-gate';
    if (parseGateHash()) return 'gate-scanner';
    if (parsePassHash()) return 'view-pass';
    if (parseTransportPermitHash()) return 'transport-permit';
    if (parseTransportGateHash()) return 'transport-gate';
    if (parseFamilyGuideHash()) return 'family-guide';
    if (parseMyPassesHash()) return 'my-passes';
    if (parseUniversalGateHash()) return 'universal-gate';
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      if (hash === '#visor' || params.get('visor') === '1') {
        return 'public';
      }
    }
    return 'gate'; // Página principal: Login del Departamento de Pastoral
  }); // 'gate' | 'backstage' | 'public' | 'evaluate' | 'register' | 'study'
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
        pushService.syncUserTags(user).catch(() => {});
        setBackstageTab((prev) =>
          user.role === ROLES.ANIMADOR ? 'repositorio' : prev || 'dashboard'
        );
        setMode((prev) => (prev === 'gate' ? 'backstage' : prev));
      } else {
        setCurrentUser(null);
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
      const parsedEval = parseEvaluationHash();
      const parsedReg = parseRegistrationHash();
      const parsedStudy = parseStudyHash();
      const parsedGate = parseGateHash();
      const parsedPass = parsePassHash();
      const parsedTransportPermit = parseTransportPermitHash();
      const parsedTransportGate = parseTransportGateHash();
      const parsedFamilyGuide = parseFamilyGuideHash();
      const parsedManifestGate = parseManifestGateHash();
      setEvalRoute(parsedEval);
      setRegRoute(parsedReg);
      setStudyRoute(parsedStudy);
      setGateRoute(parsedGate);
      setPassRoute(parsedPass);
      setTransportPermitRoute(parsedTransportPermit);
      setTransportGateRoute(parsedTransportGate);
      setFamilyGuideRoute(parsedFamilyGuide);
      setManifestGateRoute(parsedManifestGate);
      if (parsedEval) {
        setMode('evaluate');
      } else if (parsedReg) {
        setMode('register');
      } else if (parsedStudy) {
        setMode('study');
      } else if (parseMjsDirectoryHash()) {
        setMode('mjs-directory');
      } else if (parseMjsStudyHash()) {
        setMode('mjs-study');
      } else if (parsedManifestGate) {
        setMode('manifest-gate');
      } else if (parsedGate) {
        setMode('gate-scanner');
      } else if (parsedPass) {
        setMode('view-pass');
      } else if (parsedTransportPermit) {
        setMode('transport-permit');
      } else if (parsedTransportGate) {
        setMode('transport-gate');
      } else if (parsedFamilyGuide) {
        setMode('family-guide');
      } else if (parseMyPassesHash()) {
        setMode('my-passes');
      } else if (parseUniversalGateHash()) {
        setMode('universal-gate');
      }
    };
    window.addEventListener('hashchange', handleHashChange);

    return () => {
      unsubAuth();
      unsubRemote();
      clearTimeout(remoteFallbackTimer);
      window.removeEventListener('hashchange', handleHashChange);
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
    setCurrentUser(user);
    setBackstageTab(user.role === ROLES.ANIMADOR ? 'repositorio' : 'dashboard');
    setMode('backstage');
    addToast(
      `Bienvenido, ${user.name} (${user.plantel})`,
      'info'
    );
  };

  const handleLogout = async () => {
    await authService.logout();
    setCurrentUser(null);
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
  const handleSaveCarta = (carta) => {
    const isEdit = Boolean(carta.id);
    const updated = storageService.saveCarta(carta);
    setDb(updated);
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
    const updated = storageService.savePortalSettings(settings);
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
    if (!automationService.isConfigured(db.portalSettings)) {
      addToast('Configura primero Google Drive en Gestión → Avisos y Buzón → Respaldo', 'info');
      return;
    }
    try {
      addToast(`Respaldando "${carta.name}" en Google Drive...`, 'info');
      const res = await automationService.backupCartaPdf(db.portalSettings, carta);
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
    if (!automationService.isConfigured(db.portalSettings)) {
      addToast('Configura primero Google Apps Script en Gestión → Avisos y Buzón → Respaldo', 'info');
      return;
    }
    try {
      const res = await automationService.sendCartaEmail(db.portalSettings, carta, {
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
    if (approvedCarta && automationService.isConfigured(db.portalSettings)) {
      if (db.portalSettings?.autoBackupCartaOnApprove !== false) {
        automationService
          .backupCartaPdf(db.portalSettings, approvedCarta)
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

      if (db.portalSettings?.autoEmailCartaOnApprove) {
        const pKey =
          approvedCarta.plantel === 'Otro' && approvedCarta.customPlantel
            ? 'General'
            : approvedCarta.plantel || 'General';
        const recipients = [
          db.portalSettings?.plantelNotificationEmails?.[pKey] || '',
          db.portalSettings?.reminderTeamEmails || '',
        ]
          .map((s) => String(s || '').trim())
          .filter(Boolean)
          .join(', ');
        const plantaRecipients = db.portalSettings?.plantaFisicaEmails?.[pKey] || '';
        if (recipients || plantaRecipients) {
          automationService
            .sendCartaEmail(db.portalSettings, approvedCarta, {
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
    recordAudit('Calendario', 'Eliminó', target?.title || id, target?.date || '', target?.plantel || '');
    addToast('Evento eliminado del calendario', 'info');
  };

  const handleToggleQuickVisibility = (id) => {
    const target = (db.quickEvents || []).find((e) => e.id === id);
    const updated = storageService.toggleQuickEventVisibility(id);
    setDb(updated);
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

  const handleImportNotionCalendar = () => {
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

  return (
    <>
      {/* Documento limpio solo visible al imprimir (Carta Descriptiva, Planta Física, Reporte o Cartel QR) */}
      <Suspense fallback={null}>
        {printJob?.type === 'carta' && <PrintableCarta carta={printJob.data} />}
        {printJob?.type === 'plantaFisica' && <PrintablePlantaFisica solicitud={printJob.data} />}
        {printJob?.type === 'evalReport' && <PrintableEvaluationReport report={printJob.data} />}
        {printJob?.type === 'attendanceList' && <PrintableAttendanceList report={printJob.data} />}
        {printJob?.type === 'permissionSlip' && <PrintablePermissionSlip slip={printJob.data} />}
        {printJob?.type === 'marcoFormativo' && <PrintableMarcoFormativo report={printJob.data} />}
        {printJob?.type === 'mjsSession' && <PrintableMjsSession session={printJob.data} />}
        {printJob?.type === 'qrPoster' && <PrintableQrPoster poster={printJob.data} />}
      </Suspense>

      {/* Interfaz principal oculta durante @media print */}
      <div className="no-print min-h-screen">
        <AppUpdateBanner />
        <Suspense fallback={<LazyViewFallback />}>
        {mode === 'evaluate' && evalRoute && (() => {
          const resolvedEvent =
            [...allUnifiedEvents, ...(db.customEvaluations || [])].find(
              (e) => e.id === evalRoute.eventId || e.linkedQuickEventId === evalRoute.eventId
            ) || null;
          const evalConfigs = db.eventEvaluationConfigs || {};
          const resolvedConfig =
            evalConfigs[evalRoute.eventId] ||
            (resolvedEvent?.id ? evalConfigs[resolvedEvent.id] : null) ||
            (resolvedEvent?.linkedQuickEventId
              ? evalConfigs[resolvedEvent.linkedQuickEventId]
              : null);
          return (
            <PublicEvaluationView
              event={resolvedEvent}
              config={resolvedConfig}
              templates={db.evaluationTemplates || []}
              preselectedTemplateId={evalRoute.templateId}
              preselectedAudience={evalRoute.audience}
              currentUser={currentUser}
              onAuthenticatedUser={(user) => setCurrentUser(user)}
              syncing={!remoteLoaded}
            />
          );
        })()}

        {mode === 'register' && regRoute && (() => {
          const resolvedEvent =
            [...allUnifiedEvents, ...(db.customRegistrations || [])].find(
              (e) => e.id === regRoute.eventId || e.linkedQuickEventId === regRoute.eventId
            ) || null;
          const regConfigs = db.eventRegistrationConfigs || {};
          const resolvedConfig =
            regConfigs[regRoute.eventId] ||
            (resolvedEvent?.id ? regConfigs[resolvedEvent.id] : null) ||
            (resolvedEvent?.linkedQuickEventId
              ? regConfigs[resolvedEvent.linkedQuickEventId]
              : null);
          return (
            <PublicRegistrationView
              event={resolvedEvent}
              config={resolvedConfig}
              portalSettings={db.portalSettings}
              onPrintPermissionSlip={handlePrintPermissionSlip}
              syncing={!remoteLoaded}
            />
          );
        })()}

        {mode === 'study' && studyRoute && (
          <PublicMarcoFormativoView
            isOpen={db.portalSettings?.marcoFormativoOpen !== false}
            syncing={!remoteLoaded}
          />
        )}

        {mode === 'mjs-directory' && (
          <PublicMjsDirectoryFormView
            isOpen={db.portalSettings?.mjsDirectoryOpen !== false}
            privacyEnabled={db.portalSettings?.mjsDirectoryPrivacyEnabled !== false}
            privacyText={db.portalSettings?.mjsDirectoryPrivacyText || ''}
            syncing={!remoteLoaded}
          />
        )}

        {mode === 'mjs-study' && (
          <PublicMjsStudyView
            isOpen={db.portalSettings?.mjsStudyOpen !== false}
            syncing={!remoteLoaded}
          />
        )}

        {mode === 'gate-scanner' && gateRoute && (() => {
          const resolvedEvent =
            [...allUnifiedEvents, ...(db.customRegistrations || [])].find(
              (e) => e.id === gateRoute.eventId || e.linkedQuickEventId === gateRoute.eventId
            ) || null;
          const regConfigs = db.eventRegistrationConfigs || {};
          const resolvedConfig =
            regConfigs[gateRoute.eventId] ||
            (resolvedEvent?.id ? regConfigs[resolvedEvent.id] : null) ||
            (resolvedEvent?.linkedQuickEventId
              ? regConfigs[resolvedEvent.linkedQuickEventId]
              : null);
          return (
            <PublicGateScannerView
              event={resolvedEvent}
              config={resolvedConfig}
              isLoggedInStaff={isPastoralTeam || backstageRole === ROLES.ANIMADOR}
              syncing={!remoteLoaded}
            />
          );
        })()}

        {mode === 'manifest-gate' && manifestGateRoute && (
          <PublicManifestGateView
            token={manifestGateRoute.token}
            portalSettings={db.portalSettings}
          />
        )}

        {mode === 'view-pass' && passRoute && (
          <PublicPassViewerView regId={passRoute.regId} />
        )}

        {mode === 'transport-permit' && (
          <PublicTransportPermitView
            portalSettings={db.portalSettings}
            campaignId={transportPermitRoute?.campaignId || 'semana-cultural'}
            prefill={transportPermitRoute?.prefill || null}
            syncing={!remoteLoaded}
          />
        )}

        {mode === 'transport-gate' && (
          <PublicTransportGateView
            portalSettings={db.portalSettings}
            campaignId={transportGateRoute?.campaignId || 'semana-cultural'}
            isLoggedInStaff={isPastoralTeam || backstageRole === ROLES.ANIMADOR}
            syncing={!remoteLoaded}
          />
        )}

        {mode === 'family-guide' && (() => {
          const allEvs = [...allUnifiedEvents, ...(db.customRegistrations || [])];
          const regConfigs = db.eventRegistrationConfigs || {};
          const activeAccessPassEv = allEvs.find((ev) => {
            const cfg = regConfigs[ev.id] || (ev.linkedQuickEventId ? regConfigs[ev.linkedQuickEventId] : null);
            return cfg?.enabled && cfg?.accessPass?.enabled;
          });
          return (
            <PublicFamilyGuideView
              portalSettings={db.portalSettings}
              campaignId={familyGuideRoute?.campaignId || 'semana-cultural'}
              accessPassEventId={activeAccessPassEv?.id || ''}
              accessPassEventTitle={activeAccessPassEv?.title || ''}
            />
          );
        })()}

        {mode === 'my-passes' && (
          <PublicMyPassesView
            portalSettings={db.portalSettings}
            onGoHome={() => {
              window.location.hash = '';
              setMode('public');
            }}
          />
        )}

        {mode === 'universal-gate' && (
          <PublicUniversalGateView
            portalSettings={db.portalSettings}
            allEvents={[...allUnifiedEvents, ...(db.customRegistrations || [])]}
            eventRegistrationConfigs={db.eventRegistrationConfigs || {}}
            currentUser={currentUser}
            syncing={!remoteLoaded}
          />
        )}

        {mode === 'gate' && (
          <BackstageGate
            onAuthenticated={handleAuthenticated}
            onCancel={() => setMode('public')}
          />
        )}

        {mode === 'backstage' && backstageRole && (
          <BackstageShell
            role={backstageRole}
            currentUser={currentUser}
            activeTab={backstageTab}
            onSelectTab={setBackstageTab}
            onExitToPublic={() => setMode('public')}
            onLogout={handleLogout}
            unreadInboxCount={unreadInboxCount}
            pendingTasksCount={pendingTasksCount}
            activeCycle={activeCycle}
            availableCycles={availableCycles}
            onSelectCycle={setActiveCycle}
            onOpenCycleWizard={isFullAdmin ? () => setCycleWizardOpen(true) : null}
            onToast={addToast}
          >
            {backstageTab === 'dashboard' && isPastoralTeam && (
              <DashboardView
                cartas={scopedCartas}
                unifiedEvents={scopedUnifiedEvents}
                tasks={db.tasks || []}
                messages={scopedMessages}
                eventRegistrationConfigs={db.eventRegistrationConfigs || {}}
                eventEvaluationConfigs={db.eventEvaluationConfigs || {}}
                portalSettings={db.portalSettings}
                currentUser={currentUser}
                onNewCarta={() => {
                  setEditingCartaIntent('NEW');
                  setBackstageTab('planeador');
                }}
                onEditCarta={(carta) => {
                  setEditingCartaIntent(carta);
                  setBackstageTab('planeador');
                }}
                onPrintCarta={handlePrintCarta}
                onToggleTaskDone={handleToggleTaskDone}
                onQuickEventClick={() => setBackstageTab('calendario')}
                onGoToTasks={() => setBackstageTab('pendientes')}
                onGoToCartas={() => setBackstageTab('planeador')}
                onGoToRegistrations={() => setBackstageTab('inscripciones')}
                onGoToEvaluation={() => setBackstageTab('evaluacion')}
                onGoToInbox={() => setBackstageTab('admin')}
              />
            )}

            {backstageTab === 'pendientes' && isPastoralTeam && (
              <TasksView
                tasks={db.tasks || []}
                currentUser={currentUser}
                unifiedEvents={scopedUnifiedEvents}
                preselectedEvent={taskEventIntent}
                onClearPreselectedEvent={() => setTaskEventIntent(null)}
                onAddTask={handleAddTask}
                onUpdateTask={handleUpdateTask}
                onToggleTaskDone={handleToggleTaskDone}
                onDeleteTask={handleDeleteTask}
                onToast={addToast}
              />
            )}

            {backstageTab === 'planeador' && isPastoralTeam && (
              <CartaPlannerView
                cartas={scopedCartas}
                pepsalDoc={db.pepsalDoc}
                currentUser={currentUser}
                restrictedPlantel={auxPlantel}
                initialEditingCarta={editingCartaIntent}
                onClearInitialEdit={() => setEditingCartaIntent(null)}
                onSaveCarta={handleSaveCarta}
                onApproveCarta={isFullAdmin ? handleApproveCarta : null}
                onSavePlantaFisica={handleSavePlantaFisica}
                onPrintPlantaFisica={handlePrintPlantaFisica}
                onOpenEvaluation={(ev) => setEvaluatingEvent(ev)}
                onOpenRegistration={(ev) => setRegisteringEvent(ev)}
                onDeriveTask={(ev) => {
                  setTaskEventIntent(ev);
                  setBackstageTab('pendientes');
                }}
                eventEvaluationConfigs={db.eventEvaluationConfigs || {}}
                eventRegistrationConfigs={db.eventRegistrationConfigs || {}}
                onDeleteCarta={handleDeleteCarta}
                onPrintCarta={handlePrintCarta}
                onBackupCartaToDrive={
                  automationService.isConfigured(db.portalSettings)
                    ? handleBackupCartaToDrive
                    : null
                }
                onSendCartaEmail={
                  automationService.isConfigured(db.portalSettings)
                    ? handleSendCartaEmail
                    : null
                }
                portalSettings={db.portalSettings}
                onOpenPepsalTab={() => setBackstageTab('pepsal')}
              />
            )}

            {backstageTab === 'pepsal' && isPastoralTeam && (
              <PepsalView
                pepsalDoc={db.pepsalDoc}
                cartas={scopedCartas}
                onSavePepsalDoc={handleSavePepsalDoc}
                onCreateCartaWithPepsal={(areaId) => {
                  setEditingCartaIntent({ presetPepsalAreaId: areaId });
                  setBackstageTab('planeador');
                }}
              />
            )}

            {backstageTab === 'marco-formativo' && isPastoralTeam && (
              <MarcoFormativoView
                isOpen={db.portalSettings?.marcoFormativoOpen !== false}
                canManage={isFullAdmin}
                restrictedPlantel={auxPlantel}
                onToggleOpen={isFullAdmin ? handleToggleMarcoFormativoOpen : null}
                onPrintReport={handlePrintMarcoFormativo}
                onPrintQrPoster={handlePrintQrPoster}
                onToast={addToast}
              />
            )}

            {backstageTab === 'calendario' && isPastoralTeam && (
              <CalendarManagerView
                unifiedEvents={scopedUnifiedEvents}
                quickEvents={scopedQuickEvents}
                restrictedPlantel={auxPlantel}
                canImportNotion={isFullAdmin}
                hasPendingNotionImport={hasPendingNotionImport}
                onImportNotion={handleImportNotionCalendar}
                onToggleQuickVisibility={handleToggleQuickVisibility}
                onSaveQuickEvent={handleSaveQuickEvent}
                onDeleteQuickEvent={handleDeleteQuickEvent}
                onCreateCartaFromEvent={(ev) => {
                  setEditingCartaIntent({ presetFromEvent: ev });
                  setBackstageTab('planeador');
                }}
                onOpenLinkedCarta={(cartaId) => {
                  const found = (db.cartasDescriptivas || []).find((c) => c.id === cartaId);
                  if (found) {
                    setEditingCartaIntent(found);
                    setBackstageTab('planeador');
                  }
                }}
                onOpenEvaluation={(ev) => setEvaluatingEvent(ev)}
                onOpenRegistration={(ev) => setRegisteringEvent(ev)}
                onDeriveTask={(ev) => {
                  setTaskEventIntent(ev);
                  setBackstageTab('pendientes');
                }}
                eventEvaluationConfigs={db.eventEvaluationConfigs || {}}
                eventRegistrationConfigs={db.eventRegistrationConfigs || {}}
                onToast={addToast}
              />
            )}

            {backstageTab === 'inscripciones' && isPastoralTeam && (
              <RegistrationCenterView
                unifiedEvents={scopedUnifiedEvents}
                customRegistrations={db.customRegistrations || []}
                eventRegistrationConfigs={db.eventRegistrationConfigs || {}}
                portalSettings={db.portalSettings}
                onSavePortalSettings={handleSavePortalSettings}
                initialEventId={registrationCenterEventId}
                onClearInitialEvent={() => setRegistrationCenterEventId('')}
                canManageAll={isFullAdmin}
                restrictedPlantel={auxPlantel}
                onCreateCustomRegistration={handleCreateCustomRegistration}
                onDeleteCustomRegistration={handleDeleteCustomRegistration}
                onDeleteEventRegistration={handleDeleteEventRegistration}
                onOpenRegistration={(ev) => setRegisteringEvent(ev)}
                onPrintAttendanceList={handlePrintAttendanceList}
                onToast={addToast}
              />
            )}

            {backstageTab === 'evaluacion' && isPastoralTeam && (
              <EvaluationCenterView
                templates={db.evaluationTemplates || []}
                customEvaluations={db.customEvaluations || []}
                eventEvaluationConfigs={db.eventEvaluationConfigs || {}}
                canEditTemplates={isFullAdmin}
                restrictedPlantel={auxPlantel}
                onSaveTemplates={handleSaveEvaluationTemplates}
                onCreateCustomEvaluation={handleCreateCustomEvaluation}
                onDeleteCustomEvaluation={handleDeleteCustomEvaluation}
                onOpenEvaluation={(ev) => setEvaluatingEvent(ev)}
                onPrintReport={handlePrintEvaluationReport}
                onToast={addToast}
              />
            )}

            {backstageTab === 'repositorio' && (
              <MjsRepositoryView
                resources={db.mjsResources}
                role={backstageRole}
                currentUser={currentUser}
                onAddResource={handleAddMjsResource}
                onDeleteResource={handleDeleteMjsResource}
                onPrintSession={handlePrintMjsSession}
                onToast={addToast}
              />
            )}

            {backstageTab === 'gestion-mjs' && isCoordinatorOnly && (
              <MjsManagementView
                isOpen={db.portalSettings?.mjsDirectoryOpen !== false}
                onToggleOpen={handleToggleMjsDirectoryOpen}
                isStudyOpen={db.portalSettings?.mjsStudyOpen !== false}
                onToggleStudyOpen={handleToggleMjsStudyOpen}
                privacyEnabled={db.portalSettings?.mjsDirectoryPrivacyEnabled !== false}
                privacyText={db.portalSettings?.mjsDirectoryPrivacyText || ''}
                onSavePrivacyConfig={handleSaveMjsPrivacyConfig}
                onPrintQrPoster={handlePrintQrPoster}
                onToast={addToast}
              />
            )}

            {backstageTab === 'nomina' && isCoordinatorOnly && (
              <PayrollAttendanceView
                portalSettings={db.portalSettings}
                currentUser={currentUser}
                onToast={addToast}
              />
            )}

            {backstageTab === 'sacramentos-admin' && isPastoralTeam && (
              <SacramentsAdminView
                currentUser={currentUser}
                restrictedPlantel={auxPlantel}
                activeCycle={activeCycle}
                onToast={addToast}
              />
            )}

            {backstageTab === 'admin' && isPastoralTeam && (
              <AdminPanelView
                notices={scopedNotices}
                messages={scopedMessages}
                restrictedPlantel={auxPlantel}
                isFullAdmin={isFullAdmin}
                fullDb={db}
                portalSettings={db.portalSettings}
                onSavePortalSettings={handleSavePortalSettings}
                onAddNotice={handleAddNotice}
                onDeleteNotice={handleDeleteNotice}
                onToggleNoticePin={handleToggleNoticePin}
                onToggleMessageStatus={handleToggleMessageStatus}
                onDeleteMessage={handleDeleteMessage}
                onImportBackupDb={(importedDb) => {
                  const updated = storageService.importFullDb(importedDb);
                  setDb(updated);
                }}
                onToast={addToast}
              />
            )}

            {backstageTab === 'editor' && isFullAdmin && (
              <PortalContentEditorView
                portalSettings={db.portalSettings}
                mjsGroups={db.mjsGroups}
                sacraments={db.sacraments}
                multimedia={db.multimedia}
                onSavePortalSettings={handleSavePortalSettings}
                onSaveMjsGroups={handleSaveMjsGroups}
                onSaveSacraments={handleSaveSacraments}
                onSaveMultimedia={handleSaveMultimedia}
              />
            )}

            {backstageTab === 'bitacora' && isFullAdmin && (
              <AuditLogView onToast={addToast} />
            )}

            {backstageTab === 'perfil' && isFullAdmin && (
              <UsersProfileView
                currentUser={currentUser}
                onCurrentUserUpdated={(updatedUser) => setCurrentUser(updatedUser)}
                onToast={addToast}
              />
            )}

            <EventEvaluationModal
              open={Boolean(evaluatingEvent)}
              event={evaluatingEvent}
              config={
                evaluatingEvent
                  ? (db.eventEvaluationConfigs || {})[evaluatingEvent.id]
                  : null
              }
              templates={db.evaluationTemplates || []}
              onClose={() => setEvaluatingEvent(null)}
              onSaveConfig={handleSaveEventEvaluationConfig}
              onPrintQrPoster={handlePrintQrPoster}
              onToast={addToast}
            />

            <EventRegistrationModal
              open={Boolean(registeringEvent)}
              event={registeringEvent}
              portalSettings={db.portalSettings}
              onSavePortalSettings={handleSavePortalSettings}
              config={
                registeringEvent
                  ? (db.eventRegistrationConfigs || {})[registeringEvent.id] ||
                    (registeringEvent.linkedQuickEventId
                      ? (db.eventRegistrationConfigs || {})[registeringEvent.linkedQuickEventId]
                      : null)
                  : null
              }
              onClose={() => setRegisteringEvent(null)}
              onSaveConfig={handleSaveEventRegistrationConfig}
              onUpdateCustomEvent={handleUpdateCustomRegistration}
              onPrintQrPoster={handlePrintQrPoster}
              onPrintPermissionSlip={handlePrintPermissionSlip}
              onOpenCenter={(eventId) => {
                setRegistrationCenterEventId(eventId);
                setBackstageTab('inscripciones');
              }}
              onToast={addToast}
            />
          </BackstageShell>
        )}

        {mode === 'public' && (
          <div className="min-h-screen flex flex-col bg-slate-50 pb-20 lg:pb-0">
            <PublicHeader
              activeTab={publicTab}
              onSelectTab={handlePublicNavigate}
              onOpenBackstage={handleOpenBackstage}
              backstageRole={backstageRole}
            />

            <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
              {publicTab === 'home' && (
                <HomeView
                  notices={db.notices}
                  upcomingPublicEvents={publicEvents}
                  portalSettings={db.portalSettings}
                  onNavigate={handlePublicNavigate}
                />
              )}
              {publicTab === 'calendario' && (
                <PublicCalendarView
                  events={publicEvents}
                  eventRegistrationConfigs={db.eventRegistrationConfigs || {}}
                  onToast={addToast}
                />
              )}
              {publicTab === 'mjs' && (
                <MjsDirectoryView
                  groups={db.mjsGroups}
                  defaultWhatsappPhone={db.portalSettings?.whatsappPhone}
                />
              )}
              {publicTab === 'sacramentos' && (
                <SacramentsView sacraments={db.sacraments} />
              )}
              {publicTab === 'multimedia' && (
                <MultimediaView multimedia={db.multimedia} />
              )}
              {publicTab === 'buzon' && (
                <AccompanimentBoxView onSubmitMessage={handleSubmitAccompaniment} />
              )}
              {publicTab === 'vafeje' && (
                <VafejeView
                  portalSettings={db.portalSettings}
                  onNavigate={handlePublicNavigate}
                />
              )}
            </main>

            <footer className="border-t border-slate-200 bg-white mt-12">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
                <div className="font-semibold text-slate-700">
                  Portal Pastoral · ESFER Salesianos Chihuahua (Glandorff · Kennedy ·
                  Cordilleras)
                </div>
                <div>«Buenos cristianos y honestos ciudadanos» · San Juan Bosco</div>
              </div>
            </footer>

            <PublicMobileNav activeTab={publicTab} onSelectTab={handlePublicNavigate} />
          </div>
        )}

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
