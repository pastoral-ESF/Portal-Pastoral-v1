import React, { useState, useEffect, useMemo } from 'react';
import {
  FolderHeart,
  Plus,
  ExternalLink,
  BookOpen,
  Trash2,
  FileText,
  Lock,
  Sparkles,
  NotebookPen,
  Printer,
  Calendar,
} from 'lucide-react';
import {
  MJS_REPO_GROUPS,
  ROLES,
  isFullAdminRole,
  isPastoralTeamRole,
} from '../../constants/config';
import { Modal } from '../common/Modal';
import { MjsSessionPlannerPanel } from './MjsSessionPlannerPanel';
import { MeetingsMinutesView } from './MeetingsMinutesView';
import { mjsSessionService } from '../../services/mjsSessionService';
import { mjsDirectoryService } from '../../services/mjsDirectoryService';
import { getMjsAssociationLogo } from '../../constants/mjsLogos';
import { getPepsalAreaById } from '../../constants/pepsalCatalog';

const PASTORAL_REPO_GROUPS = [
  'Todos',
  'Subsidios Litúrgicos',
  'Retiros y Campamentos',
  'Catequesis y Sacramentos',
  'Buenos Días / Reflexiones',
  'Formación Docente',
  'Familias',
  'PEPSAL / Documentos',
];

const MJS_RESOURCE_TYPES = ['Itinerario', 'Tema', 'Dinámica', 'Oración'];
const PASTORAL_RESOURCE_TYPES = [
  'Subsidio',
  'Liturgia / Misa',
  'Guía / PDF',
  'Presentación',
  'Tema',
  'Oración',
  'Dinámica',
];

const TYPE_BADGES = {
  Itinerario: 'bg-pastoral/10 text-pastoral',
  Tema: 'bg-pastoral-cyan/15 text-sky-800',
  Dinámica: 'bg-pastoral-lime/20 text-lime-900',
  Oración: 'bg-pastoral-gold/25 text-amber-900',
  Subsidio: 'bg-pastoral/15 text-pastoral-deep',
  'Liturgia / Misa': 'bg-purple-100 text-purple-900',
  'Guía / PDF': 'bg-emerald-100 text-emerald-900',
  Presentación: 'bg-amber-100 text-amber-900',
  'Sesión MJS': 'bg-indigo-100 text-indigo-900',
};

