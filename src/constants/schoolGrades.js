// Catálogo estructurado de Niveles, Grados y Grupos oficiales · ESFER Salesianos Chihuahua

export const SCHOOL_LEVELS_BY_PLANTEL = {
  Glandorff: ['Preescolar', 'Primaria'],
  Kennedy: ['Preescolar', 'Primaria'],
  Cordilleras: ['Preescolar', 'Primaria', 'Secundaria', 'Preparatoria'],
};

export const ALL_SCHOOL_LEVELS = [
  'Preescolar',
  'Primaria',
  'Secundaria',
  'Preparatoria',
];

export const GRADES_BY_LEVEL = {
  Preescolar: ['1°', '2°', '3°'],
  Primaria: ['1°', '2°', '3°', '4°', '5°', '6°'],
  Secundaria: ['1°', '2°', '3°'],
  Preparatoria: [
    '1° Semestre',
    '2° Semestre',
    '3° Semestre',
    '4° Semestre',
    '5° Semestre',
    '6° Semestre',
  ],
};

export const BASE_GROUP_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function getLevelsForPlantel(plantel = '') {
  return SCHOOL_LEVELS_BY_PLANTEL[plantel] || ALL_SCHOOL_LEVELS;
}

export function getGradesForSchoolLevel(level = '') {
  return GRADES_BY_LEVEL[level] || [];
}

export function getGroupsForSchoolLevel(level = '') {
  if (level === 'Preparatoria') {
    return ['A', 'B', 'C', 'D', 'E', 'AC', 'BC'];
  }
  return BASE_GROUP_LETTERS;
}

/**
 * Formatea Nivel, Grado y Grupo en una etiqueta uniforme y legible
 * para pases digitales, cartas responsivas, escáner y Excel.
 */
export function formatSchoolGradeGroup({ level = '', grade = '', group = '' }) {
  const cleanLevel = String(level || '').trim();
  const cleanGrade = String(grade || '').trim();
  const cleanGroup = String(group || '').trim().toUpperCase();

  if (!cleanLevel && !cleanGrade && !cleanGroup) return '';

  const shortGrade =
    cleanLevel === 'Preparatoria'
      ? cleanGrade.replace(/\s*Semestre/i, ' Sem.')
      : cleanGrade;

  const mainPart = [shortGrade, cleanGroup].filter(Boolean).join(' ');
  return cleanLevel ? `${mainPart} · ${cleanLevel}` : mainPart;
}

/**
 * Intenta descomponer un texto previo (ej. de inscripción precargada: "3°B", "2° C · Primaria", "4°A")
 * en { level, grade, group } para preseleccionar los menús automáticamente.
 */
export function parseSchoolGradeGroup(raw = '', plantel = '') {
  const txt = String(raw || '').trim();
  if (!txt) return { level: '', grade: '', group: '' };

  const low = txt.toLowerCase();
  let level = '';
  if (low.includes('preesc') || low.includes('kinder')) level = 'Preescolar';
  else if (low.includes('prim')) level = 'Primaria';
  else if (low.includes('secu')) level = 'Secundaria';
  else if (low.includes('prep') || low.includes('bach') || low.includes('sem')) {
    level = 'Preparatoria';
  }

  let grade = '';
  let group = '';

  const numMatch = txt.match(/([1-6])/);
  if (numMatch) {
    const n = numMatch[1];
    grade = level === 'Preparatoria' ? `${n}° Semestre` : `${n}°`;
    if (!level && ['4', '5', '6'].includes(n) && (plantel === 'Kennedy' || plantel === 'Glandorff')) {
      level = 'Primaria';
    }
  }

  const groupMatch = txt
    .replace(/preescolar|primaria|secundaria|preparatoria|semestre|sem\.?/gi, '')
    .match(/\b([A-F]|AC|BC)\b/i) || txt.match(/[1-6]\s*[°º]?\s*([A-F]|AC|BC)/i);

  if (groupMatch && groupMatch[1]) {
    group = groupMatch[1].toUpperCase();
  }

  return { level, grade, group };
}
