import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus,
  Search,
  Printer,
  Edit3,
  Copy,
  Trash2,
  Eye,
  Upload,
  RefreshCw,
  BookOpen,
  Gamepad2,
  Compass,
  Sun,
  HeartHandshake,
  Sparkles,
  Link2,
  ExternalLink,
  Calendar,
  MapPin,
  Users,
  AlertCircle,
  Save,
  RotateCcw,
  Wand2,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { MjsAiAssistantModal } from './MjsAiAssistantModal';
import { ROLES, isPastoralTeamRole, PLANTEL_BADGE_STYLES } from '../../constants/config';
import { PEPSAL_AREAS, getPepsalAreaById } from '../../constants/pepsalCatalog';
import { getMjsAssociationLogo } from '../../constants/mjsLogos';
import {
  MJS_DIRECTORY_ASSOCIATIONS,
  mjsDirectoryService,
} from '../../services/mjsDirectoryService';
import {
  mjsSessionService,
  MJS_SESSION_PLANTELES,
  MJS_GAME_MOMENTS,
  getLevelsForSession,
} from '../../services/mjsSessionService';

const SESSION_DRAFT_KEY = 'portal_pastoral_mjs_session_draft_v1';

function createBlankSession(defaultAssociation = '', defaultPlantel = 'Glandorff', authorName = '') {
  return {
    id: null,
    title: '',
    date: new Date().toISOString().slice(0, 10),
    association: defaultAssociation || MJS_DIRECTORY_ASSOCIATIONS[0],
    plantel: MJS_SESSION_PLANTELES.includes(defaultPlantel) ? defaultPlantel : 'Glandorff',
    level: '',
    animators: authorName || '',
    objective: '',
    pepsalAreaId: '',
    pepsalNote: '',
    materials: '',
    games: [],
    ubicacion: '',
    iluminacion: '',
    bibleQuote: '',
    apropiacion: '',
    celebracion: '',
    annexes: [],
  };
}

function createBlankGame() {
  return {
    id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    moment: MJS_GAME_MOMENTS[0],
    duration: '',
    materials: '',
    explanation: '',
  };
}

