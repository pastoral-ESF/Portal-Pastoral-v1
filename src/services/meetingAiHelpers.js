// Utilidades y prompts de IA (Gemini 3.8 Flash vía Google Apps Script) para Reuniones y Minutas de Pastoral

export const APPS_SCRIPT_MEETING_SNIPPET = `// =========================================================================
// SOPORTE DE AUDIO Y MINUTAS DE REUNIONES EN GOOGLE APPS SCRIPT
// Requiere GEMINI_API_KEY en Propiedades de la secuencia de comandos
// (y la función discoverGeminiFlashModels_ ya incluida).
//
// Dentro de doPost(e), agrega:
//   if (action === 'transcribeMeetingAudio') {
//     return jsonResponse(handleTranscribeMeetingAudio_(data));
//   }
//   if (action === 'generateMeetingMinutes') {
//     return jsonResponse(handleGenerateMeetingMinutes_(data));
//   }
// =========================================================================

function callGeminiWithFallback_(apiKey, contents, generationConfig) {
  var models = ['gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-flash-latest'];
  var discovered = false;
  var lastError = 'No se pudo obtener respuesta de Gemini.';

  for (var i = 0; i < models.length; i++) {
    var model = models[i];
    var endpoint =
      'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) +
      ':generateContent';

    var res = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': apiKey },
      payload: JSON.stringify({
        contents: contents,
        generationConfig: generationConfig || { temperature: 0.4 }
      }),
      muteHttpExceptions: true
    });

    var code = res.getResponseCode();
    var bodyText = res.getContentText();
    if (code >= 200 && code < 300) {
      var json = JSON.parse(bodyText);
      var raw =
        (json &&
          json.candidates &&
          json.candidates[0] &&
          json.candidates[0].content &&
          json.candidates[0].content.parts &&
          json.candidates[0].content.parts[0] &&
          json.candidates[0].content.parts[0].text) ||
        '';
      return { ok: true, model: model, text: String(raw || '').trim() };
    }

    lastError = 'Gemini HTTP ' + code + ': ' + bodyText.slice(0, 250);
    if (code === 404 && !discovered && i === models.length - 1) {
      discovered = true;
      var extra = discoverGeminiFlashModels_(apiKey);
      for (var j = 0; j < extra.length; j++) {
        if (models.indexOf(extra[j]) === -1) models.push(extra[j]);
      }
    } else if (code !== 404) {
      break;
    }
  }

  return { ok: false, error: lastError };
}

function handleTranscribeMeetingAudio_(data) {
  var props = PropertiesService.getScriptProperties();
  var apiKey = String(props.getProperty('GEMINI_API_KEY') || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      error: 'Falta configurar GEMINI_API_KEY en Propiedades de la secuencia de comandos.'
    };
  }

  var audioBase64 = String((data && data.audioBase64) || '').trim();
  var mimeType = String((data && data.mimeType) || 'audio/webm').split(';')[0].trim() || 'audio/webm';
  var blockIndex = Number((data && data.blockIndex) || 1);
  var meetingTitle = String((data && data.meetingTitle) || 'Reunión de Pastoral').trim();

  if (!audioBase64) {
    return { ok: false, error: 'Falta el bloque de audio para transcribir.' };
  }

  var prompt =
    'Transcribe en español de México este audio presencial correspondiente al bloque #' +
    blockIndex +
    ' de la reunión "' +
    meetingTitle +
    '" del Departamento de Pastoral (ESFER Salesianos Chihuahua). ' +
    'Separa por párrafos claros según cambios de tema o intervención (sin inventar datos ni nombres que no se escuchen). ' +
    'Si hay frases poco audibles, indícalo brevemente con [inaudible]. Devuelve solo la transcripción limpia en texto plano.';

  var contents = [
    {
      role: 'user',
      parts: [
        { text: prompt },
        { inlineData: { mimeType: mimeType, data: audioBase64 } }
      ]
    }
  ];

  var out = callGeminiWithFallback_(apiKey, contents, { temperature: 0.2 });
  if (!out.ok) return out;
  return { ok: true, model: out.model, transcript: out.text };
}

function handleGenerateMeetingMinutes_(data) {
  var props = PropertiesService.getScriptProperties();
  var apiKey = String(props.getProperty('GEMINI_API_KEY') || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      error: 'Falta configurar GEMINI_API_KEY en Propiedades de la secuencia de comandos.'
    };
  }

  var prompt = String((data && data.prompt) || '').trim();
  if (!prompt) {
    return { ok: false, error: 'Falta el prompt para generar la minuta y presentación.' };
  }

  var out = callGeminiWithFallback_(
    apiKey,
    [{ role: 'user', parts: [{ text: prompt }] }],
    { temperature: 0.45, responseMimeType: 'application/json' }
  );
  if (!out.ok) return out;

  var clean = String(out.text || '')
    .replace(/^\\s*\`\`\`json\\s*/i, '')
    .replace(/^\\s*\`\`\`\\s*/i, '')
    .replace(/\\s*\`\`\`\\s*$/i, '')
    .trim();
  var result = JSON.parse(clean);
  return { ok: true, model: out.model, result: result };
}`;

