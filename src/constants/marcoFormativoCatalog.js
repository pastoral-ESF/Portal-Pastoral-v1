// Catálogo oficial del Estudio de Caracterización de Destinatarios
// para la elaboración del Marco Formativo ESFER Salesianos Chihuahua.

export const MARCO_FORMATIVO_INTRO =
  'Estamos elaborando el marco formativo de ESFER Salesianos, el cual requiere definir la caracterización de nuestros destinatarios. Es cierto que existen muchas teorías evolutivas acerca de las etapas del desarrollo en las diversas dimensiones de la persona, pero en esta ocasión requerimos definir cómo son nuestros destinatarios en este contexto puntual de la Ciudad de Chihuahua y más aún de nuestro Colegio Salesiano.\n\nCon la finalidad de elaborar un perfil de atención en colaboración con los distintos actores educativos involucrados en la atención de los alumnos, te pedimos que puedas colaborar desde tu visión y sin nada más que tu experiencia (sin consultar ningún autor) aportando comentarios acerca de las siguientes áreas de los destinatarios que atiendes:';

// Únicamente planteles ESFER (sin TSJB)
export const MARCO_PLANTEL_OPTIONS = [
  'Glandorff',
  'Kennedy',
  'Cordilleras',
  'General / Transversal',
];

// Únicamente personal de la Comunidad Educativo-Pastoral ESFER
export const MARCO_ROLE_OPTIONS = [
  'Docente',
  'Directivo / Coordinador',
  'Agente de Pastoral',
  'Psicopedagogía / Orientación',
  'Personal administrativo',
  'Personal de planta física',
  'Salesiano',
];

export const MARCO_SECTIONS = [
  {
    id: 'Preescolar',
    label: 'Preescolar',
    grades: ['1° de Preescolar', '2° de Preescolar', '3° de Preescolar'],
  },
  {
    id: 'Primaria',
    label: 'Primaria',
    grades: [
      '1° de Primaria',
      '2° de Primaria',
      '3° de Primaria',
      '4° de Primaria',
      '5° de Primaria',
      '6° de Primaria',
    ],
  },
  {
    id: 'Secundaria',
    label: 'Secundaria',
    grades: ['1° de Secundaria', '2° de Secundaria', '3° de Secundaria'],
  },
  {
    id: 'Preparatoria',
    label: 'Preparatoria',
    grades: [
      '1° Semestre de Preparatoria',
      '2° Semestre de Preparatoria',
      '3° Semestre de Preparatoria',
      '4° Semestre de Preparatoria',
      '5° Semestre de Preparatoria',
      '6° Semestre de Preparatoria',
    ],
  },
];

export const ALL_MARCO_GRADES = MARCO_SECTIONS.flatMap((sec) =>
  sec.grades.map((grade) => ({ section: sec.id, grade }))
);

export const MARCO_DIMENSIONS = [
  {
    id: 'fisica',
    number: 1,
    shortTitle: 'Física y psicomotriz',
    promptTitle: 'Sobre la dimensión física y psicomotriz de tus alumnos',
    positivePlaceholder:
      'Ej. Tienen mucha energía en actividades deportivas, buena coordinación motriz, disfrutan el juego al aire libre...',
    opportunityPlaceholder:
      'Ej. Se observa sedentarismo, cansancio por desvelo con pantallas, hábitos de alimentación o postura...',
  },
  {
    id: 'cognitiva',
    number: 2,
    shortTitle: 'Cognitiva y lingüística',
    promptTitle: 'Sobre la dimensión cognitiva y lingüística',
    positivePlaceholder:
      'Ej. Curiosidad intelectual, facilidad con herramientas digitales, buena participación oral cuando el tema les interesa...',
    opportunityPlaceholder:
      'Ej. Dificultad para sostener la atención prolongada, comprensión lectora, redacción o expresión estructurada...',
  },
  {
    id: 'socioemocional',
    number: 3,
    shortTitle: 'Socioemocional y afectiva',
    promptTitle: 'Sobre la dimensión socioemocional y afectiva',
    positivePlaceholder:
      'Ej. Empatía con compañeros en necesidad, búsqueda de cercanía y escucha, espontaneidad y cariño hacia sus maestros...',
    opportunityPlaceholder:
      'Ej. Baja tolerancia a la frustración, manejo de la ansiedad o estrés, regulación emocional ante conflictos...',
  },
  {
    id: 'moral',
    number: 4,
    shortTitle: 'Moral',
    promptTitle: 'Sobre la dimensión moral',
    positivePlaceholder:
      'Ej. Sentido de justicia, solidaridad en campañas, respeto cuando se dialoga con claridad y coherencia...',
    opportunityPlaceholder:
      'Ej. Dificultad para asumir consecuencias de sus actos, honestidad académica, respeto a acuerdos sin supervisión...',
  },
  {
    id: 'relacional',
    number: 5,
    shortTitle: 'Relacional y social: pares y padres',
    promptTitle: 'Sobre la dimensión relacional y social: pares y padres',
    positivePlaceholder:
      'Ej. Fuerte sentido de amistad y pertenencia al grupo, valoración del apoyo familiar, disfrutan el trabajo en equipo...',
    opportunityPlaceholder:
      'Ej. Conflictos por redes sociales, exclusión en subgrupos, comunicación limitada o sobreprotección en casa...',
  },
  {
    id: 'espiritual',
    number: 6,
    shortTitle: 'Espiritual',
    promptTitle: 'Sobre la dimensión Espiritual',
    positivePlaceholder:
      'Ej. Apertura en retiros y momentos de silencio, sensibilidad hacia Don Bosco, gratitud y preguntas profundas sobre el sentido de vida...',
    opportunityPlaceholder:
      'Ej. Poca práctica religiosa en familia, distracción en celebraciones litúrgicas, dificultad para conectar fe y vida diaria...',
  },
];

export function getGradesForSection(sectionId) {
  const sec = MARCO_SECTIONS.find((s) => s.id === sectionId);
  return sec ? sec.grades : [];
}
