import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Star,
  CheckCircle2,
  Send,
  Lock,
  Sparkles,
  Calendar,
  MapPin,
  Users,
  ArrowLeft,
  ArrowRight,
  Layers,
  PauseCircle,
} from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import { evaluationService } from '../../services/evaluationService';
import { authService } from '../../services/authService';

const RATING_LABELS = {
  1: 'Muy bajo',
  2: 'Regular',
  3: 'Bueno',
  4: 'Muy bueno',
  5: 'Excelente',
};

const MATURITY_OPTIONS = [
  {
    value: 1,
    code: '1',
    title: 'No se realizó',
    description: 'No se llevó a cabo o no lo percibí',
  },
  {
    value: 2,
    code: '2',
    title: 'En proceso',
    description: 'Se hizo de forma parcial o aislada',
  },
  {
    value: 3,
    code: '3',
    title: 'Cumplida',
    description: 'Se realizó de manera constante y adecuada',
  },
  {
    value: 4,
    code: '4',
    title: 'Consolidada',
    description: 'Se cumplió y generó impacto positivo visible',
  },
  {
    value: 'N/A',
    code: 'N/A',
    title: 'No sé / No me enteré',
    description: 'No tengo información suficiente o no participé en este punto',
  },
];

const EDUCATIONAL_LEVEL_OPTIONS = [
  'Preescolar',
  'Primaria',
  'Secundaria',
  'Preparatoria',
  'Universitario / Profesionista',
  'General / Transversal',
];

const MJS_ASSOCIATION_OPTIONS = [
  'ads (Amigos de Domingo Savio)',
  'PDB (Pandillas Don Bosco)',
  'Acólitos',
  'Coros',
  'Realsa',
  'Grumis',
  'Forofos',
  'ECOS',
  'CJDB',
  'Invitado / Aún no pertenezco',
];

function isOrganizerAudience(audience = '') {
  return /organizador|logística|logistica/i.test(String(audience || ''));
}

function normMatch(a = '', b = '') {
  return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
}

/**
 * Normaliza una plantilla v1 (questions: [...]) o v2 (sections: [...])
 * a un arreglo uniforme de secciones.
 */
function normalizeTemplateSections(tpl) {
  if (!tpl) return [];
  if (Array.isArray(tpl.sections) && tpl.sections.length > 0) {
    return tpl.sections.map((sec, idx) => ({
      id: sec.id || `sec-${idx + 1}`,
      title: sec.title || '',
      objective: sec.objective || '',
      questions: Array.isArray(sec.questions) ? sec.questions : [],
    }));
  }
  return [
    {
      id: 'sec-default',
      title: '',
      objective: '',
      questions: Array.isArray(tpl.questions) ? tpl.questions : [],
    },
  ];
}

function getQuestionDisplayText(question, template, audience) {
  if (
    question?.friendlyText &&
    Array.isArray(template?.friendlyAudiences) &&
    template.friendlyAudiences.some((aud) => normMatch(aud, audience))
  ) {
    return question.friendlyText;
  }
  return question?.text || '';
}

const RESPONDENT_PLANTEL_OPTIONS = [
  'Glandorff',
  'Kennedy',
  'Cordilleras',
  'TSJB (Templo San Juan Bosco)',
  'Otro / Invitado',
];