export function buildMeetingMinutesPrompt(minute = {}) {
  const attendeesList = [
    ...(Array.isArray(minute.attendees) ? minute.attendees : []),
    minute.customAttendees || '',
  ]
    .filter(Boolean)
    .join(', ');

  const agendaLines = (Array.isArray(minute.agendaPoints) ? minute.agendaPoints : [])
    .map((pt, i) => {
      const meta = [pt.date, pt.plantel].filter(Boolean).join(' · ');
      return `${i + 1}. [${pt.sourceType || 'manual'}] ${pt.title}${meta ? ` (${meta})` : ''}${
        pt.notes ? ` — Notas: ${pt.notes}` : ''
      }`;
    })
    .join('\n');

  return [
    'Eres el secretario ejecutivo del Departamento de Pastoral de ESFER Salesianos Chihuahua.',
    'Tu tarea es redactar una MINUTA clara, profesional y accionable de la reunión del equipo, además de preparar diapositivas concisas para presentar los resultados al equipo.',
    '',
    'DATOS DE LA REUNIÓN:',
    `- Título: ${minute.title || 'Reunión Mensual de Pastoral'}`,
    `- Fecha: ${minute.date || ''} (${minute.startTime || ''} - ${minute.endTime || ''})`,
    `- Plantel / Sede: ${minute.plantel || 'General'} · Lugar: ${minute.location || 'Pastoral'}`,
    `- Asistentes: ${attendeesList || 'Equipo Pastoral'}`,
    '',
    agendaLines ? `ORDEN DEL DÍA / EVENTOS DEL CALENDARIO REVISADOS:\n${agendaLines}` : '',
    minute.manualNotes ? `APUNTES MANUALES:\n${minute.manualNotes}` : '',
    minute.needsText ? `NECESIDADES REGISTRADAS:\n${minute.needsText}` : '',
    minute.transcriptText ? `TRANSCRIPCIÓN DE LA REUNIÓN:\n${minute.transcriptText}` : '',
    '',
    'DEVUELVE EXCLUSIVAMENTE UN OBJETO JSON VÁLIDO (sin markdown) CON ESTA ESTRUCTURA:',
    '{',
    '  "executiveSummary": "Resumen ejecutivo claro en 1 o 2 párrafos con lo más relevante decidido",',
    '  "keyTopics": ["Tema clave 1 resumido en 1 línea", "Tema clave 2..."],',
    '  "agreements": [',
    '    {',
    '      "title": "Acción o acuerdo concreto en infinitivo o imperativo claro",',
    '      "responsible": "Persona o área responsable (si no se mencionó, pon Equipo Pastoral)",',
    '      "dueDate": "YYYY-MM-DD si se mencionó fecha, o cadena vacía",',
    '      "plantel": "General | Glandorff | Kennedy | Cordilleras"',
    '    }',
    '  ],',
    '  "needsText": "Resumen organizado de necesidades de material, logística, personal o presupuesto",',
    '  "nextMeetingFocus": "Puntos clave a retomar en la próxima reunión mensual",',
    '  "slides": [',
    '    {',
    '      "badge": "RESUMEN | AGENDA Y EVENTOS | TEMAS CLAVE | ACUERDOS | NECESIDADES | SIGUIENTE PASO",',
    '      "title": "Título corto y claro de la diapositiva",',
    '      "subtitle": "Subtítulo breve opcional",',
    '      "bullets": ["Viñeta concisa max 18 palabras", "Viñeta 2", "Viñeta 3"],',
    '      "highlight": "Dato o fecha destacada (opcional)"',
    '    }',
    '  ]',
    '}',
    '',
    'Genera entre 4 y 7 diapositivas ordenadas lógicamente para proyectar ante el equipo.',
  ]
    .filter(Boolean)
    .join('\n');
}

