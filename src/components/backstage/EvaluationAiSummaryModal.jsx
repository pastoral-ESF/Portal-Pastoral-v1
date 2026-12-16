import React, { useState, useMemo } from 'react';
import {
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Quote,
  ListChecks,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  RefreshCw,
  Download,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { automationService } from '../../services/automationService';
import { downloadDocxFile } from '../../utils/wordDocxExporter';
import {
  buildEvaluationSummaryPrompt,
  normalizeEvaluationSummaryResult,
} from '../../utils/evaluationAiHelpers';

export function EvaluationAiSummaryModal({
  open,
  onClose,
  portalSettings = null,
  scopeTitle = 'Evaluación Pastoral',
  plantelLabel = 'Todos los planteles',
  totalResponses = 0,
  globalAverage = 0,
  scaleMax = 5,
  audienceBreakdown = [],
  questionStats = [],
  openComments = [],
  onToast,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState(null);
  const [showManualBox, setShowManualBox] = useState(false);
  const [manualJson, setManualJson] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  const appsScriptReady = automationService.isStaffConfigured(portalSettings);

  const prompt = useMemo(
    () =>
      buildEvaluationSummaryPrompt({
        scopeTitle,
        plantelLabel,
        totalResponses,
        globalAverage,
        scaleMax,
        audienceBreakdown,
        questionStats,
        openComments,
      }),
    [
      scopeTitle,
      plantelLabel,
      totalResponses,
      globalAverage,
      scaleMax,
      audienceBreakdown,
      questionStats,
      openComments,
    ]
  );

  const handleGenerate = async () => {
    setError('');
    if (totalResponses === 0) {
      setError('No hay respuestas suficientes para analizar.');
      return;
    }
    if (!appsScriptReady) {
      setShowManualBox(true);
      setError(
        'Apps Script no está conectado aún. Puedes copiar el prompt y pegar la respuesta JSON abajo.'
      );
      return;
    }
    setLoading(true);
    try {
      const res = await automationService.generateEvaluationSummary(portalSettings, {
        scopeTitle,
        plantelLabel,
        totalResponses,
        globalAverage,
        scaleMax,
        audienceBreakdown,
        questionStats,
        openComments,
      });
      setSummary(res.summary);
      setShowManualBox(false);
    } catch (err) {
      setError(
        err?.message ||
          'No se pudo generar el resumen con Gemini. Verifica que Code.gs tenga runAiJsonPrompt.'
      );
      setShowManualBox(true);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedKey('prompt');
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      onToast?.('No se pudo copiar el prompt.', 'error');
    }
  };

  const handleParseManual = () => {
    setError('');
    if (!manualJson.trim()) return;
    try {
      setSummary(normalizeEvaluationSummaryResult(manualJson));
      setManualJson('');
      setShowManualBox(false);
    } catch {
      setError('El JSON pegado no es válido.');
    }
  };

  const copyText = async (key, text, toastMsg) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
      onToast?.(toastMsg, 'success');
    } catch {
      onToast?.('No se pudo copiar automáticamente.', 'error');
    }
  };

  const fullCopyText = useMemo(() => {
    if (!summary) return '';
    return [
      `RESUMEN EJECUTIVO · ${scopeTitle} (${plantelLabel})`,
      `Respuestas: ${totalResponses} | Promedio: ${globalAverage}/${scaleMax}`,
      '',
      summary.headline,
      summary.overallAssessment,
      '',
      summary.strengths?.length
        ? `ACIERTOS CLAVE:\n${summary.strengths.map((s) => `- ${s}`).join('\n')}`
        : '',
      summary.improvements?.length
        ? `\nÁREAS DE OPORTUNIDAD:\n${summary.improvements.map((s) => `- ${s}`).join('\n')}`
        : '',
      summary.actionItems?.length
        ? `\nACCIONES RECOMENDADAS:\n${summary.actionItems
            .map((a) => `- [${a.priority}] ${a.action} (${a.owner})`)
            .join('\n')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
  }, [summary, scopeTitle, plantelLabel, totalResponses, globalAverage, scaleMax]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Resumen Ejecutivo IA de Evaluaciones"
      subtitle={`${scopeTitle} · ${plantelLabel} · ${totalResponses} respuesta(s) · Promedio ${globalAverage}/${scaleMax}`}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-violet-50/70 border border-violet-200 p-3.5">
          <div className="text-xs text-slate-700">
            Analiza automáticamente <strong>{questionStats.length}</strong> pregunta(s) y{' '}
            <strong>{openComments.length}</strong> comentario(s) abierto(s) para sintetizar
            aciertos, mejoras y acciones concretas.
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading || totalResponses === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white px-4 py-2 text-xs font-extrabold shadow-sm shrink-0"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : summary ? (
              <RefreshCw className="h-4 w-4" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>
              {loading
                ? 'Sintetizando respuestas...'
                : summary
                ? 'Volver a generar'
                : 'Generar Resumen con Gemini'}
            </span>
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {summary && (
          <div className="space-y-3">
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2 shadow-sm">
              <div className="text-[11px] font-black uppercase tracking-wider text-violet-700">
                Conclusión Ejecutiva
              </div>
              <h4 className="text-base font-black text-slate-900">{summary.headline}</h4>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                {summary.overallAssessment}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-black uppercase text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>Aciertos clave</span>
                </div>
                <ul className="space-y-1.5 text-xs text-emerald-950">
                  {(summary.strengths || []).map((s, idx) => (
                    <li key={idx}>• {s}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-black uppercase text-amber-900">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <span>Áreas de oportunidad</span>
                </div>
                <ul className="space-y-1.5 text-xs text-amber-950">
                  {(summary.improvements || []).map((s, idx) => (
                    <li key={idx}>• {s}</li>
                  ))}
                </ul>
              </div>
            </div>

            {summary.notableQuotes?.length > 0 && (
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-black uppercase text-slate-700">
                  <Quote className="h-4 w-4 text-pastoral" />
                  <span>Voces representativas</span>
                </div>
                <div className="space-y-1.5">
                  {summary.notableQuotes.map((q, idx) => (
                    <blockquote
                      key={idx}
                      className="text-xs italic text-slate-700 border-l-2 border-pastoral/40 pl-3"
                    >
                      &ldquo;{q}&rdquo;
                    </blockquote>
                  ))}
                </div>
              </div>
            )}

            {summary.actionItems?.length > 0 && (
              <div className="rounded-2xl bg-indigo-50/50 border border-indigo-200 p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-black uppercase text-pastoral-deep">
                  <ListChecks className="h-4 w-4 text-pastoral" />
                  <span>Acciones recomendadas</span>
                </div>
                <div className="space-y-1.5">
                  {summary.actionItems.map((a, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white border border-indigo-100 px-3 py-2 text-xs"
                    >
                      <span className="font-bold text-slate-800">{a.action}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] text-slate-500">{a.owner}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                            a.priority === 'Alta'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-sky-100 text-sky-800'
                          }`}
                        >
                          {a.priority}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  downloadDocxFile({
                    fileName: `resumen-evaluacion-${plantelLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.docx`,
                    title: `Resumen Ejecutivo · ${scopeTitle}`,
                    subtitle: `${plantelLabel} · ${totalResponses} respuesta(s) · Promedio ${globalAverage}/${scaleMax}`,
                    sections: [
                      {
                        heading: summary.headline || 'Conclusión Ejecutiva',
                        text: summary.overallAssessment,
                      },
                      summary.strengths?.length
                        ? { heading: 'Aciertos Clave', bullets: summary.strengths }
                        : null,
                      summary.improvements?.length
                        ? { heading: 'Áreas de Oportunidad', bullets: summary.improvements }
                        : null,
                      summary.notableQuotes?.length
                        ? { heading: 'Voces Representativas', bullets: summary.notableQuotes }
                        : null,
                      summary.actionItems?.length
                        ? {
                            heading: 'Acciones Recomendadas',
                            table: {
                              headers: ['Acción', 'Responsable', 'Prioridad'],
                              colWidths: [6080, 2500, 1500],
                              rows: summary.actionItems.map((a) => [a.action, a.owner, a.priority]),
                            },
                          }
                        : null,
                    ].filter(Boolean),
                  });
                  onToast?.('Resumen exportado a Word (.docx)', 'success');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 px-3.5 py-2 text-xs font-extrabold"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Exportar a Word (.docx)</span>
              </button>
              {summary.whatsappSummary && (
                <button
                  type="button"
                  onClick={() =>
                    copyText('wa', summary.whatsappSummary, 'Versión WhatsApp copiada')
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-extrabold"
                >
                  {copiedKey === 'wa' ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedKey === 'wa' ? 'Copiado' : 'Copiar para WhatsApp'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  copyText('full', fullCopyText, 'Resumen completo copiado al portapapeles')
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white px-4 py-2 text-xs font-extrabold"
              >
                {copiedKey === 'full' ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedKey === 'full' ? 'Copiado' : 'Copiar informe completo'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Alternativa manual prompt/JSON */}
        <div className="pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={() => setShowManualBox((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800"
          >
            {showManualBox ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
            <span>Usar copiando prompt manualmente</span>
          </button>
          {showManualBox && (
            <div className="mt-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-600">
                  Copia el prompt, úsalo en Gemini y pega aquí el JSON resultante:
                </span>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="inline-flex items-center gap-1 rounded-xl bg-white border border-slate-300 px-3 py-1 text-xs font-bold"
                >
                  {copiedKey === 'prompt' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedKey === 'prompt' ? 'Copiado' : 'Copiar prompt'}</span>
                </button>
              </div>
              <textarea
                rows={3}
                value={manualJson}
                onChange={(e) => setManualJson(e.target.value)}
                placeholder="Pega aquí la respuesta JSON..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-mono"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleParseManual}
                  className="rounded-xl bg-slate-800 text-white px-3.5 py-1.5 text-xs font-extrabold"
                >
                  Cargar JSON
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
