import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Star,
  CheckCircle2,
  MessageSquare,
  Users,
  BarChart3,
  Layers,
  Target,
  HeartHandshake,
} from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import { AGUINALDO_ACTUAL } from '../../constants/config';

const MATURITY_LABELS = {
  4: '4 · Consolidada',
  3: '3 · Cumplida',
  2: '2 · En proceso',
  1: '1 · No se realizó',
};

const MATURITY_BAR_COLORS = {
  4: 'bg-emerald-500',
  3: 'bg-sky-500',
  2: 'bg-amber-400',
  1: 'bg-rose-500',
};

/**
 * Modo Presentación a pantalla completa para proyectar resultados de evaluación:
 * 1) Portada / Resumen Ejecutivo
 * 2) Por cada Dimensión/Sección:
 *    - Portada de Dimensión con su Objetivo y promedio
 *    - Una diapositiva por cada pregunta/intervención
 *    - Diapositivas necesarias de comentarios/retos de esa misma dimensión
 * Navegable con flechas ← →, Barra espaciadora y Esc.
 */
export function EvaluationPresentationModal({
  open,
  onClose,
  title = 'Resultados de Evaluación Pastoral',
  subtitle = '',
  totalResponses = 0,
  globalAvg = '—',
  scaleMax = 5,
  audiences = [],
  questionStats = [],
  openComments = [],
  templates = [],
}) {
  const [slideIdx, setSlideIdx] = useState(0);
  const contentScrollRef = useRef(null);

  // Mapa auxiliar para recuperar el objetivo y orden oficial de cada sección desde las plantillas
  const sectionMetaMap = useMemo(() => {
    const map = new Map();
    let orderIdx = 0;
    templates.forEach((tpl) => {
      (tpl.sections || []).forEach((sec) => {
        const key = String(sec.title || '').trim();
        if (key && !map.has(key)) {
          map.set(key, {
            title: key,
            objective: sec.objective || '',
            order: orderIdx,
          });
          orderIdx += 1;
        }
      });
    });
    return map;
  }, [templates]);

  const slides = useMemo(() => {
    const list = [
      {
        type: 'summary',
        id: 'slide-summary',
      },
    ];

    // Agrupar preguntas y comentarios por sección/dimensión
    const sectionOrder = [];
    const sectionsMap = new Map();

    const ensureSection = (rawTitle) => {
      const key = String(rawTitle || '').trim();
      if (!sectionsMap.has(key)) {
        sectionsMap.set(key, {
          title: key,
          questions: [],
          comments: [],
        });
        sectionOrder.push(key);
      }
      return sectionsMap.get(key);
    };

    questionStats.forEach((q) => {
      ensureSection(q.sectionTitle).questions.push(q);
    });

    openComments.forEach((c) => {
      let secKey = String(c.sectionTitle || '').trim();
      // Respaldo: si un comentario antiguo no traía sectionTitle, inferir desde las plantillas por texto de pregunta
      if (!secKey && c.question) {
        for (const tpl of templates) {
          for (const sec of tpl.sections || []) {
            if ((sec.questions || []).some((q) => q.text === c.question)) {
              secKey = String(sec.title || '').trim();
              break;
            }
          }
          if (secKey) break;
        }
      }
      ensureSection(secKey).comments.push(c);
    });

    // Ordenar secciones según el orden oficial de las plantillas (dejando sin sección al final)
    sectionOrder.sort((a, b) => {
      if (!a && b) return 1;
      if (a && !b) return -1;
      const ordA = sectionMetaMap.has(a) ? sectionMetaMap.get(a).order : 999;
      const ordB = sectionMetaMap.has(b) ? sectionMetaMap.get(b).order : 999;
      return ordA - ordB;
    });

    const namedSectionsCount = sectionOrder.filter(Boolean).length;
    let namedSectionCounter = 0;
    let globalQuestionCounter = 0;

    sectionOrder.forEach((secKey) => {
      const group = sectionsMap.get(secKey);
      if (!group) return;

      // 1. Pantalla separadora de Dimensión con Objetivo
      if (secKey) {
        namedSectionCounter += 1;
        const meta = sectionMetaMap.get(secKey);
        const numericQs = group.questions.filter(
          (q) => (q.type === 'rating' || q.type === 'maturity') && Number(q.avg) > 0
        );
        const secAvg = numericQs.length
          ? (
              numericQs.reduce((sum, q) => sum + Number(q.avg), 0) / numericQs.length
            ).toFixed(1)
          : '—';
        const secScale =
          numericQs.length > 0 && numericQs.every((q) => (q.scaleMax || 5) === 4) ? 4 : scaleMax;

        list.push({
          type: 'sectionIntro',
          id: `slide-sec-${secKey}`,
          sectionTitle: secKey,
          objective: meta?.objective || '',
          sectionNum: namedSectionCounter,
          totalSections: namedSectionsCount,
          questionCount: group.questions.length,
          commentCount: group.comments.length,
          avg: secAvg,
          scaleMax: secScale,
        });
      }

      // 2. Pantallas de preguntas de esta dimensión
      group.questions.forEach((q, localIdx) => {
        globalQuestionCounter += 1;
        list.push({
          type: 'question',
          id: `slide-q-${q.key || globalQuestionCounter}`,
          index: localIdx + 1,
          totalInSection: group.questions.length,
          globalIndex: globalQuestionCounter,
          totalQuestions: questionStats.length,
          question: q,
        });
      });

      // 3. Pantallas de comentarios/retos de esta misma dimensión (4 por página)
      if (group.comments.length > 0) {
        const groupedByQuestion = new Map();
        group.comments.forEach((c) => {
          const qKey = c.question || 'Comentarios y Retos';
          if (!groupedByQuestion.has(qKey)) groupedByQuestion.set(qKey, []);
          groupedByQuestion.get(qKey).push(c);
        });

        groupedByQuestion.forEach((items, qText) => {
          const chunkSize = 4;
          for (let i = 0; i < items.length; i += chunkSize) {
            list.push({
              type: 'comments',
              id: `slide-c-${secKey}-${qText}-${i}`,
              sectionTitle: secKey,
              questionText: qText,
              page: Math.floor(i / chunkSize) + 1,
              totalPages: Math.ceil(items.length / chunkSize),
              totalForQuestion: items.length,
              comments: items.slice(i, i + chunkSize),
            });
          }
        });
      }
    });

    list.push({
      type: 'closing',
      id: 'slide-closing',
    });

    return list;
  }, [questionStats, openComments, templates, sectionMetaMap, scaleMax]);

  useEffect(() => {
    if (open) setSlideIdx(0);
  }, [open, title]);

  // Al cambiar de diapositiva en celular, regresar el scroll al inicio
  useEffect(() => {
    if (contentScrollRef.current) {
      contentScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [slideIdx, open]);

  // Evitar doble scroll del fondo en móvil mientras la presentación está abierta
  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setSlideIdx((prev) => Math.min(prev + 1, slides.length - 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSlideIdx((prev) => Math.max(prev - 1, 0));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose, slides.length]);

  if (!open || slides.length === 0) return null;

  const safeIdx = Math.min(slideIdx, slides.length - 1);
  const current = slides[safeIdx];
  const progressPct = Math.round(((safeIdx + 1) / slides.length) * 100);

  return (
    <div className="fixed inset-0 h-[100dvh] z-[100] bg-gradient-to-br from-[#0F173D] via-[#1E2A6B] to-[#1A235A] text-white flex flex-col overflow-hidden">
      {/* Barra superior fija */}
      <div className="flex items-center justify-between gap-2 sm:gap-4 px-3.5 sm:px-8 pt-3 sm:pt-5 pb-2.5 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="inline-flex items-center gap-2 bg-white rounded-full px-3 py-1 sm:px-3.5 sm:py-1.5 shadow-md shrink-0">
            <LogoImage type="esfer" className="h-5 sm:h-7 w-auto" />
            <span className="h-3.5 sm:h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-5 sm:h-7 w-auto" />
          </div>
          <div className="min-w-0 hidden sm:block">
            <div className="text-xs font-extrabold text-pastoral-gold uppercase tracking-wider truncate">
              Presentación de Resultados
            </div>
            <div className="text-sm font-black text-white truncate">{title}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="rounded-full bg-white/10 border border-white/15 px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-bold text-blue-100">
            {safeIdx + 1} / {slides.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-extrabold text-white transition-colors"
          >
            <X className="h-4 w-4" />
            <span className="hidden sm:inline">Salir (Esc)</span>
            <span className="sm:hidden">Salir</span>
          </button>
        </div>
      </div>

      {/* Contenido de la diapositiva (scroll independiente sin cortar ni desbordar) */}
      <div
        ref={contentScrollRef}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3.5 sm:px-8 py-4 sm:py-6 flex flex-col"
      >
        <div className="w-full max-w-5xl mx-auto my-auto">
          {/* DIAPOSITIVA 1: RESUMEN EJECUTIVO */}
          {current.type === 'summary' && (
            <div className="space-y-5 sm:space-y-8 text-center">
              <div className="space-y-2 sm:space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-pastoral-gold text-pastoral-deep px-3.5 py-1 text-[11px] sm:text-xs font-black uppercase tracking-widest">
                  <BarChart3 className="h-3.5 w-3.5" />
                  Resultados Consolidados
                </span>
                <h1 className="text-2xl sm:text-5xl font-black leading-tight break-words">{title}</h1>
                {subtitle && (
                  <p className="text-xs sm:text-lg text-blue-200 font-semibold">{subtitle}</p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2.5 sm:gap-4 max-w-3xl mx-auto">
                <div className="rounded-2xl sm:rounded-3xl bg-white/10 border border-white/20 p-3 sm:p-6 backdrop-blur-sm">
                  <div className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-blue-200">
                    Respuestas
                  </div>
                  <div className="text-2xl sm:text-5xl font-black text-white mt-1 sm:mt-2">
                    {totalResponses}
                  </div>
                </div>
                <div className="rounded-2xl sm:rounded-3xl bg-white/10 border border-pastoral-gold/40 p-3 sm:p-6 backdrop-blur-sm">
                  <div className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-pastoral-gold">
                    Promedio
                  </div>
                  <div className="text-xl sm:text-5xl font-black text-pastoral-gold mt-1 sm:mt-2 flex items-center justify-center gap-1 sm:gap-2">
                    <Star className="h-4 w-4 sm:h-9 sm:w-9 fill-pastoral-gold text-pastoral-gold shrink-0" />
                    <span>
                      {globalAvg}/{scaleMax}
                    </span>
                  </div>
                </div>
                <div className="rounded-2xl sm:rounded-3xl bg-white/10 border border-white/20 p-3 sm:p-6 backdrop-blur-sm">
                  <div className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-blue-200">
                    Preguntas
                  </div>
                  <div className="text-2xl sm:text-5xl font-black text-white mt-1 sm:mt-2">
                    {questionStats.length}
                  </div>
                </div>
              </div>

              {audiences.length > 0 && (
                <div className="space-y-2.5 sm:space-y-3 max-w-4xl mx-auto pt-1">
                  <div className="text-[11px] sm:text-xs font-extrabold uppercase tracking-widest text-blue-200">
                    Participación por perfil
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
                    {audiences.map((aud) => (
                      <div
                        key={aud.label}
                        className="rounded-2xl bg-white/10 border border-white/15 px-3 py-2.5 sm:px-4 sm:py-3 text-left"
                      >
                        <div className="text-[11px] sm:text-xs font-extrabold text-white truncate flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-pastoral-gold shrink-0" />
                          <span className="truncate">{aud.label}</span>
                        </div>
                        <div className="flex items-baseline justify-between mt-1">
                          <span className="text-[11px] sm:text-xs text-blue-200">
                            {aud.count} resp.
                          </span>
                          <span className="text-sm sm:text-base font-black text-pastoral-gold">
                            {aud.avg}/{aud.scaleMax || scaleMax}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PANTALLA SEPARADORA DE DIMENSIÓN / SECCIÓN CON OBJETIVO */}
          {current.type === 'sectionIntro' && (
            <div className="space-y-5 sm:space-y-8 text-center max-w-4xl mx-auto">
              <div className="space-y-2 sm:space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-pastoral-gold text-pastoral-deep px-3.5 py-1 text-[11px] sm:text-xs font-black uppercase tracking-widest">
                  <Layers className="h-3.5 w-3.5" />
                  Bloque {current.sectionNum} de {current.totalSections}
                </span>
                <h2 className="text-2xl sm:text-5xl font-black leading-tight text-white break-words">
                  {current.sectionTitle}
                </h2>
              </div>

              {current.objective && (
                <div className="rounded-2xl sm:rounded-[28px] bg-white/10 border border-white/20 p-4 sm:p-8 backdrop-blur-sm space-y-2 text-left">
                  <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold uppercase tracking-widest text-pastoral-gold">
                    <Target className="h-4 w-4" />
                    <span>Objetivo de la Dimensión</span>
                  </div>
                  <p className="text-sm sm:text-2xl font-semibold text-blue-50 leading-relaxed">
                    {current.objective}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2.5 sm:gap-4 max-w-2xl mx-auto">
                <div className="rounded-2xl bg-white/10 border border-pastoral-gold/40 p-3 sm:p-4">
                  <div className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-pastoral-gold">
                    Promedio
                  </div>
                  <div className="text-xl sm:text-4xl font-black text-pastoral-gold mt-1">
                    {current.avg}/{current.scaleMax}
                  </div>
                </div>
                <div className="rounded-2xl bg-white/10 border border-white/15 p-3 sm:p-4">
                  <div className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-blue-200">
                    Preguntas
                  </div>
                  <div className="text-xl sm:text-4xl font-black text-white mt-1">
                    {current.questionCount}
                  </div>
                </div>
                <div className="rounded-2xl bg-white/10 border border-white/15 p-3 sm:p-4">
                  <div className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-blue-200">
                    Comentarios
                  </div>
                  <div className="text-xl sm:text-4xl font-black text-white mt-1">
                    {current.commentCount}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* DIAPOSITIVAS DE PREGUNTA INDIVIDUAL */}
          {current.type === 'question' && (() => {
            const q = current.question;
            const isNumeric = q.type === 'rating' || q.type === 'maturity';
            const qScale = q.scaleMax || (q.type === 'maturity' ? 4 : 5);
            const numAvg = Number(q.avg);
            const highTh = qScale === 4 ? 3.2 : 4;
            const midTh = qScale === 4 ? 2.4 : 3;
            const totalWithNa = q.total + (q.naCount || 0);

            return (
              <div className="rounded-2xl sm:rounded-[32px] bg-white text-slate-900 p-4 sm:p-10 shadow-2xl space-y-4 sm:space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 border-b border-slate-100 pb-4 sm:pb-5">
                  <div className="space-y-1.5 sm:space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      {q.sectionTitle && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 text-indigo-800 px-2.5 py-0.5 sm:px-3 sm:py-1 text-[11px] sm:text-xs font-extrabold">
                          <Layers className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
                          <span>{q.sectionTitle}</span>
                        </span>
                      )}
                      <span className="rounded-full bg-pastoral text-white px-2.5 py-0.5 sm:px-3 sm:py-1 text-[11px] sm:text-xs font-black">
                        {q.sectionTitle
                          ? `Pregunta ${current.index} de ${current.totalInSection}`
                          : `Pregunta ${current.globalIndex} de ${current.totalQuestions}`}
                      </span>
                    </div>
                    <h2 className="text-base sm:text-3xl font-black text-slate-900 leading-snug break-words">
                      {q.text}
                    </h2>
                    {q.criteria && (
                      <div className="text-[11px] sm:text-xs font-bold text-pastoral">
                        {q.criteria}
                      </div>
                    )}
                  </div>

                  {isNumeric ? (
                    <div
                      className={`rounded-2xl sm:rounded-3xl px-4 py-2.5 sm:px-6 sm:py-4 flex sm:flex-col items-center justify-between sm:justify-center gap-2 shrink-0 border-2 ${
                        numAvg >= highTh
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : numAvg >= midTh
                          ? 'bg-amber-50 border-amber-300 text-amber-900'
                          : 'bg-rose-50 border-rose-300 text-rose-900'
                      }`}
                    >
                      <div className="text-left sm:text-center">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider opacity-75">
                          Promedio
                        </div>
                        <div className="text-[11px] font-bold opacity-80 sm:hidden">
                          {q.total} válidas
                        </div>
                      </div>
                      <div className="text-3xl sm:text-5xl font-black leading-none">
                        {q.avg}
                        <span className="text-base sm:text-xl opacity-60">/{qScale}</span>
                      </div>
                      <div className="hidden sm:block text-[11px] font-bold mt-1 opacity-80">
                        {q.total} válidas
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl sm:rounded-3xl bg-emerald-50 border-2 border-emerald-300 text-emerald-900 px-4 py-2.5 sm:px-6 sm:py-4 flex sm:flex-col items-center justify-between sm:justify-center gap-2 shrink-0">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider">
                        Afirmativo
                      </div>
                      <div className="text-3xl sm:text-5xl font-black leading-none flex items-center gap-1.5">
                        <CheckCircle2 className="h-6 w-6 sm:h-8 sm:w-8 text-emerald-600" />
                        <span>{q.yesPct}%</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Gráfica responsive de distribución (apilada en móvil, horizontal en PC) */}
                {isNumeric && (
                  <div className="space-y-3 sm:space-y-3.5">
                    {(q.type === 'maturity' ? [4, 3, 2, 1] : [5, 4, 3, 2, 1]).map((lvl) => {
                      const count = q.distribution[lvl] || 0;
                      const pct = q.total ? Math.round((count / q.total) * 100) : 0;
                      const barColor =
                        q.type === 'maturity'
                          ? MATURITY_BAR_COLORS[lvl]
                          : lvl >= 4
                          ? 'bg-emerald-500'
                          : lvl === 3
                          ? 'bg-amber-400'
                          : 'bg-rose-500';
                      const labelText =
                        q.type === 'maturity' ? MATURITY_LABELS[lvl] : `${lvl} ★`;
                      return (
                        <div key={lvl} className="space-y-1 sm:space-y-0 sm:flex sm:items-center sm:gap-4">
                          <div className="flex items-center justify-between sm:block sm:w-44 text-xs sm:text-sm font-extrabold text-slate-700 shrink-0">
                            <span>{labelText}</span>
                            <span className="sm:hidden text-xs font-black text-slate-800">
                              {count} <span className="font-bold text-slate-500">({pct}%)</span>
                            </span>
                          </div>
                          <div className="w-full sm:flex-1 h-4 sm:h-8 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor} transition-all duration-500`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="hidden sm:block w-28 text-right text-base font-black text-slate-800 shrink-0">
                            {count}{' '}
                            <span className="text-xs font-bold text-slate-500">({pct}%)</span>
                          </div>
                        </div>
                      );
                    })}

                    {q.type === 'maturity' && (() => {
                      const naPct =
                        totalWithNa > 0 ? Math.round(((q.naCount || 0) / totalWithNa) * 100) : 0;
                      return (
                        <div className="space-y-1 sm:space-y-0 sm:flex sm:items-center sm:gap-4 pt-2.5 border-t border-slate-200">
                          <div className="flex items-center justify-between sm:block sm:w-44 text-xs sm:text-sm font-extrabold text-slate-500 shrink-0">
                            <span>No sé / No me enteré</span>
                            <span className="sm:hidden text-xs font-extrabold text-slate-500">
                              {q.naCount || 0} ({naPct}%)
                            </span>
                          </div>
                          <div className="w-full sm:flex-1 h-3.5 sm:h-6 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-slate-400 transition-all duration-500"
                              style={{ width: `${naPct}%` }}
                            />
                          </div>
                          <div className="hidden sm:block w-28 text-right text-sm font-extrabold text-slate-500 shrink-0">
                            {q.naCount || 0} <span className="text-xs font-bold">({naPct}%)</span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {q.type === 'yesno' && (
                  <div className="space-y-3 sm:space-y-4 py-2 sm:py-4">
                    <div className="w-full h-10 sm:h-12 rounded-full bg-slate-100 overflow-hidden flex shadow-inner">
                      {q.yesPct > 0 && (
                        <div
                          className="h-full bg-emerald-500 flex items-center justify-center text-white font-black text-xs sm:text-base"
                          style={{ width: `${q.yesPct}%` }}
                        >
                          {q.yesPct >= 18 ? `Sí ${q.yesPct}%` : ''}
                        </div>
                      )}
                      {q.noPct > 0 && (
                        <div
                          className="h-full bg-rose-500 flex items-center justify-center text-white font-black text-xs sm:text-base"
                          style={{ width: `${q.noPct}%` }}
                        >
                          {q.noPct >= 18 ? `No ${q.noPct}%` : ''}
                        </div>
                      )}
                    </div>
                    <div className="flex justify-between text-sm sm:text-lg font-black px-1">
                      <span className="text-emerald-700">
                        Sí: {q.yesCount} ({q.yesPct}%)
                      </span>
                      <span className="text-rose-600">
                        No: {q.noCount} ({q.noPct}%)
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* DIAPOSITIVAS DE COMENTARIOS / RETOS ABIERTOS DE LA DIMENSIÓN */}
          {current.type === 'comments' && (
            <div className="rounded-2xl sm:rounded-[32px] bg-white text-slate-900 p-4 sm:p-10 shadow-2xl space-y-4 sm:space-y-5">
              <div className="border-b border-slate-100 pb-3 sm:pb-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {current.sectionTitle && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 text-indigo-800 px-2.5 py-0.5 text-[11px] sm:text-xs font-extrabold">
                        <Layers className="h-3 w-3 shrink-0" />
                        <span>{current.sectionTitle}</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-full bg-pastoral/10 text-pastoral px-2.5 py-0.5 text-[11px] sm:text-xs font-extrabold uppercase">
                      <MessageSquare className="h-3 w-3 shrink-0" />
                      <span>Comentarios ({current.totalForQuestion})</span>
                    </span>
                  </div>
                  {current.totalPages > 1 && (
                    <span className="text-[11px] sm:text-xs font-bold text-slate-400">
                      Pág. {current.page} de {current.totalPages}
                    </span>
                  )}
                </div>
                <h2 className="text-base sm:text-2xl font-black text-slate-900 leading-snug">
                  {current.questionText}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                {current.comments.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 sm:p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold text-pastoral">
                      <span className="truncate">{c.audience || 'Participante'}</span>
                      {c.plantel && <span className="text-slate-400 shrink-0">{c.plantel}</span>}
                    </div>
                    <p className="text-xs sm:text-base text-slate-800 leading-relaxed break-words">
                      “{c.comment}”
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PANTALLA FINAL DE AGRADECIMIENTO */}
          {current.type === 'closing' && (
            <div className="space-y-5 sm:space-y-7 text-center max-w-3xl mx-auto py-2">
              <div className="inline-flex items-center gap-3 bg-white rounded-full px-5 py-2.5 sm:px-6 sm:py-3 shadow-xl">
                <LogoImage type="esfer" className="h-8 sm:h-12 w-auto" />
                <span className="h-6 sm:h-7 w-px bg-slate-200" />
                <LogoImage type="pastoral" className="h-8 sm:h-12 w-auto" />
              </div>

              <div className="space-y-2.5 sm:space-y-3">
                <div className="inline-flex items-center justify-center h-14 w-14 sm:h-16 sm:w-16 rounded-3xl bg-pastoral-gold/20 border border-pastoral-gold/40 text-pastoral-gold mx-auto">
                  <HeartHandshake className="h-8 w-8 sm:h-9 sm:w-9" />
                </div>
                <h2 className="text-3xl sm:text-6xl font-black text-white leading-tight">
                  ¡Muchas gracias por participar!
                </h2>
                <p className="text-sm sm:text-xl text-blue-100 leading-relaxed max-w-2xl mx-auto">
                  Tu voz, reflexión y compromiso fortalecen el caminar de nuestra Comunidad
                  Educativo-Pastoral.
                </p>
              </div>

              <div className="rounded-2xl sm:rounded-3xl bg-white/10 border border-pastoral-gold/40 px-4 py-4 sm:px-6 sm:py-5 max-w-2xl mx-auto space-y-1.5 backdrop-blur-sm">
                <div className="text-sm sm:text-lg font-extrabold text-pastoral-gold italic">
                  «{AGUINALDO_ACTUAL.title}»
                </div>
                <div className="text-xs sm:text-sm font-semibold text-blue-100">
                  {AGUINALDO_ACTUAL.motto} · ESFER Salesianos
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-2 rounded-2xl bg-pastoral-gold hover:bg-amber-400 text-pastoral-deep font-black text-sm px-6 py-3 shadow-lg transition-colors"
                >
                  <span>Finalizar presentación</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Barra inferior fija de navegación (siempre accesible en móvil) */}
      <div className="shrink-0 px-3.5 sm:px-8 pt-2.5 pb-3.5 sm:pb-5 border-t border-white/10 bg-[#0F173D]/70 backdrop-blur-sm">
        <div className="space-y-2.5 max-w-5xl mx-auto w-full">
          <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-pastoral-gold transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={safeIdx === 0}
              onClick={() => setSlideIdx((prev) => Math.max(prev - 1, 0))}
              className="inline-flex items-center gap-1.5 rounded-xl sm:rounded-2xl bg-white/15 hover:bg-white/25 disabled:opacity-30 px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-extrabold text-white transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Anterior</span>
            </button>

            <span className="hidden sm:inline text-xs font-semibold text-blue-200">
              Usa las flechas ← → de tu teclado para avanzar
            </span>

            <button
              type="button"
              disabled={safeIdx >= slides.length - 1}
              onClick={() => setSlideIdx((prev) => Math.min(prev + 1, slides.length - 1))}
              className="inline-flex items-center gap-1.5 rounded-xl sm:rounded-2xl bg-pastoral-gold hover:bg-amber-400 disabled:opacity-30 px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-black text-pastoral-deep transition-colors"
            >
              <span>Siguiente</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
