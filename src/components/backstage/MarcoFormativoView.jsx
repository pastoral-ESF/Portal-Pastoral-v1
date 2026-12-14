import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Copy,
  MessageCircle,
  ExternalLink,
  Maximize2,
  QrCode,
  RefreshCw,
  Printer,
  Download,
  Power,
  Trash2,
  X,
  CheckCircle2,
  Users,
  Layers,
  GraduationCap,
} from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import { PLANTEL_BADGE_STYLES } from '../../constants/config';
import {
  MARCO_PLANTEL_OPTIONS,
  MARCO_ROLE_OPTIONS,
  MARCO_SECTIONS,
  MARCO_DIMENSIONS,
  ALL_MARCO_GRADES,
  getGradesForSection,
} from '../../constants/marcoFormativoCatalog';
import {
  marcoFormativoService,
  buildMarcoFormativoLink,
} from '../../services/marcoFormativoService';
import { buildQrImageUrl } from '../../services/evaluationService';

function csvEscape(val) {
  const str = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/[",]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

export function MarcoFormativoView({
  isOpen = true,
  canManage = false,
  restrictedPlantel = null,
  onToggleOpen,
  onPrintReport,
  onPrintQrPoster,
  onToast,
}) {
  const [responses, setResponses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [plantelFilter, setPlantelFilter] = useState(restrictedPlantel || 'Todos');
  const [sectionFilter, setSectionFilter] = useState('Todas');
  const [gradeFilter, setGradeFilter] = useState('Todos');
  const [dimensionFilter, setDimensionFilter] = useState('Todas');
  const [roleFilter, setRoleFilter] = useState('Todos');
  const [projectorOpen, setProjectorOpen] = useState(false);
  const [deletingBulk, setDeletingBulk] = useState(false);

  const studyUrl = useMemo(() => buildMarcoFormativoLink(), []);
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `¡Hola! Te invitamos a participar en el *Estudio de Caracterización de Destinatarios* para la elaboración del *Marco Formativo ESFER Salesianos* (únicamente personal ESFER):\n${studyUrl}`
  )}`;

  const loadResponses = async () => {
    setLoading(true);
    try {
      const list = await marcoFormativoService.listAllResponses();
      setResponses(list);
    } catch (err) {
      console.warn('No se pudieron cargar respuestas del Marco Formativo:', err);
      if (onToast) {
        onToast('No se pudieron cargar las respuestas del estudio.', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadResponses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scopedResponses = useMemo(() => {
    if (!restrictedPlantel) return responses;
    return responses.filter(
      (r) => r.plantel === restrictedPlantel || r.plantel === 'General / Transversal'
    );
  }, [responses, restrictedPlantel]);

  const availableGrades = useMemo(() => {
    if (sectionFilter === 'Todas') return ALL_MARCO_GRADES.map((g) => g.grade);
    return getGradesForSection(sectionFilter);
  }, [sectionFilter]);

  useEffect(() => {
    if (gradeFilter !== 'Todos' && !availableGrades.includes(gradeFilter)) {
      setGradeFilter('Todos');
    }
  }, [availableGrades, gradeFilter]);

  const filteredResponses = useMemo(() => {
    return scopedResponses.filter((r) => {
      if (plantelFilter !== 'Todos' && r.plantel !== plantelFilter) return false;
      if (sectionFilter !== 'Todas' && r.section !== sectionFilter) return false;
      if (gradeFilter !== 'Todos' && r.grade !== gradeFilter) return false;
      if (roleFilter !== 'Todos' && r.role !== roleFilter) return false;
      return true;
    });
  }, [scopedResponses, plantelFilter, sectionFilter, gradeFilter, roleFilter]);

  const coverageByGrade = useMemo(() => {
    const counts = {};
    scopedResponses.forEach((r) => {
      if (plantelFilter !== 'Todos' && r.plantel !== plantelFilter) return;
      if (r.grade) counts[r.grade] = (counts[r.grade] || 0) + 1;
    });
    return counts;
  }, [scopedResponses, plantelFilter]);

  const coveredGradesCount = useMemo(
    () => ALL_MARCO_GRADES.filter((g) => (coverageByGrade[g.grade] || 0) > 0).length,
    [coverageByGrade]
  );

  const visibleDimensions = useMemo(() => {
    if (dimensionFilter === 'Todas') return MARCO_DIMENSIONS;
    return MARCO_DIMENSIONS.filter((d) => d.id === dimensionFilter);
  }, [dimensionFilter]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(studyUrl);
      if (onToast) onToast('Enlace del estudio Marco Formativo copiado', 'success');
    } catch {
      if (onToast) onToast('No se pudo copiar automáticamente.', 'info');
    }
  };

  const handleDeleteResponse = async (resp) => {
    if (!canManage) return;
    const ok = window.confirm(
      `¿Eliminar el aporte completo de ${resp.respondentName || resp.role} (${resp.grade} · ${resp.plantel})?`
    );
    if (!ok) return;
    try {
      await marcoFormativoService.deleteResponse(resp.id);
      setResponses((prev) => prev.filter((r) => r.id !== resp.id));
      if (onToast) onToast('Aporte eliminado', 'info');
    } catch {
      if (onToast) onToast('No se pudo eliminar el aporte.', 'error');
    }
  };

  const handleDeleteFilteredResponses = async () => {
    if (!canManage || filteredResponses.length === 0) return;
    const count = filteredResponses.length;
    const ok = window.confirm(
      `¿Eliminar ${count} aporte(s) actualmente filtrados? Esta acción no se puede deshacer.`
    );
    if (!ok) return;
    setDeletingBulk(true);
    try {
      const idsToDelete = new Set(filteredResponses.map((r) => r.id));
      for (const r of filteredResponses) {
        await marcoFormativoService.deleteResponse(r.id);
      }
      setResponses((prev) => prev.filter((r) => !idsToDelete.has(r.id)));
      if (onToast) onToast(`Se eliminaron ${count} aporte(s)`, 'info');
    } catch {
      if (onToast) onToast('Ocurrió un error al eliminar algunos aportes.', 'error');
    } finally {
      setDeletingBulk(false);
    }
  };

  const exportCsv = () => {
    const headers = [
      'Fecha',
      'Plantel',
      'Sección',
      'Grado / Semestre',
      'Rol',
      'Nombre (opcional)',
      ...MARCO_DIMENSIONS.flatMap((d) => [
        `${d.shortTitle} - Positivos`,
        `${d.shortTitle} - Áreas de oportunidad`,
      ]),
    ];

    const rows = filteredResponses.map((r) => [
      r.submittedAt ? r.submittedAt.slice(0, 10) : '',
      r.plantel || '',
      r.section || '',
      r.grade || '',
      r.role || '',
      r.respondentName || 'Anónimo',
      ...MARCO_DIMENSIONS.flatMap((d) => [
        r.dimensions?.[d.id]?.positive || '',
        r.dimensions?.[d.id]?.opportunity || '',
      ]),
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map(csvEscape).join(','))
      .join('\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `marco-formativo-esfer-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    if (!onPrintReport) return;
    onPrintReport({
      generatedAt: new Date().toISOString(),
      filters: {
        plantel: plantelFilter,
        section: sectionFilter,
        grade: gradeFilter,
        dimension: dimensionFilter,
        role: roleFilter,
      },
      totalResponses: filteredResponses.length,
      dimensions: visibleDimensions,
      responses: filteredResponses,
    });
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-pastoral/10 text-pastoral px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider mb-1.5">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Instrumento Hermano del PEPSAL · Personal ESFER</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
            Marco Formativo · Caracterización de Destinatarios
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Investigación cualitativa por sección y grado (1° Preescolar a 6° Semestre) en las 6
            dimensiones de la persona.
          </p>
        </div>

        {canManage && onToggleOpen && (
          <button
            type="button"
            onClick={() => onToggleOpen(!isOpen)}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-extrabold shadow-sm transition-colors shrink-0 ${
              isOpen
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-slate-700 hover:bg-slate-800 text-white'
            }`}
          >
            <Power className="h-4 w-4" />
            <span>{isOpen ? 'Estudio Abierto (Clic para cerrar)' : 'Estudio Cerrado (Clic para abrir)'}</span>
          </button>
        )}
      </div>

      {/* Tarjeta de Enlace Público y QR */}
      <section className="rounded-3xl bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3F4DAE] text-white p-5 sm:p-6 shadow-card">
        <div className="flex flex-col md:flex-row items-center gap-5">
          <div className="bg-white p-2.5 rounded-2xl shadow-lg shrink-0">
            <img
              src={buildQrImageUrl(studyUrl, 200)}
              alt="QR Estudio Marco Formativo"
              className="h-28 w-28 sm:h-32 sm:w-32 object-contain"
            />
          </div>

          <div className="flex-1 space-y-3 text-center md:text-left min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-pastoral-gold">
              <QrCode className="h-3.5 w-3.5" />
              <span>Enlace y QR para personal ESFER (sin iniciar sesión)</span>
            </div>
            <p className="text-xs sm:text-sm text-indigo-100 leading-relaxed">
              Comparte este enlace con docentes, directivos, agentes de pastoral, psicopedagogía y
              personal administrativo. Quienes atienden varios grados pueden enviar un grado y
              continuar al siguiente en 1 clic.
            </p>
            <div className="flex flex-wrap justify-center md:justify-start gap-2">
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral-gold hover:bg-amber-400 text-pastoral-deep font-extrabold text-xs px-3.5 py-2 transition-colors"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copiar enlace</span>
              </button>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white font-extrabold text-xs px-3.5 py-2 transition-colors"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>WhatsApp</span>
              </a>
              <a
                href={studyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs px-3.5 py-2 transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Abrir formulario</span>
              </a>
              <button
                type="button"
                onClick={() => setProjectorOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white text-pastoral-deep hover:bg-indigo-50 font-black text-xs px-3.5 py-2 shadow-sm transition-colors"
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
                      title: 'Estudio Marco Formativo · Caracterización de Destinatarios',
                      subtitle: 'Personal ESFER Salesianos Chihuahua',
                      plantel: 'General',
                      url: studyUrl,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs px-3.5 py-2 transition-colors"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Póster QR</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* KPIs y Mapa de Cobertura por Sección y Grado */}
      <section className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900">
                Mapa de Cobertura por Sección y Grado
              </h2>
              <p className="text-xs text-slate-500">
                Haz clic en cualquier grado para filtrar la matriz de síntesis de abajo.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral/10 text-pastoral px-3 py-1.5 text-xs font-black">
              <Users className="h-3.5 w-3.5" />
              {scopedResponses.length} aporte(s) totales
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 text-emerald-800 px-3 py-1.5 text-xs font-black">
              <Layers className="h-3.5 w-3.5" />
              {coveredGradesCount} / {ALL_MARCO_GRADES.length} grados con aportes
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {MARCO_SECTIONS.map((sec) => (
            <div
              key={sec.id}
              className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setSectionFilter(sectionFilter === sec.id ? 'Todas' : sec.id);
                    setGradeFilter('Todos');
                  }}
                  className={`text-xs font-black uppercase tracking-wider ${
                    sectionFilter === sec.id ? 'text-pastoral underline' : 'text-slate-700'
                  }`}
                >
                  {sec.label}
                </button>
                <span className="text-[11px] font-bold text-slate-500">
                  {sec.grades.reduce((acc, g) => acc + (coverageByGrade[g] || 0), 0)} resp.
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {sec.grades.map((g) => {
                  const count = coverageByGrade[g] || 0;
                  const active = gradeFilter === g;
                  const shortLabel = g
                    .replace(' de Preescolar', '')
                    .replace(' de Primaria', '')
                    .replace(' de Secundaria', '')
                    .replace(' de Preparatoria', '');
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        if (active) {
                          setGradeFilter('Todos');
                        } else {
                          setSectionFilter(sec.id);
                          setGradeFilter(g);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-extrabold transition-all ${
                        active
                          ? 'bg-pastoral border-pastoral text-white shadow-sm'
                          : count > 0
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:border-emerald-400'
                          : 'bg-white border-slate-200 text-slate-400 hover:text-slate-600'
                      }`}
                    >
                      <span>{shortLabel}</span>
                      <span
                        className={`rounded-md px-1.5 py-0.2 text-[10px] font-black ${
                          active
                            ? 'bg-white/20 text-white'
                            : count > 0
                            ? 'bg-emerald-200/80 text-emerald-900'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Barra de filtros y acciones */}
      <section className="rounded-3xl bg-white border border-slate-200 p-4 shadow-card flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 w-full sm:w-auto min-w-0">
          {!restrictedPlantel && (
            <select
              value={plantelFilter}
              onChange={(e) => setPlantelFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 max-w-full"
            >
              <option value="Todos">Plantel: Todos</option>
              {MARCO_PLANTEL_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          )}

          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 max-w-full"
          >
            <option value="Todas">Sección: Todas</option>
            {MARCO_SECTIONS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 max-w-full"
          >
            <option value="Todos">Grado: Todos</option>
            {availableGrades.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <select
            value={dimensionFilter}
            onChange={(e) => setDimensionFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 max-w-full"
          >
            <option value="Todas">Dimensión: Todas (6)</option>
            {MARCO_DIMENSIONS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.number}. {d.shortTitle}
              </option>
            ))}
          </select>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 max-w-full"
          >
            <option value="Todos">Rol: Todos</option>
            {MARCO_ROLE_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={loadResponses}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 text-xs font-bold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
          {onPrintReport && (
            <button
              type="button"
              onClick={handlePrint}
              disabled={filteredResponses.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral/10 hover:bg-pastoral text-pastoral hover:text-white disabled:opacity-40 px-3.5 py-2 text-xs font-extrabold transition-colors"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimir / PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={exportCsv}
            disabled={filteredResponses.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-40 text-white px-3.5 py-2 text-xs font-extrabold shadow-sm"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar Excel</span>
          </button>
          {canManage && filteredResponses.length > 0 && (
            <button
              type="button"
              onClick={handleDeleteFilteredResponses}
              disabled={deletingBulk}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white disabled:opacity-40 px-3 py-2 text-xs font-extrabold transition-colors"
              title="Eliminar todos los aportes mostrados con el filtro actual (útil para borrar pruebas)"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>
                {deletingBulk
                  ? 'Eliminando...'
                  : `Eliminar aportes (${filteredResponses.length})`}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Matriz de Síntesis en 2 Columnas por Dimensión */}
      {loading ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-3">
          <div className="h-8 w-8 rounded-full border-4 border-pastoral/20 border-t-pastoral animate-spin mx-auto" />
          <p className="text-xs font-bold text-slate-500">Cargando aportes del estudio...</p>
        </div>
      ) : filteredResponses.length === 0 ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-2">
          <BookOpen className="h-10 w-10 text-slate-300 mx-auto" />
          <h3 className="font-extrabold text-slate-800">
            Aún no hay aportes para los filtros seleccionados
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
            Comparte el enlace o código QR con el personal ESFER para empezar a recopilar la
            caracterización de los destinatarios.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {visibleDimensions.map((dim) => (
            <article
              key={dim.id}
              className="rounded-3xl bg-white border border-slate-200 shadow-card overflow-hidden"
            >
              <div className="bg-gradient-to-r from-pastoral/10 via-indigo-50/70 to-white px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="h-7 w-7 rounded-xl bg-pastoral text-white text-xs font-black flex items-center justify-center shrink-0">
                    {dim.number}
                  </span>
                  <h3 className="text-sm sm:text-base font-black text-slate-900">
                    {dim.promptTitle}
                  </h3>
                </div>
                <span className="text-xs font-extrabold text-slate-500">
                  {filteredResponses.length} aporte(s)
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                {/* Columna Izquierda: Positivos */}
                <div className="p-4 sm:p-5 space-y-3 bg-emerald-50/20">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-800">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    <span>Elementos positivos notorios</span>
                  </div>
                  <div className="space-y-2.5">
                    {filteredResponses.map((r) => {
                      const text = r.dimensions?.[dim.id]?.positive;
                      if (!text) return null;
                      return (
                        <div
                          key={`${r.id}-pos`}
                          className="rounded-2xl bg-white border border-emerald-200/80 p-3.5 space-y-2 shadow-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                                  PLANTEL_BADGE_STYLES[r.plantel] || PLANTEL_BADGE_STYLES.General
                                }`}
                              >
                                {r.plantel}
                              </span>
                              <span className="rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 px-2 py-0.5 text-[10px] font-extrabold">
                                {r.grade}
                              </span>
                              <span className="text-[11px] font-bold text-slate-500">
                                {r.role}
                                {r.respondentName ? ` · ${r.respondentName}` : ''}
                              </span>
                            </div>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => handleDeleteResponse(r)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white px-2 py-0.5 text-[10px] font-extrabold transition-colors"
                                title="Eliminar este aporte completo"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Eliminar</span>
                              </button>
                            )}
                          </div>
                          <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                            {text}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Columna Derecha: Áreas de oportunidad */}
                <div className="p-4 sm:p-5 space-y-3 bg-amber-50/20">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-800">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                    <span>Áreas de oportunidad</span>
                  </div>
                  <div className="space-y-2.5">
                    {filteredResponses.map((r) => {
                      const text = r.dimensions?.[dim.id]?.opportunity;
                      if (!text) return null;
                      return (
                        <div
                          key={`${r.id}-opp`}
                          className="rounded-2xl bg-white border border-amber-200/80 p-3.5 space-y-2 shadow-xs"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                                PLANTEL_BADGE_STYLES[r.plantel] || PLANTEL_BADGE_STYLES.General
                              }`}
                            >
                              {r.plantel}
                            </span>
                            <span className="rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 px-2 py-0.5 text-[10px] font-extrabold">
                              {r.grade}
                            </span>
                            <span className="text-[11px] font-bold text-slate-500">
                              {r.role}
                              {r.respondentName ? ` · ${r.respondentName}` : ''}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                            {text}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Proyector QR en pantalla completa */}
      {projectorOpen &&
        (typeof document !== 'undefined'
          ? createPortal(
              <div
                className="no-print fixed inset-0 z-[100] bg-gradient-to-br from-[#0F173D] via-[#1A235A] to-[#2B3890] text-white flex flex-col p-6 overflow-y-auto"
                onClick={() => setProjectorOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => setProjectorOpen(false)}
                  className="fixed top-4 right-4 z-10 inline-flex items-center gap-1.5 rounded-2xl bg-white/15 hover:bg-white/25 px-4 py-2 text-xs font-extrabold text-white transition-colors"
                >
                  <X className="h-4 w-4" />
                  <span>Cerrar proyector</span>
                </button>

                <div
                  className="my-auto mx-auto max-w-xl w-full text-center space-y-5 py-8"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="inline-flex items-center gap-2.5 bg-white/95 rounded-full px-5 py-2 shadow-lg">
                    <LogoImage type="esfer" className="h-7 w-auto" />
                    <span className="h-4 w-px bg-slate-200" />
                    <LogoImage type="pastoral" className="h-7 w-auto" />
                  </div>

                  <div className="space-y-1">
                    <div className="text-xs font-extrabold uppercase tracking-widest text-pastoral-gold">
                      Escanea para colaborar · Personal ESFER Salesianos
                    </div>
                    <h2 className="text-2xl sm:text-4xl font-black">
                      Marco Formativo · Caracterización de Destinatarios
                    </h2>
                  </div>

                  <div className="inline-block bg-white p-5 rounded-3xl shadow-2xl">
                    <img
                      src={buildQrImageUrl(studyUrl, 360)}
                      alt="QR Estudio Marco Formativo"
                      className="h-64 w-64 sm:h-80 sm:w-80 object-contain"
                    />
                  </div>

                  <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-4 py-1.5 text-xs font-bold text-emerald-200">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{scopedResponses.length} aporte(s) registrados hasta ahora</span>
                  </div>
                </div>
              </div>,
              document.body
            )
          : null)}
    </div>
  );
}
