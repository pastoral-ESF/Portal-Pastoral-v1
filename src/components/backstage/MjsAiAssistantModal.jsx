import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  Wand2,
  Copy,
  Check,
  AlertCircle,
  BookOpen,
  Gamepad2,
  Compass,
  Sun,
  HeartHandshake,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { PEPSAL_AREAS, getPepsalAreaById } from '../../constants/pepsalCatalog';
import { MJS_DIRECTORY_ASSOCIATIONS } from '../../services/mjsDirectoryService';
import {
  MJS_SESSION_PLANTELES,
  getLevelsForSession,
} from '../../services/mjsSessionService';
import {
  automationService,
  buildMjsAiPrompt,
  normalizeMjsAiSuggestion,
} from '../../services/automationService';

const QUICK_TOPIC_IDEAS = [
  'Don Bosco, amigo y guía de los jóvenes',
  'Amistad verdadera y espíritu de familia',
  'Construir mi proyecto de vida con fe',
  'Liderazgo juvenil y servicio en la comunidad',
  'La alegría como camino de santidad (Domingo Savio)',
];

const DURATION_OPTIONS = [
  { value: '45', label: '45 min (sesión corta)' },
  { value: '60', label: '60 min (estándar)' },
  { value: '90', label: '90 min (sesión amplia)' },
  { value: '180', label: 'Medio día / Retiro' },
];

