// Servicio privado de validación de alumnos ESFER contra Padrón CSV (Colección Firestore: "studentRoster")
// Regla blindada: el formulario público solo puede consultar claves exactas (getDoc); nunca listar alumnos.

import { doc, getDoc, writeBatch } from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';

const LOCAL_ROSTER_KEY = 'portal_pastoral_student_roster_v1';

function normTokenText(str = '') {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normPlantel(str = '') {
  const n = normTokenText(str);
  if (n.includes('glandorff')) return 'glandorff';
  if (n.includes('kennedy')) return 'kennedy';
  if (n.includes('cordilleras')) return 'cordilleras';
  return n;
}

function sortedNameBag(str = '') {
  const tokens = normTokenText(str)
    .split(' ')
    .filter((t) => t.length > 0)
    .sort();
  return tokens.join('_');
}

function safeDocId(raw = '') {
  return String(raw || '')
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 140);
}

/**
 * Parser CSV compatible con comillas y comas internas (ej. "Apellidos, Nombre(s)").
 */
export function parseStudentRosterCsv(csvText = '') {
  const cleanText = String(csvText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let curRow = [];
  let curField = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i += 1) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        curField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        curField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      curRow.push(curField.trim());
      curField = '';
    } else if (ch === '\r' && next === '\n') {
      curRow.push(curField.trim());
      rows.push(curRow);
      curRow = [];
      curField = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      curRow.push(curField.trim());
      rows.push(curRow);
      curRow = [];
      curField = '';
    } else {
      curField += ch;
    }
  }
  if (curField.length > 0 || curRow.length > 0) {
    curRow.push(curField.trim());
    rows.push(curRow);
  }

  const nonEmpty = rows.filter((r) => r.some((c) => c.trim().length > 0));
  if (nonEmpty.length < 2) {
    throw new Error('El archivo CSV está vacío o no tiene filas de alumnos.');
  }

  const headers = nonEmpty[0].map((h) => normTokenText(h));
  const idxMatricula = headers.findIndex((h) => h.includes('matricula') || h === 'id');
  const idxNombre = headers.findIndex((h) => h.includes('nombre') || h.includes('alumno'));
  const idxGrupo = headers.findIndex((h) => h.includes('grupo') || h.includes('grado'));
  const idxPlantel = headers.findIndex((h) => h.includes('plantel') || h.includes('sede'));

  if (idxNombre === -1) {
    throw new Error('No se encontró la columna "Nombre" en el archivo CSV.');
  }

  const students = [];
  for (let i = 1; i < nonEmpty.length; i += 1) {
    const r = nonEmpty[i];
    const nombre = (r[idxNombre] || '').trim();
    if (!nombre) continue;
    const matricula = idxMatricula >= 0 ? (r[idxMatricula] || '').trim() : '';
    const grupo = idxGrupo >= 0 ? (r[idxGrupo] || '').trim() : '';
    const plantel = idxPlantel >= 0 ? (r[idxPlantel] || '').trim() : '';
    students.push({ matricula, nombre, grupo, plantel });
  }
  return students;
}

/**
 * Genera las claves de validación para un alumno:
 * - Clave completa de nombre (palabras ordenadas, indiferente a "Apellidos, Nombre" vs "Nombre Apellidos") + plantel
 * - Clave corta (si tiene 2 nombres de pila, también indexa solo primer nombre + apellidos) + plantel
 * - Clave por matrícula exacta (si cuenta con matrícula)
 */
