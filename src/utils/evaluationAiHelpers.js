// Utilidades y constructor de prompt para el Resumen Ejecutivo con IA de Evaluaciones

function parseJsonSafe(raw) {
  if (raw && typeof raw === 'object') return raw;
  const cleaned = String(raw || '')
    .replace(/^\s*```json\s*/i, '')
    .replace(/^\s*```\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  const slice = start !== -1 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  return JSON.parse(slice);
}

export function buildEvaluationSummaryPrompt({
  scopeTitle = 'Evaluación Pastoral',
  plantelLabel = 'Todos los planteles',
  totalResponses = 0,
  globalAverage = 0,
  scaleMax = 5,
  audienceBreakdown = [],
  questionStats = [],
  openComments = [],
} = {}) {
  const audienceText = (audienceBreakdown || [])
    .map((a) => `- ${a.audience || a.label}: ${a.count} respuesta(s)`)
    .join('\n');

  const questionsText = (questionStats || [])
    .slice(0, 25)
    .map(
      (q, i) =>
        `${i + 1}. "${q.text}" -> Promedio: ${q.average || 0}/${q.scaleMax || scaleMax} (${
          q.count || 0
        } resp.)`
    )
    .join('\n');

  const commentsText = (openComments || [])
    .slice(0, 60)
    .map(
      (c, i) =>
        `${i + 1}. [${c.audience || 'Participante'} · ${c.plantel || 'General'}] "${String(
          c.text || ''
        )
          .replace(/\s+/g, ' ')
          .trim()}"`
    )
    .join('\n');

  return [
    'Eres un asesor experto en evaluación pastoral educativa de ESFER Salesianos Chihuahua.',
    'Genera un Resumen Ejecutivo claro, honesto, constructivo y útil para la reunión mensual del Equipo de Pastoral y Dirección.',
    '',
    'DATOS CUANTITATIVOS:',
    `- Actividad / alcance evaluado: ${scopeTitle}`,
    `- Plantel: ${plantelLabel}`,
    `- Total de respuestas: ${totalResponses}`,
    `- Promedio general: ${globalAverage} / ${scaleMax}`,
    audienceText ? `\nDISTRIBUCIÓN POR PÚBLICO:\n${audienceText}` : '',
    questionsText ? `\nRESULTADOS POR PREGUNTA:\n${questionsText}` : '',
    commentsText ? `\nCOMENTARIOS ABIERTOS DE PARTICIPANTES:\n${commentsText}` : '',
    '',
    'DEVUELVE ÚNICAMENTE UN OBJETO JSON VÁLIDO CON ESTA ESTRUCTURA:',
    '{',
    '  "headline": "Titular ejecutivo de 1 línea con el balance general",',
    '  "overallAssessment": "Párrafo ejecutivo de 3-4 líneas resumiendo la percepción general, fortalezas y clima vivido",',
    '  "strengths": ["Acierto clave 1 con respaldo de datos/comentarios", "Acierto 2", "Acierto 3"],',
    '  "improvements": ["Área de oportunidad 1 concreta", "Área de oportunidad 2", "Área de oportunidad 3"],',
    '  "notableQuotes": ["Cita textual breve y representativa 1", "Cita textual 2"],',
    '  "actionItems": [',
    '    { "action": "Acción concreta para la próxima edición o seguimiento", "owner": "Responsable sugerido", "priority": "Alta | Media" }',
    '  ],',
    '  "whatsappSummary": "Versión corta lista para compartir al equipo por WhatsApp"',
    '}',
  ]
    .filter(Boolean)
    .join('\n');
}

export function normalizeEvaluationSummaryResult(raw) {
  const obj = parseJsonSafe(raw);
  return {
    headline: String(obj.headline || 'Resumen Ejecutivo de Evaluación').trim(),
    overallAssessment: String(obj.overallAssessment || '').trim(),
    strengths: Array.isArray(obj.strengths) ? obj.strengths.map((s) => String(s || '').trim()).filter(Boolean) : [],
    improvements: Array.isArray(obj.improvements)
      ? obj.improvements.map((s) => String(s || '').trim()).filter(Boolean)
      : [],
    notableQuotes: Array.isArray(obj.notableQuotes)
      ? obj.notableQuotes.map((s) => String(s || '').trim()).filter(Boolean)
      : [],
    actionItems: Array.isArray(obj.actionItems)
      ? obj.actionItems
          .map((a) => ({
            action: String(a?.action || '').trim(),
            owner: String(a?.owner || 'Equipo Pastoral').trim(),
            priority: a?.priority === 'Alta' ? 'Alta' : 'Media',
          }))
          .filter((a) => a.action)
      : [],
    whatsappSummary: String(obj.whatsappSummary || '').trim(),
  };
}