function mapAssociationToRepoGroup(assoc = '') {
  const norm = String(assoc || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (norm.includes('pdb') || norm.includes('pandillas')) return 'Pandillas';
  if (norm.startsWith('ads') || norm.includes('domingo savio')) return 'ADS';
  if (norm.includes('grumis')) return 'Grumis';
  if (norm.includes('acolit')) return 'Acólitos';
  if (norm.includes('coro') || norm.includes('forofos')) return 'Coro/Forofos';
  if (norm.includes('realsa')) return 'Realsa';
  if (norm.includes('ecos')) return 'ECOS';
  if (norm.includes('cjdb')) return 'CJDB';
  return assoc || 'General';
}

function createBlankResource(area = 'mjs') {
  return {
    area,
    title: '',
    group: area === 'pastoral' ? 'Subsidios Litúrgicos' : 'Pandillas',
    type: area === 'pastoral' ? 'Subsidio' : 'Dinámica',
    description: '',
    url: '',
    content: '',
    author: '',
  };
}

export function MjsRepositoryView({
  resources,
  role,
  currentUser,
  portalSettings,
  unifiedEvents = [],
  tasks = [],
  onAddTask = null,
  onAddResource,
  onDeleteResource,
  onPrintSession,
  onToast,
}) {
  const isPastoralTeam = isPastoralTeamRole(role);
  const isAnimador = role === ROLES.ANIMADOR;
  const [activeRepo, setActiveRepo] = useState(isPastoralTeam ? 'pastoral' : 'mjs'); // 'pastoral' | 'mjs' | 'sesiones' | 'minutas'
  const [selectedGroup, setSelectedGroup] = useState('Todos');
  const [addOpen, setAddOpen] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [form, setForm] = useState(() => createBlankResource(isPastoralTeam ? 'pastoral' : 'mjs'));
  const [plannerSessions, setPlannerSessions] = useState([]);
  const [dirAssociations, setDirAssociations] = useState([]);

  // Seguridad por rol: Animadores MJS nunca ven recursos del área "pastoral" ni minutas privadas
  const effectiveRepo =
    !isPastoralTeam && (activeRepo === 'pastoral' || activeRepo === 'minutas')
      ? 'mjs'
      : activeRepo;
  const groupChoices = effectiveRepo === 'pastoral' ? PASTORAL_REPO_GROUPS : MJS_REPO_GROUPS;
  const typeChoices = effectiveRepo === 'pastoral' ? PASTORAL_RESOURCE_TYPES : MJS_RESOURCE_TYPES;

  // Cargar sesiones del Planeador para mostrarlas también en Repositorio MJS
  useEffect(() => {
    if (effectiveRepo === 'mjs' || effectiveRepo === 'pastoral') {
      mjsSessionService
        .listAllSessions()
        .then((list) => setPlannerSessions(list || []))
        .catch(() => {});
    }
  }, [effectiveRepo]);

  useEffect(() => {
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
          if (assocs.length > 0) setDirAssociations(Array.from(new Set(assocs)));
        })
        .catch(() => {});
    }
  }, [isAnimador, currentUser?.email]);

  const allowedAssociations = useMemo(() => {
    if (isPastoralTeam) return null;
    const fromProfile = Array.isArray(currentUser?.mjsAssociations)
      ? currentUser.mjsAssociations
      : [];
    return Array.from(new Set([...fromProfile, ...dirAssociations].filter(Boolean)));
  }, [isPastoralTeam, currentUser, dirAssociations]);

  const visibleSessionResources = useMemo(() => {
    const myUid = currentUser?.uid || '';
    const myEmail = (currentUser?.email || '').trim().toLowerCase();
    return plannerSessions
      .filter((s) => {
        if (!isAnimador) return true;
        const isAuthor =
          (myUid && s.authorUid === myUid) ||
          (myEmail && (s.authorEmail || '').trim().toLowerCase() === myEmail);
        return (allowedAssociations || []).includes(s.association) || isAuthor;
      })
      .map((s) => ({
        id: `session-${s.id}`,
        isSession: true,
        sessionData: s,
        area: 'mjs',
        title: s.title,
        group: mapAssociationToRepoGroup(s.association),
        association: s.association,
        plantel: s.plantel,
        level: s.level,
        date: s.date,
        type: 'Sesión MJS',
        description:
          s.objective ||
          s.ubicacion ||
          `Sesión diseñada en el Planeador MJS para ${s.association || 'MJS'}.`,
        author: s.animators || s.authorName || 'Animador MJS',
      }));
  }, [plannerSessions, isAnimador, allowedAssociations, currentUser]);

  const pastoralCount = resources.filter((r) => r.area === 'pastoral').length;
  const mjsCount =
    resources.filter((r) => (r.area || 'mjs') === 'mjs').length + visibleSessionResources.length;

  const baseResources =
    effectiveRepo === 'mjs'
      ? [...visibleSessionResources, ...resources.filter((r) => (r.area || 'mjs') === 'mjs')]
      : resources.filter((r) => r.area === 'pastoral');

  const filtered = baseResources.filter((r) =>
    selectedGroup === 'Todos' ? true : r.group === selectedGroup
  );

  const switchRepo = (repo) => {
    setActiveRepo(repo);
    setSelectedGroup('Todos');
  };

  const openAddModal = () => {
    setForm(createBlankResource(effectiveRepo));
    setAddOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    onAddResource({
      ...form,
      area: isPastoralTeam ? form.area || effectiveRepo : 'mjs',
      author:
        form.author.trim() ||
        (role === ROLES.ANIMADOR ? 'Animador MJS' : 'Equipo de Pastoral'),
    });
    setForm(createBlankResource(effectiveRepo));
    setAddOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
              effectiveRepo === 'pastoral'
                ? 'bg-pastoral/10 text-pastoral'
                : 'bg-pastoral-cyan/15 text-sky-800'
            }`}
          >
            {effectiveRepo === 'pastoral' ? (
              <>
                <Lock className="h-3.5 w-3.5" />
                Uso Interno · Solo Equipo de Pastoral
              </>
            ) : effectiveRepo === 'minutas' ? (
              <>
                <Lock className="h-3.5 w-3.5" />
                Minutas Privadas · Solo Equipo de Pastoral
              </>
            ) : effectiveRepo === 'sesiones' ? (
              <>
                <NotebookPen className="h-3.5 w-3.5" />
                Planeador de Sesiones del MJS
              </>
            ) : (
              <>
                <FolderHeart className="h-3.5 w-3.5" />
                Biblioteca de Animación Juvenil
              </>
            )}
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
            {effectiveRepo === 'pastoral'
              ? 'Repositorio y Subsidios de Pastoral'
              : effectiveRepo === 'minutas'
                ? 'Archivo de Reuniones y Minutas'
                : effectiveRepo === 'sesiones'
                  ? 'Planeador de Sesiones MJS'
                  : 'Repositorio MJS (Animadores y Pastoral)'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {effectiveRepo === 'pastoral'
              ? 'Subsidios litúrgicos, guías de retiros, Buenos Días y documentos internos compartidos exclusivamente para el equipo de Pastoral.'
              : effectiveRepo === 'minutas'
                ? 'Minutas y presentaciones de las reuniones del Equipo Pastoral (SDB, Coordinación y Auxiliares). Oculto para animadores.'
                : effectiveRepo === 'sesiones'
                  ? 'Diseña, importa desde Word e imprime tus sesiones con juegos, los 4 momentos pastorales y anexos.'
                  : 'Itinerarios, temas, dinámicas y oraciones compartidas para los grupos de Glandorff, Kennedy y Cordilleras.'}
          </p>
        </div>

        {effectiveRepo !== 'sesiones' && effectiveRepo !== 'minutas' && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-extrabold text-sm px-5 py-3 shadow-sm transition-all shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>
              {effectiveRepo === 'pastoral' ? 'Agregar Subsidio Pastoral' : 'Agregar Recurso MJS'}
            </span>
          </button>
        )}
      </div>

      {/* Selector de pestañas: Subsidios Pastoral (solo equipo), Repositorio MJS y Planeador de Sesiones */}
      <div className="inline-flex flex-wrap bg-white border border-slate-200 rounded-2xl p-1 shadow-card gap-1">
        {isPastoralTeam && (
          <button
            type="button"
            onClick={() => switchRepo('pastoral')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
              effectiveRepo === 'pastoral'
                ? 'bg-pastoral text-white shadow-sm'
                : 'text-slate-600 hover:text-pastoral'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Subsidios de Pastoral ({pastoralCount})</span>
          </button>
        )}
        {isPastoralTeam && (
          <button
            type="button"
            onClick={() => switchRepo('minutas')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
              effectiveRepo === 'minutas'
                ? 'bg-pastoral text-white shadow-sm'
                : 'text-slate-600 hover:text-pastoral'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Minutas de Reuniones</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => switchRepo('mjs')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
            effectiveRepo === 'mjs'
              ? 'bg-pastoral text-white shadow-sm'
              : 'text-slate-600 hover:text-pastoral'
          }`}
        >
          <FolderHeart className="h-3.5 w-3.5" />
          <span>Repositorio MJS ({mjsCount})</span>
        </button>
        <button
          type="button"
          onClick={() => switchRepo('sesiones')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
            effectiveRepo === 'sesiones'
              ? 'bg-pastoral text-white shadow-sm'
              : 'text-slate-600 hover:text-pastoral'
          }`}
        >
          <NotebookPen className="h-3.5 w-3.5" />
          <span>Planeador de Sesiones MJS</span>
        </button>
      </div>

      {effectiveRepo === 'minutas' && isPastoralTeam ? (
        <MeetingsMinutesView
          currentUser={currentUser}
          portalSettings={portalSettings}
          unifiedEvents={unifiedEvents}
          tasks={tasks}
          onAddTask={onAddTask}
          onToast={onToast}
          embeddedInResources
        />
      ) : effectiveRepo === 'sesiones' ? (
        <MjsSessionPlannerPanel
          role={role}
          currentUser={currentUser}
          portalSettings={portalSettings}
          onPrintSession={onPrintSession}
          onToast={onToast}
        />
      ) : (
        <>
          {/* Filtros por categoría / grupo */}
      <div className="flex flex-wrap gap-2">
        {groupChoices.map((group) => (
          <button
            key={group}
            type="button"
            onClick={() => setSelectedGroup(group)}
            className={`px-4 py-2 rounded-full text-xs font-bold border transition-all ${
              selectedGroup === group
                ? 'bg-pastoral text-white border-pastoral shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:border-pastoral/40'
            }`}
          >
            {group}
          </button>
        ))}
      </div>

      {/* Tarjetas de recursos */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((res) => (
          <article
            key={res.id}
            className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                    TYPE_BADGES[res.type] || 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {res.isSession && <NotebookPen className="h-3 w-3" />}
                  {res.type}
                </span>
                <span className="text-[11px] font-bold text-slate-400">
                  {res.isSession
                    ? [res.association, res.plantel].filter(Boolean).join(' · ')
                    : res.group}
                </span>
              </div>

              <div className="flex items-start gap-2.5">
                {res.isSession && getMjsAssociationLogo(res.association) && (
                  <img
                    src={getMjsAssociationLogo(res.association)}
                    alt={res.association}
                    className="h-9 w-9 rounded-xl bg-slate-50 border border-slate-200 p-1 object-contain shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold text-slate-900 leading-snug">
                    {res.title}
                  </h2>
                  {res.isSession && (res.date || res.level) && (
                    <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold text-slate-500 mt-0.5">
                      {res.date && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-pastoral" />
                          {res.date}
                        </span>
                      )}
                      {res.level && (
                        <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5">
                          {res.level}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                {res.description}
              </p>
              <div className="text-[11px] text-slate-400 pt-1">
                Compartido por <strong className="text-slate-600">{res.author}</strong> ·{' '}
                {res.createdAt}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewing(res)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral/10 hover:bg-pastoral text-pastoral hover:text-white px-3 py-1.5 text-xs font-bold transition-colors"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Abrir
                </button>
                {res.url && (
                  <a
                    href={res.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 hover:border-pastoral/40 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:text-pastoral"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Drive/PDF
                  </a>
                )}
              </div>

              {res.isSession && onPrintSession && (
                <button
                  type="button"
                  onClick={() => onPrintSession(res.sessionData)}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 text-xs font-bold"
                  title="Imprimir / PDF"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </button>
              )}

              {!res.isSession && isFullAdminRole(role) && (
                <button
                  type="button"
                  onClick={() => onDeleteResource(res.id)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                  title="Eliminar recurso"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </article>
        ))}

        {filtered.length === 0 && (
          <div className="col-span-full rounded-3xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
            No hay recursos registrados para este grupo todavía. ¡Sé el primero en compartir uno!
          </div>
        )}
      </div>
        </>
      )}

      {/* Modal Ver Recurso / Sesión MJS */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.title || ''}
        subtitle={
          viewing
            ? viewing.isSession
              ? `${viewing.association} · ${viewing.plantel}${viewing.level ? ` · ${viewing.level}` : ''}${viewing.date ? ` · ${viewing.date}` : ''}`
              : `${viewing.group} · ${viewing.type} · Por ${viewing.author}`
            : ''
        }
        maxWidth={viewing?.isSession ? 'max-w-3xl' : 'max-w-xl'}
      >
        {viewing && viewing.isSession && viewing.sessionData ? (
          <div className="space-y-4 text-xs sm:text-sm text-slate-700">
            {onPrintSession && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => onPrintSession(viewing.sessionData)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-4 py-2 text-xs font-extrabold"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Imprimir / Guardar PDF</span>
                </button>
              </div>
            )}
            {viewing.sessionData.objective && (
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                <div className="text-[11px] font-black uppercase text-slate-500">Objetivo</div>
                <p className="mt-1 whitespace-pre-line">{viewing.sessionData.objective}</p>
              </div>
            )}
            {(viewing.sessionData.pepsalAreaId || viewing.sessionData.pepsalNote) && (
              <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-3.5">
                <div className="text-[11px] font-black uppercase text-indigo-800">
                  Relación con el PEPSAL
                </div>
                {viewing.sessionData.pepsalAreaId && (
                  <div className="font-extrabold text-indigo-950 mt-0.5">
                    {getPepsalAreaById(viewing.sessionData.pepsalAreaId)?.name}
                  </div>
                )}
                {viewing.sessionData.pepsalNote && (
                  <p className="mt-1 whitespace-pre-line text-xs">
                    {viewing.sessionData.pepsalNote}
                  </p>
                )}
              </div>
            )}
            {(viewing.sessionData.games || []).length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-black uppercase text-pastoral">Juegos y Dinámicas</div>
                {viewing.sessionData.games.map((g, idx) => (
                  <div
                    key={g.id || idx}
                    className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-1"
                  >
                    <div className="font-black text-slate-900">
                      {g.name || `Juego ${idx + 1}`}{' '}
                      <span className="text-[11px] font-semibold text-slate-500">
                        {[g.moment, g.duration].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                    {g.materials && (
                      <div className="text-[11px] text-slate-500">
                        <strong>Materiales:</strong> {g.materials}
                      </div>
                    )}
                    {g.explanation && (
                      <p className="text-xs whitespace-pre-line">{g.explanation}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div className="space-y-2.5">
              {[
                { key: 'ubicacion', title: '1. Ubicación', cls: 'bg-sky-50/70 border-sky-200' },
                {
                  key: 'iluminacion',
                  title: '2. Iluminación',
                  cls: 'bg-amber-50/70 border-amber-200',
                },
                {
                  key: 'apropiacion',
                  title: '3. Apropiación',
                  cls: 'bg-emerald-50/70 border-emerald-200',
                },
                {
                  key: 'celebracion',
                  title: '4. Celebración',
                  cls: 'bg-purple-50/70 border-purple-200',
                },
              ].map((sec) => (
                <div key={sec.key} className={`rounded-2xl border p-3.5 ${sec.cls}`}>
                  <div className="text-xs font-black uppercase text-slate-900">{sec.title}</div>
                  {sec.key === 'iluminacion' && viewing.sessionData.bibleQuote && (
                    <div className="text-xs font-extrabold text-amber-900 mt-1">
                      Cita bíblica: {viewing.sessionData.bibleQuote}
                    </div>
                  )}
                  <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-line mt-1">
                    {viewing.sessionData[sec.key] || 'Sin contenido registrado.'}
                  </p>
                </div>
              ))}
            </div>
            {(viewing.sessionData.annexes || []).length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-black uppercase text-slate-700">Anexos</div>
                {viewing.sessionData.annexes.map((ax, idx) => (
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
            )}
          </div>
        ) : (
          viewing && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">{viewing.description}</p>
              {viewing.content && (
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-pastoral uppercase">
                    <FileText className="h-4 w-4" />
                    <span>Guía / Desarrollo</span>
                  </div>
                  <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                    {viewing.content}
                  </p>
                </div>
              )}
              {viewing.url && (
                <a
                  href={viewing.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-extrabold text-xs sm:text-sm px-5 py-3 shadow-sm"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>Abrir enlace externo (Drive / PDF)</span>
                </a>
              )}
            </div>
          )
        )}
      </Modal>

      {/* Modal Agregar Recurso */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={
          effectiveRepo === 'pastoral'
            ? 'Agregar Subsidio al Repositorio de Pastoral'
            : 'Agregar Recurso al Repositorio MJS'
        }
        subtitle={
          effectiveRepo === 'pastoral'
            ? 'Visible únicamente para el equipo de Pastoral (SDB, Coordinación y Agentes).'
            : 'Comparte un itinerario, tema, dinámica u oración con los demás animadores.'
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
              Título del recurso *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder={
                effectiveRepo === 'pastoral'
                  ? 'Ej. Subsidio de Cuaresma y Miércoles de Ceniza'
                  : 'Ej. Dinámica de integración «Amigos de Don Bosco»'
              }
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                {effectiveRepo === 'pastoral' ? 'Categoría Pastoral' : 'Grupo MJS'}
              </label>
              <select
                value={form.group}
                onChange={(e) => setForm({ ...form, group: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
              >
                {groupChoices
                  .filter((g) => g !== 'Todos')
                  .map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                Tipo de material
              </label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
              >
                {typeChoices.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
              Descripción breve *
            </label>
            <input
              type="text"
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Objetivo o edades sugeridas"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
              Enlace a Google Drive / PDF (opcional)
            </label>
            <input
              type="url"
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              placeholder="https://drive.google.com/..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
              Contenido / Desarrollo en texto (opcional)
            </label>
            <textarea
              rows={3}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              placeholder="Escribe los pasos de la dinámica, oración o puntos clave..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
              Autor / Plantel
            </label>
            <input
              type="text"
              value={form.author}
              onChange={(e) => setForm({ ...form, author: e.target.value })}
              placeholder="Ej. Animadores ADS Kennedy"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-5 py-2.5 text-xs font-extrabold shadow-sm"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Guardar Recurso
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