export function MjsAiAssistantModal({
  open,
  onClose,
  portalSettings,
  associationChoices = MJS_DIRECTORY_ASSOCIATIONS,
  initialSession = null,
  hasExistingContent = false,
  onApplySuggestion,
  onToast,
}) {
  const [topic, setTopic] = useState('');
  const [association, setAssociation] = useState(
    associationChoices[0] || MJS_DIRECTORY_ASSOCIATIONS[0]
  );
  const [plantel, setPlantel] = useState('Glandorff');
  const [level, setLevel] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [pepsalAreaId, setPepsalAreaId] = useState('');
  const [extraNotes, setExtraNotes] = useState('');

  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [suggestion, setSuggestion] = useState(null);
  const [modelUsed, setModelUsed] = useState('');

  const [showManualMode, setShowManualMode] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [manualJsonText, setManualJsonText] = useState('');

  const appsScriptConfigured = automationService.isStaffConfigured(portalSettings);

  useEffect(() => {
    if (!open) return;
    const initAssoc =
      initialSession?.association && associationChoices.includes(initialSession.association)
        ? initialSession.association
        : associationChoices[0] || MJS_DIRECTORY_ASSOCIATIONS[0];
    const initPlantel = MJS_SESSION_PLANTELES.includes(initialSession?.plantel)
      ? initialSession.plantel
      : 'Glandorff';
    const validLevels = getLevelsForSession(initAssoc, initPlantel);

    setTopic(initialSession?.title || '');
    setAssociation(initAssoc);
    setPlantel(initPlantel);
    setLevel(validLevels.includes(initialSession?.level) ? initialSession.level : '');
    setPepsalAreaId(initialSession?.pepsalAreaId || '');
    setExtraNotes('');
    setErrorMsg('');
    setSuggestion(null);
    setModelUsed('');
    setManualJsonText('');
    setShowManualMode(!appsScriptConfigured);
  }, [open, initialSession, associationChoices, appsScriptConfigured]);

  const availableLevels = useMemo(
    () => getLevelsForSession(association, plantel),
    [association, plantel]
  );

  const handleAssociationChange = (nextAssoc) => {
    const validLevels = getLevelsForSession(nextAssoc, plantel);
    setAssociation(nextAssoc);
    if (!validLevels.includes(level)) setLevel('');
  };

  const handlePlantelChange = (nextPlantel) => {
    const validLevels = getLevelsForSession(association, nextPlantel);
    setPlantel(nextPlantel);
    if (!validLevels.includes(level)) setLevel('');
  };

  const currentParams = () => ({
    topic: topic.trim(),
    association,
    plantel,
    level,
    durationMinutes,
    pepsalAreaId,
    extraNotes: extraNotes.trim(),
  });

  const handleGenerateWithGemini = async () => {
    if (!topic.trim()) {
      setErrorMsg('Escribe al menos un tema, cita bíblica o idea para orientar a Gemini.');
      return;
    }
    setGenerating(true);
    setErrorMsg('');
    try {
      const res = await automationService.generateMjsSessionSuggestion(
        portalSettings,
        currentParams()
      );
      setSuggestion(res.session);
      setModelUsed(res.model || 'gemini');
      onToast?.('Propuesta generada con Gemini. Revísala antes de aplicarla.', 'success');
    } catch (err) {
      const msg =
        err?.message ||
        'No se pudo generar la sugerencia automática desde Google Apps Script.';
      setErrorMsg(msg);
      setShowManualMode(true);
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyPrompt = async () => {
    const prompt = buildMjsAiPrompt(currentParams());
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedPrompt(true);
      onToast?.('Prompt copiado. Pégalo en Gemini y trae el JSON de vuelta.', 'info');
      setTimeout(() => setCopiedPrompt(false), 2500);
    } catch {
      onToast?.('No se pudo copiar al portapapeles.', 'error');
    }
  };

  const handleParseManualJson = () => {
    if (!manualJsonText.trim()) {
      setErrorMsg('Pega la respuesta JSON generada por Gemini o ChatGPT.');
      return;
    }
    try {
      const parsed = normalizeMjsAiSuggestion(manualJsonText);
      setSuggestion(parsed);
      setModelUsed('manual-json');
      setErrorMsg('');
      onToast?.('Propuesta leída correctamente. Revisa la vista previa.', 'success');
    } catch (err) {
      setErrorMsg(
        err?.message ||
          'El texto pegado no es un JSON válido. Copia toda la respuesta completa entre { y }.'
      );
    }
  };

  const handleApply = (fillEmptyOnly = false) => {
    if (!suggestion) return;
    onApplySuggestion?.(
      {
        ...suggestion,
        association,
        plantel,
        level,
      },
      { fillEmptyOnly }
    );
    onClose?.();
  };

  const previewPepsal = suggestion?.pepsalAreaId
    ? getPepsalAreaById(suggestion.pepsalAreaId)
    : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Asistente IA para Sesiones MJS (Gemini)"
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="rounded-2xl bg-gradient-to-r from-violet-50 via-indigo-50 to-sky-50 border border-indigo-200/80 p-3.5 flex items-start gap-3">
          <div className="h-9 w-9 rounded-xl bg-violet-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="text-xs text-slate-700 leading-relaxed">
            <div className="font-black text-slate-900">
              Diseña el borrador de tu tema con los 4 momentos salesianos y juegos
            </div>
            <p className="text-slate-600 mt-0.5">
              La IA sugiere objetivo, relación con el PEPSAL, cita bíblica, Ubicación,
              Iluminación, Apropiación, Celebración y dinámicas. Siempre podrás editarlo antes de
              guardar.
            </p>
          </div>
        </div>

        {/* Parámetros del tema */}
        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
              ¿Sobre qué tema, valor o Evangelio será la sesión? *
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Ej. Cómo ser un buen amigo al estilo de Don Bosco / El Buen Samaritano"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-500"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {QUICK_TOPIC_IDEAS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setTopic(idea)}
                  className="rounded-full bg-slate-100 hover:bg-violet-100 hover:text-violet-900 text-slate-600 px-2.5 py-1 text-[10px] font-bold transition-colors"
                >
                  + {idea}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                Asociación MJS
              </label>
              <select
                value={association}
                onChange={(e) => handleAssociationChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
              >
                {associationChoices.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                Plantel
              </label>
              <select
                value={plantel}
                onChange={(e) => handlePlantelChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
              >
                {MJS_SESSION_PLANTELES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                Duración
              </label>
              <select
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
              >
                {DURATION_OPTIONS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {availableLevels.length > 0 && (
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Nivel / Edad
                </label>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
                >
                  <option value="">General de la asociación</option>
                  {availableLevels.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={availableLevels.length > 0 ? '' : 'sm:col-span-2'}>
              <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                Dimensión PEPSAL (opcional)
              </label>
              <select
                value={pepsalAreaId}
                onChange={(e) => setPepsalAreaId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
              >
                <option value="">Que Gemini elija la dimensión más adecuada</option>
                {PEPSAL_AREAS.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
              Realidad del grupo o petición especial{' '}
              <span className="text-slate-400 font-normal">(opcional)</span>
            </label>
            <input
              type="text"
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder="Ej. Son chicos nuevos de 1° secundaria, hay poca bocina, queremos dinámicas en patio..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            />
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 flex items-start gap-2 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold">{errorMsg}</div>
              {errorMsg.includes('GEMINI_API_KEY') && (
                <div className="text-[11px] text-rose-700">
                  Pide a Coordinación que agregue <code>GEMINI_API_KEY</code> y el fragmento de IA
                  en <strong>Gestión Pastoral → Respaldo / Google Drive</strong>, o usa el modo
                  manual de abajo.
                </div>
              )}
            </div>
          </div>
        )}

        {/* Botón principal + Modo manual */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => setShowManualMode((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800"
          >
            {showManualMode ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            <span>Usar copiando prompt manualmente</span>
          </button>

          <button
            type="button"
            disabled={generating || !appsScriptConfigured}
            onClick={handleGenerateWithGemini}
            title={
              appsScriptConfigured
                ? 'Generar sesión automáticamente con Gemini vía Google Apps Script'
                : 'Configura primero la Web App de Apps Script en Gestión → Respaldo'
            }
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 disabled:opacity-45 text-white px-5 py-2.5 text-xs font-extrabold shadow-sm transition-all"
          >
            <Wand2 className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
            <span>
              {generating ? 'Diseñando sesión con Gemini...' : 'Generar propuesta con Gemini'}
            </span>
          </button>
        </div>

        {/* Modo manual alternativo (copiar prompt / pegar JSON) */}
        {showManualMode && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-slate-600 font-semibold">
                {appsScriptConfigured
                  ? 'Alternativa manual: copia el prompt, úsalo en Gemini y pega aquí el JSON resultante.'
                  : 'Apps Script aún no está enlazado para IA directa: copia este prompt para Gemini y pega el resultado aquí.'}
              </div>
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 hover:border-violet-400 text-slate-800 px-3 py-1.5 text-xs font-extrabold"
              >
                {copiedPrompt ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedPrompt ? 'Prompt copiado' : 'Copiar prompt'}</span>
              </button>
            </div>
            <textarea
              rows={3}
              value={manualJsonText}
              onChange={(e) => setManualJsonText(e.target.value)}
              placeholder='Pega aquí la respuesta JSON (empieza con { "title": ... })'
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-mono"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleParseManualJson}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white px-3.5 py-1.5 text-xs font-extrabold"
              >
                <span>Leer propuesta JSON</span>
              </button>
            </div>
          </div>
        )}

        {/* Vista previa de propuesta generada */}
        {suggestion && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-emerald-200/70 pb-2.5">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-800">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Propuesta lista {modelUsed ? `(${modelUsed})` : ''}</span>
                </div>
                <h3 className="text-base font-black text-slate-900 mt-0.5">
                  {suggestion.title || 'Sesión sugerida'}
                </h3>
              </div>
              {previewPepsal && (
                <span className="rounded-full bg-white border border-emerald-200 px-2.5 py-1 text-[10px] font-extrabold text-emerald-900">
                  PEPSAL · {previewPepsal.name}
                </span>
              )}
            </div>

            {suggestion.objective && (
              <div className="text-xs text-slate-700">
                <strong className="text-slate-900">Objetivo:</strong> {suggestion.objective}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
              <div className="rounded-xl bg-white border border-sky-200/80 p-2.5">
                <div className="font-black text-sky-900 flex items-center gap-1 mb-1">
                  <Compass className="h-3.5 w-3.5 text-sky-600" />
                  <span>1. Ubicación</span>
                </div>
                <p className="text-slate-600 line-clamp-3">{suggestion.ubicacion}</p>
              </div>
              <div className="rounded-xl bg-white border border-amber-200/80 p-2.5">
                <div className="font-black text-amber-900 flex items-center gap-1 mb-1">
                  <Sun className="h-3.5 w-3.5 text-amber-600" />
                  <span>2. Iluminación {suggestion.bibleQuote ? `(${suggestion.bibleQuote})` : ''}</span>
                </div>
                <p className="text-slate-600 line-clamp-3">{suggestion.iluminacion}</p>
              </div>
              <div className="rounded-xl bg-white border border-emerald-200/80 p-2.5">
                <div className="font-black text-emerald-900 flex items-center gap-1 mb-1">
                  <HeartHandshake className="h-3.5 w-3.5 text-emerald-600" />
                  <span>3. Apropiación</span>
                </div>
                <p className="text-slate-600 line-clamp-3">{suggestion.apropiacion}</p>
              </div>
              <div className="rounded-xl bg-white border border-purple-200/80 p-2.5">
                <div className="font-black text-purple-900 flex items-center gap-1 mb-1">
                  <BookOpen className="h-3.5 w-3.5 text-purple-600" />
                  <span>4. Celebración</span>
                </div>
                <p className="text-slate-600 line-clamp-3">{suggestion.celebracion}</p>
              </div>
            </div>

            {suggestion.games?.length > 0 && (
              <div className="rounded-xl bg-white border border-slate-200 p-2.5 text-[11px] space-y-1">
                <div className="font-black text-slate-800 flex items-center gap-1">
                  <Gamepad2 className="h-3.5 w-3.5 text-pastoral" />
                  <span>Juegos incluidos ({suggestion.games.length}):</span>
                </div>
                <ul className="text-slate-600 space-y-0.5 pl-4 list-disc">
                  {suggestion.games.map((g, i) => (
                    <li key={g.id || i}>
                      <strong>{g.name}</strong> ({g.moment}{g.duration ? ` · ${g.duration}` : ''})
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              {hasExistingContent ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleApply(true)}
                    className="rounded-xl bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-50 px-3.5 py-2 text-xs font-extrabold"
                  >
                    Completar solo campos vacíos
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApply(false)}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-extrabold shadow-xs"
                  >
                    Aplicar toda la propuesta al editor
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => handleApply(false)}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-extrabold shadow-xs"
                >
                  Usar esta propuesta en el editor
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
