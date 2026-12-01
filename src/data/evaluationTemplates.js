// Catálogo oficial de 8 Plantillas de Evaluación Pastoral (Motor v2)
// Cada pregunta incluye su criterio interno (ESA / PEPSAL), visible solo para Pastoral en editor, gráficas y reportes.

export const EVALUATION_TEMPLATES_VERSION = 16;

const ALL_SCHOOL_LEVELS = [
  'Preescolar',
  'Primaria',
  'Secundaria',
  'Preparatoria',
  'Universitario / Profesionista',
  'General / Transversal',
];

export const DEFAULT_EVALUATION_TEMPLATES = [
  // 1. PEPSAL 2026–2027 (Matriz de maduración 1–4 + N/A)
  {
    id: 'tpl-pepsal-2627',
    name: 'Evaluación Integral PEPSAL 2026–2027',
    audienceLabel: 'Comunidad Educativa Pastoral (CEP)',
    pepsalTag: 'PEPSAL Completo (Dimensión 0 + 4 Dimensiones)',
    esaTag: 'ESA Integral',
    askLevel: true,
    askMjsGroupForAudiences: ['Alumno'],
    levelOptions: ALL_SCHOOL_LEVELS,
    scaleMax: 4,
    sections: [
      {
        id: 'sec-cep',
        title: 'Dimensión 0: Comunidad Educativo-Pastoral',
        objective:
          'Consolidar la vivencia del Carisma Salesiano en la CEP a través del estudio y la práctica del Sistema Preventivo y los Valores Salesianos con la finalidad de crear una convivencia sana y una cultura de colaboración que contribuya a la formación integral de nuestros NNAJ.',
        questions: [
          {
            id: 'pepsal-cep-1',
            text: 'Ofreciendo al menos una experiencia formativa en salesianidad enfocada en el Sistema Preventivo dirigida a docentes, a personal administrativo y padres de familia.',
            criteria: 'PEPSAL: Dimensión 0 (CEP) · Intervención 1',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-cep-2',
            text: 'Ofreciendo la lectura del tratado del Sistema Preventivo dirigido a todo el personal y padres de familia.',
            criteria: 'PEPSAL: Dimensión 0 (CEP) · Intervención 2',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-cep-3',
            text: 'Cualificando la propuesta formativa para personal docente de cada semana con cápsulas de salesianidad.',
            criteria: 'PEPSAL: Dimensión 0 (CEP) · Intervención 3',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-cep-4',
            text: 'Asegurando el estudio y reflexión del RRI de los órganos unipersonales y pluripersonales de animación y gestión del Colegio Salesiano y verificarlo a través de un ejercicio de comprensión.',
            criteria: 'PEPSAL: Dimensión 0 (CEP) · Intervención 4',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-cep-retos',
            text: 'Desde tu experiencia en la Dimensión 0 (Comunidad Educativo-Pastoral): ¿cuál fue el principal reto u obstáculo que identificaste y qué propones mejorar para el próximo ciclo?',
            criteria: 'PEPSAL: Dimensión 0 (CEP) · Retos y Mejora Continua',
            type: 'text',
            required: true,
            placeholder:
              'Ej. Fortalecer la lectura del Sistema Preventivo y la socialización del RRI con todo el personal y familias...',
          },
        ],
      },
      {
        id: 'sec-fe',
        title: 'Dimensión 1: Educación en la Fe',
        objective:
          'Promover una evangelización gradual que lleve a los miembros de la CEP al encuentro personal con Jesucristo y al descubrimiento de la belleza de la fe.',
        questions: [
          {
            id: 'pepsal-fe-1',
            text: 'Diseñar experiencias de formación en la fe acordes con las necesidades de cada grupo, motivando una mayor participación.',
            criteria: 'PEPSAL: Educación en la Fe · Intervención 1',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-fe-2',
            text: 'Preparar a los alumnos para comprender y vivir las celebraciones litúrgicas.',
            criteria: 'PEPSAL: Educación en la Fe · Intervención 2',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-fe-3',
            text: 'Compartir y aplicar criterios de calidad y significatividad de la escuela salesiana para fortalecer las acciones pastorales.',
            criteria: 'PEPSAL: Educación en la Fe · Intervención 3',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-fe-4',
            text: 'Planificar y dar seguimiento a las reuniones pastorales mediante programas y actas de acuerdos.',
            criteria: 'PEPSAL: Educación en la Fe · Intervención 4',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-fe-5',
            text: 'Implementar y evaluar las cartas descriptivas de las actividades pastorales.',
            criteria: 'PEPSAL: Educación en la Fe · Intervención 5',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-fe-retos',
            text: 'Desde tu experiencia en Educación en la Fe: ¿cuál fue el principal reto u obstáculo que identificaste y qué propones mejorar para el próximo ciclo?',
            criteria: 'PEPSAL: Educación en la Fe · Retos y Mejora Continua',
            type: 'text',
            required: true,
            placeholder:
              'Ej. Falta mayor participación en misas; propongo involucrar más a los jóvenes en los cantos y lecturas...',
          },
        ],
      },
      {
        id: 'sec-edu',
        title: 'Dimensión 2: Educativo – Cultural',
        objective:
          'Garantizar una educación integral, significativa y pertinente, centrada en los NNAJ, mediante propuestas educativas, pastorales y tecnológicas innovadoras que les permitan responder de manera crítica, humana y cristiana a los retos actuales.',
        questions: [
          {
            id: 'pepsal-edu-1',
            text: 'Formar y acompañar a los asesores para fortalecer su rol y la hora de asesoría.',
            criteria: 'PEPSAL: Educativo – Cultural · Intervención 1',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-edu-2',
            text: 'Garantizar la participación activa en los Buenos Días.',
            criteria: 'PEPSAL: Educativo – Cultural · Intervención 2',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-edu-3',
            text: 'Sistematizar tutorías y procesos de autoevaluación mediante observación de clases, revisión de planeaciones y retroalimentación.',
            criteria: 'PEPSAL: Educativo – Cultural · Intervención 3',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-edu-4',
            text: 'Evaluar los procesos educativos desde una perspectiva que favorezca el aprendizaje significativo y la innovación.',
            criteria: 'PEPSAL: Educativo – Cultural · Intervención 4',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-edu-5',
            text: 'Impulsar la transversalidad en todas las asignaturas.',
            criteria: 'PEPSAL: Educativo – Cultural · Intervención 5',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-edu-6',
            text: 'Establecer un plan de formación docente continua, evaluado semestralmente y orientado a las necesidades actuales de aprendizaje.',
            criteria: 'PEPSAL: Educativo – Cultural · Intervención 6',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-edu-retos',
            text: 'Desde tu experiencia en lo Educativo – Cultural: ¿cuál fue el principal reto u obstáculo que identificaste y qué propones mejorar para el próximo ciclo?',
            criteria: 'PEPSAL: Educativo – Cultural · Retos y Mejora Continua',
            type: 'text',
            required: true,
            placeholder:
              'Ej. Faltó tiempo para las asesorías; propongo calendarizar temas clave al inicio del semestre...',
          },
        ],
      },
      {
        id: 'sec-aso',
        title: 'Dimensión 3: Experiencia Asociativa',
        objective:
          'Fortalecer la participación, el sentido de pertenencia y el espíritu de familia, ofreciendo un espacio seguro basado en la Amorevolezza Salesiana.',
        questions: [
          {
            id: 'pepsal-aso-1',
            text: 'Dar a conocer y ofrecer las diversas propuestas durante el ciclo, destacando sus beneficios.',
            criteria: 'PEPSAL: Experiencia Asociativa · Intervención 1',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-aso-2',
            text: 'Asegurar el seguimiento de los itinerarios formativos de cada asociación, incluyendo experiencias, símbolos y temas.',
            criteria: 'PEPSAL: Experiencia Asociativa · Intervención 2',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-aso-3',
            text: 'Impulsar el liderazgo juvenil, permitiendo a los alumnos diseñar y gestionar experiencias formativas y de convivencia.',
            criteria: 'PEPSAL: Experiencia Asociativa · Intervención 3',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-aso-4',
            text: 'Brindar a los asesores itinerarios y recursos para dinámicas grupales que fortalezcan la unidad y el respeto.',
            criteria: 'PEPSAL: Experiencia Asociativa · Intervención 4',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-aso-5',
            text: 'Establecer mecanismos para proteger la seguridad e integridad de los alumnos y prevenir el acoso escolar.',
            criteria: 'PEPSAL: Experiencia Asociativa · Intervención 5',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-aso-6',
            text: 'Generar espacios de acompañamiento individual para atender las necesidades de los alumnos.',
            criteria: 'PEPSAL: Experiencia Asociativa · Intervención 6',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-aso-retos',
            text: 'Desde tu experiencia en Experiencia Asociativa: ¿cuál fue el principal reto u obstáculo que identificaste y qué propones mejorar para el próximo ciclo?',
            criteria: 'PEPSAL: Experiencia Asociativa · Retos y Mejora Continua',
            type: 'text',
            required: true,
            placeholder:
              'Ej. Falta difusión de los grupos juveniles al inicio del ciclo; propongo una feria de grupos en septiembre...',
          },
        ],
      },
      {
        id: 'sec-voc',
        title: 'Dimensión 4: Vocacional',
        objective:
          'Acompañar a los NNAJ en la construcción de su proyecto de vida, integrando de manera armónica sus dimensiones humana, intelectual y espiritual.',
        questions: [
          {
            id: 'pepsal-voc-1',
            text: 'Formar y acompañar a coordinadores, auxiliares y asesores para impartir estas asignaturas (Tutoría y Formando Corazones).',
            criteria: 'PEPSAL: Vocacional · Intervención 1',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-voc-2',
            text: 'Garantizar la impartición semanal de las clases de Tutoría y Formando Corazones, considerando los días inhábiles.',
            criteria: 'PEPSAL: Vocacional · Intervención 2',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-voc-3',
            text: 'Asegurar que cada alumno de preparatoria cuente con un proyecto de vida y una opción profesional.',
            criteria: 'PEPSAL: Vocacional · Intervención 3',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-voc-4',
            text: 'Crear, evaluar y actualizar el itinerario de animación vocacional de la obra.',
            criteria: 'PEPSAL: Vocacional · Intervención 4',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-voc-5',
            text: 'Consolidar el Comité Vocacional y su respectivo manual.',
            criteria: 'PEPSAL: Vocacional · Intervención 5',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-voc-6',
            text: 'Realizar una invitación personal a los jóvenes que manifiesten habilidades, valores y disposición hacia la vocación religiosa.',
            criteria: 'PEPSAL: Vocacional · Intervención 6',
            type: 'maturity',
            required: true,
          },
          {
            id: 'pepsal-voc-retos',
            text: 'Desde tu experiencia en la dimensión Vocacional: ¿cuál fue el principal reto u obstáculo que identificaste y qué propones mejorar para el próximo ciclo?',
            criteria: 'PEPSAL: Vocacional · Retos y Mejora Continua',
            type: 'text',
            required: true,
            placeholder:
              'Ej. Los alumnos tienen dudas sobre carreras; propongo invitar a exalumnos a dar charlas breves...',
          },
        ],
      },
    ],
  },

  // 2. Celebraciones Eucarísticas y Misas (Estrellas 1–5)
  {
    id: 'tpl-misas',
    name: 'Celebraciones Eucarísticas y Misas',
    audienceLabel: 'Asistente a la Celebración',
    pepsalTag: 'Educación en la Fe · Liturgia',
    esaTag: 'ESA 2.2',
    askLevel: true,
    scaleMax: 5,
    sections: [
      {
        id: 'sec-misa-liturgia',
        title: 'Vivencia Litúrgica y Espiritual',
        objective:
          'Evaluar el clima de oración, la preparación previa y la participación comunitaria durante la Eucaristía.',
        questions: [
          {
            id: 'misa-1',
            text: '¿La celebración te ayudó a vivir un momento de encuentro con Dios y oración?',
            criteria: 'ESA 2.2 · PEPSAL: Educación en la Fe · Intervención 2',
            type: 'rating',
            required: true,
          },
          {
            id: 'misa-2',
            text: '¿Se percibió una buena preparación previa de los participantes (lecturas, moniciones, acólitos y ofrendas)?',
            criteria: 'PEPSAL: Educación en la Fe · Intervención 2 (Preparación litúrgica)',
            type: 'rating',
            required: true,
          },
          {
            id: 'misa-3',
            text: '¿Qué tan claro, cercano y significativo resultó el mensaje de la homilía para la comunidad?',
            criteria: 'PEPSAL: Educación en la Fe · Intervención 1',
            type: 'rating',
            required: true,
          },
          {
            id: 'misa-4',
            text: '¿El coro, los cantos y la ambientación favorecieron la participación y el recogimiento?',
            criteria: 'ESA 2.2 · Vivencia litúrgica y espiritualidad juvenil salesiana',
            type: 'rating',
            required: true,
          },
        ],
      },
      {
        id: 'sec-misa-org',
        title: 'Organización y Ambiente',
        objective: 'Valorar las condiciones físicas, el orden y el respeto durante la celebración.',
        questions: [
          {
            id: 'misa-5',
            text: '¿El sonido, la visibilidad y la comodidad del espacio permitieron seguir bien la misa?',
            criteria: 'PEPSAL: Reto 06 · Infraestructura y condiciones físicas',
            type: 'rating',
            required: true,
          },
          {
            id: 'misa-6',
            text: '¿La puntualidad, duración y el orden de entrada y salida fueron adecuados?',
            criteria: 'ESA 4.1 · Organización y logística litúrgica',
            type: 'rating',
            required: true,
          },
          {
            id: 'misa-7',
            text: '¿Sentiste un ambiente de respeto y participación activa durante la celebración?',
            criteria: 'PEPSAL: Educación en la Fe · Intervención 2',
            type: 'yesno',
            required: true,
          },
          {
            id: 'misa-8',
            text: '¿Qué aspecto positivo destacas o qué sugerirías mejorar para próximas misas?',
            criteria: 'PEPSAL: Reto 08 · Mejora continua',
            type: 'text',
            required: true,
            placeholder: 'Comparte alguna sugerencia sobre cantos, lecturas, sonido u horarios...',
          },
        ],
      },
    ],
  },

  // 3. Experiencias de Fe y Retiros (Estrellas 1–5)
  {
    id: 'tpl-retiros',
    name: 'Experiencias de Fe y Retiros',
    audienceLabel: 'Participante de Retiro / Experiencia de Fe',
    pepsalTag: 'Educación en la Fe · Retiros',
    esaTag: 'ESA 2.2 / 3.2',
    askLevel: true,
    scaleMax: 5,
    sections: [
      {
        id: 'sec-ret-espiritual',
        title: 'Experiencia Espiritual y Formativa',
        objective:
          'Conocer el impacto personal, la calidad de los temas y el acompañamiento vivido durante el retiro o experiencia.',
        questions: [
          {
            id: 'ret-1',
            text: '¿Qué tanto te ayudó este retiro o experiencia a acercarte a Dios y reflexionar sobre tu vida?',
            criteria: 'ESA 2.2 · PEPSAL: Educación en la Fe · Intervención 1',
            type: 'rating',
            required: true,
          },
          {
            id: 'ret-2',
            text: '¿Qué tan claros, profundos y acordes a tu realidad fueron los temas y dinámicas?',
            criteria: 'ESA 2.1 · PEPSAL: Educación en la Fe · Intervención 1',
            type: 'rating',
            required: true,
          },
          {
            id: 'ret-3',
            text: '¿Los momentos de oración, silencio, adoración o reconciliación favorecieron el encuentro personal?',
            criteria: 'ESA 2.2 · Espiritualidad juvenil salesiana',
            type: 'rating',
            required: true,
          },
          {
            id: 'ret-4',
            text: '¿Cómo calificas el testimonio, cercanía y acompañamiento del equipo pastoral, asesores y sacerdotes?',
            criteria: 'ESA 3.2 · PEPSAL: Reto 01 · Acompañamiento cercano',
            type: 'rating',
            required: true,
          },
          {
            id: 'ret-5',
            text: '¿El ambiente del grupo favoreció la confianza, el respeto y el espíritu de familia?',
            criteria: 'PEPSAL: Experiencia Asociativa · Espíritu de familia',
            type: 'rating',
            required: true,
          },
        ],
      },
      {
        id: 'sec-ret-org',
        title: 'Organización, Espacios y Cierre',
        objective: 'Evaluar la logística de la jornada y recoger testimonios o mejoras para futuras ediciones.',
        questions: [
          {
            id: 'ret-6',
            text: '¿La organización, tiempos, materiales y ritmo de la jornada fueron adecuados?',
            criteria: 'PEPSAL: Educación en la Fe · Intervención 3',
            type: 'rating',
            required: true,
          },
          {
            id: 'ret-7',
            text: '¿Las instalaciones, comodidad del lugar y alimentación (si aplicó) resultaron adecuados?',
            criteria: 'PEPSAL: Reto 06 · Espacios y recursos',
            type: 'rating',
            required: true,
          },
          {
            id: 'ret-8',
            text: '¿Volverías a participar o recomendarías una experiencia de fe o retiro similar?',
            criteria: 'Satisfacción y continuidad pastoral',
            type: 'yesno',
            required: true,
          },
          {
            id: 'ret-9',
            text: '¿Qué momento, mensaje o experiencia te marcó más?',
            criteria: 'ESA 2.2 · Evidencias de impacto espiritual',
            type: 'text',
            required: true,
            placeholder: 'Cuéntanos qué te llevas en el corazón de esta experiencia...',
          },
          {
            id: 'ret-10',
            text: '¿Qué sugerencias concretas tienes para mejorar el próximo retiro?',
            criteria: 'PEPSAL: Reto 08 · Mejora continua',
            type: 'text',
            required: true,
            placeholder: 'Ideas de temas, dinámicas, tiempos o logística...',
          },
        ],
      },
    ],
  },

  // 4. Experiencias del MJS (Estrellas 1–5 + Selector de Asociación MJS)
  {
    id: 'tpl-mjs',
    name: 'Experiencias del MJS',
    audienceLabel: 'Joven / Integrante del MJS',
    pepsalTag: 'Experiencia Asociativa · MJS',
    esaTag: 'ESA 3.3 / 3.4',
    askLevel: true,
    askMjsGroup: true,
    scaleMax: 5,
    sections: [
      {
        id: 'sec-mjs-vivencia',
        title: 'Vivencia Asociativa y Espíritu Salesiano',
        objective:
          'Evaluar la acogida, pertenencia, itinerario formativo y protagonismo juvenil en la experiencia del MJS.',
        questions: [
          {
            id: 'mjs-1',
            text: '¿Te sentiste acogido(a) en un ambiente seguro, de respeto y alegría salesiana?',
            criteria: 'ESA 3.3 · PEPSAL: Experiencia Asociativa · Intervención 5',
            type: 'rating',
            required: true,
          },
          {
            id: 'mjs-2',
            text: '¿Qué tanto fortaleció esta experiencia el sentido de pertenencia, la amistad y el espíritu de familia?',
            criteria: 'PEPSAL: Experiencia Asociativa · Espíritu de familia',
            type: 'rating',
            required: true,
          },
          {
            id: 'mjs-3',
            text: '¿Las dinámicas, símbolos y temas respondieron a tus intereses y al itinerario de tu asociación?',
            criteria: 'PEPSAL: Experiencia Asociativa · Intervención 2',
            type: 'rating',
            required: true,
          },
          {
            id: 'mjs-4',
            text: '¿Cómo calificas el testimonio, cercanía y acompañamiento de los animadores y asesores?',
            criteria: 'PEPSAL: Experiencia Asociativa · Intervención 6',
            type: 'rating',
            required: true,
          },
          {
            id: 'mjs-5',
            text: '¿Sentiste que se impulsó el protagonismo y liderazgo juvenil durante la experiencia?',
            criteria: 'ESA 3.4 · PEPSAL: Experiencia Asociativa · Intervención 3',
            type: 'rating',
            required: true,
          },
        ],
      },
      {
        id: 'sec-mjs-org',
        title: 'Formación, Organización y Proyección',
        objective: 'Valorar el mensaje formativo, la organización del encuentro y recoger propuestas de los jóvenes.',
        questions: [
          {
            id: 'mjs-6',
            text: '¿La experiencia te dejó un mensaje de fe o un valor práctico para tu vida diaria?',
            criteria: 'PEPSAL: Educación en la Fe · Vida cotidiana',
            type: 'rating',
            required: true,
          },
          {
            id: 'mjs-7',
            text: '¿Cómo evalúas la organización, puntualidad, creatividad y espacios utilizados?',
            criteria: 'ESA 4.1 · Organización de encuentros juveniles',
            type: 'rating',
            required: true,
          },
          {
            id: 'mjs-8',
            text: '¿Recomendarías esta actividad o tu asociación del MJS a un amigo(a)?',
            criteria: 'Satisfacción y recomendación asociativa',
            type: 'yesno',
            required: true,
          },
          {
            id: 'mjs-9',
            text: '¿Cuál fue el momento o actividad que más disfrutaste?',
            criteria: 'PEPSAL: Experiencia Asociativa · Buenas prácticas',
            type: 'text',
            required: true,
            placeholder: 'Ej. La dinámica de integración, los juegos, el momento de oración...',
          },
          {
            id: 'mjs-10',
            text: '¿Qué temas, ideas o mejoras propones para el próximo encuentro del MJS?',
            criteria: 'PEPSAL: Reto 08 · Mejora continua',
            type: 'text',
            required: true,
            placeholder: 'Comparte ideas para mejorar futuros encuentros de tu asociación...',
          },
        ],
      },
    ],
  },

  // 5. Formación Docente y del Personal (Formal, Matriz 1–4 + N/A, 5 niveles desde Preescolar)
  {
    id: 'tpl-docentes',
    name: 'Formación Docente y del Personal',
    audienceLabel: 'Docente / Colaborador',
    pepsalTag: 'Educativo – Cultural · Formación Continua',
    esaTag: 'ESA 1.1 / 2.4',
    askLevel: true,
    levelOptions: ALL_SCHOOL_LEVELS,
    scaleMax: 4,
    sections: [
      {
        id: 'sec-doc-pertinencia',
        title: 'Pertinencia, Objetivos e Identidad Salesiana',
        objective:
          'Evaluar la claridad de los objetivos formativos, el fortalecimiento carismático y la aplicabilidad práctica en la labor educativa.',
        questions: [
          {
            id: 'doc-1',
            text: 'Los objetivos de la jornada formativa fueron presentados con claridad y se alcanzaron conforme a lo previsto.',
            criteria: 'ESA 4.1 · Claridad y cumplimiento de objetivos formativos',
            type: 'maturity',
            required: true,
          },
          {
            id: 'doc-2',
            text: 'Los contenidos abordados fortalecieron la identidad carismática salesiana y la aplicación del Sistema Preventivo.',
            criteria: 'ESA 1.1 · PEPSAL: Reto 03 · Identidad Carismática',
            type: 'maturity',
            required: true,
          },
          {
            id: 'doc-3',
            text: 'Los aprendizajes y herramientas revisados resultan pertinentes y aplicables a la labor educativa y pastoral cotidiana.',
            criteria: 'ESA 2.4 · PEPSAL: Educativo – Cultural · Intervención 6',
            type: 'maturity',
            required: true,
          },
          {
            id: 'doc-4',
            text: 'La jornada promovió la reflexión, el diálogo y el trabajo colaborativo dentro de la Comunidad Educativa Pastoral.',
            criteria: 'PEPSAL: Reto 05 · Integración y sentido de comunidad',
            type: 'maturity',
            required: true,
          },
        ],
      },
      {
        id: 'sec-doc-metodologia',
        title: 'Conducción, Metodología y Organización',
        objective:
          'Valorar la preparación del facilitador, los recursos didácticos, las condiciones logísticas y las propuestas de continuidad.',
        questions: [
          {
            id: 'doc-5',
            text: 'El facilitador o ponente demostró dominio temático, preparación y claridad en su exposición.',
            criteria: 'ESA 2.4 · Calidad de la conducción formativa',
            type: 'maturity',
            required: true,
          },
          {
            id: 'doc-6',
            text: 'La metodología, los materiales y las dinámicas empleadas favorecieron un aprendizaje significativo.',
            criteria: 'PEPSAL: Educativo – Cultural · Intervención 4',
            type: 'maturity',
            required: true,
          },
          {
            id: 'doc-7',
            text: 'La organización logística, la puntualidad, los espacios y la distribución del tiempo fueron adecuados.',
            criteria: 'PEPSAL: Reto 06 · Gestión, infraestructura y tiempos',
            type: 'maturity',
            required: true,
          },
          {
            id: 'doc-8',
            text: '¿Considera que esta experiencia formativa contribuyó al cuidado y fortalecimiento de su vocación educativa?',
            criteria: 'PEPSAL: Reto 05 · Cuidado y bienestar del personal',
            type: 'yesno',
            required: true,
          },
          {
            id: 'doc-9',
            text: '¿Qué aprendizaje o buena práctica destaca para implementar en su labor?',
            criteria: 'ESA 2.4 · Transferencia al aula y labor pastoral',
            type: 'text',
            required: true,
            placeholder: 'Describa brevemente una herramienta o aprendizaje clave...',
          },
          {
            id: 'doc-10',
            text: '¿Qué temáticas formativas o áreas de mejora propone para próximas jornadas?',
            criteria: 'PEPSAL: Reto 08 · Mejora continua del plan de formación',
            type: 'text',
            required: true,
            placeholder: 'Temas prioritarios, modalidad, duración o recursos sugeridos...',
          },
        ],
      },
    ],
  },

  // 6. Familias: Retiros, Pláticas y Talleres (Estrellas 1–5, 5 niveles desde Preescolar)
  {
    id: 'tpl-familias',
    name: 'Familias: Retiros, Pláticas y Talleres',
    audienceLabel: 'Padre / Madre de Familia',
    pepsalTag: 'Reto 07 · Corresponsabilidad Familiar',
    esaTag: 'ESA 3.2',
    askLevel: true,
    levelOptions: ALL_SCHOOL_LEVELS,
    scaleMax: 5,
    sections: [
      {
        id: 'sec-fam-formacion',
        title: 'Formación y Vínculo Familiar',
        objective:
          'Conocer qué tan útil y significativa resultó la experiencia para acompañar la educación de sus hijos en familia.',
        questions: [
          {
            id: 'fam-1',
            text: '¿Qué tan útil resultó esta experiencia para acompañar y educar a sus hijos en casa?',
            criteria: 'ESA 3.2 · PEPSAL: Reto 07 · Corresponsabilidad familiar',
            type: 'rating',
            required: true,
          },
          {
            id: 'fam-2',
            text: '¿Cómo evalúa la claridad, preparación y dominio del ponente o facilitadores?',
            criteria: 'ESA 2.1 · Calidad formativa de la sesión',
            type: 'rating',
            required: true,
          },
          {
            id: 'fam-3',
            text: '¿Se sintió bienvenido(a) en un ambiente de confianza, escucha y espíritu de familia?',
            criteria: 'PEPSAL: Experiencia Asociativa · Acogida y espíritu de familia',
            type: 'rating',
            required: true,
          },
          {
            id: 'fam-4',
            text: '¿Qué tanto fortaleció esta actividad su vínculo con el colegio y su misión salesiana?',
            criteria: 'ESA 1.1 · Identidad y alianza familia-escuela',
            type: 'rating',
            required: true,
          },
        ],
      },
      {
        id: 'sec-fam-logistica',
        title: 'Convocatoria, Logística y Cierre',
        objective: 'Evaluar la comunicación previa, los tiempos y recoger temas de interés para futuras sesiones.',
        questions: [
          {
            id: 'fam-5',
            text: '¿La convocatoria y la comunicación previa fueron claras y oportunas?',
            criteria: 'PEPSAL: Reto 06 · Comunicación institucional',
            type: 'rating',
            required: true,
          },
          {
            id: 'fam-6',
            text: '¿El horario, la puntualidad, la duración y las instalaciones resultaron adecuados?',
            criteria: 'PEPSAL: Reto 06 · Organización y espacios',
            type: 'rating',
            required: true,
          },
          {
            id: 'fam-7',
            text: '¿Participaría en próximas pláticas, talleres o retiros para familias?',
            criteria: 'Satisfacción y disposición de participación familiar',
            type: 'yesno',
            required: true,
          },
          {
            id: 'fam-8',
            text: '¿Qué aprendizaje concreto se lleva para aplicar en su familia?',
            criteria: 'PEPSAL: Reto 07 · Impacto en el hogar',
            type: 'text',
            required: true,
            placeholder: 'Comparta alguna idea o compromiso práctico para casa...',
          },
          {
            id: 'fam-9',
            text: '¿Qué temas o inquietudes le gustaría abordar en futuras actividades para padres?',
            criteria: 'PEPSAL: Reto 08 · Detección de necesidades',
            type: 'text',
            required: true,
            placeholder: 'Ej. Comunicación con adolescentes, uso de redes, acompañamiento en la fe...',
          },
        ],
      },
    ],
  },

  // 7. Sacramentos: Comuniones y Confirmaciones (Matriz 1–4 + N/A, 5 niveles desde Preescolar)
  {
    id: 'tpl-sacramentos',
    name: 'Sacramentos: Comuniones y Confirmaciones',
    audienceLabel: 'Familia / Padrinos (Sacramentos)',
    pepsalTag: 'Educación en la Fe · Proceso Sacramental',
    esaTag: 'ESA 2.2',
    askLevel: true,
    levelOptions: ALL_SCHOOL_LEVELS,
    scaleMax: 4,
    sections: [
      {
        id: 'sec-sac-prep',
        title: 'Información y Preparación Catequética',
        objective:
          'Evaluar el nivel de cumplimiento y acompañamiento a lo largo del proceso de preparación sacramental.',
        questions: [
          {
            id: 'sac-1',
            text: 'La información sobre requisitos, fechas, horarios y trámites fue comunicada con claridad y oportunidad.',
            criteria: 'PEPSAL: Reto 06 · Comunicación clara del proceso sacramental',
            type: 'maturity',
            required: true,
          },
          {
            id: 'sac-2',
            text: 'La preparación espiritual y catequética recibida por su hijo(a) fue constante, formativa y adecuada a su edad.',
            criteria: 'ESA 2.2 · PEPSAL: Educación en la Fe · Intervención 1',
            type: 'maturity',
            required: true,
          },
          {
            id: 'sac-3',
            text: 'Las reuniones y pláticas previas para padres y padrinos resultaron claras y enriquecedoras.',
            criteria: 'PEPSAL: Reto 07 · Formación y corresponsabilidad de familias',
            type: 'maturity',
            required: true,
          },
          {
            id: 'sac-4',
            text: 'El trato, cercanía y acompañamiento de los catequistas y del equipo de Pastoral respondieron adecuadamente a sus necesidades.',
            criteria: 'ESA 3.2 · Acompañamiento pastoral a las familias',
            type: 'maturity',
            required: true,
          },
        ],
      },
      {
        id: 'sec-sac-celebracion',
        title: 'Vivencia de la Celebración y Organización',
        objective:
          'Valorar la dignidad litúrgica, la organización del templo y las áreas de mejora para el siguiente ciclo.',
        questions: [
          {
            id: 'sac-5',
            text: 'El clima de la celebración y/o retiro previo favoreció una vivencia profunda y familiar de la fe.',
            criteria: 'ESA 2.2 · PEPSAL: Educación en la Fe · Intervención 2',
            type: 'maturity',
            required: true,
          },
          {
            id: 'sac-6',
            text: 'La música, la liturgia y la ambientación del templo ayudaron a vivir dignamente el sacramento.',
            criteria: 'ESA 2.2 · Cuidado litúrgico y ambientación',
            type: 'maturity',
            required: true,
          },
          {
            id: 'sac-7',
            text: 'La organización de accesos, asignación de lugares, fotografía y puntualidad funcionó de manera ordenada.',
            criteria: 'ESA 4.1 · Logística de celebraciones sacramentales',
            type: 'maturity',
            required: true,
          },
          {
            id: 'sac-8',
            text: '¿Se sintió acompañado(a) por el Departamento de Pastoral durante todo el proceso?',
            criteria: 'PEPSAL: Reto 07 · Satisfacción y acompañamiento integral',
            type: 'yesno',
            required: true,
          },
          {
            id: 'sac-9',
            text: '¿Qué fue lo que más valoró su familia de este proceso sacramental?',
            criteria: 'ESA 2.2 · Aciertos del proceso sacramental',
            type: 'text',
            required: true,
            placeholder: 'Comparta el momento o aspecto más significativo para su familia...',
          },
          {
            id: 'sac-10',
            text: 'Observaciones o recomendaciones para mejorar el próximo ciclo de Sacramentos',
            criteria: 'PEPSAL: Reto 08 · Mejora continua',
            type: 'text',
            required: true,
            placeholder: 'Sugerencias sobre horarios, catequesis, trámites o celebración...',
          },
        ],
      },
    ],
  },

  // 8. Evaluación Interna de Logística y Comisiones (Formal, Matriz 1–4 + N/A)
  {
    id: 'tpl-logistica',
    name: 'Evaluación Interna de Logística y Comisiones',
    audienceLabel: 'Equipo Organizador / Pastoral',
    pepsalTag: 'Reto 08 · Evaluación y Mejora Continua',
    esaTag: 'ESA 4.1 / 4.2',
    askLevel: false,
    scaleMax: 4,
    sections: [
      {
        id: 'sec-log-planeacion',
        title: 'Planeación, Comisiones y Objetivo Pastoral',
        objective:
          'Evaluar internamente el cumplimiento de la Carta Descriptiva, la comunicación previa y la coordinación entre comisiones.',
        questions: [
          {
            id: 'log-1',
            text: 'Se cumplió el objetivo pastoral y el programa establecidos en la Carta Descriptiva.',
            criteria: 'ESA 4.1 · PEPSAL: Educación en la Fe · Intervención 5',
            type: 'maturity',
            required: true,
          },
          {
            id: 'log-2',
            text: 'La convocatoria, socialización y aviso a Comunicación se realizaron en tiempo y forma.',
            criteria: 'PEPSAL: Reto 06 · Convocatoria y comunicación institucional',
            type: 'maturity',
            required: true,
          },
          {
            id: 'log-3',
            text: 'La coordinación y el cumplimiento de responsabilidades entre las distintas comisiones fueron efectivos.',
            criteria: 'ESA 4.1 · Trabajo en equipo y corresponsabilidad interna',
            type: 'maturity',
            required: true,
          },
          {
            id: 'log-4',
            text: 'Los materiales, insumos y presupuesto previstos resultaron suficientes y oportunos.',
            criteria: 'ESA 4.2 · Gestión de recursos e insumos',
            type: 'maturity',
            required: true,
          },
        ],
      },
      {
        id: 'sec-log-operacion',
        title: 'Operación, Planta Física y Cierre',
        objective:
          'Valorar la ejecución técnica en sitio, el apoyo de Planta Física y definir aprendizajes para la siguiente edición.',
        questions: [
          {
            id: 'log-5',
            text: 'La preparación del lugar, ambientación, sonido, mobiliario y apoyo de Planta Física funcionaron adecuadamente.',
            criteria: 'ESA 4.2 · PEPSAL: Reto 06 · Infraestructura y soporte técnico',
            type: 'maturity',
            required: true,
          },
          {
            id: 'log-6',
            text: 'Se respetaron los tiempos, la puntualidad y los protocolos de orden, seguridad y atención a los participantes.',
            criteria: 'ESA 4.2 · PEPSAL: Experiencia Asociativa · Seguridad y orden',
            type: 'maturity',
            required: true,
          },
          {
            id: 'log-7',
            text: 'El cierre del evento (recoger, guardar y entregar el espacio en orden) se realizó correctamente.',
            criteria: 'ESA 4.1 · Cierre operativo y cuidado de instalaciones',
            type: 'maturity',
            required: true,
          },
          {
            id: 'log-8',
            text: '¿Repetiría este formato y estructura logística en la próxima edición?',
            criteria: 'PEPSAL: Reto 08 · Viabilidad y replicabilidad',
            type: 'yesno',
            required: true,
          },
          {
            id: 'log-9',
            text: 'Principales aciertos técnicos y organizativos que debemos mantener',
            criteria: 'PEPSAL: Reto 08 · Sistematización de buenas prácticas',
            type: 'text',
            required: true,
            placeholder: 'Ej. Excelente coordinación de sonido y tiempos en el patio...',
          },
          {
            id: 'log-10',
            text: 'Ajustes concretos o mejoras prioritarias para la próxima edición',
            criteria: 'PEPSAL: Reto 08 · Plan de acción y mejora continua',
            type: 'text',
            required: true,
            placeholder: 'Ej. Solicitar mobiliario con 5 días de anticipación, reforzar difusión...',
          },
        ],
      },
    ],
  },
];