function createBlankAnnex() {
  return {
    id: `ax-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: '',
    url: '',
    notes: '',
  };
}

export function MjsSessionPlannerPanel({
  role,
  currentUser,
  portalSettings,
  onPrintSession,
  onToast,
}) {
  const isPastoralTeam = isPastoralTeamRole(role);
  const isAnimador = role === ROLES.ANIMADOR;

  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [directoryAssociations, setDirectoryAssociations] = useState([]);

  // Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [assocFilter, setAssocFilter] = useState('Todas');
  const [plantelFilter, setPlantelFilter] = useState('Todos');
  const [levelFilter, setLevelFilter] = useState('Todos');

  // Modales: Ver / Crear-Editar
  const [viewingSession, setViewingSession] = useState(null);
  const [editingSession, setEditingSession] = useState(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importingWord, setImportingWord] = useState(false);
  const [hasSavedDraft, setHasSavedDraft] = useState(false);
  const wordInputRef = useRef(null);

  // Asociaciones permitidas para un Animador (perfil de usuario + cruce por correo con Directorio MJS)
  const allowedAssociations = useMemo(() => {
    if (isPastoralTeam) return MJS_DIRECTORY_ASSOCIATIONS;
    const fromProfile = Array.isArray(currentUser?.mjsAssociations)
      ? currentUser.mjsAssociations
      : [];
    const merged = Array.from(new Set([...fromProfile, ...directoryAssociations].filter(Boolean)));
    return merged;
  }, [isPastoralTeam, currentUser, directoryAssociations]);

  const loadSessions = async () => {
    setLoading(true);
    try {
      const list = await mjsSessionService.listAllSessions();
      setSessions(list || []);
    } catch (err) {
      console.error('Error cargando sesiones MJS:', err);
      onToast?.('No se pudieron cargar las sesiones del MJS', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSessions();
    // Si es animador, cruzar su correo con el Directorio MJS para detectar su(s) asociación(es) automáticamente
    if (isAnimador && currentUser?.email) {
      const myEmail = currentUser.email.trim().toLowerCase();
      mjsDirectoryService
        .listAllMembers()
        .then((members) => {
          const matched = (members || []).filter(
            (m) => (m.email || '').trim().toLowerCase() === myEmail
          );
          const assocs = matched.flatMap((m) =>
            Array.isArray(m.associations) ? m.associations : []
          );
          if (assocs.length > 0) {
            setDirectoryAssociations(Array.from(new Set(assocs)));
          }
        })
        .catch(() => {});
    }
    // Revisar si hay borrador pendiente
    try {
      const raw = window.localStorage.getItem(SESSION_DRAFT_KEY);
      setHasSavedDraft(Boolean(raw));
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAnimador, currentUser?.email]);

  // Auto-guardado de borrador cuando está abierto el editor
  useEffect(() => {
    if (!editingSession) return;
    const timer = setTimeout(() => {
      try {
        window.localStorage.setItem(SESSION_DRAFT_KEY, JSON.stringify(editingSession));
        setHasSavedDraft(true);
      } catch {
        // ignore
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [editingSession]);

  const clearDraft = () => {
    try {
      window.localStorage.removeItem(SESSION_DRAFT_KEY);
      setHasSavedDraft(false);
    } catch {
      // ignore
    }
  };

  const recoverDraft = () => {
    try {
      const raw = window.localStorage.getItem(SESSION_DRAFT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      setEditingSession(parsed);
      onToast?.('Borrador de sesión recuperado', 'info');
    } catch {
      clearDraft();
    }
  };

  // Sesiones visibles según el rol:
  // - Animadores: solo ven sesiones de su(s) asociación(es) (sin importar plantel), o las que ellos crearon
  // - Equipo de Pastoral: ve todas las asociaciones
  const visibleSessions = useMemo(() => {
    const myUid = currentUser?.uid || '';
    const myEmail = (currentUser?.email || '').trim().toLowerCase();

    return sessions.filter((s) => {
      if (isAnimador) {
        const isAuthor =
          (myUid && s.authorUid === myUid) ||
          (myEmail && (s.authorEmail || '').trim().toLowerCase() === myEmail);
        const inMyAssociation = allowedAssociations.includes(s.association);
        if (!inMyAssociation && !isAuthor) return false;
      }

      if (assocFilter !== 'Todas' && s.association !== assocFilter) return false;
      if (plantelFilter !== 'Todos' && s.plantel !== plantelFilter) return false;
      if (levelFilter !== 'Todos' && (s.level || '') !== levelFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = [
          s.title,
          s.association,
          s.plantel,
          s.level,
          s.objective,
          s.animators,
          s.pepsalNote,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    sessions,
    isAnimador,
    allowedAssociations,
    currentUser,
    assocFilter,
    plantelFilter,
    levelFilter,
    searchQuery,
  ]);

  const availableLevelsForEditor = useMemo(() => {
    if (!editingSession) return [];
    return getLevelsForSession(editingSession.association, editingSession.plantel);
  }, [editingSession]);

  const openNewSession = () => {
    const defaultAssoc = allowedAssociations[0] || MJS_DIRECTORY_ASSOCIATIONS[0];
    setEditingSession(
      createBlankSession(defaultAssoc, currentUser?.plantel || 'Glandorff', currentUser?.name || '')
    );
  };

  const openAiAssistant = () => {
    setAiModalOpen(true);
  };

  const handleApplyAiSuggestion = (aiData, { fillEmptyOnly = false } = {}) => {
    const defaultAssoc = allowedAssociations[0] || MJS_DIRECTORY_ASSOCIATIONS[0];
    setEditingSession((prev) => {
      const base =
        prev ||
        createBlankSession(
          aiData.association || defaultAssoc,
          aiData.plantel || currentUser?.plantel || 'Glandorff',
          currentUser?.name || ''
        );

      const pick = (curVal, aiVal) => {
        if (!fillEmptyOnly) return aiVal || curVal || '';
        return String(curVal || '').trim() ? curVal : aiVal || '';
      };

      const assocChoice =
        isAnimador && allowedAssociations.length > 0 && !allowedAssociations.includes(aiData.association)
          ? base.association
          : aiData.association || base.association;
      const plantelChoice = aiData.plantel || base.plantel;
      const validLevels = getLevelsForSession(assocChoice, plantelChoice);
      const levelChoice = validLevels.includes(aiData.level)
        ? aiData.level
        : validLevels.includes(base.level)
          ? base.level
          : '';

      const existingGames = Array.isArray(base.games) ? base.games : [];
      const suggestedGames = Array.isArray(aiData.games) ? aiData.games : [];
      const nextGames = fillEmptyOnly
        ? existingGames.length > 0
          ? existingGames
          : suggestedGames
        : suggestedGames.length > 0
          ? suggestedGames
          : existingGames;

      return {
        ...base,
        association: assocChoice,
        plantel: plantelChoice,
        level: levelChoice,
        title: pick(base.title, aiData.title),
        objective: pick(base.objective, aiData.objective),
        pepsalAreaId: pick(base.pepsalAreaId, aiData.pepsalAreaId),
        pepsalNote: pick(base.pepsalNote, aiData.pepsalNote),
        materials: pick(base.materials, aiData.materials),
        bibleQuote: pick(base.bibleQuote, aiData.bibleQuote),
        ubicacion: pick(base.ubicacion, aiData.ubicacion),
        iluminacion: pick(base.iluminacion, aiData.iluminacion),
        apropiacion: pick(base.apropiacion, aiData.apropiacion),
        celebracion: pick(base.celebracion, aiData.celebracion),
        games: nextGames,
      };
    });
    onToast?.('Borrador sugerido cargado en el editor. Ajusta lo que necesites antes de guardar.', 'success');
  };

  const handleDuplicateSession = (session) => {
    const { id: _ignore, createdAt: _c, updatedAt: _u, ...rest } = session;
    setEditingSession({
      ...rest,
      id: null,
      title: `${session.title} (Copia)`,
      date: new Date().toISOString().slice(0, 10),
    });
    onToast?.('Sesión duplicada en el editor. Ajusta la fecha y guarda.', 'info');
  };

  const handleDeleteSession = async (session) => {
    if (!window.confirm(`¿Eliminar la sesión "${session.title}"? Esta acción no se puede deshacer.`)) {
      return;
    }
    try {
      await mjsSessionService.deleteSession(session.id);
      setSessions((prev) => prev.filter((s) => s.id !== session.id));
      if (viewingSession?.id === session.id) setViewingSession(null);
      onToast?.('Sesión eliminada', 'info');
    } catch (err) {
      console.error(err);
      onToast?.('No se pudo eliminar la sesión', 'error');
    }
  };

  const handleImportWord = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportingWord(true);
    try {
      const { importMjsSessionFromDocx } = await import('../../utils/docxMjsSessionImporter');
      const parsed = await importMjsSessionFromDocx(file);
      const assocChoice =
        isAnimador && allowedAssociations.length > 0 && !allowedAssociations.includes(parsed.association)
          ? allowedAssociations[0]
          : parsed.association || editingSession?.association || allowedAssociations[0] || MJS_DIRECTORY_ASSOCIATIONS[0];

      const plantelChoice = parsed.plantel || editingSession?.plantel || 'Glandorff';
      const validLevels = getLevelsForSession(assocChoice, plantelChoice);
      const levelChoice = validLevels.includes(parsed.level) ? parsed.level : '';

      setEditingSession((prev) => ({
        ...(prev || createBlankSession(assocChoice, plantelChoice, currentUser?.name || '')),
        title: parsed.title || prev?.title || '',
        date: parsed.date || prev?.date || new Date().toISOString().slice(0, 10),
        association: assocChoice,
        plantel: plantelChoice,
        level: levelChoice,
        animators: parsed.animators || prev?.animators || currentUser?.name || '',
        objective: parsed.objective || prev?.objective || '',
        pepsalAreaId: parsed.pepsalAreaId || prev?.pepsalAreaId || '',
        pepsalNote: parsed.pepsalNote || prev?.pepsalNote || '',
        materials: parsed.materials || prev?.materials || '',
        games: parsed.games.length > 0 ? parsed.games : prev?.games || [],
        ubicacion: parsed.ubicacion || prev?.ubicacion || '',
        iluminacion: parsed.iluminacion || prev?.iluminacion || '',
        bibleQuote: parsed.bibleQuote || prev?.bibleQuote || '',
        apropiacion: parsed.apropiacion || prev?.apropiacion || '',
        celebracion: parsed.celebracion || prev?.celebracion || '',
        annexes: parsed.annexes.length > 0 ? parsed.annexes : prev?.annexes || [],
      }));
      onToast?.('Documento Word importado correctamente. Revisa los campos y guarda.');
    } catch (err) {
      console.error('Error importando Word de sesión MJS:', err);
      onToast?.(err?.message || 'No se pudo importar el documento Word (.docx)', 'error');
    } finally {
      setImportingWord(false);
    }
  };

  const handleSaveSession = async (e) => {
    e.preventDefault();
    if (!editingSession?.title?.trim()) {
      onToast?.('Escribe el título del tema para guardar la sesión.', 'error');
      return;
    }
    setSaving(true);
    try {
      const validLevels = getLevelsForSession(editingSession.association, editingSession.plantel);
      const payload = {
        ...editingSession,
        title: editingSession.title.trim(),
        level: validLevels.includes(editingSession.level) ? editingSession.level : '',
        games: (editingSession.games || []).filter(
          (g) => g.name.trim() || g.explanation.trim()
        ),
        annexes: (editingSession.annexes || []).filter(
          (ax) => ax.title.trim() || ax.url.trim() || ax.notes.trim()
        ),
        authorUid: editingSession.authorUid || currentUser?.uid || '',
        authorEmail: editingSession.authorEmail || currentUser?.email || '',
        authorName: editingSession.authorName || currentUser?.name || '',
      };

      await mjsSessionService.saveSession(payload);
      clearDraft();
      setEditingSession(null);
      await loadSessions();
      onToast?.(
        payload.id ? 'Sesión MJS actualizada correctamente' : 'Sesión MJS guardada correctamente'
      );
    } catch (err) {
      console.error('Error guardando sesión MJS:', err);
      onToast?.('No se pudo guardar la sesión. Revisa tu conexión.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateGame = (idx, field, value) => {
    setEditingSession((prev) => {
      const next = [...(prev.games || [])];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, games: next };
    });
  };

  const removeGame = (idx) => {
    setEditingSession((prev) => ({
      ...prev,
      games: (prev.games || []).filter((_, i) => i !== idx),
    }));
  };

  const updateAnnex = (idx, field, value) => {
    setEditingSession((prev) => {
      const next = [...(prev.annexes || [])];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, annexes: next };
    });
  };

  const removeAnnex = (idx) => {
    setEditingSession((prev) => ({
      ...prev,
      annexes: (prev.annexes || []).filter((_, i) => i !== idx),
    }));
  };

  const associationChoicesForEditor =
    isAnimador && allowedAssociations.length > 0 ? allowedAssociations : MJS_DIRECTORY_ASSOCIATIONS;

  const filterAssociationChoices =
    isAnimador && allowedAssociations.length > 0 ? allowedAssociations : MJS_DIRECTORY_ASSOCIATIONS;

  const availableLevelsForFilter = useMemo(() => {
    const set = new Set();
    sessions.forEach((s) => {
      if (s.level) set.add(s.level);
    });
    return Array.from(set);
  }, [sessions]);

  return (
    <div className="space-y-5">
      {/* Aviso si es Animador sin asociación asignada todavía */}
      {isAnimador && allowedAssociations.length === 0 && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-xs text-amber-900">
          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>Tu cuenta aún no tiene una asociación MJS vinculada.</strong> Pide a
            Coordinación que te asigne tu asociación (o regístrate en el Directorio MJS con tu mismo
            correo) para ver los temas de tu asociación de todos los planteles. Mientras tanto,
            puedes diseñar y consultar tus propias sesiones.
          </div>
        </div>
      )}

      {/* Banner de recuperación de borrador */}
      {hasSavedDraft && !editingSession && (
        <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-900">
          <div className="flex items-center gap-2 font-bold">
            <RotateCcw className="h-4 w-4 text-indigo-600" />
            <span>Tienes un borrador de sesión sin guardar.</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={recoverDraft}
              className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 font-extrabold"
            >
              Recuperar borrador
            </button>
            <button
              type="button"
              onClick={clearDraft}
              className="rounded-xl bg-white border border-indigo-200 text-indigo-700 px-3 py-1.5 font-bold"
            >
              Descartar
            </button>
          </div>
        </div>
      )}

      {/* Barra de filtros y acciones */}
      <section className="rounded-3xl bg-white border border-slate-200 p-4 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por tema, objetivo, animador o PEPSAL..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white pl-9 pr-3 py-2 text-xs font-semibold focus:outline-none focus:border-pastoral"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAiAssistant}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white px-3.5 py-2 text-xs font-extrabold shadow-sm transition-all"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>Sugerir tema con IA</span>
            </button>
            <button
              type="button"
              onClick={openNewSession}
              className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-4 py-2 text-xs font-extrabold shadow-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Nueva Sesión</span>
            </button>
            <button
              type="button"
              onClick={loadSessions}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 text-xs font-bold"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {filterAssociationChoices.length > 1 && (
            <select
              value={assocFilter}
              onChange={(e) => setAssocFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
            >
              <option value="Todas">Todas las asociaciones</option>
              {filterAssociationChoices.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          )}

          <select
            value={plantelFilter}
            onChange={(e) => setPlantelFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
          >
            <option value="Todos">Todos los planteles</option>
            {MJS_SESSION_PLANTELES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          {availableLevelsForFilter.length > 0 && (
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
            >
              <option value="Todos">Todos los niveles</option>
              {availableLevelsForFilter.map((lv) => (
                <option key={lv} value={lv}>
                  {lv}
                </option>
              ))}
            </select>
          )}

          {isAnimador && allowedAssociations.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral/10 text-pastoral-deep px-3 py-1.5 text-[11px] font-extrabold">
              <Users className="h-3.5 w-3.5" />
              <span>Tu asociación: {allowedAssociations.join(', ')}</span>
            </span>
          )}
        </div>
      </section>

      {/* Listado de sesiones */}
      {loading ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center text-xs font-bold text-slate-400">
          Cargando sesiones del MJS...
        </div>
      ) : visibleSessions.length === 0 ? (
        <div className="rounded-3xl bg-white border border-dashed border-slate-300 p-10 text-center space-y-3">
          <div className="h-12 w-12 rounded-2xl bg-pastoral/10 text-pastoral flex items-center justify-center mx-auto">
            <BookOpen className="h-6 w-6" />
          </div>
          <h3 className="text-base font-black text-slate-900">
            Aún no hay sesiones registradas con estos filtros
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Crea una nueva sesión desde cero o importa un tema que ya tengas en Word (.docx).
          </p>
          <button
            type="button"
            onClick={openNewSession}
            className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-4 py-2 text-xs font-extrabold"
          >
            <Plus className="h-4 w-4" />
            <span>Diseñar primera sesión</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleSessions.map((s) => {
            const assocLogo = getMjsAssociationLogo(s.association);
            const pepsalArea = getPepsalAreaById(s.pepsalAreaId);
            return (
              <article
                key={s.id}
                className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card hover:shadow-soft transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    {assocLogo ? (
                      <div className="h-12 w-12 rounded-2xl bg-slate-50 border border-slate-200 p-1 flex items-center justify-center shrink-0">
                        <img
                          src={assocLogo}
                          alt={s.association}
                          className="h-full w-full object-contain"
                        />
                      </div>
                    ) : (
                      <div className="h-12 w-12 rounded-2xl bg-pastoral/10 text-pastoral flex items-center justify-center shrink-0">
                        <Users className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-pastoral/10 text-pastoral-deep px-2.5 py-0.5 text-[10px] font-extrabold">
                          {s.association}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                            PLANTEL_BADGE_STYLES[s.plantel] || PLANTEL_BADGE_STYLES.General
                          }`}
                        >
                          {s.plantel}
                        </span>
                        {s.level && (
                          <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-extrabold">
                            {s.level}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-black text-slate-900 mt-1 leading-snug">
                        {s.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-500 mt-1">
                        {s.date && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-pastoral" />
                            {s.date}
                          </span>
                        )}
                        {pepsalArea && (
                          <span className="inline-flex items-center gap-1 text-indigo-700 font-bold">
                            <Sparkles className="h-3 w-3" />
                            PEPSAL: {pepsalArea.shortName}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {s.objective && (
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      <strong className="text-slate-800">Objetivo:</strong> {s.objective}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold text-slate-500">
                    <span className="rounded-lg bg-slate-100 px-2 py-0.5">
                      {(s.games || []).length} juego(s)
                    </span>
                    <span className="rounded-lg bg-slate-100 px-2 py-0.5">
                      {(s.annexes || []).length} anexo(s)
                    </span>
                    {s.animators && (
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 truncate max-w-[200px]">
                        Por: {s.animators}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setViewingSession(s)}
                    className="inline-flex items-center gap-1 rounded-xl bg-pastoral/10 hover:bg-pastoral text-pastoral hover:text-white px-3 py-1.5 text-xs font-extrabold transition-colors"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Ver</span>
                  </button>
                  {onPrintSession && (
                    <button
                      type="button"
                      onClick={() => onPrintSession(s)}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 text-xs font-bold"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>PDF</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditingSession(s)}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 text-xs font-bold"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicateSession(s)}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 text-xs font-bold"
                    title="Duplicar sesión"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSession(s)}
                    className="ml-auto inline-flex items-center gap-1 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 px-2.5 py-1.5 text-xs font-bold"
                    title="Eliminar sesión"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* MODAL LECTURA DE SESIÓN */}
      <Modal
        open={Boolean(viewingSession)}
        onClose={() => setViewingSession(null)}
        title={viewingSession?.title || 'Sesión MJS'}
        maxWidth="max-w-3xl"
      >
        {viewingSession && (
          <div className="space-y-4 text-xs sm:text-sm text-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex flex-wrap gap-1.5">
                <span className="rounded-full bg-pastoral/10 text-pastoral-deep px-3 py-1 text-xs font-extrabold">
                  {viewingSession.association}
                </span>
                <span className="rounded-full bg-slate-100 text-slate-700 px-3 py-1 text-xs font-bold">
                  {viewingSession.plantel}
                </span>
                {viewingSession.level && (
                  <span className="rounded-full bg-amber-100 text-amber-900 px-3 py-1 text-xs font-extrabold">
                    {viewingSession.level}
                  </span>
                )}
                {viewingSession.date && (
                  <span className="rounded-full bg-slate-100 text-slate-700 px-3 py-1 text-xs font-bold">
                    {viewingSession.date}
                  </span>
                )}
              </div>
              {onPrintSession && (
                <button
                  type="button"
                  onClick={() => onPrintSession(viewingSession)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-3.5 py-2 text-xs font-extrabold"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Imprimir / PDF</span>
                </button>
              )}
            </div>

            {viewingSession.objective && (
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                <div className="text-[11px] font-black uppercase text-slate-500">Objetivo</div>
                <p className="mt-1 whitespace-pre-line">{viewingSession.objective}</p>
              </div>
            )}

            {(viewingSession.pepsalAreaId || viewingSession.pepsalNote) && (
              <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-3.5">
                <div className="text-[11px] font-black uppercase text-indigo-800">
                  Relación con el PEPSAL
                </div>
                {viewingSession.pepsalAreaId && (
                  <div className="font-extrabold text-indigo-950 mt-0.5">
                    {getPepsalAreaById(viewingSession.pepsalAreaId)?.name}
                  </div>
                )}
                {viewingSession.pepsalNote && (
                  <p className="mt-1 whitespace-pre-line text-xs">{viewingSession.pepsalNote}</p>
                )}
              </div>
            )}

            {(viewingSession.games || []).length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-pastoral flex items-center gap-1.5">
                  <Gamepad2 className="h-4 w-4" />
                  <span>Juegos y Dinámicas</span>
                </h4>
                <div className="space-y-2">
                  {viewingSession.games.map((g, idx) => (
                    <div
                      key={g.id || idx}
                      className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-black text-slate-900">{g.name || `Juego ${idx + 1}`}</span>
                        <span className="text-[11px] font-bold text-slate-500">
                          {[g.moment, g.duration].filter(Boolean).join(' · ')}
                        </span>
                      </div>
                      {g.materials && (
                        <div className="text-[11px] text-slate-500">
                          <strong>Materiales:</strong> {g.materials}
                        </div>
                      )}
                      {g.explanation && (
                        <p className="text-xs whitespace-pre-line leading-relaxed">{g.explanation}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3">
              {[
                {
                  key: 'ubicacion',
                  title: '1. Ubicación',
                  guide: '¿Qué está sucediendo en la realidad? ¿Cómo se ha percibido? ¿Qué tanto sabes...?',
                  cls: 'bg-sky-50/70 border-sky-200 text-sky-900',
                },
                {
                  key: 'iluminacion',
                  title: '2. Iluminación',
                  guide: '¿Qué dice la Palabra de Dios? ¿Qué dicen los documentos de la Iglesia?',
                  cls: 'bg-amber-50/70 border-amber-200 text-amber-900',
                },
                {
                  key: 'apropiacion',
                  title: '3. Apropiación',
                  guide: '¿Cómo hacemos nuestro este tema?',
                  cls: 'bg-emerald-50/70 border-emerald-200 text-emerald-900',
                },
                {
                  key: 'celebracion',
                  title: '4. Celebración',
                  guide: 'Damos gracias a Dios con una oración',
                  cls: 'bg-purple-50/70 border-purple-200 text-purple-900',
                },
              ].map((sec) => (
                <div key={sec.key} className={`rounded-2xl border p-3.5 space-y-1 ${sec.cls}`}>
                  <div className="text-xs font-black uppercase">{sec.title}</div>
                  <div className="text-[11px] opacity-75 italic">{sec.guide}</div>
                  {sec.key === 'iluminacion' && viewingSession.bibleQuote && (
                    <div className="text-xs font-extrabold pt-1">
                      Cita bíblica: {viewingSession.bibleQuote}
                    </div>
                  )}
                  <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-line pt-1 leading-relaxed">
                    {viewingSession[sec.key] || 'Sin contenido registrado.'}
                  </p>
                </div>
              ))}
            </div>

            {(viewingSession.annexes || []).length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Link2 className="h-4 w-4 text-pastoral" />
                  <span>Anexos y Material Adicional</span>
                </h4>
                <div className="space-y-1.5">
                  {viewingSession.annexes.map((ax, idx) => (
                    <div
                      key={ax.id || idx}
                      className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-extrabold text-slate-900">
                          {ax.title || `Anexo ${idx + 1}`}
                        </div>
                        {ax.notes && <div className="text-[11px] text-slate-500">{ax.notes}</div>}
                      </div>
                      {ax.url && (
                        <a
                          href={ax.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-pastoral text-white px-2.5 py-1 text-[11px] font-bold"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>Abrir enlace</span>
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* MODAL EDITOR DE SESIÓN (CON IMPORTADOR WORD .DOCX) */}
      <Modal
        open={Boolean(editingSession)}
        onClose={() => setEditingSession(null)}
        title={editingSession?.id ? 'Editar Sesión MJS' : 'Diseñar Nueva Sesión MJS'}
        maxWidth="max-w-4xl"
      >
        {editingSession && (
          <form onSubmit={handleSaveSession} className="space-y-5">
            {/* Barra superior: Importar Word (.docx) + Asistente IA */}
            <div className="rounded-2xl bg-indigo-50/80 border border-indigo-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-indigo-950">
                <strong className="font-black">¿Necesitas ayuda o ya tienes el tema en Word?</strong>{' '}
                Genera ideas con Gemini o importa un archivo <code>.docx</code> para afinar detalles.
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={openAiAssistant}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white px-3.5 py-2 text-xs font-extrabold shadow-xs"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>Sugerir con IA (Gemini)</span>
                </button>
                <input
                  ref={wordInputRef}
                  type="file"
                  accept=".docx"
                  onChange={handleImportWord}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={importingWord}
                  onClick={() => wordInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-3.5 py-2 text-xs font-extrabold shadow-xs"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{importingWord ? 'Importando...' : 'Importar Word (.docx)'}</span>
                </button>
              </div>
            </div>

            {/* BLOQUE A: DATOS GENERALES */}
            <div className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
              <div className="text-xs font-black uppercase tracking-wider text-pastoral">
                Datos Generales de la Sesión
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-8">
                  <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                    Título del tema *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingSession.title}
                    onChange={(e) =>
                      setEditingSession((p) => ({ ...p, title: e.target.value }))
                    }
                    placeholder="Ej. Don Bosco, amigo de los jóvenes"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                    Fecha en que se comparte *
                  </label>
                  <input
                    type="date"
                    required
                    value={editingSession.date}
                    onChange={(e) =>
                      setEditingSession((p) => ({ ...p, date: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                    Asociación MJS *
                  </label>
                  <select
                    value={editingSession.association}
                    onChange={(e) => {
                      const nextAssoc = e.target.value;
                      const validLevels = getLevelsForSession(nextAssoc, editingSession.plantel);
                      setEditingSession((p) => ({
                        ...p,
                        association: nextAssoc,
                        level: validLevels.includes(p.level) ? p.level : '',
                      }));
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
                  >
                    {associationChoicesForEditor.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                    Plantel *
                  </label>
                  <select
                    value={editingSession.plantel}
                    onChange={(e) => {
                      const nextPlantel = e.target.value;
                      const validLevels = getLevelsForSession(
                        editingSession.association,
                        nextPlantel
                      );
                      setEditingSession((p) => ({
                        ...p,
                        plantel: nextPlantel,
                        level: validLevels.includes(p.level) ? p.level : '',
                      }));
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
                  >
                    {MJS_SESSION_PLANTELES.map((pl) => (
                      <option key={pl} value={pl}>
                        {pl}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Nivel condicional (solo PDB Glandorff y ads Kennedy) */}
                {availableLevelsForEditor.length > 0 ? (
                  <div>
                    <label className="block text-[11px] font-extrabold text-amber-800 uppercase mb-1">
                      Nivel *
                    </label>
                    <select
                      required
                      value={editingSession.level || ''}
                      onChange={(e) =>
                        setEditingSession((p) => ({ ...p, level: e.target.value }))
                      }
                      className="w-full rounded-xl border border-amber-300 bg-amber-50/50 px-3 py-2 text-xs font-bold text-slate-900"
                    >
                      <option value="">Selecciona nivel...</option>
                      {availableLevelsForEditor.map((lv) => (
                        <option key={lv} value={lv}>
                          {lv}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                      Animadores responsables
                    </label>
                    <input
                      type="text"
                      value={editingSession.animators || ''}
                      onChange={(e) =>
                        setEditingSession((p) => ({ ...p, animators: e.target.value }))
                      }
                      placeholder="Nombres de quienes imparten"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                )}
              </div>

              {availableLevelsForEditor.length > 0 && (
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                    Animadores responsables
                  </label>
                  <input
                    type="text"
                    value={editingSession.animators || ''}
                    onChange={(e) =>
                      setEditingSession((p) => ({ ...p, animators: e.target.value }))
                    }
                    placeholder="Nombres de quienes imparten la sesión"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Objetivo de la sesión *
                </label>
                <textarea
                  rows={2}
                  required
                  value={editingSession.objective}
                  onChange={(e) =>
                    setEditingSession((p) => ({ ...p, objective: e.target.value }))
                  }
                  placeholder="¿Qué buscamos lograr en los muchachos con esta sesión?"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                    Relación con el PEPSAL (Dimensión)
                  </label>
                  <select
                    value={editingSession.pepsalAreaId || ''}
                    onChange={(e) =>
                      setEditingSession((p) => ({ ...p, pepsalAreaId: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
                  >
                    <option value="">Selecciona dimensión PEPSAL...</option>
                    {PEPSAL_AREAS.map((area) => (
                      <option key={area.id} value={area.id}>
                        {area.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-7">
                  <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                    ¿Cómo se conecta con el PEPSAL?
                  </label>
                  <input
                    type="text"
                    value={editingSession.pepsalNote || ''}
                    onChange={(e) =>
                      setEditingSession((p) => ({ ...p, pepsalNote: e.target.value }))
                    }
                    placeholder="Línea de acción, reto o enfoque del PEPSAL"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Materiales generales <span className="text-slate-400 font-normal">(opcional)</span>
                </label>
                <input
                  type="text"
                  value={editingSession.materials || ''}
                  onChange={(e) =>
                    setEditingSession((p) => ({ ...p, materials: e.target.value }))
                  }
                  placeholder="Ej. Cartulinas, marcadores, bocina, Biblia..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                />
              </div>
            </div>

            {/* BLOQUE B: JUEGOS Y DINÁMICAS */}
            <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-pastoral">
                  <Gamepad2 className="h-4 w-4" />
                  <span>Juegos y Dinámicas ({(editingSession.games || []).length})</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setEditingSession((p) => ({
                      ...p,
                      games: [...(p.games || []), createBlankGame()],
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-pastoral/10 hover:bg-pastoral text-pastoral hover:text-white px-3 py-1.5 text-xs font-extrabold transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Agregar juego</span>
                </button>
              </div>

              {(editingSession.games || []).length === 0 ? (
                <p className="text-xs text-slate-400 italic text-center py-2">
                  Agrega los juegos o dinámicas que pondrán y su explicación paso a paso.
                </p>
              ) : (
                <div className="space-y-3">
                  {editingSession.games.map((g, idx) => (
                    <div
                      key={g.id || idx}
                      className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="text"
                          value={g.name}
                          onChange={(e) => updateGame(idx, 'name', e.target.value)}
                          placeholder="Nombre del juego"
                          className="sm:col-span-5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold"
                        />
                        <select
                          value={g.moment || MJS_GAME_MOMENTS[0]}
                          onChange={(e) => updateGame(idx, 'moment', e.target.value)}
                          className="sm:col-span-4 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                        >
                          {MJS_GAME_MOMENTS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={g.duration || ''}
                          onChange={(e) => updateGame(idx, 'duration', e.target.value)}
                          placeholder="Ej. 15 min"
                          className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => removeGame(idx)}
                          className="sm:col-span-1 flex items-center justify-center rounded-xl text-rose-500 hover:bg-rose-50 py-1.5"
                          title="Quitar juego"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={g.materials || ''}
                        onChange={(e) => updateGame(idx, 'materials', e.target.value)}
                        placeholder="Materiales para este juego (opcional)"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                      />
                      <textarea
                        rows={2}
                        value={g.explanation || ''}
                        onChange={(e) => updateGame(idx, 'explanation', e.target.value)}
                        placeholder="Explica cómo se juega paso a paso..."
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* BLOQUE C: CONTENIDO DEL TEMA EN 4 SECCIONES */}
            <div className="space-y-3">
              <div className="text-xs font-black uppercase tracking-wider text-pastoral">
                Desarrollo del Tema (4 Momentos)
              </div>

              <div className="rounded-2xl bg-sky-50/60 border border-sky-200 p-4 space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-black text-sky-900 uppercase">
                  <Compass className="h-4 w-4 text-sky-600" />
                  <span>1. Ubicación</span>
                </label>
                <p className="text-[11px] text-sky-800/80">
                  ¿Qué está sucediendo en la realidad? ¿Cómo se ha percibido? ¿Qué tanto sabes...?
                </p>
                <textarea
                  rows={3}
                  value={editingSession.ubicacion || ''}
                  onChange={(e) =>
                    setEditingSession((p) => ({ ...p, ubicacion: e.target.value }))
                  }
                  placeholder="Describe cómo introducirán el tema desde la realidad de los muchachos..."
                  className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs"
                />
              </div>

              <div className="rounded-2xl bg-amber-50/60 border border-amber-200 p-4 space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-black text-amber-900 uppercase">
                  <Sun className="h-4 w-4 text-amber-600" />
                  <span>2. Iluminación</span>
                </label>
                <p className="text-[11px] text-amber-800/80">
                  ¿Qué dice la Palabra de Dios? ¿Qué dicen los documentos de la Iglesia / Don Bosco?
                </p>
                <input
                  type="text"
                  value={editingSession.bibleQuote || ''}
                  onChange={(e) =>
                    setEditingSession((p) => ({ ...p, bibleQuote: e.target.value }))
                  }
                  placeholder="Cita bíblica o documento (opcional, ej. Jn 15, 12-17)"
                  className="w-full rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-xs font-semibold"
                />
                <textarea
                  rows={3}
                  value={editingSession.iluminacion || ''}
                  onChange={(e) =>
                    setEditingSession((p) => ({ ...p, iluminacion: e.target.value }))
                  }
                  placeholder="Desarrolla el mensaje central desde el Evangelio y la Iglesia..."
                  className="w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs"
                />
              </div>

              <div className="rounded-2xl bg-emerald-50/60 border border-emerald-200 p-4 space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-black text-emerald-900 uppercase">
                  <HeartHandshake className="h-4 w-4 text-emerald-600" />
                  <span>3. Apropiación</span>
                </label>
                <p className="text-[11px] text-emerald-800/80">
                  ¿Cómo hacemos nuestro este tema? (Actividad práctica, reflexión o compromiso)
                </p>
                <textarea
                  rows={3}
                  value={editingSession.apropiacion || ''}
                  onChange={(e) =>
                    setEditingSession((p) => ({ ...p, apropiacion: e.target.value }))
                  }
                  placeholder="Describe la actividad, preguntas de reflexión o compromiso concreto..."
                  className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs"
                />
              </div>

              <div className="rounded-2xl bg-purple-50/60 border border-purple-200 p-4 space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-black text-purple-900 uppercase">
                  <Sparkles className="h-4 w-4 text-purple-600" />
                  <span>4. Celebración</span>
                </label>
                <p className="text-[11px] text-purple-800/80">
                  Damos gracias a Dios con una oración, signo o canto.
                </p>
                <textarea
                  rows={3}
                  value={editingSession.celebracion || ''}
                  onChange={(e) =>
                    setEditingSession((p) => ({ ...p, celebracion: e.target.value }))
                  }
                  placeholder="Escribe la oración final, signo o canto de cierre..."
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs"
                />
              </div>
            </div>

            {/* BLOQUE D: ANEXOS (ENLACES) */}
            <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-700">
                  <Link2 className="h-4 w-4 text-pastoral" />
                  <span>Anexos / Enlaces de Material Adicional ({(editingSession.annexes || []).length})</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setEditingSession((p) => ({
                      ...p,
                      annexes: [...(p.annexes || []), createBlankAnnex()],
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 text-xs font-extrabold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Agregar anexo</span>
                </button>
              </div>

              {(editingSession.annexes || []).length === 0 ? (
                <p className="text-xs text-slate-400 italic text-center py-1">
                  Agrega enlaces de Google Drive, Canva, YouTube o PDF si usarán material adicional.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {editingSession.annexes.map((ax, idx) => (
                    <div
                      key={ax.id || idx}
                      className="rounded-xl bg-slate-50 border border-slate-200 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                    >
                      <input
                        type="text"
                        value={ax.title}
                        onChange={(e) => updateAnnex(idx, 'title', e.target.value)}
                        placeholder="Título del material"
                        className="sm:col-span-4 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold"
                      />
                      <input
                        type="url"
                        value={ax.url}
                        onChange={(e) => updateAnnex(idx, 'url', e.target.value)}
                        placeholder="https://drive.google.com/..."
                        className="sm:col-span-5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={ax.notes || ''}
                        onChange={(e) => updateAnnex(idx, 'notes', e.target.value)}
                        placeholder="Nota breve"
                        className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => removeAnnex(idx)}
                        className="sm:col-span-1 flex items-center justify-center rounded-xl text-rose-500 hover:bg-rose-50 py-1.5"
                        title="Quitar anexo"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingSession(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-40 text-white px-5 py-2 text-xs font-extrabold shadow-sm"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Guardando...' : 'Guardar Sesión'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      <MjsAiAssistantModal
        open={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        portalSettings={portalSettings}
        associationChoices={associationChoicesForEditor}
        initialSession={editingSession}
        hasExistingContent={Boolean(
          editingSession &&
            (editingSession.objective?.trim() ||
              editingSession.ubicacion?.trim() ||
              editingSession.iluminacion?.trim() ||
              editingSession.apropiacion?.trim() ||
              editingSession.celebracion?.trim())
        )}
        onApplySuggestion={handleApplyAiSuggestion}
        onToast={onToast}
      />
    </div>
  );
}
