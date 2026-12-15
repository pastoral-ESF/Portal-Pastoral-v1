import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  LayoutDashboard,
  CheckSquare,
  FileText,
  BookMarked,
  BookOpen,
  CalendarDays,
  UserPlus,
  BarChart3,
  FolderHeart,
  ShieldCheck,
  SlidersHorizontal,
  UserCog,
  Eye,
  LogOut,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  History,
  Sparkles,
  Users,
  Clock,
  Menu,
  X,
  FolderKanban,
  Fingerprint,
  NotebookTabs,
} from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import { InstallPwaButton } from '../common/InstallPwaButton';
import { PushSubscribeButton } from '../common/PushSubscribeButton';
import { BiometricSetupModal } from '../common/BiometricSetupModal';
import { biometricLockService } from '../../services/biometricLockService';
import { ROLES, ROLE_LABELS } from '../../constants/config';

const PASTORAL_TEAM = [ROLES.SDB, ROLES.COORDINADOR, ROLES.AUXILIAR];
const FULL_ADMINS = [ROLES.SDB, ROLES.COORDINADOR];

export const BACKSTAGE_TABS = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortTag: 'INICIO',
    icon: LayoutDashboard,
    roles: PASTORAL_TEAM,
  },
  {
    id: 'pendientes',
    label: 'Pendientes',
    shortTag: 'PENDIENTES',
    icon: CheckSquare,
    roles: PASTORAL_TEAM,
  },
  {
    id: 'planeador',
    label: 'Carta Descriptiva',
    shortTag: 'CARTAS',
    icon: FileText,
    roles: PASTORAL_TEAM,
  },
  {
    id: 'calendario',
    label: 'Calendarios',
    shortTag: 'CALENDARIO',
    icon: CalendarDays,
    roles: PASTORAL_TEAM,
  },
  {
    id: 'inscripciones',
    label: 'Inscripciones',
    shortTag: 'INSCRIPCIONES',
    icon: UserPlus,
    roles: PASTORAL_TEAM,
  },
  {
    id: 'sacramentos-admin',
    label: 'Sacramentos',
    shortTag: 'SACRAMENTOS',
    icon: Sparkles,
    roles: PASTORAL_TEAM,
  },
  {
    id: 'evaluacion',
    label: 'Evaluación',
    shortTag: 'EVALUACIÓN',
    icon: BarChart3,
    roles: PASTORAL_TEAM,
  },
  {
    id: 'repositorio',
    label: 'Recursos Pastoral',
    shortTag: 'RECURSOS',
    icon: FolderHeart,
    roles: [...PASTORAL_TEAM, ROLES.ANIMADOR],
  },
  // Submenú desplegable: Gestión y Pastoral
  {
    id: 'pepsal',
    label: 'PEPSAL',
    shortTag: 'PEPSAL',
    icon: BookMarked,
    roles: PASTORAL_TEAM,
    group: 'gestion',
  },
  {
    id: 'marco-formativo',
    label: 'Marco Formativo',
    shortTag: 'MARCO',
    icon: BookOpen,
    roles: PASTORAL_TEAM,
    group: 'gestion',
  },
  {
    id: 'reuniones',
    label: 'Reuniones y Minutas',
    shortTag: 'MINUTAS',
    icon: NotebookTabs,
    roles: PASTORAL_TEAM,
    group: 'gestion',
  },
  {
    id: 'gestion-mjs',
    label: 'Gestión MJS',
    shortTag: 'MJS',
    icon: Users,
    roles: [ROLES.COORDINADOR],
    group: 'gestion',
  },
  {
    id: 'nomina',
    label: 'Puntualidad y Nómina',
    shortTag: 'NÓMINA',
    icon: Clock,
    roles: [ROLES.COORDINADOR],
    group: 'gestion',
  },
  {
    id: 'admin',
    label: 'Avisos y Buzón',
    shortTag: 'BUZÓN',
    icon: ShieldCheck,
    roles: PASTORAL_TEAM,
    group: 'gestion',
  },
  {
    id: 'editor',
    label: 'Editor Portal',
    shortTag: 'EDITOR',
    icon: SlidersHorizontal,
    roles: FULL_ADMINS,
    group: 'gestion',
  },
  {
    id: 'bitacora',
    label: 'Bitácora',
    shortTag: 'BITÁCORA',
    icon: History,
    roles: FULL_ADMINS,
    group: 'gestion',
  },
  {
    id: 'perfil',
    label: 'Perfil y Usuarios',
    shortTag: 'USUARIOS',
    icon: UserCog,
    roles: FULL_ADMINS,
    group: 'gestion',
  },
];