function buildStudentEntries(student) {
  const entries = [];
  const pKey = normPlantel(student.plantel);
  const studentKey = student.matricula
    ? `mat_${safeDocId(normTokenText(student.matricula))}`
    : `np_${safeDocId(`${sortedNameBag(student.nombre)}__${pKey}`)}`;

  const payload = {
    verified: true,
    studentKey,
    plantel: student.plantel || '',
    grupo: student.grupo || '',
    matricula: student.matricula || '',
  };

  // 1. Nombre completo (bolsa ordenada de palabras) + plantel
  const fullBag = sortedNameBag(student.nombre);
  if (fullBag) {
    entries.push({
      docId: `np_${safeDocId(`${fullBag}__${pKey}`)}`,
      payload,
    });
    // Si tiene formato "Apellidos, Nombre1 Nombre2", también indexar "Apellidos + Nombre1"
    if (student.nombre.includes(',')) {
      const [lastPart, firstPart] = student.nombre.split(',');
      const firstWords = normTokenText(firstPart).split(' ').filter(Boolean);
      if (firstWords.length >= 2) {
        const shortBag = sortedNameBag(`${lastPart} ${firstWords[0]}`);
        entries.push({
          docId: `np_${safeDocId(`${shortBag}__${pKey}`)}`,
          payload,
        });
      }
    }
  }

  // 2. Matrícula exacta
  if (student.matricula) {
    const cleanMat = safeDocId(normTokenText(student.matricula));
    if (cleanMat) {
      entries.push({
        docId: `mat_${cleanMat}`,
        payload,
      });
    }
  }

  return entries;
}

export const studentRosterService = {
  async uploadRosterFromCsv(csvText, onProgress) {
    const students = parseStudentRosterCsv(csvText);
    if (students.length === 0) {
      throw new Error('No se encontraron alumnos válidos en el CSV.');
    }

    const entryMap = new Map();
    students.forEach((st) => {
      buildStudentEntries(st).forEach((e) => {
        entryMap.set(e.docId, e.payload);
      });
    });

    const allEntries = Array.from(entryMap.entries());
    const meta = {
      studentCount: students.length,
      keyCount: allEntries.length,
      updatedAt: new Date().toISOString(),
    };

    if (isFirebaseConfigured && firestoreDb) {
      const CHUNK = 400;
      for (let i = 0; i < allEntries.length; i += CHUNK) {
        const batch = writeBatch(firestoreDb);
        const slice = allEntries.slice(i, i + CHUNK);
        slice.forEach(([docId, payload]) => {
          batch.set(doc(firestoreDb, 'studentRoster', docId), payload);
        });
        await batch.commit();
        onProgress?.(Math.min(100, Math.round(((i + slice.length) / allEntries.length) * 100)));
      }
      const metaBatch = writeBatch(firestoreDb);
      metaBatch.set(doc(firestoreDb, 'studentRoster', '_meta'), meta);
      await metaBatch.commit();
      return meta;
    }

    // Respaldo local
    const obj = Object.fromEntries(allEntries);
    obj._meta = meta;
    try {
      window.localStorage.setItem(LOCAL_ROSTER_KEY, JSON.stringify(obj));
    } catch {
      // ignore
    }
    onProgress?.(100);
    return meta;
  },

  async getRosterMeta() {
    if (isFirebaseConfigured && firestoreDb) {
      try {
        const snap = await getDoc(doc(firestoreDb, 'studentRoster', '_meta'));
        return snap.exists() ? snap.data() : null;
      } catch {
        return null;
      }
    }
    try {
      const raw = window.localStorage.getItem(LOCAL_ROSTER_KEY);
      return raw ? JSON.parse(raw)._meta || null : null;
    } catch {
      return null;
    }
  },

  async validateStudent({ studentName = '', plantel = '', matricula = '' }) {
    const candidateIds = [];

    if (matricula && String(matricula).trim()) {
      const cleanMat = safeDocId(normTokenText(matricula));
      if (cleanMat) candidateIds.push(`mat_${cleanMat}`);
    }

    const pKey = normPlantel(plantel);
    const fullBag = sortedNameBag(studentName);
    if (fullBag && pKey) {
      candidateIds.push(`np_${safeDocId(`${fullBag}__${pKey}`)}`);
    }

    if (candidateIds.length === 0) {
      return { matched: false };
    }

    if (isFirebaseConfigured && firestoreDb) {
      for (const id of candidateIds) {
        try {
          const snap = await getDoc(doc(firestoreDb, 'studentRoster', id));
          if (snap.exists() && snap.data()?.verified === true) {
            return { matched: true, ...snap.data() };
          }
        } catch {
          // ignore
        }
      }
      return { matched: false };
    }

    try {
      const raw = window.localStorage.getItem(LOCAL_ROSTER_KEY);
      const map = raw ? JSON.parse(raw) : {};
      for (const id of candidateIds) {
        if (map[id]?.verified) return { matched: true, ...map[id] };
      }
    } catch {
      // ignore
    }
    return { matched: false };
  },
};
