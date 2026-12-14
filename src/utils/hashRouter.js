export function parseEvaluationHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  if (!rawHash.toLowerCase().startsWith('#evaluar=')) return null;
  const params = new URLSearchParams(rawHash.slice(1));
  const eventId = (params.get('evaluar') || '').trim().replace(/[.,;!?]+$/, '');
  if (!eventId) return null;
  return {
    eventId,
    templateId: (params.get('plantilla') || '').trim(),
    audience: (params.get('destinatario') || '').trim(),
  };
}

export function parseRegistrationHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  if (!rawHash.toLowerCase().startsWith('#registro=')) return null;
  const params = new URLSearchParams(rawHash.slice(1));
  const eventId = (params.get('registro') || '').trim().replace(/[.,;!?]+$/, '');
  if (!eventId) return null;
  return { eventId };
}

export function parseStudyHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  if (!rawHash.toLowerCase().startsWith('#estudio=')) return null;
  const params = new URLSearchParams(rawHash.slice(1));
  const studyId = (params.get('estudio') || '').trim().replace(/[.,;!?]+$/, '');
  if (!studyId) return null;
  return { studyId };
}

export function parseMjsDirectoryHash() {
  if (typeof window === 'undefined') return false;
  const rawHash = (window.location.hash || '').trim().toLowerCase();
  return rawHash.startsWith('#directorio-mjs');
}

export function parseMjsStudyHash() {
  if (typeof window === 'undefined') return false;
  const rawHash = (window.location.hash || '').trim().toLowerCase();
  return rawHash.startsWith('#estudio-mjs');
}

export function parseGateHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  if (!rawHash.toLowerCase().startsWith('#puerta=')) return null;
  const params = new URLSearchParams(rawHash.slice(1));
  const eventId = (params.get('puerta') || '').trim().replace(/[.,;!?]+$/, '');
  if (!eventId) return null;
  return { eventId };
}

export function parsePassHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  if (!rawHash.toLowerCase().startsWith('#pase=')) return null;
  const params = new URLSearchParams(rawHash.slice(1));
  const regId = (params.get('pase') || '').trim().replace(/[.,;!?]+$/, '');
  if (!regId) return null;
  return { regId };
}

export function parseTransportPermitHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  const low = rawHash.toLowerCase();
  if (!low.startsWith('#permiso-traslado')) return null;
  const params = new URLSearchParams(rawHash.slice(1));
  const campaignId = (params.get('permiso-traslado') || '').trim() || 'semana-cultural';
  const prefill = {
    reg: (params.get('reg') || '').trim(),
    n: (params.get('n') || '').trim(),
    a: (params.get('a') || '').trim(),
    p: (params.get('p') || '').trim(),
    g: (params.get('g') || '').trim(),
    t: (params.get('t') || '').trim(),
    prof: (params.get('prof') || '').trim(),
    alg: (params.get('alg') || '').trim(),
    ec: (params.get('ec') || '').trim(),
    ep: (params.get('ep') || '').trim(),
  };
  return { campaignId, prefill };
}

export function parseTransportGateHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  const low = rawHash.toLowerCase();
  if (!low.startsWith('#puerta-traslado')) return null;
  const eqIdx = rawHash.indexOf('=');
  const campaignId =
    eqIdx >= 0 ? decodeURIComponent(rawHash.slice(eqIdx + 1).trim()) : 'semana-cultural';
  return { campaignId: campaignId || 'semana-cultural' };
}

export function parseFamilyGuideHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  const low = rawHash.toLowerCase();
  if (!low.startsWith('#guia-familias')) return null;
  const eqIdx = rawHash.indexOf('=');
  const campaignId =
    eqIdx >= 0 ? decodeURIComponent(rawHash.slice(eqIdx + 1).trim()) : 'semana-cultural';
  return { campaignId: campaignId || 'semana-cultural' };
}

export function parseMyPassesHash() {
  if (typeof window === 'undefined') return false;
  const rawHash = (window.location.hash || '').trim().toLowerCase();
  return rawHash.startsWith('#mis-pases');
}

export function parseUniversalGateHash() {
  if (typeof window === 'undefined') return false;
  const rawHash = (window.location.hash || '').trim().toLowerCase();
  return rawHash === '#puerta' || rawHash === '#escaner';
}

export function parseManifestGateHash() {
  if (typeof window === 'undefined') return null;
  const rawHash = (window.location.hash || '').trim();
  const match = rawHash.match(/^#\/?puerta\/([A-Za-z0-9_-]{16,})\/?$/);
  if (!match || !match[1]) return null;
  return { token: match[1] };
}

export function parseAllHashRoutes() {
  return {
    evalRoute: parseEvaluationHash(),
    regRoute: parseRegistrationHash(),
    studyRoute: parseStudyHash(),
    gateRoute: parseGateHash(),
    passRoute: parsePassHash(),
    transportPermitRoute: parseTransportPermitHash(),
    transportGateRoute: parseTransportGateHash(),
    familyGuideRoute: parseFamilyGuideHash(),
    manifestGateRoute: parseManifestGateHash(),
    isMjsDirectory: parseMjsDirectoryHash(),
    isMjsStudy: parseMjsStudyHash(),
    isMyPasses: parseMyPassesHash(),
    isUniversalGate: parseUniversalGateHash(),
  };
}

export function resolveInitialMode(routes = parseAllHashRoutes()) {
  if (routes.evalRoute) return 'evaluate';
  if (routes.regRoute) return 'register';
  if (routes.studyRoute) return 'study';
  if (routes.isMjsDirectory) return 'mjs-directory';
  if (routes.isMjsStudy) return 'mjs-study';
  if (routes.manifestGateRoute) return 'manifest-gate';
  if (routes.gateRoute) return 'gate-scanner';
  if (routes.passRoute) return 'view-pass';
  if (routes.transportPermitRoute) return 'transport-permit';
  if (routes.transportGateRoute) return 'transport-gate';
  if (routes.familyGuideRoute) return 'family-guide';
  if (routes.isMyPasses) return 'my-passes';
  if (routes.isUniversalGate) return 'universal-gate';
  if (typeof window !== 'undefined') {
    const hash = window.location.hash.toLowerCase();
    const params = new URLSearchParams(window.location.search);
    if (hash === '#visor' || params.get('visor') === '1') {
      return 'public';
    }
  }
  return 'gate';
}