export function normalizeMeetingAiResult(rawInput) {
  let obj = rawInput;
  if (typeof rawInput === 'string') {
    const cleaned = rawInput
      .replace(/^\s*```json\s*/i, '')
      .replace(/^\s*```\s*/i, '')
      .replace(/\s*```\s*$/i, '')
      .trim();
    const first = cleaned.indexOf('{');
    const last = cleaned.lastIndexOf('}');
    obj = JSON.parse(first !== -1 && last > first ? cleaned.slice(first, last + 1) : cleaned);
  }
  if (!obj || typeof obj !== 'object') {
    throw new Error('La respuesta de IA no tiene el formato JSON esperado.');
  }

  const keyTopics = Array.isArray(obj.keyTopics)
    ? obj.keyTopics.map((t) => String(t || '').trim()).filter(Boolean)
    : [];

  const agreements = (Array.isArray(obj.agreements) ? obj.agreements : [])
    .map((a, idx) => ({
      id: `agr-ai-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      title: String(a?.title || '').trim(),
      responsible: String(a?.responsible || 'Equipo Pastoral').trim(),
      dueDate: String(a?.dueDate || '').trim(),
      plantel: String(a?.plantel || 'General').trim() || 'General',
      sentToTasks: false,
      taskId: '',
    }))
    .filter((a) => a.title);

  const slides = (Array.isArray(obj.slides) ? obj.slides : [])
    .map((s, idx) => ({
      id: `sld-ai-${Date.now()}-${idx}`,
      badge: String(s?.badge || 'REUNIÓN PASTORAL').trim(),
      title: String(s?.title || '').trim(),
      subtitle: String(s?.subtitle || '').trim(),
      bullets: Array.isArray(s?.bullets)
        ? s.bullets.map((b) => String(b || '').trim()).filter(Boolean)
        : [],
      highlight: String(s?.highlight || '').trim(),
    }))
    .filter((s) => s.title || s.bullets.length > 0);

  return {
    executiveSummary: String(obj.executiveSummary || '').trim(),
    keyTopics,
    agreements,
    needsText: String(obj.needsText || '').trim(),
    nextMeetingFocus: String(obj.nextMeetingFocus || '').trim(),
    slides,
  };
}

export function buildFallbackSlidesFromMinute(minute = {}) {
  const slides = [];
  const attendeesText = [
    ...(Array.isArray(minute.attendees) ? minute.attendees : []),
    minute.customAttendees || '',
  ]
    .filter(Boolean)
    .join(', ');

  slides.push({
    id: 'cover',
    badge: 'REUNIÓN PASTORAL · ESFER',
    title: minute.title || 'Reunión Mensual de Pastoral',
    subtitle: [minute.date, minute.startTime ? `${minute.startTime} hrs` : '', minute.location]
      .filter(Boolean)
      .join(' · '),
    bullets: [
      `Sede / Plantel: ${minute.plantel || 'General'}`,
      attendeesText ? `Participantes: ${attendeesText}` : 'Equipo de Pastoral ESFER Salesianos',
      minute.executiveSummary ? minute.executiveSummary.slice(0, 180) : '',
    ].filter(Boolean),
    highlight: minute.nextMeetingDate ? `Próxima reunión: ${minute.nextMeetingDate}` : '',
  });

  const agenda = Array.isArray(minute.agendaPoints) ? minute.agendaPoints : [];
  if (agenda.length > 0) {
    for (let i = 0; i < agenda.length; i += 5) {
      const slice = agenda.slice(i, i + 5);
      slides.push({
        id: `agenda-${i}`,
        badge: 'AGENDA Y CALENDARIO',
        title: i === 0 ? 'Puntos y Eventos a Revisar' : 'Continuación de Agenda',
        subtitle: `${agenda.length} punto(s) en la orden del día`,
        bullets: slice.map(
          (pt) =>
            `${pt.title}${pt.date ? ` (${pt.date})` : ''}${pt.plantel ? ` · ${pt.plantel}` : ''}`
        ),
        highlight: '',
      });
    }
  }

  if (Array.isArray(minute.keyTopics) && minute.keyTopics.length > 0) {
    slides.push({
      id: 'topics',
      badge: 'TEMAS CLAVE',
      title: 'Síntesis de lo Conversado',
      subtitle: '',
      bullets: minute.keyTopics.slice(0, 6),
      highlight: '',
    });
  }

  const agreements = Array.isArray(minute.agreements) ? minute.agreements : [];
  if (agreements.length > 0) {
    slides.push({
      id: 'agreements',
      badge: 'ACUERDOS Y COMPROMISOS',
      title: 'Acciones Acordadas',
      subtitle: `${agreements.length} compromiso(s) del equipo`,
      bullets: agreements
        .slice(0, 6)
        .map(
          (a) =>
            `${a.title} — ${a.responsible || 'Equipo'}${a.dueDate ? ` (Fecha: ${a.dueDate})` : ''}`
        ),
      highlight: '',
    });
  }

  if (minute.needsText?.trim() || minute.nextMeetingFocus?.trim()) {
    const bullets = [];
    if (minute.needsText?.trim()) {
      minute.needsText
        .split(/\r?\n/)
        .map((s) => s.replace(/^[-•*]\s*/, '').trim())
        .filter(Boolean)
        .slice(0, 4)
        .forEach((b) => bullets.push(`Necesidad: ${b}`));
    }
    if (minute.nextMeetingFocus?.trim()) {
      bullets.push(`Próxima junta: ${minute.nextMeetingFocus.trim()}`);
    }
    slides.push({
      id: 'needs-next',
      badge: 'NECESIDADES Y SEGUIMIENTO',
      title: 'Recursos y Próxima Reunión',
      subtitle: '',
      bullets,
      highlight: minute.nextMeetingDate ? `Fecha tentativa: ${minute.nextMeetingDate}` : '',
    });
  }

  return slides;
}
