import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Send,
  PlusCircle,
  Lock,
  Sparkles,
  GraduationCap,
  MapPin,
  Users,
  AlertCircle,
} from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import {
  MARCO_FORMATIVO_INTRO,
  MARCO_PLANTEL_OPTIONS,
  MARCO_ROLE_OPTIONS,
  MARCO_SECTIONS,
  MARCO_DIMENSIONS,
  getGradesForSection,
} from '../../constants/marcoFormativoCatalog';
import { marcoFormativoService } from '../../services/marcoFormativoService';

const DRAFT_KEY = 'portal_pastoral_marco_formativo_draft_v1';

function createEmptyDimensionsMap() {
  const obj = {};
  MARCO_DIMENSIONS.forEach((d) => {
    obj[d.id] = { positive: '', opportunity: '' };
  });
  return obj;
}

function readDraft() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function PublicMarcoFormativoView({ isOpen = true, syncing = false }) {
  const initialDraft = useMemo(() => readDraft(), []);

  const [plantel, setPlantel] = useState(() => initialDraft?.plantel || '');
  const [role, setRole] = useState(() => initialDraft?.role || '');
  const [respondentName, setRespondentName] = useState(() => initialDraft?.respondentName || '');
  const [section, setSection] = useState(() => initialDraft?.section || '');
  const [grade, setGrade] = useState(() => initialDraft?.grade || '');
  const [dimensions, setDimensions] = useState(() => ({
    ...createEmptyDimensionsMap(),
    ...(initialDraft?.dimensions || {}),
  }));

  const [submittedGrades, setSubmittedGrades] = useState([]);
  const [lastSubmitted, setLastSubmitted] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [closeHint, setCloseHint] = useState(false);
  const [error, setError] = useState('');

  const gradeOptions = useMemo(() => getGradesForSection(section), [section]);

  useEffect(() => {
    if (grade && !gradeOptions.includes(grade)) {
      setGrade('');
    }
  }, [grade, gradeOptions]);

  // Autoguardado local continuo para no perder avances si el docente pausa
  useEffect(() => {
    if (lastSubmitted || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          plantel,
          role,
          respondentName,
          section,
          grade,
          dimensions,
        })
      );
    } catch {
      // ignore
    }
  }, [plantel, role, respondentName, section, grade, dimensions, lastSubmitted]);

  const updateDimensionField = (dimId, field, value) => {
    setDimensions((prev) => ({
      ...prev,
      [dimId]: {
        ...(prev[dimId] || { positive: '', opportunity: '' }),
        [field]: value,
      },
    }));
  };

  const completedDimensionsCount = useMemo(() => {
    return MARCO_DIMENSIONS.filter((d) => {
      const entry = dimensions[d.id] || {};
      return String(entry.positive || '').trim() && String(entry.opportunity || '').trim();
    }).length;
  }, [dimensions]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!plantel) {
      setError('Por favor selecciona tu plantel ESFER.');
      return;
    }
    if (!role) {
      setError('Por favor selecciona tu función en la Comunidad Educativo-Pastoral.');
      return;
    }
    if (!section) {
      setError('Por favor selecciona la sección académica.');
      return;
    }
    if (!grade) {
      setError('Por favor selecciona el grado o semestre específico.');
      return;
    }

    for (const dim of MARCO_DIMENSIONS) {
      const entry = dimensions[dim.id] || {};
      if (!String(entry.positive || '').trim()) {
        setError(
          `Por favor completa "Elementos positivos notorios" en la dimensión ${dim.number}: ${dim.shortTitle}.`
        );
        return;
      }
      if (!String(entry.opportunity || '').trim()) {
        setError(
          `Por favor completa "Áreas de oportunidad" en la dimensión ${dim.number}: ${dim.shortTitle}.`
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const cleanDimensions = {};
      MARCO_DIMENSIONS.forEach((dim) => {
        cleanDimensions[dim.id] = {
          positive: String(dimensions[dim.id]?.positive || '').trim(),
          opportunity: String(dimensions[dim.id]?.opportunity || '').trim(),
        };
      });

      const saved = await marcoFormativoService.submitResponse({
        plantel,
        role,
        respondentName: respondentName.trim(),
        section,
        grade,
        dimensions: cleanDimensions,
      });

      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }

      setSubmittedGrades((prev) => [...prev, { section, grade, plantel }]);
      setLastSubmitted(saved);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Error al enviar estudio Marco Formativo:', err);
      setError('No se pudo enviar tu participación. Revisa tu conexión e intenta nuevamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAnswerAnotherGrade = () => {
    setLastSubmitted(null);
    setCloseHint(false);
    setError('');
    setGrade('');
    setDimensions(createEmptyDimensionsMap());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (syncing && !isOpen) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-2">
            <LogoImage type="esfer" className="h-7 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-7 w-auto" />
          </div>
          <div className="h-10 w-10 rounded-full border-4 border-pastoral/20 border-t-pastoral animate-spin mx-auto" />
          <h1 className="text-lg font-black text-slate-900">Cargando estudio...</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Un momento por favor, estamos conectando con el Portal Pastoral.
          </p>
        </div>
      </div>
    );
  }

  if (!isOpen) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-2">
            <LogoImage type="esfer" className="h-7 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-7 w-auto" />
          </div>
          <div className="h-12 w-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-black text-slate-900">Estudio cerrado</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            La etapa de recopilación para el <strong>Marco Formativo ESFER Salesianos</strong> se
            encuentra cerrada en este momento.
          </p>
          <p className="text-xs font-semibold text-slate-400">Ya puedes cerrar esta ventana.</p>
        </div>
      </div>
    );
  }

  // Pantalla de confirmación con opción directa para responder otro grado
  if (lastSubmitted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3F4DAE] flex items-center justify-center p-4">
        <div className="max-w-lg w-full rounded-3xl bg-white p-7 sm:p-8 shadow-2xl text-center space-y-5">
          <div className="h-16 w-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-black text-slate-900">¡Muchas gracias por tu aporte!</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Tu caracterización de <strong>{lastSubmitted.grade}</strong> ({lastSubmitted.plantel})
              se registró correctamente para la construcción del{' '}
              <strong>Marco Formativo ESFER Salesianos</strong>.
            </p>
          </div>

          {submittedGrades.length > 0 && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-left space-y-2">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                Grados enviados en esta sesión ({submittedGrades.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {submittedGrades.map((item, idx) => (
                  <span
                    key={`${item.grade}-${idx}`}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1 text-xs font-bold"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {item.grade}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-4 text-left space-y-2">
            <div className="text-xs font-extrabold text-indigo-950">
              ¿Atiendes también a alumnos de otro grado o semestre?
            </div>
            <p className="text-xs text-indigo-800 leading-relaxed">
              Conservaremos tu plantel (<strong>{plantel}</strong>) y tu perfil (
              <strong>{role}</strong>) para que solo elijas el siguiente grado.
            </p>
            <button
              type="button"
              onClick={handleAnswerAnotherGrade}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-extrabold text-sm py-3 shadow-sm transition-colors"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Responder para otro grado que atiendo</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              window.close();
              setCloseHint(true);
            }}
            className="w-full rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm py-2.5 transition-colors"
          >
            Finalizar y cerrar ventana
          </button>

          {closeHint && (
            <p className="text-xs font-semibold text-slate-500">
              Tus aportes quedaron guardados. Ya puedes cerrar esta pestaña en tu navegador.
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* Encabezado institucional */}
      <header className="bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3F4DAE] text-white px-4 pt-6 pb-10">
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2.5 bg-white/95 rounded-full px-4 py-1.5 shadow-sm">
            <LogoImage type="esfer" className="h-6 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-6 w-auto" />
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-pastoral-gold">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Estudio Institucional · Personal ESFER Salesianos</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black leading-tight">
              Marco Formativo · Caracterización de Destinatarios
            </h1>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/15 p-4 text-xs sm:text-sm text-indigo-50 leading-relaxed whitespace-pre-line">
            {MARCO_FORMATIVO_INTRO}
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 -mt-5">
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Paso 1: Datos de contexto del colaborador y grado que caracteriza */}
          <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-card space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-xl bg-pastoral/10 text-pastoral flex items-center justify-center">
                  <GraduationCap className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900">
                    1. Datos del participante y grado a caracterizar
                  </h2>
                  <p className="text-xs text-slate-500">
                    Si atiendes varios grados, al terminar podrás responder fácilmente por otro grado.
                  </p>
                </div>
              </div>
              {submittedGrades.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-3 py-1 text-xs font-extrabold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {submittedGrades.length} grado(s) enviado(s)
                </span>
              )}
            </div>

            {/* Plantel */}
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 uppercase tracking-wide">
                <MapPin className="h-3.5 w-3.5 text-pastoral" />
                <span>Plantel ESFER *</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {MARCO_PLANTEL_OPTIONS.map((p) => {
                  const active = plantel === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPlantel(p)}
                      className={`rounded-2xl border px-3 py-2.5 text-xs sm:text-sm font-extrabold transition-all text-center ${
                        active
                          ? 'bg-pastoral border-pastoral text-white shadow-sm'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-pastoral/40'
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Rol en la CEP */}
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 uppercase tracking-wide">
                <Users className="h-3.5 w-3.5 text-pastoral" />
                <span>Tu función en ESFER Salesianos *</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {MARCO_ROLE_OPTIONS.map((r) => {
                  const active = role === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRole(r)}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-all ${
                        active
                          ? 'bg-pastoral border-pastoral text-white shadow-sm'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-pastoral/40'
                      }`}
                    >
                      {r}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Nombre opcional */}
            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wide">
                Nombre <span className="text-slate-400 font-semibold normal-case">(opcional)</span>
              </label>
              <input
                type="text"
                value={respondentName}
                onChange={(e) => setRespondentName(e.target.value)}
                placeholder="Puedes dejarlo en blanco si prefieres participar de forma anónima"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral focus:bg-white"
              />
            </div>

            {/* Sección y Grado */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wide">
                  Sección académica *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {MARCO_SECTIONS.map((sec) => {
                    const active = section === sec.id;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => setSection(sec.id)}
                        className={`rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-extrabold transition-all ${
                          active
                            ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-indigo-300'
                        }`}
                      >
                        {sec.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wide">
                  Grado o Semestre que vas a describir *
                </label>
                {!section ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
                    Primero elige una <strong>Sección académica</strong> (Preescolar, Primaria,
                    Secundaria o Preparatoria).
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {gradeOptions.map((g) => {
                      const active = grade === g;
                      const alreadySent = submittedGrades.some((item) => item.grade === g);
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setGrade(g)}
                          className={`rounded-xl border px-2.5 py-2 text-xs font-extrabold transition-all text-left flex items-center justify-between gap-1 ${
                            active
                              ? 'bg-pastoral border-pastoral text-white shadow-sm'
                              : alreadySent
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-pastoral/40'
                          }`}
                        >
                          <span className="truncate">{g.replace(' de Preparatoria', '')}</span>
                          {alreadySent && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Barra de progreso de las 6 dimensiones */}
          <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-slate-700">
              <BookOpen className="h-4 w-4 text-pastoral" />
              <span>2. Caracterización por dimensiones (todas obligatorias)</span>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-black ${
                completedDimensionsCount === MARCO_DIMENSIONS.length
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-pastoral/10 text-pastoral'
              }`}
            >
              {completedDimensionsCount} / {MARCO_DIMENSIONS.length} completas
            </span>
          </div>

          {/* Las 6 Dimensiones en tarjetas de 2 columnas */}
          <div className="space-y-4">
            {MARCO_DIMENSIONS.map((dim) => {
              const val = dimensions[dim.id] || { positive: '', opportunity: '' };
              const isDone =
                Boolean(String(val.positive || '').trim()) &&
                Boolean(String(val.opportunity || '').trim());

              return (
                <section
                  key={dim.id}
                  className={`rounded-3xl bg-white border p-5 sm:p-6 shadow-card space-y-4 transition-colors ${
                    isDone ? 'border-emerald-300' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`h-7 w-7 rounded-xl text-xs font-black flex items-center justify-center shrink-0 ${
                          isDone
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-pastoral/10 text-pastoral'
                        }`}
                      >
                        {dim.number}
                      </span>
                      <h3 className="text-sm sm:text-base font-black text-slate-900">
                        {dim.promptTitle}
                      </h3>
                    </div>
                    {isDone && (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-800">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        <span>Elementos positivos notorios *</span>
                      </label>
                      <textarea
                        rows={4}
                        value={val.positive}
                        onChange={(e) => updateDimensionField(dim.id, 'positive', e.target.value)}
                        placeholder={dim.positivePlaceholder}
                        className="w-full rounded-2xl border border-emerald-200 bg-emerald-50/30 px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/30 focus:border-emerald-500 focus:bg-white resize-y"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="flex items-center gap-1.5 text-xs font-extrabold text-amber-800">
                        <span className="h-2 w-2 rounded-full bg-amber-500" />
                        <span>Áreas de oportunidad *</span>
                      </label>
                      <textarea
                        rows={4}
                        value={val.opportunity}
                        onChange={(e) =>
                          updateDimensionField(dim.id, 'opportunity', e.target.value)
                        }
                        placeholder={dim.opportunityPlaceholder}
                        className="w-full rounded-2xl border border-amber-200 bg-amber-50/30 px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400/30 focus:border-amber-500 focus:bg-white resize-y"
                      />
                    </div>
                  </div>
                </section>
              );
            })}
          </div>

          {error && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 flex items-start gap-2.5 text-xs sm:text-sm font-bold text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Botón de envío */}
          <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Tu borrador se guarda automáticamente en este dispositivo mientras escribes.
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-50 text-white font-black text-sm px-6 py-3.5 shadow-md transition-colors shrink-0"
            >
              <Send className="h-4 w-4" />
              <span>
                {submitting
                  ? 'Enviando aporte...'
                  : grade
                  ? `Enviar caracterización (${grade})`
                  : 'Enviar caracterización'}
              </span>
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
