// Servicio de Puntualidad y Asistencia (Nómina · Tiempo Completo / Coordinación)
// Colecciones privadas en Firestore: "payrollConfig" y "payrollReports" (solo equipo autenticado)

import {
  collection,
  doc,
  getDoc,
  setDoc,
  getDocs,
  deleteDoc,
  query,
  orderBy,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';

const LOCAL_CONFIG_KEY = 'portal_pastoral_payroll_config_v1';
const LOCAL_REPORTS_KEY = 'portal_pastoral_payroll_reports_v1';

export const DEFAULT_PAYROLL_STAFF = [
  { id: 'staff-margarita', name: 'Margarita Flores', plantel: 'Glandorff', active: true },
  { id: 'staff-ismael', name: 'Ismael Coronel', plantel: 'S-P Cordilleras', active: true },
  { id: 'staff-diego', name: 'Diego González', plantel: 'Kennedy', active: true },
  { id: 'staff-daniel', name: 'Daniel García', plantel: 'P-P Cordilleras', active: true },
];

export const DEFAULT_PAYROLL_CONFIG = {
  staff: DEFAULT_PAYROLL_STAFF,
  accountingEmails: '',
  disciplineEmails: '',
};

/**
 * Tipos de incidencia oficiales (Tiempo Completo / Coordinación ESFER Salesianos)
 */
export const INCIDENT_TYPES = [
  {
    id: 'retardo',
    label: 'Retardo (1 min o más)',
    shortLabel: 'Retardo',
    category: 'retardo',
    needsMinutes: true,
    badgeCls: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  {
    id: 'falta',
    label: 'Falta (no asistió a la jornada)',
    shortLabel: 'Falta (1 día)',
    category: 'falta',
    needsMinutes: false,
    badgeCls: 'bg-rose-100 text-rose-900 border-rose-300',
  },
  {
    id: 'incapacidad_imss',
    label: 'Incapacidad expedida por el IMSS (se descuenta día)',
    shortLabel: 'Incapacidad IMSS',
    category: 'falta',
    needsMinutes: false,
    badgeCls: 'bg-rose-100 text-rose-900 border-rose-300',
  },
  {
    id: 'media_jornada',
    label: 'Laboró menos de media jornada (descuento ½ día)',
    shortLabel: 'Menos de ½ jornada',
    category: 'falta',
    needsMinutes: false,
    badgeCls: 'bg-orange-100 text-orange-900 border-orange-300',
  },
  {
    id: 'permiso_sin_goce',
    label: 'Permiso personal sin goce de sueldo (pierde bono)',
    shortLabel: 'Permiso sin goce',
    category: 'permiso',
    needsMinutes: false,
    badgeCls: 'bg-purple-100 text-purple-900 border-purple-300',
  },
  {
    id: 'salida',
    label: 'Salida en jornada (>30 min o 2+ salidas pierde bono)',
    shortLabel: 'Salida',
    category: 'permiso',
    needsMinutes: true,
    badgeCls: 'bg-indigo-100 text-indigo-900 border-indigo-300',
  },
  {
    id: 'imss_estudios',
    label: 'Estudios del IMSS (no descuenta bono)',
    shortLabel: 'Estudios IMSS',
    category: 'imss_ok',
    needsMinutes: false,
    badgeCls: 'bg-sky-100 text-sky-900 border-sky-200',
  },
  {
    id: 'imss_guarderia',
    label: 'Adaptación guardería IMSS (no descuenta bono)',
    shortLabel: 'Guardería IMSS',
    category: 'imss_ok',
    needsMinutes: false,
    badgeCls: 'bg-sky-100 text-sky-900 border-sky-200',
  },
  {
    id: 'permiso_salesiano',
    label: 'Permiso autorizado por Salesiano / Dirección (no descuenta bono)',
    shortLabel: 'Permiso Salesiano',
    category: 'justified_ok',
    needsMinutes: false,
    badgeCls: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  {
    id: 'accidente_externo',
    label: 'Accidente fuera del trabajo / Fuerza mayor (no descuenta bono)',
    shortLabel: 'Accidente externo',
    category: 'justified_ok',
    needsMinutes: false,
    badgeCls: 'bg-teal-100 text-teal-900 border-teal-300',
  },
  {
    id: 'falta_justificada',
    label: 'Falta justificada sin descuento de bono (otro motivo)',
    shortLabel: 'Falta justificada',
    category: 'justified_ok',
    needsMinutes: false,
    badgeCls: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  },
];

function extractDayNumber(isoDate = '') {
  const parts = String(isoDate || '').split('-');
  return parts.length === 3 ? String(Number(parts[2])) : String(isoDate || '').trim();
}

/**
 * Evalúa automáticamente una persona para una quincena según los
 * Lineamientos Oficiales de Tiempo Completo / Coordinación ESFER Salesianos.
 */
export function evaluateStaffQuincena(incidents = [], manualOverride = null) {
  const list = Array.isArray(incidents) ? incidents : [];
  const retardos = list.filter((i) => i.type === 'retardo');
  const faltas = list.filter(
    (i) => i.type === 'falta' || i.type === 'incapacidad_imss' || i.type === 'media_jornada'
  );
  const permisosSinGoce = list.filter((i) => i.type === 'permiso_sin_goce');
  const salidas = list.filter((i) => i.type === 'salida');
  const imssOk = list.filter((i) => i.type === 'imss_estudios' || i.type === 'imss_guarderia');
  const justifiedOk = list.filter(
    (i) =>
      i.type === 'permiso_salesiano' ||
      i.type === 'accidente_externo' ||
      i.type === 'falta_justificada'
  );

  const retardosOver30 = retardos.filter((r) => Number(r.minutes || 0) >= 30);
  const salidasOver30 = salidas.filter((s) => Number(s.minutes || 0) >= 30);

  let autoBono = true;
  let descuentoPesos = 0;
  let descuentoDias = 0;
  const reasons = [];

  // 1. Retardos
  if (retardos.length >= 3) {
    autoBono = false;
    reasons.push(`${retardos.length} retardos en la quincena`);
  } else if (retardosOver30.length >= 1) {
    autoBono = false;
    reasons.push(`Retardo de 30 min o más`);
  } else if (retardos.length === 2) {
    descuentoPesos = 20;
    reasons.push('2 retardos (descuento $20.00)');
  } else if (retardos.length === 1) {
    descuentoPesos = 10;
    reasons.push('1 retardo (descuento $10.00)');
  }

  // 2. Permisos y salidas
  if (permisosSinGoce.length > 0) {
    autoBono = false;
    reasons.push('Permiso personal sin goce de sueldo');
  }
  if (salidasOver30.length > 0) {
    autoBono = false;
    reasons.push('Salida de 30 min o más');
  } else if (salidas.length >= 2) {
    autoBono = false;
    reasons.push(`${salidas.length} salidas en la quincena`);
  }

  // 3. Faltas / Incapacidades / Media jornada
  faltas.forEach((f) => {
    autoBono = false;
    if (f.type === 'media_jornada') {
      descuentoDias += 0.5;
      reasons.push('Laboró menos de media jornada (½ día)');
    } else if (f.type === 'incapacidad_imss') {
      descuentoDias += 1;
      reasons.push('Incapacidad IMSS (se descuenta día)');
    } else {
      descuentoDias += 1;
      reasons.push('Falta a jornada laboral');
    }
  });

  if (imssOk.length > 0) {
    imssOk.forEach((x) => {
      const base = x.type === 'imss_estudios' ? 'Estudios IMSS' : 'Guardería IMSS';
      const day = extractDayNumber(x.date);
      const noteTxt = x.note ? `: ${x.note.trim()}` : '';
      reasons.push(`${base}${day ? ` (día ${day})` : ''}${noteTxt} (no descuenta bono)`);
    });
  }

  if (justifiedOk.length > 0) {
    justifiedOk.forEach((x) => {
      const base =
        x.type === 'permiso_salesiano'
          ? 'Permiso autorizado por Salesiano'
          : x.type === 'accidente_externo'
            ? 'Accidente fuera del trabajo'
            : 'Falta justificada';
      const day = extractDayNumber(x.date);
      const noteTxt = x.note ? `: ${x.note.trim()}` : '';
      reasons.push(`${base}${day ? ` (día ${day})` : ''}${noteTxt} (no descuenta bono)`);
    });
  }

  // Notas individuales de otras incidencias (retardos, faltas, salidas, permisos)
  list
    .filter(
      (i) =>
        i.note &&
        i.note.trim() &&
        !['imss_estudios', 'imss_guarderia', 'permiso_salesiano', 'accidente_externo', 'falta_justificada'].includes(
          i.type
        )
    )
    .forEach((i) => {
      const day = extractDayNumber(i.date);
      reasons.push(`${day ? `Día ${day}: ` : ''}${i.note.trim()}`);
    });

  const finalBono =
    manualOverride === 'SI' ? true : manualOverride === 'NO' ? false : autoBono;

  const retardoDays = retardos
    .map((r) => extractDayNumber(r.date))
    .filter(Boolean)
    .join(', ');
  const maxMinutes = retardos.reduce((mx, r) => Math.max(mx, Number(r.minutes || 0)), 0);
  const tiempoText =
    retardos.length === 0
      ? ''
      : retardosOver30.length > 0
        ? `${maxMinutes} min +`
        : maxMinutes > 0
          ? `${maxMinutes} min`
          : '';

  const allAbsenceDays = [...faltas, ...justifiedOk]
    .map((f) => extractDayNumber(f.date))
    .filter(Boolean)
    .join(', ');

  const needsCommitmentLetter = retardosOver30.length >= 2;

  return {
    hasRetardos: retardos.length > 0,
    retardoCount: retardos.length,
    retardosOver30Count: retardosOver30.length,
    retardoDays,
    tiempoText,
    hasFaltas: faltas.length > 0 || justifiedOk.length > 0,
    hasUnjustifiedFaltas: faltas.length > 0,
    justifiedCount: justifiedOk.length,
    faltaCount: faltas.length,
    faltaDays: allAbsenceDays,
    autoBono,
    finalBono,
    descuentoPesos: finalBono ? descuentoPesos : 0,
    descuentoDias,
    autoComment: reasons.join(' · '),
    needsCommitmentLetterThisPeriod: needsCommitmentLetter,
  };
}

/**
 * Calcula sugerencias de intervención acumuladas entre quincenas para un empleado.
 */
export function evaluateInterventionsForStaff(staffId, allReports = [], currentReportId = '') {
  let quincenasSinBono = 0;
  let cartasCompromiso = 0;
  let twoOver30InCurrent = false;

  (allReports || []).forEach((rep) => {
    const entry = (rep.entries || []).find((e) => e.staffId === staffId);
    if (!entry) return;
    const ev = evaluateStaffQuincena(entry.incidents || [], entry.bonoOverride || null);
    if (!ev.finalBono) quincenasSinBono += 1;
    if (entry.commitmentLetterSigned) cartasCompromiso += 1;
    if (rep.id === currentReportId && ev.needsCommitmentLetterThisPeriod) {
      twoOver30InCurrent = true;
    }
  });

  if (cartasCompromiso >= 2) {
    return {
      level: 'rrhh',
      label: 'Notificar a Recursos Humanos',
      detail: `Acumula ${cartasCompromiso} cartas compromiso`,
      quincenasSinBono,
      cartasCompromiso,
    };
  }
  if (quincenasSinBono >= 2 || twoOver30InCurrent) {
    return {
      level: 'carta',
      label: 'Recomendar Carta Compromiso',
      detail: twoOver30InCurrent
        ? '2+ retardos de 30 min o más en esta quincena'
        : `${quincenasSinBono} quincenas sin bono acumuladas`,
      quincenasSinBono,
      cartasCompromiso,
    };
  }
  if (quincenasSinBono === 1) {
    return {
      level: 'dialogo',
      label: 'Sugerido: Diálogo abierto',
      detail: '1 quincena sin bono',
      quincenasSinBono,
      cartasCompromiso,
    };
  }
  return {
    level: 'ok',
    label: 'Sin alertas',
    detail: '',
    quincenasSinBono,
    cartasCompromiso,
  };
}

export function getSuggestedQuincenaDates(baseDate = new Date()) {
  const y = baseDate.getFullYear();
  const m = baseDate.getMonth();
  const d = baseDate.getDate();
  const pad = (n) => String(n).padStart(2, '0');
  if (d <= 15) {
    return {
      startDate: `${y}-${pad(m + 1)}-01`,
      endDate: `${y}-${pad(m + 1)}-15`,
    };
  }
  const lastDay = new Date(y, m + 1, 0).getDate();
  return {
    startDate: `${y}-${pad(m + 1)}-16`,
    endDate: `${y}-${pad(m + 1)}-${pad(lastDay)}`,
  };
}

function readLocal(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key, val) {
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore
  }
}

export const payrollAttendanceService = {
  async getConfig() {
    if (isFirebaseConfigured && firestoreDb) {
      const snap = await getDoc(doc(firestoreDb, 'payrollConfig', 'main'));
      if (snap.exists()) {
        return { ...DEFAULT_PAYROLL_CONFIG, ...snap.data() };
      }
      return { ...DEFAULT_PAYROLL_CONFIG };
    }
    return { ...DEFAULT_PAYROLL_CONFIG, ...readLocal(LOCAL_CONFIG_KEY, {}) };
  },

  async saveConfig(config) {
    const clean = JSON.parse(
      JSON.stringify({
        ...DEFAULT_PAYROLL_CONFIG,
        ...config,
        updatedAt: new Date().toISOString(),
      })
    );
    if (isFirebaseConfigured && firestoreDb) {
      await setDoc(doc(firestoreDb, 'payrollConfig', 'main'), clean, { merge: true });
      return clean;
    }
    writeLocal(LOCAL_CONFIG_KEY, clean);
    return clean;
  },

  async listReports() {
    if (isFirebaseConfigured && firestoreDb) {
      const q = query(collection(firestoreDb, 'payrollReports'), orderBy('startDate', 'desc'));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    return readLocal(LOCAL_REPORTS_KEY, []);
  },

  async saveReport(report) {
    const now = new Date().toISOString();
    const id = report.id || `nomina-${report.startDate || Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const clean = JSON.parse(
      JSON.stringify({
        ...report,
        id,
        updatedAt: now,
        createdAt: report.createdAt || now,
      })
    );
    if (isFirebaseConfigured && firestoreDb) {
      await setDoc(doc(firestoreDb, 'payrollReports', id), clean, { merge: true });
      return clean;
    }
    const prev = readLocal(LOCAL_REPORTS_KEY, []);
    const next = [clean, ...prev.filter((r) => r.id !== id)];
    writeLocal(LOCAL_REPORTS_KEY, next);
    return clean;
  },

  async deleteReport(id) {
    if (!id) return;
    if (isFirebaseConfigured && firestoreDb) {
      await deleteDoc(doc(firestoreDb, 'payrollReports', id));
      return;
    }
    const prev = readLocal(LOCAL_REPORTS_KEY, []);
    writeLocal(
      LOCAL_REPORTS_KEY,
      prev.filter((r) => r.id !== id)
    );
  },
};
