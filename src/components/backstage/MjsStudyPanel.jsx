import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Copy,
  MessageCircle,
  ExternalLink,
  Maximize2,
  QrCode,
  Printer,
  RefreshCw,
  Download,
  Trash2,
  Power,
  Users,
  Heart,
  ThumbsUp,
  AlertTriangle,
  Sparkles,
  CalendarClock,
  MessageSquareText,
  Compass,
  X,
  UserPlus,
} from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import {
  MJS_STUDY_PLANTELES,
  MJS_STUDY_LEVELS,
  MJS_STUDY_EXTERNAL_ACTIVITIES,
  MJS_STUDY_ROUTES,
  MJS_TENURE_OPTIONS,
  MJS_STAY_REASONS,
  MJS_LEAVE_REASONS,
  MJS_AWARENESS_OPTIONS,
  MJS_BARRIER_REASONS,
  MJS_ATTRACTIVE_ACTIVITIES,
} from '../../constants/mjsStudyCatalog';
import { MJS_DIRECTORY_ASSOCIATIONS } from '../../services/mjsDirectoryService';
import { mjsStudyService, buildMjsStudyLink } from '../../services/mjsStudyService';
import { buildQrImageUrl } from '../../services/evaluationService';

function csvEscape(val) {
  const str = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/[",]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function pct(part, total) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

function countByOptions(items, getter, catalogOptions = []) {
  const counts = new Map();
  catalogOptions.forEach((opt) => counts.set(opt, 0));
  items.forEach((item) => {
    const val = getter(item);
    if (Array.isArray(val)) {
      val.forEach((v) => {
        if (!v) return;
        counts.set(v, (counts.get(v) || 0) + 1);
      });
    } else if (val) {
      counts.set(val, (counts.get(val) || 0) + 1);
    }
  });
  return Array.from(counts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

function HorizontalBarList({ title, subtitle, rows, denominator, colorClass = 'bg-pastoral', emptyText = 'Sin respuestas aún.' }) {
  const hasAny = rows.some((r) => r.count > 0);
  return (
    <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card space-y-3">
      <div>
        <h3 className="text-sm sm:text-base font-black text-slate-900">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {!denominator || !hasAny ? (
        <p className="text-xs text-slate-400 italic py-4 text-center">{emptyText}</p>
      ) : (
        <div className="space-y-2.5">
          {rows.map((row) => {
            const percentage = pct(row.count, denominator);
            return (
              <div key={row.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-700 leading-snug">{row.label}</span>
                  <span className="font-black text-slate-900 shrink-0">
                    {row.count}{' '}
                    <span className="text-slate-400 font-bold">({percentage}%)</span>
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${colorClass}`}
                    style={{ width: `${Math.max(row.count > 0 ? 4 : 0, percentage)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const ROUTE_BADGE = {
  active: { label: 'Activo', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  former: { label: 'Ex-integrante', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  never: { label: 'Nunca ha participado', cls: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
};

export function MjsStudyPanel({
  isOpen = true,
  onToggleOpen,
  onPrintQrPoster,
  onToast,
}) {
  const [responses, setResponses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  // Filtros
  const [plantelFilter, setPlantelFilter] = useState('Todos');
  const [levelFilter, setLevelFilter] = useState('Todos');
  const [routeFilter, setRouteFilter] = useState('Todas');
  const [assocFilter, setAssocFilter] = useState('Todas');
  const [commentTab, setCommentTab] = useState('all'); // 'all' | 'active' | 'former' | 'never'

  const [projectorOpen, setProjectorOpen] = useState(false);

  const studyUrl = useMemo(() => buildMjsStudyLink(), []);
  const whatsappShareUrl = useMemo(() => {
    const msg = `¡Hola! 👋 Ayúdanos a responder este breve *Estudio sobre el Movimiento Juvenil Salesiano (MJS)* (es 100% anónimo y toma 2 minutos). Participes o no en el MJS, tu opinión es súper valiosa:\n${studyUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }, [studyUrl]);

  const loadResponses = async () => {
    setLoading(true);
    try {
      const list = await mjsStudyService.listAllResponses();
      setResponses(list || []);
    } catch (err) {
      console.error('Error cargando Estudio MJS:', err);
      onToast?.('No se pudieron cargar las respuestas del Estudio MJS', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadResponses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    return responses.filter((r) => {
      if (plantelFilter !== 'Todos' && r.plantel !== plantelFilter) return false;
      if (levelFilter !== 'Todos' && r.level !== levelFilter) return false;
      if (routeFilter !== 'Todas' && r.routeType !== routeFilter) return false;
      if (assocFilter !== 'Todas') {
        const assocs = Array.isArray(r.associations) ? r.associations : [];
        if (!assocs.includes(assocFilter)) return false;
      }
      return true;
    });
  }, [responses, plantelFilter, levelFilter, routeFilter, assocFilter]);

  const stats = useMemo(() => {
    const total = filtered.length;
    const actives = filtered.filter((r) => r.routeType === 'active');
    const formers = filtered.filter((r) => r.routeType === 'former');
    const nevers = filtered.filter((r) => r.routeType === 'never');

    const avgBelonging =
      actives.length > 0
        ? (
            actives.reduce((acc, r) => acc + (Number(r.belongingScore) || 0), 0) /
            actives.length
          ).toFixed(2)
        : '—';

    const avgRecommend =
      actives.length > 0
        ? (
            actives.reduce((acc, r) => acc + (Number(r.recommendScore) || 0), 0) /
            actives.length
          ).toFixed(2)
        : '—';

    const parishCount = filtered.filter((r) =>
      (r.externalActivities || []).includes('Grupo de parroquia los sábados')
    ).length;

    const sportsCount = filtered.filter((r) =>
      (r.externalActivities || []).includes('Club deportivo por las tardes')
    ).length;

    const interestedYes = filtered.filter((r) => r.interestedInJoining === 'Sí, me interesa');
    const interestedMaybe = filtered.filter(
      (r) => r.interestedInJoining === 'Tal vez más adelante'
    );

    return {
      total,
      actives,
      formers,
      nevers,
      avgBelonging,
      avgRecommend,
      parishCount,
      sportsCount,
      interestedYes,
      interestedMaybe,
      externalRows: countByOptions(
        filtered,
        (r) => r.externalActivities,
        MJS_STUDY_EXTERNAL_ACTIVITIES
      ),
      stayRows: countByOptions(actives, (r) => r.stayReasons, MJS_STAY_REASONS),
      tenureRows: countByOptions(actives, (r) => r.tenure, MJS_TENURE_OPTIONS),
      awarenessRows: countByOptions(nevers, (r) => r.awareness, MJS_AWARENESS_OPTIONS),
      leaveRows: countByOptions(formers, (r) => r.leaveReasons, MJS_LEAVE_REASONS),
      barrierRows: countByOptions(nevers, (r) => r.barrierReasons, MJS_BARRIER_REASONS),
      attractiveRows: countByOptions(
        nevers,
        (r) => r.attractiveActivities,
        MJS_ATTRACTIVE_ACTIVITIES
      ),
    };
  }, [filtered]);

  const commentsList = useMemo(() => {
    return filtered.filter((r) => {
      if (commentTab !== 'all' && r.routeType !== commentTab) return false;
      return Boolean(
        r.foundInMjs || r.improveSuggestion || r.returnProposal || r.convinceProposal
      );
    });
  }, [filtered, commentTab]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(studyUrl);
      onToast?.('Enlace del Estudio MJS copiado al portapapeles');
    } catch {
      onToast?.('No se pudo copiar automáticamente', 'error');
    }
  };

  const handleDeleteSingle = async (respId) => {
    if (!window.confirm('¿Eliminar esta respuesta del Estudio MJS? Esta acción no se puede deshacer.')) {
      return;
    }
    try {
      await mjsStudyService.deleteResponse(respId);
      setResponses((prev) => prev.filter((r) => r.id !== respId));
      onToast?.('Respuesta eliminada', 'info');
    } catch (err) {
      console.error(err);
      onToast?.('No se pudo eliminar la respuesta', 'error');
    }
  };

  const handleDeleteFiltered = async () => {
    if (filtered.length === 0) return;
    if (
      !window.confirm(
        `¿Eliminar las ${filtered.length} respuesta(s) actualmente filtradas del Estudio MJS? Úsalo solo para limpiar pruebas.`
      )
    ) {
      return;
    }
    setDeleting(true);
    try {
      for (const item of filtered) {
        await mjsStudyService.deleteResponse(item.id);
      }
      const deletedIds = new Set(filtered.map((f) => f.id));
      setResponses((prev) => prev.filter((r) => !deletedIds.has(r.id)));
      onToast?.(`Se eliminaron ${filtered.length} respuesta(s)`, 'info');
    } catch (err) {
      console.error(err);
      onToast?.('Ocurrió un error al eliminar respuestas', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const exportCsv = () => {
    if (filtered.length === 0) return;
    const headers = [
      'Fecha',
      'Plantel',
      'Nivel',
      'Ruta',
      'Actividades Externas',
      'Asociaciones',
      'Antigüedad',
      'Pertenencia (1-5)',
      'Motivos Permanencia',
      'Recomendación (1-5)',
      'Qué ha encontrado en el MJS',
      'Qué mejoraría',
      'Motivos de Salida',
      'Qué lo haría volver',
      'Conocimiento MJS',
      'Barreras / Motivos de No Participación',
      'Actividades Atractivas',
      'Qué lo convencería',
      'Interés en unirse',
      'Grupos de interés',
      'Nombre (opcional)',
      'Contacto (opcional)',
    ];

    const rows = filtered.map((r) => [
      r.submittedAt ? new Date(r.submittedAt).toLocaleString('es-MX') : '',
      r.plantel || '',
      r.level || '',
      ROUTE_BADGE[r.routeType]?.label || r.routeType || '',
      (r.externalActivities || []).join(' | '),
      (r.associations || []).join(' | '),
      r.tenure || '',
      r.belongingScore || '',
      (r.stayReasons || []).join(' | '),
      r.recommendScore || '',
      r.foundInMjs || '',
      r.improveSuggestion || '',
      (r.leaveReasons || []).join(' | '),
      r.returnProposal || '',
      r.awareness || '',
      (r.barrierReasons || []).join(' | '),
      (r.attractiveActivities || []).join(' | '),
      r.convinceProposal || '',
      r.interestedInJoining || '',
      (r.interestedGroups || []).join(' | '),
      r.contactName || '',
      r.contactInfo || '',
    ]);

    const csv =
      '\uFEFF' +
      [headers.map(csvEscape).join(','), ...rows.map((row) => row.map(csvEscape).join(','))].join(
        '\r\n'
      );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `estudio-mjs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Tarjeta de Enlace, QR y Estado del Estudio */}
      <section className="rounded-3xl bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3F4DAE] text-white p-5 shadow-card">
        <div className="flex flex-col md:flex-row items-center gap-5">
          <div className="bg-white p-2.5 rounded-2xl shadow-lg shrink-0">
            <img
              src={buildQrImageUrl(studyUrl, 180)}
              alt="QR Estudio sobre el MJS"
              className="h-24 w-24 sm:h-28 sm:w-28 object-contain"
            />
          </div>
          <div className="flex-1 space-y-2.5 text-center md:text-left min-w-0">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-bold text-pastoral-gold">
                <QrCode className="h-3.5 w-3.5" />
                <span>Encuesta Anónima · Estudio sobre el MJS</span>
              </span>
              {onToggleOpen && (
                <button
                  type="button"
                  onClick={() => onToggleOpen(!isOpen)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-extrabold transition-colors ${
                    isOpen
                      ? 'bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/35'
                      : 'bg-rose-500/25 text-rose-200 hover:bg-rose-500/35'
                  }`}
                >
                  <Power className="h-3 w-3" />
                  <span>{isOpen ? 'Encuesta Abierta' : 'Encuesta Cerrada'}</span>
                </button>
              )}
            </div>
            <p className="text-xs sm:text-sm text-indigo-100 leading-relaxed">
              Comparte este enlace con jóvenes y niños (participen o no en el MJS). La encuesta se
              adapta automáticamente en 3 rutas: <strong>Activos</strong>,{' '}
              <strong>Ex-integrantes</strong> y <strong>Quienes nunca han participado</strong>.
            </p>
            <div className="flex flex-wrap justify-center md:justify-start gap-2">
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral-gold hover:bg-amber-400 text-pastoral-deep font-extrabold text-xs px-3.5 py-2"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copiar enlace</span>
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
                href={studyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs px-3.5 py-2"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Abrir encuesta</span>
              </a>
              <button
                type="button"
                onClick={() => setProjectorOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white text-pastoral-deep hover:bg-indigo-50 font-black text-xs px-3.5 py-2 shadow-sm"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Proyectar QR</span>
              </button>
              {onPrintQrPoster && (
                <button
                  type="button"
                  onClick={() =>
                    onPrintQrPoster({
                      mode: 'evaluation',
                      title: 'Estudio sobre el Movimiento Juvenil Salesiano (MJS)',
                      subtitle: 'Encuesta anónima · ¡Tu opinión nos ayuda a crecer!',
                      plantel: 'General',
                      url: studyUrl,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs px-3.5 py-2"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Póster QR</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Filtros y Acciones */}
      <section className="rounded-3xl bg-white border border-slate-200 p-4 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <select
              value={plantelFilter}
              onChange={(e) => setPlantelFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
            >
              <option value="Todos">Todos los planteles</option>
              {MJS_STUDY_PLANTELES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
            >
              <option value="Todos">Todos los niveles</option>
              {MJS_STUDY_LEVELS.map((lv) => (
                <option key={lv} value={lv}>
                  {lv}
                </option>
              ))}
            </select>

            <select
              value={routeFilter}
              onChange={(e) => setRouteFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
            >
              <option value="Todas">Todas las rutas</option>
              {MJS_STUDY_ROUTES.map((rt) => (
                <option key={rt.id} value={rt.id}>
                  {rt.shortLabel}
                </option>
              ))}
            </select>

            <select
              value={assocFilter}
              onChange={(e) => setAssocFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
            >
              <option value="Todas">Todas las asociaciones</option>
              {MJS_DIRECTORY_ASSOCIATIONS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadResponses}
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-40 text-white px-3.5 py-2 text-xs font-extrabold shadow-sm"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar Excel</span>
            </button>
            {filtered.length > 0 && (
              <button
                type="button"
                onClick={handleDeleteFiltered}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-3 py-2 text-xs font-extrabold"
                title="Eliminar las respuestas filtradas (útil para borrar pruebas)"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{deleting ? 'Eliminando...' : `Eliminar (${filtered.length})`}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* KPIs Principales */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-extrabold uppercase tracking-wider">Respuestas</span>
            <Users className="h-4 w-4 text-pastoral" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">{stats.total}</div>
          <div className="text-[11px] font-bold text-slate-500 mt-1">
            {stats.actives.length} activos · {stats.formers.length} ex · {stats.nevers.length} nunca
          </div>
        </div>

        <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-emerald-700">
            <span className="text-[11px] font-extrabold uppercase tracking-wider">
              Participación MJS
            </span>
            <Sparkles className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-900 mt-1">
            {pct(stats.actives.length, stats.total)}%
          </div>
          <div className="text-[11px] font-bold text-emerald-700 mt-1">
            Ex: {pct(stats.formers.length, stats.total)}% · Nunca:{' '}
            {pct(stats.nevers.length, stats.total)}%
          </div>
        </div>

        <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-amber-800">
            <span className="text-[11px] font-extrabold uppercase tracking-wider">
              Pertenencia / Recom.
            </span>
            <Heart className="h-4 w-4 text-amber-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-amber-950 mt-1">
            {stats.avgBelonging}
            <span className="text-sm font-bold text-amber-700">/5</span>
          </div>
          <div className="text-[11px] font-bold text-amber-800 mt-1 flex items-center gap-1">
            <ThumbsUp className="h-3 w-3" />
            <span>Recomendarían: {stats.avgRecommend}/5</span>
          </div>
        </div>

        <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-indigo-800">
            <span className="text-[11px] font-extrabold uppercase tracking-wider">
              Cruce de Horarios
            </span>
            <CalendarClock className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="text-sm font-black text-indigo-950 mt-1.5 space-y-0.5">
            <div>
              Parroquia sábados:{' '}
              <span className="text-indigo-700">
                {stats.parishCount} ({pct(stats.parishCount, stats.total)}%)
              </span>
            </div>
            <div>
              Club deportivo tardes:{' '}
              <span className="text-indigo-700">
                {stats.sportsCount} ({pct(stats.sportsCount, stats.total)}%)
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Gráficas Analíticas */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <HorizontalBarList
          title="Actividades externas de los encuestados"
          subtitle={`Base: ${stats.total} respuesta(s) · Permite detectar empalmes de horario`}
          rows={stats.externalRows}
          denominator={stats.total}
          colorClass="bg-indigo-600"
        />

        <HorizontalBarList
          title="¿Por qué se quedan los integrantes activos?"
          subtitle={`Ruta A · Base: ${stats.actives.length} integrante(s) activo(s)`}
          rows={stats.stayRows}
          denominator={stats.actives.length}
          colorClass="bg-emerald-600"
          emptyText="Aún no hay respuestas de integrantes activos."
        />

        <HorizontalBarList
          title="¿Por qué dejaron de asistir? (Ex-integrantes)"
          subtitle={`Ruta B · Base: ${stats.formers.length} ex-integrante(s)`}
          rows={stats.leaveRows}
          denominator={stats.formers.length}
          colorClass="bg-amber-500"
          emptyText="Aún no hay respuestas de ex-integrantes."
        />

        <HorizontalBarList
          title="¿Por qué no forman parte del MJS? (Barreras)"
          subtitle={`Ruta C · Base: ${stats.nevers.length} persona(s) que nunca han participado`}
          rows={stats.barrierRows}
          denominator={stats.nevers.length}
          colorClass="bg-rose-500"
          emptyText="Aún no hay respuestas de quienes nunca han participado."
        />

        <HorizontalBarList
          title="¿Qué actividades los atraerían al MJS?"
          subtitle={`Ruta C · Base: ${stats.nevers.length} persona(s) que nunca han participado`}
          rows={stats.attractiveRows}
          denominator={stats.nevers.length}
          colorClass="bg-pastoral"
          emptyText="Aún no hay respuestas en esta ruta."
        />

        <div className="space-y-4">
          <HorizontalBarList
            title="¿Conocen el MJS? (Quienes no participan)"
            subtitle={`Ruta C · Base: ${stats.nevers.length} respuesta(s)`}
            rows={stats.awarenessRows}
            denominator={stats.nevers.length}
            colorClass="bg-sky-600"
            emptyText="Aún no hay respuestas en esta ruta."
          />

          <HorizontalBarList
            title="Antigüedad en el MJS (Activos)"
            subtitle={`Ruta A · Base: ${stats.actives.length} integrante(s)`}
            rows={stats.tenureRows}
            denominator={stats.actives.length}
            colorClass="bg-teal-600"
            emptyText="Aún no hay respuestas de integrantes activos."
          />
        </div>
      </section>

      {/* Interesados en unirse al MJS */}
      {(stats.interestedYes.length > 0 || stats.interestedMaybe.length > 0) && (
        <section className="rounded-3xl bg-emerald-50/70 border border-emerald-200 p-5 shadow-card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-black text-emerald-950 flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-emerald-600" />
                <span>
                  Interesados en participar en el MJS (
                  {stats.interestedYes.length + stats.interestedMaybe.length})
                </span>
              </h3>
              <p className="text-xs text-emerald-800 mt-0.5">
                {stats.interestedYes.length} dijeron <strong>“Sí, me interesa”</strong> ·{' '}
                {stats.interestedMaybe.length} dijeron <strong>“Tal vez más adelante”</strong>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {[...stats.interestedYes, ...stats.interestedMaybe].map((r) => {
              const rawDigits = String(r.contactInfo || '').replace(/\D/g, '');
              const waDigits =
                rawDigits.length === 10
                  ? `52${rawDigits}`
                  : rawDigits.length >= 11
                    ? rawDigits
                    : '';
              const waInviteUrl = waDigits
                ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
                    `¡Hola${r.contactName ? ` ${r.contactName}` : ''}! 👋 Vimos en el Estudio del MJS que te gustaría conocer más sobre nuestros grupos en ESFER Salesianos. ¿Te gustaría que te pasemos los horarios e invitación?`
                  )}`
                : '';

              return (
                <div
                  key={r.id}
                  className="rounded-2xl bg-white border border-emerald-200/80 p-3.5 space-y-2 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                          r.interestedInJoining === 'Sí, me interesa'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.interestedInJoining}
                      </span>
                      <div className="text-xs font-black text-slate-900 mt-1">
                        {r.contactName || 'Anónimo'}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-500">
                        {r.plantel} · {r.level}
                      </div>
                    </div>
                  </div>

                  {(r.interestedGroups || []).length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {r.interestedGroups.map((g) => (
                        <span
                          key={g}
                          className="rounded-md bg-pastoral/10 text-pastoral-deep px-2 py-0.5 text-[10px] font-extrabold"
                        >
                          {g}
                        </span>
                      ))}
                    </div>
                  )}

                  {r.contactInfo && (
                    <div className="text-[11px] font-bold text-slate-700 break-all">
                      Contacto: {r.contactInfo}
                    </div>
                  )}

                  {waInviteUrl && (
                    <a
                      href={waInviteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white font-extrabold text-xs py-2 transition-colors"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Invitar por WhatsApp</span>
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Muro de Comentarios y Propuestas */}
      <section className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
              <MessageSquareText className="h-4 w-4 text-pastoral" />
              <span>Voz de los Jóvenes · Respuestas Abiertas ({commentsList.length})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Qué han encontrado los activos, qué haría volver a los ex-integrantes y qué
              convencería a quienes aún no participan.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'Todas' },
              { id: 'active', label: 'Activos' },
              { id: 'former', label: 'Ex-integrantes' },
              { id: 'never', label: 'Nunca' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCommentTab(tab.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition-colors ${
                  commentTab === tab.id
                    ? 'bg-pastoral text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {commentsList.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400">
            <Compass className="h-6 w-6 mx-auto mb-2 text-slate-300" />
            No hay respuestas abiertas registradas para este filtro todavía.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {commentsList.map((r) => {
              const badge = ROUTE_BADGE[r.routeType] || ROUTE_BADGE.never;
              return (
                <div
                  key={r.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">
                        {r.plantel} · {r.level}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSingle(r.id)}
                      className="text-slate-400 hover:text-rose-600 p-1 rounded-lg"
                      title="Eliminar respuesta"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {r.routeType === 'active' && (
                    <div className="space-y-2 text-xs text-slate-700">
                      {r.foundInMjs && (
                        <div>
                          <span className="font-black text-emerald-800 block text-[11px]">
                            Qué ha encontrado en el MJS:
                          </span>
                          <p className="leading-relaxed mt-0.5">“{r.foundInMjs}”</p>
                        </div>
                      )}
                      {r.improveSuggestion && (
                        <div>
                          <span className="font-black text-slate-600 block text-[11px]">
                            Qué mejoraría o agregaría:
                          </span>
                          <p className="leading-relaxed mt-0.5">“{r.improveSuggestion}”</p>
                        </div>
                      )}
                    </div>
                  )}

                  {r.routeType === 'former' && r.returnProposal && (
                    <div className="text-xs text-slate-700">
                      <span className="font-black text-amber-800 block text-[11px]">
                        Qué tendría que pasar para volver:
                      </span>
                      <p className="leading-relaxed mt-0.5">“{r.returnProposal}”</p>
                    </div>
                  )}

                  {r.routeType === 'never' && r.convinceProposal && (
                    <div className="text-xs text-slate-700">
                      <span className="font-black text-indigo-800 block text-[11px]">
                        Qué necesitaríamos ofrecer para convencerlo(a):
                      </span>
                      <p className="leading-relaxed mt-0.5">“{r.convinceProposal}”</p>
                    </div>
                  )}

                  {(r.externalActivities || []).length > 0 &&
                    !(r.externalActivities || []).includes('Ninguna actividad externa') && (
                      <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-200/70">
                        {r.externalActivities.map((act) => (
                          <span
                            key={act}
                            className="inline-flex items-center gap-1 rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600"
                          >
                            <AlertTriangle className="h-2.5 w-2.5 text-amber-500" />
                            {act}
                          </span>
                        ))}
                      </div>
                    )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal Proyector QR Pantalla Completa */}
      {projectorOpen &&
        (typeof document !== 'undefined'
          ? createPortal(
              <div
                className="no-print fixed inset-0 z-[100] bg-gradient-to-br from-[#111942] via-[#1E2A70] to-[#2F3F9E] text-white flex flex-col p-6 overflow-y-auto"
                onClick={() => setProjectorOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => setProjectorOpen(false)}
                  className="fixed top-5 right-5 z-10 inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-extrabold"
                >
                  <X className="h-4 w-4" />
                  <span>Cerrar</span>
                </button>

                <div
                  className="my-auto mx-auto max-w-xl w-full text-center space-y-5 py-8"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-center gap-3">
                    <LogoImage
                      type="pastoral"
                      alt="Pastoral ESFER"
                      className="h-12 w-12 rounded-xl bg-white p-1.5 object-contain"
                    />
                    <div className="text-left">
                      <div className="text-xs font-extrabold uppercase tracking-wider text-pastoral-gold">
                        Movimiento Juvenil Salesiano · ESFER
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-black leading-tight">
                        Estudio sobre el MJS
                      </h2>
                    </div>
                  </div>

                  <div className="inline-block bg-white p-5 rounded-3xl shadow-2xl">
                    <img
                      src={buildQrImageUrl(studyUrl, 360)}
                      alt="QR Estudio MJS"
                      className="h-64 w-64 sm:h-72 sm:w-72 object-contain"
                    />
                  </div>

                  <p className="text-sm sm:text-base text-indigo-100 font-semibold">
                    Escanea el código con la cámara de tu celular. Es 100% anónimo y toma 2 minutos.
                  </p>
                  <div className="rounded-xl bg-white/10 px-4 py-2 text-xs font-mono text-indigo-100 break-all">
                    {studyUrl}
                  </div>
                </div>
              </div>,
              document.body
            )
          : null)}
    </div>
  );
}
