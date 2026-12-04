// Catálogo oficial del Estudio sobre el Movimiento Juvenil Salesiano (MJS)
// Encuesta adaptativa en 3 rutas: Activos (A), Ex-integrantes (B) y Nunca han participado (C).

export const MJS_STUDY_PLANTELES = [
  'Glandorff',
  'Kennedy',
  'Cordilleras',
  'TSJB (Templo San Juan Bosco)',
  'Otro / Egresado',
];

export const MJS_STUDY_LEVELS = [
  'Primaria (4° a 6°)',
  'Secundaria',
  'Preparatoria',
  'Universitario / Egresado',
];

export const MJS_STUDY_EXTERNAL_ACTIVITIES = [
  'Grupo de parroquia los sábados',
  'Club deportivo por las tardes',
  'Clases de música, arte o idiomas',
  'Ninguna actividad externa',
];

export const MJS_STUDY_ROUTES = [
  {
    id: 'active',
    label: 'Sí, actualmente participo',
    shortLabel: 'Integrante activo',
    description: 'Formo parte de una o varias asociaciones del MJS',
  },
  {
    id: 'former',
    label: 'Participé antes, pero ya no voy',
    shortLabel: 'Ex-integrante',
    description: 'Estuve en alguna asociación del MJS y dejé de asistir',
  },
  {
    id: 'never',
    label: 'No, nunca he participado',
    shortLabel: 'Nunca ha participado',
    description: 'No he formado parte de ninguna asociación del MJS',
  },
];

export const MJS_TENURE_OPTIONS = [
  'Menos de 6 meses',
  '6 meses a 1 año',
  '1 a 2 años',
  'Más de 2 años',
];

export const MJS_STAY_REASONS = [
  'Los amigos y el ambiente de familia',
  'Dinámicas, juegos, salidas y campamentos',
  'El acompañamiento de animadores y asesores',
  'Crecer en mi fe y conocer más a Dios / Don Bosco',
  'Sentirme útil ayudando a otros (servicio / apostolado)',
  'Desarrollar liderazgo y confianza en mí mismo(a)',
  'Otro',
];

export const MJS_LEAVE_REASONS = [
  'Participo en un grupo de parroquia los sábados',
  'Participo en un club deportivo por las tardes',
  'Se empalmó el horario con tareas o clases',
  'Mis amigos se salieron / cambió mi grupo',
  'Las actividades se volvieron repetitivas o aburridas',
  'No me sentí integrado(a) o acompañado(a)',
  'Cambié de nivel o plantel y ya no supe a qué grupo pasar',
  'Falta de transporte o permisos en casa',
  'Otro',
];

export const MJS_AWARENESS_OPTIONS = [
  'Sí, los conozco bien',
  'He escuchado el nombre, pero no sé bien qué hacen',
  'No, nunca había escuchado de ellos',
];

export const MJS_BARRIER_REASONS = [
  'Participo en un grupo de parroquia los sábados',
  'Participo en un club deportivo por las tardes',
  'No sabía que existían o no sé cómo inscribirme',
  'Horario incompatible con mis tardes o fines de semana',
  'Tengo otras clases (música, idiomas, arte, etc.)',
  'Me da pena llegar solo(a) / no conozco a nadie ahí',
  'Pienso que es "solo rezar" o no va con mis intereses',
  'Mis papás no pueden llevarme / falta de permiso',
  'No me ha llamado la atención',
  'Otro',
];

export const MJS_ATTRACTIVE_ACTIVITIES = [
  'Campamentos, salidas y excursiones',
  'Deportes, torneos y juegos en equipo',
  'Música, arte, teatro o medios digitales',
  'Voluntariado y ayuda social',
  'Convivencia y hacer nuevos amigos sin presión',
  'Temas reales de jóvenes (emociones, liderazgo, proyecto de vida)',
  'Espiritualidad juvenil dinámica (retiros, música, comunidad)',
];