export function PublicEvaluationView({
  event,
  config,
  templates = [],
  preselectedTemplateId = '',
  preselectedAudience = '',
  currentUser = null,
  onAuthenticatedUser,
  syncing = false,
}) {
  const activeTemplates = useMemo(() => {
    const ids = config?.templateIds || [];
    return templates.filter((t) => ids.includes(t.id));
  }, [config, templates]);

  const enabledAudiences = useMemo(() => {
    if (Array.isArray(config?.audiences) && config.audiences.length > 0) {
      return config.audiences;
    }
    return [];
  }, [config]);

  // En el selector público universal, ocultamos "Equipo Organizador" a quienes no han iniciado sesión
  const visibleAudiences = useMemo(() => {
    if (currentUser) return enabledAudiences;
    return enabledAudiences.filter((aud) => !isOrganizerAudience(aud));
  }, [enabledAudiences, currentUser]);

  const draftStorageKey = event?.id ? `portal_pastoral_eval_draft_${event.id}` : '';
  const initialDraft = useMemo(() => {
    if (!draftStorageKey || typeof window === 'undefined') return null;
    try {
      const raw = window.sessionStorage.getItem(draftStorageKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, [draftStorageKey]);

  const [selectedAudience, setSelectedAudience] = useState(() => {
    if (preselectedAudience) return preselectedAudience;
    if (initialDraft?.selectedAudience) return initialDraft.selectedAudience;
    if (visibleAudiences.length === 1) return visibleAudiences[0];
    return '';
  });

  const [selectedTemplateId, setSelectedTemplateId] = useState(() => {
    if (preselectedTemplateId && activeTemplates.some((t) => t.id === preselectedTemplateId)) {
      return preselectedTemplateId;
    }
    if (
      initialDraft?.selectedTemplateId &&
      activeTemplates.some((t) => t.id === initialDraft.selectedTemplateId)
    ) {
      return initialDraft.selectedTemplateId;
    }
    if (activeTemplates.length === 1) return activeTemplates[0].id;
    return '';
  });

  const [answersMap, setAnswersMap] = useState(() => initialDraft?.answersMap || {});
  const [respondentPlantel, setRespondentPlantel] = useState(
    () => initialDraft?.respondentPlantel || ''
  );
  const [respondentLevel, setRespondentLevel] = useState(
    () => initialDraft?.respondentLevel || ''
  );
  const [participatesMjs, setParticipatesMjs] = useState(
    () => initialDraft?.participatesMjs || ''
  ); // 'Sí' | 'No' (para modo condicional en PEPSAL)
  const [respondentMjsGroup, setRespondentMjsGroup] = useState(
    () => initialDraft?.respondentMjsGroup || ''
  );
  const [stepIndex, setStepIndex] = useState(() => Number(initialDraft?.stepIndex || 0));
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [closeHint, setCloseHint] = useState(false);
  const [error, setError] = useState('');

  // Login interno cuando se accede al formulario de Equipo Organizador sin sesión
  const [orgEmail, setOrgEmail] = useState('');
  const [orgPassword, setOrgPassword] = useState('');
  const [orgAuthLoading, setOrgAuthLoading] = useState(false);
  const [orgAuthError, setOrgAuthError] = useState('');

  const audienceTemplateMap = config?.audienceTemplateMap || {};

  const selectedTemplate = useMemo(() => {
    if (selectedTemplateId) {
      const explicit = templates.find((t) => t.id === selectedTemplateId);
      if (explicit) return explicit;
    }
    if (selectedAudience && audienceTemplateMap[selectedAudience]) {
      const mapped = templates.find((t) => t.id === audienceTemplateMap[selectedAudience]);
      if (mapped) return mapped;
    }
    if (activeTemplates.length === 1) return activeTemplates[0];
    return null;
  }, [activeTemplates, audienceTemplateMap, selectedAudience, selectedTemplateId, templates]);

  const isSalesianoAudience = normMatch(selectedAudience, 'Salesiano');
  const skipLevelForAudience =
    isSalesianoAudience ||
    normMatch(selectedAudience, 'Personal administrativo') ||
    normMatch(selectedAudience, 'Personal de planta física');

  const shouldAskPlantel = isSalesianoAudience
    ? false
    : typeof config?.askPlantel === 'boolean'
    ? config.askPlantel
    : !['Glandorff', 'Kennedy', 'Cordilleras'].includes(String(event?.plantel || 'General'));

  const shouldAskLevel = skipLevelForAudience
    ? false
    : Boolean(config?.askLevel || selectedTemplate?.askLevel);
  const shouldAskMjsDirect = Boolean(config?.askMjsGroup || selectedTemplate?.askMjsGroup);
  const shouldAskMjsConditional = Boolean(
    !shouldAskMjsDirect &&
      Array.isArray(selectedTemplate?.askMjsGroupForAudiences) &&
      selectedTemplate.askMjsGroupForAudiences.some((aud) => normMatch(aud, selectedAudience))
  );
  const shouldAskMjsGroup = shouldAskMjsDirect || shouldAskMjsConditional;
  const isPepsalEvaluation = useMemo(
    () =>
      selectedTemplate?.id === 'tpl-pepsal-2627' ||
      activeTemplates.some((t) => t.id === 'tpl-pepsal-2627'),
    [activeTemplates, selectedTemplate]
  );

  const plantelOptions = useMemo(() => {
    if (
      normMatch(selectedAudience, 'Agente de Pastoral') ||
      normMatch(selectedAudience, 'Personal administrativo')
    ) {
      return [
        'Glandorff',
        'Kennedy',
        'Cordilleras',
        'TSJB (Templo San Juan Bosco)',
        'General / Transversal',
        'Otro / Invitado',
      ];
    }
    return RESPONDENT_PLANTEL_OPTIONS;
  }, [selectedAudience]);

  useEffect(() => {
    if (respondentPlantel && !plantelOptions.includes(respondentPlantel)) {
      setRespondentPlantel('');
    }
  }, [plantelOptions, respondentPlantel]);

  const mjsGroupOptions = useMemo(() => {
    if (Array.isArray(selectedTemplate?.mjsGroupOptions) && selectedTemplate.mjsGroupOptions.length > 0) {
      return selectedTemplate.mjsGroupOptions;
    }
    return MJS_ASSOCIATION_OPTIONS;
  }, [selectedTemplate]);

  const isSectionedTemplate = Boolean(
    selectedTemplate && Array.isArray(selectedTemplate.sections) && selectedTemplate.sections.length > 0
  );

  // Normalización y filtrado dinámico por rol (rolesVisible) y nivel educativo (levelsVisible)
  const visibleSections = useMemo(() => {
    if (!selectedTemplate) return [];
    const normalized = normalizeTemplateSections(selectedTemplate);
    const activeAudience =
      selectedAudience || selectedTemplate.audienceLabel || selectedTemplate.name || '';

    return normalized
      .map((sec) => {
        const filteredQuestions = (sec.questions || []).filter((q) => {
          if (Array.isArray(q.rolesVisible) && q.rolesVisible.length > 0) {
            const roleOk = q.rolesVisible.some((r) => normMatch(r, activeAudience));
            if (!roleOk) return false;
          }
          if (Array.isArray(q.levelsVisible) && q.levelsVisible.length > 0) {
            if (!respondentLevel) return false;
            const levelOk = q.levelsVisible.some((lvl) => normMatch(lvl, respondentLevel));
            if (!levelOk) return false;
          }
          return true;
        });
        return { ...sec, questions: filteredQuestions };
      })
      .filter((sec) => sec.questions.length > 0);
  }, [selectedTemplate, selectedAudience, respondentLevel]);

  const levelOptions = useMemo(() => {
    const baseOptions =
      Array.isArray(selectedTemplate?.levelOptions) && selectedTemplate.levelOptions.length > 0
        ? selectedTemplate.levelOptions
        : EDUCATIONAL_LEVEL_OPTIONS;
    if (normMatch(selectedAudience, 'Alumno')) {
      return baseOptions.filter((lvl) => lvl !== 'General / Transversal');
    }
    return baseOptions;
  }, [selectedAudience, selectedTemplate]);

  useEffect(() => {
    if (respondentLevel && !levelOptions.includes(respondentLevel)) {
      setRespondentLevel('');
    }
  }, [levelOptions, respondentLevel]);

  const prevSelectionRef = useRef({ audience: selectedAudience, templateId: selectedTemplateId });
  useEffect(() => {
    const prev = prevSelectionRef.current;
    if (prev.audience !== selectedAudience || prev.templateId !== selectedTemplateId) {
      prevSelectionRef.current = { audience: selectedAudience, templateId: selectedTemplateId };
      setParticipatesMjs('');
      setRespondentMjsGroup('');
      setStepIndex(0);
    }
  }, [selectedTemplateId, selectedAudience]);

  const safeStepIndex = Math.min(stepIndex, Math.max(0, visibleSections.length - 1));
  const isWizard = visibleSections.length > 1;
  const isGuidedMode = Boolean(config?.guidedMode && isWizard);
  const maxUnlockedStep = Math.max(1, Number(config?.maxUnlockedStep || 1));
  const isNextStepLocked = isGuidedMode && safeStepIndex + 1 >= maxUnlockedStep;
  const currentSection = visibleSections[safeStepIndex] || {
    id: 'sec-default',
    title: '',
    objective: '',
    questions: [],
  };

  // Autoguardado local del progreso durante pausas de reflexión
  useEffect(() => {
    if (!draftStorageKey || submitted || typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          selectedAudience,
          selectedTemplateId,
          respondentPlantel,
          respondentLevel,
          participatesMjs,
          respondentMjsGroup,
          answersMap,
          stepIndex: safeStepIndex,
        })
      );
    } catch {
      // ignore
    }
  }, [
    draftStorageKey,
    submitted,
    selectedAudience,
    selectedTemplateId,
    respondentPlantel,
    respondentLevel,
    participatesMjs,
    respondentMjsGroup,
    answersMap,
    safeStepIndex,
  ]);

  useEffect(() => {
    if (stepIndex > Math.max(0, visibleSections.length - 1)) {
      setStepIndex(Math.max(0, visibleSections.length - 1));
    }
  }, [stepIndex, visibleSections.length]);

  useEffect(() => {
    if (selectedAudience) return;
    if (preselectedAudience) {
      setSelectedAudience(preselectedAudience);
    } else if (visibleAudiences.length === 1) {
      setSelectedAudience(visibleAudiences[0]);
    }
  }, [visibleAudiences, preselectedAudience, selectedAudience]);

  useEffect(() => {
    if (selectedTemplateId) return;
    if (preselectedTemplateId && templates.some((t) => t.id === preselectedTemplateId)) {
      setSelectedTemplateId(preselectedTemplateId);
    } else if (selectedAudience && audienceTemplateMap[selectedAudience]) {
      setSelectedTemplateId(audienceTemplateMap[selectedAudience]);
    } else if (activeTemplates.length === 1) {
      setSelectedTemplateId(activeTemplates[0].id);
    }
  }, [
    activeTemplates,
    audienceTemplateMap,
    preselectedTemplateId,
    selectedAudience,
    selectedTemplateId,
    templates,
  ]);

  // Mientras se sincroniza Firestore en el primer acceso desde un celular nuevo
  if (syncing && (!event || !config?.enabled || activeTemplates.length === 0)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-2">
            <LogoImage type="esfer" className="h-7 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-7 w-auto" />
          </div>
          <div className="h-10 w-10 rounded-full border-4 border-pastoral/20 border-t-pastoral animate-spin mx-auto" />
          <h1 className="text-lg font-black text-slate-900">Cargando evaluación...</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Un momento por favor, estamos conectando con el Portal Pastoral.
          </p>
        </div>
      </div>
    );
  }

  // Evento no encontrado o evaluación no habilitada
  if (!event || !config?.enabled || activeTemplates.length === 0) {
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
          <h1 className="text-xl font-black text-slate-900">
            {!event ? 'Evento no encontrado' : 'Evaluación no disponible'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {!event
              ? 'El enlace de evaluación no corresponde a un evento activo o tu conexión tardó en responder.'
              : `La evaluación para "${event.title}" se encuentra cerrada por el Departamento de Pastoral.`}
          </p>
          {!event && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-extrabold text-xs px-5 py-2.5 shadow-sm transition-colors"
            >
              Reintentar conexión
            </button>
          )}
          <p className="text-xs font-semibold text-slate-400">
            Ya puedes cerrar esta ventana.
          </p>
        </div>
      </div>
    );
  }

  const requiresOrganizerAuth =
    isOrganizerAudience(selectedAudience) && !currentUser;

  const handleOrganizerLogin = async (e) => {
    e.preventDefault();
    setOrgAuthError('');
    setOrgAuthLoading(true);
    try {
      const user = await authService.login({
        email: orgEmail,
        password: orgPassword,
        expectedRole: 'pastoral',
      });
      if (onAuthenticatedUser) onAuthenticatedUser(user);
    } catch (err) {
      setOrgAuthError(
        err?.message || 'Correo o contraseña incorrectos. Verifica tus datos de Pastoral.'
      );
    } finally {
      setOrgAuthLoading(false);
    }
  };

  // Pantalla de acceso privado para Equipo Organizador si no ha iniciado sesión
  if (requiresOrganizerAuth) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3F4DAE] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white p-7 sm:p-8 shadow-2xl space-y-5">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-2">
              <LogoImage type="esfer" className="h-6 w-auto" />
              <span className="h-4 w-px bg-slate-200" />
              <LogoImage type="pastoral" className="h-6 w-auto" />
            </div>
            <div className="h-12 w-12 rounded-2xl bg-pastoral/10 text-pastoral flex items-center justify-center mx-auto mt-2">
              <Lock className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-black text-slate-900">
              Evaluación Interna · Equipo Organizador
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Esta evaluación de <strong>{event.title}</strong> es exclusiva del equipo de
              Pastoral. Inicia sesión con tu cuenta institucional para continuar.
            </p>
          </div>

          <form onSubmit={handleOrganizerLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                Correo institucional
              </label>
              <input
                type="email"
                required
                value={orgEmail}
                onChange={(e) => setOrgEmail(e.target.value)}
                placeholder="pastoral@esfersalesianos.edu.mx"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                Contraseña
              </label>
              <input
                type="password"
                required
                value={orgPassword}
                onChange={(e) => setOrgPassword(e.target.value)}
                placeholder="Tu contraseña del Portal Pastoral"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral"
              />
            </div>

            {orgAuthError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700">
                {orgAuthError}
              </div>
            )}

            <button
              type="submit"
              disabled={orgAuthLoading}
              className="w-full rounded-2xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-60 text-white font-extrabold text-sm py-3 shadow-sm transition-colors"
            >
              {orgAuthLoading ? 'Verificando acceso...' : 'Iniciar sesión y evaluar'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Pantalla de agradecimiento tras enviar
  if (submitted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3F4DAE] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white p-8 shadow-2xl text-center space-y-5">
          <div className="h-16 w-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-black text-slate-900">¡Muchas gracias por evaluar!</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Tu respuesta sobre <strong>{event.title}</strong> fue enviada de forma confidencial
              al Departamento de Pastoral ESFER Salesianos. Tu opinión nos ayuda a seguir
              mejorando juntos.
            </p>
          </div>
          <div className="rounded-2xl bg-pastoral/5 border border-pastoral/15 px-4 py-3 text-center space-y-1">
            <div className="text-xs font-semibold text-pastoral-deep italic">
              «La caridad es paciente, la caridad es benigna»
            </div>
            <div className="text-[11px] font-extrabold text-pastoral tracking-wide">
              ESFER Salesianos
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              window.close();
              setCloseHint(true);
            }}
            className="w-full rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-extrabold text-sm py-3 transition-colors"
          >
            Cerrar ventana
          </button>
          {closeHint && (
            <p className="text-xs font-semibold text-slate-500">
              Tu evaluación quedó registrada. Ya puedes cerrar esta pestaña en tu navegador.
            </p>
          )}
        </div>
      </div>
    );
  }

  const activeAudienceLabel =
    selectedAudience || selectedTemplate?.audienceLabel || selectedTemplate?.name || '';

  const validateSectionQuestions = (section) => {
    for (const q of section?.questions || []) {
      const val = answersMap[q.id];
      if (q.required && (val === undefined || val === null || String(val).trim() === '')) {
        const displayText = getQuestionDisplayText(q, selectedTemplate, activeAudienceLabel);
        setError(`Por favor responde: "${displayText}"`);
        return false;
      }
    }
    return true;
  };

  const scrollFormTop = () => {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleNextStep = () => {
    if (safeStepIndex === 0) {
      if (shouldAskPlantel && !respondentPlantel) {
        setError('Por favor selecciona de qué plantel participas.');
        return;
      }
      if (shouldAskLevel && !respondentLevel) {
        setError('Por favor selecciona tu nivel educativo.');
        return;
      }
      if (shouldAskMjsConditional) {
        if (!participatesMjs) {
          setError('Por favor indica si participas en el MJS.');
          return;
        }
        if (participatesMjs === 'Sí' && !respondentMjsGroup) {
          setError('Por favor selecciona de qué asociación del MJS participas.');
          return;
        }
      } else if (shouldAskMjsDirect && !respondentMjsGroup) {
        setError('Por favor selecciona de qué asociación del MJS participas.');
        return;
      }
    }
    if (!validateSectionQuestions(currentSection)) return;
    setError('');
    setStepIndex((prev) => Math.min(prev + 1, Math.max(0, visibleSections.length - 1)));
    scrollFormTop();
  };

  const handlePrevStep = () => {
    setError('');
    setStepIndex((prev) => Math.max(0, prev - 1));
    scrollFormTop();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedTemplate) return;

    if (shouldAskPlantel && !respondentPlantel) {
      setError('Por favor selecciona de qué plantel participas.');
      return;
    }

    if (shouldAskLevel && !respondentLevel) {
      setError('Por favor selecciona tu nivel educativo.');
      return;
    }

    if (shouldAskMjsConditional) {
      if (!participatesMjs) {
        setError('Por favor indica si participas en el MJS.');
        return;
      }
      if (participatesMjs === 'Sí' && !respondentMjsGroup) {
        setError('Por favor selecciona de qué asociación del MJS participas.');
        return;
      }
    } else if (shouldAskMjsDirect && !respondentMjsGroup) {
      setError('Por favor selecciona de qué asociación del MJS participas.');
      return;
    }

    // Validar obligatorias de todas las secciones visibles
    for (let i = 0; i < visibleSections.length; i += 1) {
      if (!validateSectionQuestions(visibleSections[i])) {
        if (isWizard && i !== safeStepIndex) {
          setStepIndex(i);
          scrollFormTop();
        }
        return;
      }
    }

    setError('');
    setSubmitting(true);
    try {
      const answers = visibleSections.flatMap((sec) =>
        (sec.questions || []).map((q) => ({
          questionId: q.id,
          questionText: q.text,
          criteria: q.criteria || '',
          type: q.type,
          value: answersMap[q.id] ?? '',
          ...(isSectionedTemplate || sec.title
            ? { sectionId: sec.id, sectionTitle: sec.title || '' }
            : {}),
        }))
      );

      // Promedio: incluye 'rating' y 'maturity' con valor numérico > 0 (ignora 'N/A')
      const numericValues = answers
        .filter((a) => (a.type === 'rating' || a.type === 'maturity') && Number(a.value) > 0)
        .map((a) => Number(a.value));
      const averageRating = numericValues.length
        ? Number((numericValues.reduce((s, n) => s + n, 0) / numericValues.length).toFixed(2))
        : null;

      await evaluationService.submitResponse({
        eventId: event.id,
        eventTitle: event.title,
        eventDate: event.date || '',
        plantel: event.plantel || 'General',
        respondentPlantel: isSalesianoAudience
          ? 'General'
          : shouldAskPlantel
          ? respondentPlantel
          : event.plantel || 'General',
        ...(skipLevelForAudience && (config?.askLevel || selectedTemplate?.askLevel)
          ? { respondentLevel: 'General / Transversal' }
          : shouldAskLevel
          ? { respondentLevel }
          : {}),
        ...(shouldAskMjsDirect || (shouldAskMjsConditional && participatesMjs === 'Sí')
          ? { respondentMjsGroup }
          : {}),
        scaleMax: selectedTemplate.scaleMax || 5,
        category: event.category || 'Pastoral',
        esaDimensionId: event.esaDimensionId || '',
        pepsalAreaId: event.pepsalAreaId || '',
        templateId: selectedTemplate.id,
        templateName: selectedTemplate.name,
        audienceLabel: activeAudienceLabel,
        answers,
        averageRating,
      });

      if (draftStorageKey && typeof window !== 'undefined') {
        try {
          window.sessionStorage.removeItem(draftStorageKey);
        } catch {
          // ignore
        }
      }
      setSubmitted(true);
    } catch (err) {
      console.error(err);
      setError(
        'No se pudo enviar tu evaluación. Verifica tu conexión o avisa al Departamento de Pastoral.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-6 sm:py-10 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Encabezado institucional del evento */}
        <div className="rounded-3xl bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3F4DAE] text-white p-6 sm:p-8 shadow-soft space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 bg-white rounded-full px-3.5 py-1.5 shadow-sm">
              <LogoImage type="esfer" className="h-6 w-auto" />
              <span className="h-4 w-px bg-slate-200" />
              <LogoImage type="pastoral" className="h-6 w-auto" />
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-pastoral-gold/20 border border-pastoral-gold/40 px-3 py-1 text-[11px] font-extrabold text-pastoral-gold uppercase tracking-wider">
              <Sparkles className="h-3 w-3" />
              Evaluación Pastoral
            </span>
          </div>

          <div>
            <h1 className="text-xl sm:text-2xl font-black leading-snug">{event.title}</h1>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-2 text-xs text-blue-100">
              {event.date && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-pastoral-gold" />
                  {event.date}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-pastoral-cyan" />
                Plantel {event.plantel || 'General'}
              </span>
            </div>
          </div>
        </div>

        {/* Paso 1: Elegir destinatario si el evento tiene varios destinatarios visibles */}
        {visibleAudiences.length > 1 && !selectedAudience ? (
          <section className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-card space-y-5">
            <div className="text-center space-y-1">
              <div className="h-11 w-11 rounded-2xl bg-pastoral/10 text-pastoral flex items-center justify-center mx-auto">
                <Users className="h-5 w-5" />
              </div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900">
                {isPepsalEvaluation ? 'Elige tu perfil' : '¿Cómo participaste en este evento?'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Selecciona tu perfil para iniciar la evaluación.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {visibleAudiences.map((aud) => {
                const mappedTpl = templates.find((t) => t.id === audienceTemplateMap[aud]);
                return (
                  <button
                    key={aud}
                    type="button"
                    onClick={() => {
                      setSelectedAudience(aud);
                      setSelectedTemplateId(audienceTemplateMap[aud] || activeTemplates[0]?.id || '');
                      setAnswersMap({});
                      setError('');
                    }}
                    className="text-left rounded-2xl border border-slate-200 hover:border-pastoral bg-slate-50 hover:bg-pastoral/5 p-4 transition-all group"
                  >
                    <div className="text-sm font-extrabold text-slate-900 group-hover:text-pastoral">
                      {aud}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {mappedTpl ? mappedTpl.name : `Responder evaluación como ${aud}`}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ) : !selectedTemplate ? (
          /* Paso 1B: Elegir plantilla si se habilitaron varias plantillas en el mismo evento */
          <section className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-card space-y-5">
            <div className="text-center space-y-1">
              <div className="h-11 w-11 rounded-2xl bg-pastoral/10 text-pastoral flex items-center justify-center mx-auto">
                <Users className="h-5 w-5" />
              </div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900">
                Elige el formulario de evaluación
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Selecciona el enfoque que corresponde a tu participación.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setSelectedTemplateId(tpl.id);
                    setAnswersMap({});
                    setError('');
                  }}
                  className="text-left rounded-2xl border border-slate-200 hover:border-pastoral bg-slate-50 hover:bg-pastoral/5 p-4 transition-all group"
                >
                  <div className="text-sm font-extrabold text-slate-900 group-hover:text-pastoral">
                    {tpl.name}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{tpl.audienceLabel}</div>
                </button>
              ))}
            </div>
          </section>
        ) : (
          /* Paso 2: Formulario de preguntas */
          <form
            onSubmit={handleSubmit}
            className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-card space-y-6"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-pastoral">
                  Destinatario: {selectedAudience || selectedTemplate.audienceLabel || selectedTemplate.name}
                </div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                  {selectedTemplate.name}
                </h2>
              </div>
              {((visibleAudiences.length > 1 && !preselectedAudience) ||
                (activeTemplates.length > 1 && !preselectedTemplateId)) && (
                <button
                  type="button"
                  onClick={() => {
                    if (visibleAudiences.length > 1 && !preselectedAudience) {
                      setSelectedAudience('');
                      setSelectedTemplateId('');
                    } else {
                      setSelectedTemplateId('');
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Cambiar perfil
                </button>
              )}
            </div>

            <div className="space-y-6">
              {/* Barra de progreso del Wizard cuando hay más de 1 sección */}
              {isWizard && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-extrabold text-pastoral-deep">
                    <span>
                      Paso {safeStepIndex + 1} de {visibleSections.length}
                    </span>
                    <span className="text-slate-500">
                      {Math.round(((safeStepIndex + 1) / visibleSections.length) * 100)}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-pastoral to-pastoral-cyan transition-all duration-300"
                      style={{
                        width: `${Math.round(((safeStepIndex + 1) / visibleSections.length) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Preguntas de contexto (Plantel, Nivel Educativo y Asociación MJS) ANTES del objetivo de la sección */}
              {(!isWizard || safeStepIndex === 0) && shouldAskPlantel && (
                <div className="rounded-2xl bg-pastoral/5 border border-pastoral/15 p-4 space-y-2.5">
                  <label className="block text-sm font-extrabold text-pastoral-deep">
                    ¿De qué plantel participas? <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {plantelOptions.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          setRespondentPlantel(p);
                          setError('');
                        }}
                        className={`rounded-xl border py-2.5 px-2 text-xs font-extrabold transition-all ${
                          respondentPlantel === p
                            ? 'bg-pastoral text-white border-pastoral shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-pastoral/50'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(!isWizard || safeStepIndex === 0) && shouldAskLevel && (
                <div className="rounded-2xl bg-pastoral/5 border border-pastoral/15 p-4 space-y-2.5">
                  <label className="block text-sm font-extrabold text-pastoral-deep">
                    ¿En qué nivel educativo participas? <span className="text-rose-500">*</span>
                  </label>
                  <div
                    className={`grid gap-2 ${
                      levelOptions.length === 2
                        ? 'grid-cols-2'
                        : levelOptions.length === 3
                        ? 'grid-cols-1 sm:grid-cols-3'
                        : 'grid-cols-2 sm:grid-cols-3'
                    }`}
                  >
                    {levelOptions.map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => {
                          setRespondentLevel(lvl);
                          setError('');
                        }}
                        className={`rounded-xl border py-2.5 px-2 text-xs font-extrabold transition-all ${
                          respondentLevel === lvl
                            ? 'bg-pastoral text-white border-pastoral shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-pastoral/50'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(!isWizard || safeStepIndex === 0) && shouldAskMjsGroup && (
                <div className="rounded-2xl bg-pastoral/5 border border-pastoral/15 p-4 space-y-3">
                  {shouldAskMjsConditional && (
                    <div className="space-y-2">
                      <label className="block text-sm font-extrabold text-pastoral-deep">
                        ¿Participas en el MJS? <span className="text-rose-500">*</span>
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        {['Sí', 'No'].map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              setParticipatesMjs(opt);
                              if (opt === 'No') setRespondentMjsGroup('');
                              setError('');
                            }}
                            className={`rounded-xl border py-2.5 text-sm font-extrabold transition-all ${
                              participatesMjs === opt
                                ? 'bg-pastoral text-white border-pastoral shadow-sm'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-pastoral/50'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {(shouldAskMjsDirect || participatesMjs === 'Sí') && (
                    <div
                      className={`space-y-2.5 ${
                        shouldAskMjsConditional ? 'pt-2 border-t border-pastoral/15' : ''
                      }`}
                    >
                      <label className="block text-sm font-extrabold text-pastoral-deep">
                        ¿De qué asociación del MJS participas?{' '}
                        <span className="text-rose-500">*</span>
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {mjsGroupOptions.map((grp) => (
                          <button
                            key={grp}
                            type="button"
                            onClick={() => {
                              setRespondentMjsGroup(grp);
                              setError('');
                            }}
                            className={`rounded-xl border py-2.5 px-2.5 text-xs font-extrabold transition-all ${
                              respondentMjsGroup === grp
                                ? 'bg-pastoral text-white border-pastoral shadow-sm'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-pastoral/50'
                            }`}
                          >
                            {grp}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Encabezado de sección / dimensión inmediatamente arriba de sus intervenciones */}
              {(currentSection.title || currentSection.objective) && (
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-1">
                  {currentSection.title && (
                    <div className="flex items-center gap-2 text-sm sm:text-base font-black text-pastoral-deep">
                      <Layers className="h-4 w-4 text-pastoral shrink-0" />
                      <span>{currentSection.title}</span>
                    </div>
                  )}
                  {currentSection.objective && (
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {currentSection.objective}
                    </p>
                  )}
                </div>
              )}

              {(currentSection.questions || []).map((q, idx) => {
                const displayLabel = getQuestionDisplayText(
                  q,
                  selectedTemplate,
                  activeAudienceLabel
                );
                return (
                  <div key={q.id} className="space-y-2.5">
                    <label className="block text-sm font-extrabold text-slate-800 leading-snug">
                      {idx + 1}. {displayLabel}
                      {q.required && <span className="text-rose-500 ml-1">*</span>}
                    </label>

                    {q.type === 'maturity' && (
                      <div className="grid grid-cols-1 gap-2">
                        {MATURITY_OPTIONS.map((opt) => {
                          const isSelected = answersMap[q.id] === opt.value;
                          const isNA = opt.value === 'N/A';
                          return (
                            <button
                              key={String(opt.value)}
                              type="button"
                              onClick={() => {
                                setAnswersMap((prev) => ({ ...prev, [q.id]: opt.value }));
                                setError('');
                              }}
                              className={`w-full text-left rounded-2xl border px-3.5 py-3 transition-all flex items-start gap-3 ${
                                isSelected
                                  ? isNA
                                    ? 'bg-slate-700 text-white border-slate-700 shadow-sm'
                                    : 'bg-pastoral text-white border-pastoral shadow-sm'
                                  : isNA
                                  ? 'bg-slate-50/70 border-dashed border-slate-300 text-slate-600 hover:border-slate-400'
                                  : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-pastoral/50 hover:bg-pastoral/5'
                              }`}
                            >
                              <span
                                className={`inline-flex items-center justify-center rounded-xl text-xs font-black min-w-[2.25rem] h-7 px-2 shrink-0 mt-0.5 ${
                                  isSelected
                                    ? 'bg-white/20 text-white'
                                    : isNA
                                    ? 'bg-slate-200 text-slate-600'
                                    : 'bg-white border border-slate-200 text-pastoral'
                                }`}
                              >
                                {opt.code}
                              </span>
                              <span className="min-w-0">
                                <span className="block text-xs sm:text-sm font-extrabold leading-snug">
                                  {opt.code} · {opt.title}
                                </span>
                                <span
                                  className={`block text-[11px] sm:text-xs mt-0.5 leading-snug ${
                                    isSelected ? 'text-blue-100' : 'text-slate-500'
                                  }`}
                                >
                                  {opt.description}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {q.type === 'rating' && (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-5 gap-2">
                          {[1, 2, 3, 4, 5].map((starVal) => {
                            const current = Number(answersMap[q.id] || 0);
                            const active = current >= starVal;
                            return (
                              <button
                                key={starVal}
                                type="button"
                                onClick={() => {
                                  setAnswersMap((prev) => ({ ...prev, [q.id]: starVal }));
                                  setError('');
                                }}
                                className={`flex flex-col items-center justify-center rounded-2xl border py-2.5 transition-all ${
                                  active
                                    ? 'bg-pastoral-gold/20 border-pastoral-gold text-amber-950 shadow-sm'
                                    : 'bg-slate-50 border-slate-200 text-slate-400 hover:border-pastoral-gold/50'
                                }`}
                              >
                                <Star
                                  className={`h-5 w-5 ${
                                    active ? 'fill-pastoral-gold text-pastoral-gold' : ''
                                  }`}
                                />
                                <span className="text-xs font-extrabold mt-1">{starVal}</span>
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex justify-between text-[10px] font-semibold text-slate-400 px-1">
                          <span>1 · Muy bajo</span>
                          <span>
                            {answersMap[q.id] ? RATING_LABELS[answersMap[q.id]] : ''}
                          </span>
                          <span>5 · Excelente</span>
                        </div>
                      </div>
                    )}

                    {q.type === 'yesno' && (
                      <div className="grid grid-cols-2 gap-3">
                        {['Sí', 'No'].map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              setAnswersMap((prev) => ({ ...prev, [q.id]: opt }));
                              setError('');
                            }}
                            className={`rounded-2xl border py-3 text-sm font-extrabold transition-all ${
                              answersMap[q.id] === opt
                                ? 'bg-pastoral text-white border-pastoral shadow-sm'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-pastoral/40'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    )}

                    {q.type === 'text' && (
                      <textarea
                        rows={3}
                        value={answersMap[q.id] || ''}
                        onChange={(e) =>
                          setAnswersMap((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder={
                          q.placeholder || 'Escribe tu comentario aquí (confidencial)...'
                        }
                        className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {error && (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-700">
                {error}
              </div>
            )}

            {isWizard ? (
              <div className="space-y-3 pt-1">
                {isNextStepLocked && safeStepIndex < visibleSections.length - 1 && (
                  <div className="rounded-2xl bg-indigo-50 border border-indigo-200 px-4 py-3.5 flex items-start gap-3 text-indigo-950">
                    <PauseCircle className="h-5 w-5 text-indigo-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="text-xs sm:text-sm font-black">
                        Pausa de reflexión grupal activa
                      </div>
                      <p className="text-xs text-indigo-800 leading-relaxed">
                        Tus respuestas de esta dimensión se guardan automáticamente. En cuanto el
                        moderador habilite{' '}
                        <strong>
                          {visibleSections[safeStepIndex + 1]?.title || 'la siguiente dimensión'}
                        </strong>
                        , el botón <strong>Siguiente</strong> se activará solo aquí.
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-3">
                  {safeStepIndex > 0 && (
                    <button
                      type="button"
                      onClick={handlePrevStep}
                      className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-extrabold text-sm px-5 py-3.5 transition-colors"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Anterior</span>
                    </button>
                  )}

                  {safeStepIndex < visibleSections.length - 1 ? (
                    <button
                      type="button"
                      disabled={isNextStepLocked}
                      onClick={handleNextStep}
                      className={`flex-1 inline-flex items-center justify-center gap-2 rounded-2xl font-black text-sm py-3.5 transition-all ${
                        isNextStepLocked
                          ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                          : 'bg-pastoral hover:bg-pastoral-deep text-white shadow-md'
                      }`}
                    >
                      {isNextStepLocked ? (
                        <>
                          <Lock className="h-4 w-4" />
                          <span>Esperando al moderador...</span>
                        </>
                      ) : (
                        <>
                          <span>Siguiente</span>
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-60 text-white font-black text-sm py-3.5 shadow-md transition-all"
                    >
                      <Send className="h-4 w-4" />
                      <span>{submitting ? 'Enviando evaluación...' : 'Enviar mi Evaluación'}</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-60 text-white font-black text-sm py-3.5 shadow-md transition-all"
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? 'Enviando evaluación...' : 'Enviar mi Evaluación'}</span>
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
