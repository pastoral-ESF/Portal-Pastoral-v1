export const DIRECTORY_PLANTELES = [
  'Glandorff',
  'Kennedy',
  'Cordilleras (Preescolar / Primaria)',
  'Cordilleras (Secundaria / Prepa)',
  'General',
];

export const PLANTEL_DIRECTORY_GROUPS = [
  {
    groupTitle: 'Coordinación Técnica',
    roles: [
      { key: 'coordTecnica', label: 'Coordinación Técnica' },
      { key: 'coordTecnicaAux1', label: 'Auxiliar 1 (Coord. Técnica)' },
      { key: 'coordTecnicaAux2', label: 'Auxiliar 2 (Coord. Técnica)' },
    ],
  },
  {
    groupTitle: 'Coordinación de Idiomas',
    roles: [
      { key: 'coordIdiomas', label: 'Coordinación de Idiomas' },
      { key: 'coordIdiomasAux', label: 'Auxiliar (Coord. de Idiomas)' },
    ],
  },
  {
    groupTitle: 'Coordinación de Actividades Deportivas',
    roles: [
      { key: 'coordDeportes', label: 'Coordinación de Actividades Deportivas' },
      { key: 'coordDeportesAux', label: 'Auxiliar (Actividades Deportivas)' },
    ],
  },
  {
    groupTitle: 'Coordinación de Comunicación Social',
    roles: [
      { key: 'coordComunicacion', label: 'Coordinación de Comunicación Social' },
      { key: 'coordComunicacionAux', label: 'Auxiliar (Comunicación Social)' },
    ],
  },
  {
    groupTitle: 'Psicopedagógico, Administración y Estudios',
    roles: [
      { key: 'psicopedagogico', label: 'Psicopedagógico' },
      { key: 'adminGeneral', label: 'Administración General' },
      { key: 'coordEstudiosDisciplina', label: 'Coordinación de Estudios y Disciplina' },
    ],
  },
];

export function createEmptyPlantelDirectory() {
  const dir = {};
  DIRECTORY_PLANTELES.forEach((pl) => {
    dir[pl] = { otros: '' };
    PLANTEL_DIRECTORY_GROUPS.forEach((g) => {
      g.roles.forEach((r) => {
        dir[pl][r.key] = { name: '', email: '' };
      });
    });
  });
  return dir;
}

export function mergePlantelDirectory(savedDir, legacyEmailsMap) {
  const base = createEmptyPlantelDirectory();
  DIRECTORY_PLANTELES.forEach((pl) => {
    const src =
      savedDir?.[pl] ||
      (pl === 'Cordilleras (Preescolar / Primaria)' && !savedDir?.[pl] && savedDir?.Cordilleras
        ? savedDir.Cordilleras
        : null);
    if (src && typeof src === 'object') {
      base[pl].otros = typeof src.otros === 'string' ? src.otros : '';
      PLANTEL_DIRECTORY_GROUPS.forEach((g) => {
        g.roles.forEach((r) => {
          if (src[r.key]) {
            base[pl][r.key] = {
              name: src[r.key].name || '',
              email: src[r.key].email || '',
            };
          }
        });
      });
    } else if (legacyEmailsMap?.[pl]) {
      base[pl].otros = String(legacyEmailsMap[pl] || '');
    } else if (pl === 'Cordilleras (Preescolar / Primaria)' && legacyEmailsMap?.Cordilleras) {
      base[pl].otros = String(legacyEmailsMap.Cordilleras || '');
    }
  });
  return base;
}

export function compilePlantelEmailsFromDirectory(dir) {
  const result = {};
  const extractList = (plObj) => {
    const entries = [];
    const seen = new Set();
    const pushEmail = (raw) => {
      String(raw || '')
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.includes('@'))
        .forEach((em) => {
          const low = em.toLowerCase();
          if (!seen.has(low)) {
            seen.add(low);
            entries.push(em);
          }
        });
    };
    PLANTEL_DIRECTORY_GROUPS.forEach((g) => {
      g.roles.forEach((r) => {
        pushEmail(plObj?.[r.key]?.email);
      });
    });
    pushEmail(plObj?.otros);
    return entries;
  };

  DIRECTORY_PLANTELES.forEach((pl) => {
    result[pl] = extractList(dir?.[pl] || {}).join(', ');
  });

  // Combinar ambas secciones bajo la clave "Cordilleras" para envío general del plantel
  const cordPre = extractList(dir?.['Cordilleras (Preescolar / Primaria)'] || {});
  const cordSec = extractList(dir?.['Cordilleras (Secundaria / Prepa)'] || {});
  const mergedSeen = new Set();
  const mergedCord = [];
  [...cordPre, ...cordSec].forEach((em) => {
    const low = em.toLowerCase();
    if (!mergedSeen.has(low)) {
      mergedSeen.add(low);
      mergedCord.push(em);
    }
  });
  result.Cordilleras = mergedCord.join(', ');

  return result;
}

export function countPlantelConfiguredEmails(dir, plantel) {
  const compiled = compilePlantelEmailsFromDirectory(dir)[plantel] || '';
  return compiled ? compiled.split(',').filter((s) => s.trim()).length : 0;
}