function getInitials(name = '', email = '') {
  const clean = String(name || email || 'ES').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function BackstageShell({
  role,
  currentUser,
  activeTab,
  onSelectTab,
  onExitToPublic,
  onLogout,
  onLockBiometrics = null,
  unreadInboxCount = 0,
  pendingTasksCount = 0,
  activeCycle = '2026-2027',
  availableCycles = ['2026-2027', '2027-2028'],
  onSelectCycle = null,
  onOpenCycleWizard = null,
  onToast,
  children,
}) {
  const [collapsed, setCollapsed] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hoveredCompactTab, setHoveredCompactTab] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [gestionOpen, setGestionOpen] = useState(true);
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [biometricEnrolled, setBiometricEnrolled] = useState(() =>
    biometricLockService.isEnrolledForUser(currentUser?.uid)
  );
  const [biometricModalOpen, setBiometricModalOpen] = useState(false);
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false);
  const [sessionMenuPos, setSessionMenuPos] = useState({ bottom: 16, left: 76 });
  const searchInputRef = useRef(null);
  const sessionMenuBtnRef = useRef(null);
  const sessionPopoverRef = useRef(null);

  useEffect(() => {
    let active = true;
    biometricLockService.isSupported().then((ok) => {
      if (active) setBiometricSupported(ok);
    });
    const syncEnrolled = () =>
      setBiometricEnrolled(biometricLockService.isEnrolledForUser(currentUser?.uid));
    syncEnrolled();
    window.addEventListener('esfer-biometric-changed', syncEnrolled);
    return () => {
      active = false;
      window.removeEventListener('esfer-biometric-changed', syncEnrolled);
    };
  }, [currentUser?.uid]);

  const visibleTabs = useMemo(
    () => BACKSTAGE_TABS.filter((t) => t.roles.includes(role)),
    [role]
  );

  const activeTabObj =
    visibleTabs.find((t) => t.id === activeTab) || visibleTabs[0] || BACKSTAGE_TABS[0];
  const ActiveIcon = activeTabObj.icon;

  // Abre automáticamente el subgrupo si la pestaña activa vive dentro de Gestión
  useEffect(() => {
    if (activeTabObj?.group === 'gestion') {
      setGestionOpen(true);
    }
  }, [activeTabObj]);

  // Atajos de teclado estilo Sidebar V11: Ctrl/Cmd+B (colapsar), Ctrl/Cmd+K (buscar)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setCollapsed((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCollapsed(false);
        setTimeout(() => searchInputRef.current?.focus(), 60);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (!collapsed) setSessionMenuOpen(false);
  }, [collapsed]);

  useEffect(() => {
    if (!sessionMenuOpen) return undefined;
    const handleOutside = (e) => {
      if (
        sessionPopoverRef.current?.contains(e.target) ||
        sessionMenuBtnRef.current?.contains(e.target)
      ) {
        return;
      }
      setSessionMenuOpen(false);
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setSessionMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [sessionMenuOpen]);

  const normalizedQuery = searchQuery
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const filteredTabs = useMemo(() => {
    if (!normalizedQuery) return visibleTabs;
    return visibleTabs.filter((t) =>
      t.label
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .includes(normalizedQuery)
    );
  }, [visibleTabs, normalizedQuery]);

  const primaryTabs =
    role === ROLES.ANIMADOR || normalizedQuery
      ? filteredTabs
      : filteredTabs.filter((t) => t.group !== 'gestion');

  const gestionTabs =
    role === ROLES.ANIMADOR || normalizedQuery
      ? []
      : filteredTabs.filter((t) => t.group === 'gestion');

  const roleLabel = ROLE_LABELS[role] || 'Equipo de Pastoral';
  const initials = getInitials(currentUser?.name, currentUser?.email);

  const handleSelectNav = (tabId) => {
    onSelectTab(tabId);
    setMobileOpen(false);
  };

  const renderNavPill = (tab, { isSubItem = false, isCompact = false } = {}) => {
    const Icon = tab.icon;
    const isActive = activeTab === tab.id;
    const badgeCount =
      tab.id === 'pendientes'
        ? pendingTasksCount
        : tab.id === 'admin'
        ? unreadInboxCount
        : 0;

    if (isCompact) {
      return (
        <div
          key={tab.id}
          className="relative flex justify-center"
          onMouseEnter={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setHoveredCompactTab({
              label: tab.label,
              badge: badgeCount,
              top: rect.top + rect.height / 2,
              left: rect.right + 12,
            });
          }}
          onMouseLeave={() => setHoveredCompactTab(null)}
        >
          <button
            type="button"
            onClick={() => {
              setHoveredCompactTab(null);
              handleSelectNav(tab.id);
            }}
            aria-label={tab.label}
            className={`relative h-9 w-9 rounded-full flex items-center justify-center transition-all duration-200 ${
              isActive
                ? 'bg-white text-pastoral-deep shadow-lg shadow-black/25 scale-105'
                : 'bg-white/[0.09] border border-white/15 text-blue-100/90 hover:bg-white/20 hover:text-white'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {badgeCount > 0 && (
              <span
                className={`absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-black flex items-center justify-center ${
                  tab.id === 'admin'
                    ? 'bg-pastoral-red text-white'
                    : 'bg-pastoral-gold text-pastoral-deep'
                }`}
              >
                {badgeCount}
              </span>
            )}
          </button>
        </div>
      );
    }

    return (
      <button
        key={tab.id}
        type="button"
        onClick={() => handleSelectNav(tab.id)}
        className={`w-full flex items-center justify-between gap-2 text-left transition-all duration-200 ${
          isActive
            ? 'v11-active-cutout rounded-2xl lg:rounded-r-none bg-white text-pastoral-deep font-extrabold py-2 pl-3.5 pr-3 lg:pr-4 shadow-sm'
            : `lg:mr-3.5 rounded-2xl border border-white/10 bg-white/[0.06] hover:bg-white/[0.15] hover:border-white/25 text-blue-100/90 hover:text-white font-semibold ${
                isSubItem ? 'py-1.5 pl-3 pr-2.5 text-[11px]' : 'py-2 px-3.5 text-xs'
              }`
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          {isSubItem ? (
            <span
              className={`h-2 w-2 rounded-full shrink-0 ${
                isActive ? 'bg-pastoral ring-4 ring-pastoral/15' : 'bg-pastoral-gold/70'
              }`}
            />
          ) : (
            <Icon
              className={`h-4 w-4 shrink-0 ${
                isActive ? 'text-pastoral-deep' : 'text-blue-200/80'
              }`}
            />
          )}
          <span className="truncate">{tab.label}</span>
        </span>
        {badgeCount > 0 && (
          <span
            className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-black shrink-0 ${
              isActive
                ? 'bg-pastoral-deep text-white'
                : tab.id === 'admin'
                ? 'bg-pastoral-red text-white'
                : 'bg-pastoral-gold text-pastoral-deep'
            }`}
          >
            {badgeCount}
          </span>
        )}
      </button>
    );
  };

  const renderSidebarCard = ({ isMobileDrawer = false } = {}) => {
    const isCompact = !isMobileDrawer && collapsed;

    return (
      <aside
        className={`flex h-full rounded-[1.75rem] shadow-[0_22px_50px_-14px_rgba(15,23,42,0.42)] border border-white/15 overflow-hidden transition-[width] duration-300 ease-out ${
          isCompact ? 'w-[74px]' : 'w-[292px] xl:w-[308px]'
        }`}
      >
        {/* PANEL PRINCIPAL OSCURO (Gradiente profundo ESFER) */}
        <div
          className={`flex-1 min-w-0 flex flex-col bg-gradient-to-b from-[#2B3890] via-[#1A235A] to-[#0D1333] text-white ${
            isCompact ? 'px-2.5 py-3.5 items-center' : 'pl-3.5 pr-3.5 lg:pr-0 py-3.5'
          }`}
        >
          {/* Header de marca + Botón colapsar */}
          <div
            className={`flex items-center ${
              isCompact ? 'justify-center flex-col gap-3' : 'justify-between gap-2 px-1 lg:pr-3.5'
            } pb-3.5`}
          >
            {isCompact ? (
              <>
                <button
                  type="button"
                  onClick={() => setCollapsed(false)}
                  title="Expandir barra (Ctrl+B)"
                  className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-colors"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <div className="h-9 w-9 rounded-2xl bg-white p-1.5 shadow-sm flex items-center justify-center">
                  <LogoImage type="pastoral" className="h-full w-auto" />
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-10 w-10 rounded-full bg-white p-1.5 shadow-md flex items-center justify-center shrink-0">
                    <LogoImage type="pastoral" className="h-full w-auto" />
                  </div>
                  <div className="leading-tight min-w-0">
                    <div className="text-sm font-black tracking-tight text-white truncate">
                      Portal Pastoral
                    </div>
                    <div className="text-[11px] font-medium text-blue-200/80 truncate">
                      ESFER Salesianos
                    </div>
                  </div>
                </div>
                {isMobileDrawer ? (
                  <button
                    type="button"
                    onClick={() => setMobileOpen(false)}
                    className="h-8 w-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors shrink-0"
                    title="Cerrar menú"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCollapsed(true)}
                    title="Contraer barra (Ctrl+B)"
                    className="h-8 w-8 rounded-full bg-white/12 hover:bg-white/25 border border-white/15 flex items-center justify-center text-blue-100 hover:text-white transition-colors shrink-0"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                )}
              </>
            )}
          </div>

          {/* Buscador rápido estilo pill (Ctrl+K) */}
          {isCompact ? (
            <button
              type="button"
              onClick={() => {
                setCollapsed(false);
                setTimeout(() => searchInputRef.current?.focus(), 80);
              }}
              title="Buscar módulo (Ctrl+K)"
              className="mb-3 h-9 w-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 flex items-center justify-center text-blue-100 transition-colors"
            >
              <Search className="h-4 w-4" />
            </button>
          ) : (
            <div className="relative mb-1.5 lg:pr-3.5">
              <Search className="h-3.5 w-3.5 text-blue-200/65 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar módulo..."
                className="w-full rounded-2xl bg-white/[0.09] border border-white/15 pl-8 pr-12 py-2 text-xs font-medium text-white placeholder:text-blue-200/50 focus:outline-none focus:bg-white/[0.14] focus:border-pastoral-gold/70 transition-all"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 lg:right-6 top-1/2 -translate-y-1/2 text-blue-200 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <span className="pointer-events-none absolute right-2.5 lg:right-6 top-1/2 -translate-y-1/2 rounded-md bg-white/10 border border-white/10 px-1.5 py-0.5 text-[9px] font-bold text-blue-200/75">
                  ⌘K
                </span>
              )}
            </div>
          )}

          {/* Lista de navegación */}
          <nav
            aria-label="Navegación Backstage"
            className={`flex-1 overflow-y-auto v11-scroll py-2.5 ${
              isCompact ? 'space-y-1.5 w-full' : 'space-y-1'
            }`}
          >
            {primaryTabs.map((tab) => renderNavPill(tab, { isCompact }))}

            {!isCompact && gestionTabs.length > 0 && (
              <div className="pt-1.5 space-y-1.5">
                <div className="lg:pr-3.5">
                  <button
                    type="button"
                    onClick={() => setGestionOpen((prev) => !prev)}
                    className="w-full flex items-center justify-between gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.05] hover:bg-white/[0.12] px-3.5 py-2.5 text-xs font-bold text-blue-100/90 hover:text-white transition-all"
                  >
                    <span className="flex items-center gap-2.5">
                      <FolderKanban className="h-4 w-4 text-pastoral-gold" />
                      <span>Gestión Pastoral</span>
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        gestionOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>

                {gestionOpen && (
                  <div className="ml-4 pl-3 border-l border-white/15 space-y-1">
                    {gestionTabs.map((tab) =>
                      renderNavPill(tab, { isSubItem: true, isCompact: false })
                    )}
                  </div>
                )}
              </div>
            )}

            {isCompact &&
              gestionTabs.map((tab) => renderNavPill(tab, { isCompact: true }))}

            {!isCompact && primaryTabs.length === 0 && gestionTabs.length === 0 && (
              <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center text-[11px] text-blue-200/70">
                Sin módulos que coincidan.
              </div>
            )}
          </nav>

          {/* Pie de la barra: Ciclo Escolar + Perfil de usuario */}
          <div className={`pt-3 mt-1 border-t border-white/10 space-y-2.5 ${isCompact ? 'w-full flex flex-col items-center' : 'lg:pr-3.5'}`}>
            {!isCompact && onSelectCycle && role !== ROLES.ANIMADOR && (
              <div className="rounded-2xl bg-white/[0.07] border border-white/10 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="h-7 w-7 rounded-full border-2 border-pastoral-gold/80 bg-pastoral-gold/15 flex items-center justify-center shrink-0">
                      <CalendarDays className="h-3.5 w-3.5 text-pastoral-gold" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-blue-200/75">
                        Ciclo Escolar
                      </div>
                      <select
                        value={activeCycle}
                        onChange={(e) => onSelectCycle(e.target.value)}
                        className="bg-transparent text-xs font-extrabold text-white focus:outline-none cursor-pointer -ml-0.5"
                      >
                        {availableCycles.map((cyc) => (
                          <option key={cyc} value={cyc} className="text-slate-900">
                            Ciclo {cyc}
                          </option>
                        ))}
                        <option value="Todos" className="text-slate-900">
                          Todos los ciclos
                        </option>
                      </select>
                    </div>
                  </div>

                  {onOpenCycleWizard && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        onOpenCycleWizard();
                      }}
                      className="rounded-full bg-pastoral-gold hover:bg-amber-400 text-pastoral-deep px-2.5 py-1 text-[10px] font-black shadow-xs transition-colors shrink-0"
                    >
                      + Ciclo
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Usuario activo: en modo compacto solo muestra el círculo de sesión y despliega menú al tocar */}
            {isCompact ? (
              <div className="flex flex-col items-center">
                <button
                  ref={sessionMenuBtnRef}
                  type="button"
                  onClick={() => {
                    setHoveredCompactTab(null);
                    const rect = sessionMenuBtnRef.current?.getBoundingClientRect();
                    if (rect) {
                      setSessionMenuPos({
                        bottom: Math.max(12, window.innerHeight - rect.bottom),
                        left: rect.right + 12,
                      });
                    }
                    setSessionMenuOpen((prev) => !prev);
                  }}
                  onMouseEnter={(e) => {
                    if (sessionMenuOpen) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    setHoveredCompactTab({
                      label: `${currentUser?.name || 'Sesión'} · Opciones`,
                      badge: 0,
                      top: rect.top + rect.height / 2,
                      left: rect.right + 12,
                    });
                  }}
                  onMouseLeave={() => setHoveredCompactTab(null)}
                  aria-label="Opciones de sesión y cuenta"
                  aria-expanded={sessionMenuOpen}
                  className={`relative h-10 w-10 rounded-full bg-gradient-to-br from-pastoral-gold to-amber-500 text-pastoral-deep font-black text-xs flex items-center justify-center shadow-md transition-transform hover:scale-105 ${
                    sessionMenuOpen ? 'ring-2 ring-white ring-offset-2 ring-offset-[#141D4F]' : ''
                  }`}
                >
                  {initials}
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0D1333]" />
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-black/20 border border-white/10 px-2.5 py-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative h-9 w-9 rounded-full bg-gradient-to-br from-pastoral-gold to-amber-500 text-pastoral-deep font-black text-xs flex items-center justify-center shrink-0 shadow-sm">
                      {initials}
                      <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0D1333]" />
                    </div>
                    <div className="leading-tight min-w-0">
                      <div className="text-xs font-extrabold text-white truncate">
                        {currentUser?.name || 'Pastoral ESFER'}
                      </div>
                      <div className="text-[10px] text-blue-200/75 truncate">
                        {currentUser?.plantel || 'General'} · {roleLabel.split(' ')[0]}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(biometricSupported || biometricEnrolled) && (
                      <button
                        type="button"
                        onClick={() => setBiometricModalOpen(true)}
                        title={
                          biometricEnrolled
                            ? 'Bloqueo biométrico activo (clic para configurar)'
                            : 'Activar desbloqueo con Face ID / Huella'
                        }
                        className={`h-8 w-8 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                          biometricEnrolled
                            ? 'bg-emerald-500/25 hover:bg-emerald-500/35 border-emerald-300/40 text-emerald-100'
                            : 'bg-white/15 hover:bg-white/25 border-white/15 text-pastoral-gold'
                        }`}
                      >
                        <Fingerprint className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <PushSubscribeButton currentUser={currentUser} onToast={onToast} compact />
                    <button
                      type="button"
                      onClick={onLogout}
                      title="Cerrar sesión"
                      className="h-8 w-8 rounded-full bg-rose-500/20 hover:bg-rose-500/40 border border-rose-300/25 flex items-center justify-center text-rose-100 transition-colors shrink-0"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex justify-center">
                  <InstallPwaButton variant="dark" />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIEL BLANCO CONTEXTUAL (solo en modo expandido escritorio, firma visual V11) */}
        {!isCompact && !isMobileDrawer && (
          <div className="hidden lg:flex w-11 bg-white flex-col items-center justify-between py-4 border-l border-slate-100 shrink-0">
            <div className="flex flex-col items-center gap-2.5">
              <div
                title={activeTabObj.label}
                className="h-8 w-8 rounded-xl bg-pastoral-deep text-white flex items-center justify-center shadow-sm"
              >
                <ActiveIcon className="h-4 w-4" />
              </div>

              <div className="w-5 h-px bg-slate-200 my-0.5" />

              <button
                type="button"
                onClick={onExitToPublic}
                title="Abrir Visor Público (vista de familias)"
                className="h-8 w-8 rounded-xl text-slate-400 hover:text-pastoral-deep hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <Eye className="h-4 w-4" />
              </button>

              {onOpenCycleWizard && (
                <button
                  type="button"
                  onClick={onOpenCycleWizard}
                  title="Asistente Nuevo Ciclo Escolar"
                  className="h-8 w-8 rounded-xl text-slate-400 hover:text-pastoral-deep hover:bg-slate-100 flex items-center justify-center transition-colors"
                >
                  <Sparkles className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="select-none py-2">
              <span
                className="block text-[9px] font-black tracking-[0.24em] text-slate-300 uppercase"
                style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
              >
                {activeTabObj.shortTag || activeTabObj.label}
              </span>
            </div>
          </div>
        )}
      </aside>
    );
  };

  return (
    <div className="min-h-screen bg-[#EEF2F7]">
      {/* Tooltip flotante en modo compacto para evitar recorte por scroll */}
      {collapsed && hoveredCompactTab && (
        <div
          className="no-print hidden lg:flex fixed z-50 -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-xl bg-slate-900 text-white px-3 py-1.5 text-xs font-bold shadow-xl border border-white/15 pointer-events-none transition-all duration-150"
          style={{ top: hoveredCompactTab.top, left: hoveredCompactTab.left }}
        >
          <span>{hoveredCompactTab.label}</span>
          {hoveredCompactTab.badge > 0 && (
            <span className="rounded-full bg-pastoral-gold text-pastoral-deep px-1.5 py-0.2 text-[10px] font-black">
              {hoveredCompactTab.badge}
            </span>
          )}
        </div>
      )}

      {/* Menú desplegable flotante del círculo de sesión en barra compacta */}
      {collapsed && sessionMenuOpen && (
        <div
          ref={sessionPopoverRef}
          style={{ bottom: sessionMenuPos.bottom, left: sessionMenuPos.left }}
          className="no-print hidden lg:flex fixed z-50 w-64 flex-col rounded-2xl bg-[#111944] text-white border border-white/15 shadow-2xl p-3 space-y-2"
        >
          <div className="flex items-center gap-2.5 pb-2 border-b border-white/10">
            <div className="h-9 w-9 rounded-full bg-gradient-to-br from-pastoral-gold to-amber-500 text-pastoral-deep font-black text-xs flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0 leading-tight">
              <div className="text-xs font-extrabold text-white truncate">
                {currentUser?.name || 'Pastoral ESFER'}
              </div>
              <div className="text-[10px] text-blue-200/80 truncate">
                {currentUser?.plantel || 'General'} · {roleLabel}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setSessionMenuOpen(false);
              onExitToPublic?.();
            }}
            className="w-full flex items-center gap-2.5 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold text-white transition-colors"
          >
            <Eye className="h-4 w-4 text-pastoral-cyan shrink-0" />
            <span>Abrir Visor Público</span>
          </button>

          {(biometricSupported || biometricEnrolled) && (
            <button
              type="button"
              onClick={() => {
                setSessionMenuOpen(false);
                setBiometricModalOpen(true);
              }}
              className="w-full flex items-center justify-between gap-2 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold text-white transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <Fingerprint
                  className={`h-4 w-4 shrink-0 ${
                    biometricEnrolled ? 'text-emerald-300' : 'text-pastoral-gold'
                  }`}
                />
                <span>{biometricEnrolled ? 'Biometría activa' : 'Face ID / Huella'}</span>
              </span>
              {biometricEnrolled && (
                <span className="rounded-full bg-emerald-400/20 text-emerald-200 px-1.5 py-0.5 text-[9px] font-black">
                  ON
                </span>
              )}
            </button>
          )}

          <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 px-2.5 py-1.5">
            <PushSubscribeButton currentUser={currentUser} onToast={onToast} />
            <InstallPwaButton variant="dark" />
          </div>

          <button
            type="button"
            onClick={() => {
              setSessionMenuOpen(false);
              onLogout?.();
            }}
            className="w-full flex items-center gap-2.5 rounded-xl bg-rose-500/25 hover:bg-rose-500/40 border border-rose-300/25 px-3 py-2 text-xs font-extrabold text-rose-100 transition-colors"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      )}

      {/* Barra superior compacta solo para móvil/tablet */}
      <header className="no-print lg:hidden sticky top-0 z-40 bg-gradient-to-r from-[#1A235A] via-[#2B3890] to-[#1A235A] text-white shadow-md">
        <div className="px-3 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="h-10 w-10 rounded-2xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white shrink-0"
              aria-label="Abrir menú lateral"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-1.5 bg-white rounded-full px-2.5 py-1 shrink-0">
              <LogoImage type="esfer" className="h-5 w-auto" />
              <span className="h-3.5 w-px bg-slate-200" />
              <LogoImage type="pastoral" className="h-5 w-auto" />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="text-xs font-black truncate">{activeTabObj.label}</div>
              <div className="text-[10px] text-blue-200 truncate">
                {currentUser?.plantel || 'General'} · Ciclo {activeCycle}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {(biometricSupported || biometricEnrolled) && (
              <button
                type="button"
                onClick={() => setBiometricModalOpen(true)}
                className={`h-9 w-9 rounded-full border flex items-center justify-center transition-colors ${
                  biometricEnrolled
                    ? 'bg-emerald-500/25 hover:bg-emerald-500/35 border-emerald-300/40 text-emerald-100'
                    : 'bg-white/15 hover:bg-white/25 border-white/15 text-pastoral-gold'
                }`}
                title={biometricEnrolled ? 'Biometría activa' : 'Activar Face ID / Huella'}
              >
                <Fingerprint className="h-4 w-4" />
              </button>
            )}
            <PushSubscribeButton currentUser={currentUser} onToast={onToast} />
            <button
              type="button"
              onClick={onExitToPublic}
              className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white"
              title="Visor Público"
            >
              <Eye className="h-4 w-4 text-pastoral-cyan" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="h-9 w-9 rounded-full bg-rose-500/20 hover:bg-rose-500/35 border border-rose-300/30 flex items-center justify-center text-rose-100"
              title="Cerrar sesión"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Drawer móvil */}
      {mobileOpen && (
        <div className="no-print lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 p-3 h-full max-w-[88vw]">
            {renderSidebarCard({ isMobileDrawer: true })}
          </div>
        </div>
      )}

      {/* Contenedor principal con Barra Lateral Flotante V11 en escritorio */}
      <div className="max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 py-4 lg:py-5 flex items-start gap-5 xl:gap-6">
        <div className="no-print hidden lg:block sticky top-4 h-[calc(100vh-2rem)] shrink-0">
          {renderSidebarCard({ isMobileDrawer: false })}
        </div>

        <div className="flex-1 min-w-0">
          <main key={activeTab} className="pb-10 v11-view-enter">
            {children}
          </main>
        </div>
      </div>

      <BiometricSetupModal
        open={biometricModalOpen}
        onClose={() => setBiometricModalOpen(false)}
        currentUser={currentUser}
        onLockNow={onLockBiometrics}
        onToast={onToast}
        onEnrollmentChanged={(val) => setBiometricEnrolled(val)}
      />
    </div>
  );
}
