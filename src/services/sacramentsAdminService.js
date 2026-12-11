// Servicio de Administración de Sacramentos (Confirmaciones y Primeras Comuniones)
// Colección privada en Firestore: "sacramentRecords" (solo equipo pastoral autenticado)

import {
  collection,
  doc,
  setDoc,
  getDocs,
  deleteDoc,
  query,
  orderBy,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';

const COLLECTION_NAME = 'sacramentRecords';
const LOCAL_STORAGE_KEY = 'portal_pastoral_sacraments_records_v1';

export const SACRAMENT_TYPES = {
  CONFIRMACION: 'confirmacion',
  PRIMERA_COMUNION: 'primera_comunion',
};

export const CONFIRMATION_PLANTELES = ['Kennedy', 'Cordilleras'];
export const FIRST_COMMUNION_PLANTELES = ['Glandorff', 'Cordilleras'];
export const SACRAMENT_PLANTELES = CONFIRMATION_PLANTELES;

export const DEFAULT_GROUPS_BY_PLANTEL = {
  Kennedy: ['3°A', '3°B', '3°C', '3°D'],
  Cordilleras: ['3°A', '3°B', '3°C'],
  Glandorff: ['3°A', '3°B', '3°C', 'Extemporáneo'],
};

export const DEFAULT_GROUPS_BY_SACRAMENT = {
  [SACRAMENT_TYPES.CONFIRMACION]: {
    Kennedy: ['3°A', '3°B', '3°C', '3°D'],
    Cordilleras: ['3°A', '3°B', '3°C'],
  },
  [SACRAMENT_TYPES.PRIMERA_COMUNION]: {
    Glandorff: ['3°A', '3°B', '3°C', 'Extemporáneo'],
    Cordilleras: ['3°A', '3°B', '3°C', 'Extemporáneo'],
  },
};

export function getPlantelesForSacrament(sacramentType) {
  return sacramentType === SACRAMENT_TYPES.PRIMERA_COMUNION
    ? FIRST_COMMUNION_PLANTELES
    : CONFIRMATION_PLANTELES;
}

export function getDefaultGroupsForSacrament(sacramentType, plantel) {
  const byType =
    DEFAULT_GROUPS_BY_SACRAMENT[sacramentType] ||
    DEFAULT_GROUPS_BY_SACRAMENT[SACRAMENT_TYPES.CONFIRMACION];
  if (plantel && byType[plantel]) return byType[plantel];
  return sacramentType === SACRAMENT_TYPES.PRIMERA_COMUNION
    ? ['3°A', '3°B', '3°C', 'Extemporáneo']
    : ['3°A', '3°B', '3°C', '3°D'];
}

export const SPONSOR_MARITAL_OPTIONS = ['Soltero/a', 'Casado/a'];

export function normalizeTextKey(str = '') {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function cleanPhoneDigits(str = '') {
  return String(str || '').replace(/\D+/g, '').slice(0, 10);
}

export function getFullStudentName(rec = {}) {
  const first = String(rec.firstName || '').trim();
  const last = String(rec.lastName || '').trim();
  if (first || last) return `${first} ${last}`.trim();
  return String(rec.fullName || '').trim();
}

export function buildDedupKey(rec = {}) {
  const type = rec.sacramentType || SACRAMENT_TYPES.CONFIRMACION;
  const plantel = normalizeTextKey(rec.plantel || 'Kennedy');
  const full = normalizeTextKey(getFullStudentName(rec));
  return `${type}::${plantel}::${full}`;
}

/**
 * Evalúa automáticamente el estado del expediente de Confirmación o Primera Comunión:
 * - ready (Verde): todos los documentos requeridos + pago confirmado
 * - pending_payment (Amarillo): todos los documentos requeridos completos, falta pago
 * - missing_docs (Rojo): falta algún documento requerido
 */
export function evaluateConfirmationStatus(rec = {}) {
  const isFirstCommunion = rec.sacramentType === SACRAMENT_TYPES.PRIMERA_COMUNION;
  const missingDocs = [];
  const warnings = [];

  if (!rec.hasBaptism) missingDocs.push('Acta de Bautismo');
  if (!isFirstCommunion && !rec.hasFirstCommunion) {
    missingDocs.push('Boleta de Primera Comunión');
  }

  const hasSponsorName = Boolean(String(rec.sponsorName || '').trim());
  if (!hasSponsorName) {
    missingDocs.push('Nombre de Padrino/Madrina');
  } else {
    if (!rec.hasSponsorConfirmation) {
      missingDocs.push('Confirmación de Padrino/Madrina');
    }
    const isMarried = rec.sponsorMaritalStatus === 'Casado/a';
    if (isMarried && !rec.hasSponsorMarriage) {
      missingDocs.push('Acta de Matrimonio (Padrino/Madrina)');
    }
  }

  if (!String(rec.parentName || '').trim()) {
    warnings.push('Nombre de papá/mamá');
  }
  if (cleanPhoneDigits(rec.contactPhone).length < 10) {
    warnings.push('Teléfono de contacto');
  }

  const docsComplete = missingDocs.length === 0;
  const isPaid = Boolean(rec.paid);
  const slipDelivered = Boolean(rec.paymentSlipDelivered);

  if (docsComplete && isPaid) {
    return {
      status: 'ready',
      label: 'Listo y pagado',
      shortLabel: 'Listo',
      missingDocs,
      warnings,
      docsComplete: true,
      badgeCls: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      dotCls: 'bg-emerald-500',
    };
  }

  if (docsComplete && !isPaid) {
    return {
      status: 'pending_payment',
      label: isFirstCommunion
        ? 'Papeles OK · Falta pago'
        : slipDelivered
        ? 'Papeles OK · Papeleta entregada'
        : 'Papeles OK · Falta papeleta/pago',
      shortLabel: 'Falta pago',
      missingDocs,
      warnings,
      docsComplete: true,
      badgeCls: 'bg-amber-100 text-amber-900 border-amber-300',
      dotCls: 'bg-amber-500',
    };
  }

  return {
    status: 'missing_docs',
    label: `Faltan ${missingDocs.length} doc.`,
    shortLabel: 'Faltan docs',
    missingDocs,
    warnings,
    docsComplete: false,
    badgeCls: 'bg-rose-100 text-rose-800 border-rose-300',
    dotCls: 'bg-rose-500',
  };
}

/**
 * Genera el mensaje de WhatsApp personalizado para recordar faltantes al papá/mamá.
 */
export function buildWhatsAppReminderUrl(rec = {}) {
  const phone = cleanPhoneDigits(rec.contactPhone);
  if (phone.length < 10) return null;

  const isFirstCommunion = rec.sacramentType === SACRAMENT_TYPES.PRIMERA_COMUNION;
  const sacramentLabel = isFirstCommunion ? 'Primera Comunión' : 'Confirmación';
  const evalInfo = evaluateConfirmationStatus(rec);
  const student = getFullStudentName(rec);
  const parent = String(rec.parentName || '').trim() || 'familia';
  const items = [];

  evalInfo.missingDocs.forEach((docItem) => items.push(`• ${docItem}`));
  if (!rec.paid) {
    if (isFirstCommunion) {
      items.push('• Confirmar el pago de Primera Comunión');
    } else {
      items.push(
        rec.paymentSlipDelivered
          ? '• Confirmar el pago de la papeleta entregada'
          : '• Pasar por papeleta de pago y confirmar pago'
      );
    }
  }

  let body;
  if (items.length === 0) {
    body = `¡Hola ${parent}! Le saludamos del Departamento de Pastoral de ESFER Salesianos. Le confirmamos que el expediente y pago de ${sacramentLabel} de ${student} (${rec.plantel} · ${rec.gradeGroup}) ya se encuentran completos. ¡Muchas gracias!`;
  } else {
    body = `¡Hola ${parent}! Le saludamos del Departamento de Pastoral de ESFER Salesianos respecto a la ${sacramentLabel} de ${student} (${rec.plantel} · ${rec.gradeGroup}). Para completar su expediente, únicamente nos queda pendiente:\n${items.join('\n')}\n\nQuedamos a sus órdenes. ¡Saludos cordiales!`;
  }

  return `https://wa.me/52${phone}?text=${encodeURIComponent(body)}`;
}

/**
 * Los 22 registros reales de Confirmaciones · Plantel Kennedy
 * cargados directamente desde Registro_Confirmaciones_2027.xlsx (hoja Kennedy + Valeria Delgado Pérez de 3BK).
 */
export const INITIAL_KENNEDY_CONFIRMATIONS = [
  {
    id: 'conf-ken-01',
    firstName: 'Fernando',
    lastName: 'Lafarga Villanueva',
    gradeGroup: '3°B',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Daisy Oyuki Villanueva Carrillo',
    contactPhone: '6141522370',
    sponsorName: 'Cesar Israel Villanueva Carrillo',
    sponsorMaritalStatus: 'Soltero/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: false,
    paymentSlipDelivered: false,
    paid: false,
  },
  {
    id: 'conf-ken-02',
    firstName: 'Isaac',
    lastName: 'Nevarez Chavez',
    gradeGroup: '3°B',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Liliana Haydee Chávez Granados',
    contactPhone: '6142476611',
    sponsorName: 'Miguel Angel Chávez Granados',
    sponsorMaritalStatus: 'Casado/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: true,
    paymentSlipDelivered: false,
    paid: false,
  },
  {
    id: 'conf-ken-03',
    firstName: 'Santiago',
    lastName: 'Michaus Bernal',
    gradeGroup: '3°A',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Carmen Judith Bernal Tarango',
    contactPhone: '6145162133',
    sponsorName: 'Cinthia Anahi Bernal Tarango',
    sponsorMaritalStatus: 'Casado/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: true,
    paymentSlipDelivered: false,
    paid: false,
  },
  {
    id: 'conf-ken-04',
    firstName: 'Raúl Humberto',
    lastName: 'Javalera Reyes',
    gradeGroup: '3°A',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Mariel Reyes Medina',
    contactPhone: '6141189974',
    sponsorName: 'Sebastian Gonzalez Cano',
    sponsorMaritalStatus: 'Soltero/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: false,
    paymentSlipDelivered: false,
    paid: false,
  },
  {
    id: 'conf-ken-05',
    firstName: 'Maximiliano',
    lastName: 'Ruiz Laredo',
    gradeGroup: '3°A',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Selene Ivette Laredo Heredia',
    contactPhone: '6145476101',
    sponsorName: 'Luis Felipe Delgado De la O',
    sponsorMaritalStatus: 'Casado/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: true,
    paymentSlipDelivered: false,
    paid: false,
  },
  {
    id: 'conf-ken-06',
    firstName: 'Fatima',
    lastName: 'Ruiz Felix',
    gradeGroup: '3°A',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Claudia Felix Villalobo',
    contactPhone: '6141377029',
    sponsorName: 'Vera Lizeth Diaz Lerma',
    sponsorMaritalStatus: 'Casado/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: true,
    paymentSlipDelivered: false,
    paid: false,
  },
  {
    id: 'conf-ken-07',
    firstName: 'Erik Manuel',
    lastName: 'Muñoz Villalobos',
    gradeGroup: '3°A',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Erika Villalobos Chavarria',
    contactPhone: '6141919625',
    sponsorName: 'Horacio Piña Moran',
    sponsorMaritalStatus: 'Soltero/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: false,
    paymentSlipDelivered: false,
    paid: false,
  },
  {
    id: 'conf-ken-08',
    firstName: 'Dania Jimena',
    lastName: 'Rivas Magallanes',
    gradeGroup: '3°B',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Flor Guadalupe Magallanes Villa',
    contactPhone: '6142173534',
    sponsorName: 'Jose Francisco Borunda Ortega',
    sponsorMaritalStatus: 'Casado/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: true,
    paymentSlipDelivered: true,
    paid: true,
  },
  {
    id: 'conf-ken-09',
    firstName: 'Fernando',
    lastName: 'Mendoza Gutiérrez',
    gradeGroup: '3°B',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Rosalba Gutiérrez Alcalá',
    contactPhone: '6144067560',
    sponsorName: 'Gonzalo Gutiérrez Alcalá',
    sponsorMaritalStatus: 'Casado/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: true,
    paymentSlipDelivered: false,
    paid: false,
  },
  {
    id: 'conf-ken-10',
    firstName: 'Regina',
    lastName: 'Zamarripa Chávez',
    gradeGroup: '3°C',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Ana Lizeth Chávez Contreras',
    contactPhone: '6142357443',
    sponsorName: 'Karen Carrasco Contreras',
    sponsorMaritalStatus: 'Casado/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: true,
    paymentSlipDelivered: false,
    paid: false,
  },
  {
    id: 'conf-ken-11',
    firstName: 'Emiliano',
    lastName: 'Lira Estrada',
    gradeGroup: '3°D',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Guadalupe Estrada Cardenas',
    contactPhone: '6142295897',
    sponsorName: 'Patricia Estrada Cardenas',
    sponsorMaritalStatus: 'Casado/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: true,
    paymentSlipDelivered: false,
    paid: false,
  },
  {
    id: 'conf-ken-12',
    firstName: 'María José',
    lastName: 'Pizarro Tarín',
    gradeGroup: '3°A',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Marcela Tarín Villamar',
    contactPhone: '6141381773',
    sponsorName: 'José Emilio Estrada Piñón',
    sponsorMaritalStatus: 'Soltero/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: false,
    paymentSlipDelivered: true,
    paid: true,
  },
  {
    id: 'conf-ken-13',
    firstName: 'Maria Paula',
    lastName: 'Sotelo Tamez',
    gradeGroup: '3°A',
    hasBaptism: false,
    hasFirstCommunion: true,
    parentName: 'Sandra Ivonne Tamez Aguilera',
    contactPhone: '6141962812',
    sponsorName: 'Maria Elena Armendáriz Quintana',
    sponsorMaritalStatus: 'Soltero/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: false,
    paymentSlipDelivered: false,
    paid: false,
  },
  {
    id: 'conf-ken-14',
    firstName: 'Stephania',
    lastName: 'Sandoval Arellano',
    gradeGroup: '3°B',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Saida Deborah Arellano Valencia',
    contactPhone: '6141224746',
    sponsorName: 'Mirna Consuelo Martínez Castillo',
    sponsorMaritalStatus: 'Soltero/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: false,
    paymentSlipDelivered: false,
    paid: false,
  },
  {
    id: 'conf-ken-15',
    firstName: 'Andrea',
    lastName: 'Ortiz Sierra',
    gradeGroup: '3°C',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Vanessa Rios Meza',
    contactPhone: '6143510245',
    sponsorName: 'Brayan Gutierrez Lopez',
    sponsorMaritalStatus: 'Soltero/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: false,
    paymentSlipDelivered: true,
    paid: true,
  },
  {
    id: 'conf-ken-16',
    firstName: 'Roberto',
    lastName: 'Escárcega',
    gradeGroup: '3°C',
    hasBaptism: false,
    hasFirstCommunion: false,
    parentName: '',
    contactPhone: '',
    sponsorName: 'Roberto Arturo Miranda Ricardi',
    sponsorMaritalStatus: 'Casado/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: true,
    paymentSlipDelivered: false,
    paid: false,
  },
  {
    id: 'conf-ken-17',
    firstName: 'Bryana',
    lastName: 'Balderrama Gallegos',
    gradeGroup: '3°D',
    hasBaptism: false,
    hasFirstCommunion: true,
    parentName: 'Isela Gallegos Quezada',
    contactPhone: '6141744070',
    sponsorName: 'Adrian Gallegos Quezada',
    sponsorMaritalStatus: 'Soltero/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: false,
    paymentSlipDelivered: false,
    paid: false,
  },
  {
    id: 'conf-ken-18',
    firstName: 'Saúl Eduardo',
    lastName: 'Gallegos Caraveo',
    gradeGroup: '3°B',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'María del Socorro Caraveo Morales',
    contactPhone: '6141604334',
    sponsorName: 'María Dolores Morales Salcido',
    sponsorMaritalStatus: 'Soltero/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: false,
    paymentSlipDelivered: false,
    paid: false,
  },
  {
    id: 'conf-ken-19',
    firstName: 'Marla Sofia',
    lastName: 'Rascón Aguirre',
    gradeGroup: '3°B',
    hasBaptism: true,
    hasFirstCommunion: false,
    parentName: 'Andrea Aguirre',
    contactPhone: '',
    sponsorName: 'Thalia Aguirre Hinojos',
    sponsorMaritalStatus: 'Casado/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: true,
    paymentSlipDelivered: false,
    paid: false,
  },
  {
    id: 'conf-ken-20',
    firstName: 'Andres',
    lastName: 'Ortiz Sierra',
    gradeGroup: '3°D',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Vanessa Rios Meza',
    contactPhone: '6143510245',
    sponsorName: 'Mirna Pamela Javalera Hinojos',
    sponsorMaritalStatus: 'Soltero/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: false,
    paymentSlipDelivered: true,
    paid: true,
  },
  {
    id: 'conf-ken-21',
    firstName: 'Alison Alejandra',
    lastName: 'Alvarez Arroyo',
    gradeGroup: '3°B',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Alicia Arroyo Aquino',
    contactPhone: '6144448067',
    sponsorName: 'Maria del Socorro Arroyo Aquino',
    sponsorMaritalStatus: 'Casado/a',
    hasSponsorConfirmation: false,
    hasSponsorMarriage: true,
    paymentSlipDelivered: true,
    paid: true,
  },
  {
    id: 'conf-ken-22',
    firstName: 'Valeria',
    lastName: 'Delgado Pérez',
    gradeGroup: '3°B',
    hasBaptism: true,
    hasFirstCommunion: true,
    parentName: 'Irma Selene Pérez Domínguez',
    contactPhone: '6144085928',
    sponsorName: 'Jorge Pérez Domínguez',
    sponsorMaritalStatus: 'Soltero/a',
    hasSponsorConfirmation: true,
    hasSponsorMarriage: false,
    paymentSlipDelivered: true,
    paid: true,
  },
].map((item) => ({
  ...item,
  sacramentType: SACRAMENT_TYPES.CONFIRMACION,
  plantel: 'Kennedy',
  cycle: '2026-2027',
  notes: '',
}));

function readLocalRecords() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalRecords(list = []) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}

export async function fetchSacramentRecords() {
  if (isFirebaseConfigured && firestoreDb) {
    try {
      const q = query(collection(firestoreDb, COLLECTION_NAME), orderBy('updatedAt', 'desc'));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      writeLocalRecords(list);
      return list;
    } catch (err) {
      console.warn('No se pudo leer sacramentRecords desde Firestore, usando respaldo local:', err);
      return readLocalRecords();
    }
  }
  return readLocalRecords();
}

export async function saveSacramentRecord(record, updatedBy = '') {
  const now = new Date().toISOString();
  const id =
    record.id ||
    `sac-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const payload = {
    id,
    sacramentType: record.sacramentType || SACRAMENT_TYPES.CONFIRMACION,
    cycle: record.cycle || '2026-2027',
    plantel: record.plantel || 'Kennedy',
    gradeGroup: String(record.gradeGroup || '').trim() || '3°A',
    firstName: String(record.firstName || '').trim(),
    lastName: String(record.lastName || '').trim(),
    hasBaptism: Boolean(record.hasBaptism),
    hasFirstCommunion: Boolean(record.hasFirstCommunion),
    parentName: String(record.parentName || '').trim(),
    contactPhone: cleanPhoneDigits(record.contactPhone),
    sponsorName: String(record.sponsorName || '').trim(),
    sponsorMaritalStatus:
      record.sponsorMaritalStatus === 'Casado/a' ? 'Casado/a' : 'Soltero/a',
    hasSponsorConfirmation: Boolean(record.hasSponsorConfirmation),
    hasSponsorMarriage:
      record.sponsorMaritalStatus === 'Casado/a'
        ? Boolean(record.hasSponsorMarriage)
        : false,
    paymentSlipDelivered: Boolean(record.paymentSlipDelivered || record.paid),
    paid: Boolean(record.paid),
    notes: String(record.notes || '').trim(),
    createdAt: record.createdAt || now,
    updatedAt: now,
    updatedBy: updatedBy || record.updatedBy || '',
  };

  if (isFirebaseConfigured && firestoreDb) {
    await setDoc(doc(firestoreDb, COLLECTION_NAME, id), payload, { merge: true });
  }

  const local = readLocalRecords();
  const idx = local.findIndex((item) => item.id === id);
  if (idx >= 0) {
    local[idx] = payload;
  } else {
    local.unshift(payload);
  }
  writeLocalRecords(local);
  return payload;
}

export async function deleteSacramentRecord(id) {
  if (!id) return;
  if (isFirebaseConfigured && firestoreDb) {
    await deleteDoc(doc(firestoreDb, COLLECTION_NAME, id));
  }
  const local = readLocalRecords().filter((item) => item.id !== id);
  writeLocalRecords(local);
}

/**
 * Carga idempotente de los 22 registros iniciales de Kennedy.
 * Revisa por nombre normalizado + plantel para nunca crear duplicados.
 */
export async function seedInitialKennedyConfirmations(existingRecords = [], updatedBy = 'Carga inicial Excel') {
  const existingKeys = new Set(existingRecords.map((r) => buildDedupKey(r)));
  const existingIds = new Set(existingRecords.map((r) => r.id));
  const inserted = [];

  for (const seed of INITIAL_KENNEDY_CONFIRMATIONS) {
    const key = buildDedupKey(seed);
    if (existingKeys.has(key) || existingIds.has(seed.id)) continue;
    const saved = await saveSacramentRecord(seed, updatedBy);
    inserted.push(saved);
    existingKeys.add(key);
  }

  return inserted;
}

/**
 * Exporta los registros filtrados a un archivo CSV compatible con Excel (UTF-8 con BOM).
 */
export function exportConfirmationsCsv(
  records = [],
  filename = 'Confirmaciones_ESFER.csv',
  sacramentType = SACRAMENT_TYPES.CONFIRMACION
) {
  const isFirstCommunion = sacramentType === SACRAMENT_TYPES.PRIMERA_COMUNION;
  const headers = isFirstCommunion
    ? [
        'No.',
        'Plantel',
        'Grupo',
        'Nombre del Nino',
        'Apellidos',
        'Acta de Bautismo',
        'Papa / Mama',
        'Telefono',
        'Padrino / Madrina',
        'Estado Civil Padrino',
        'Confirmacion Padrino',
        'Matrimonio Padrino',
        'Pago Confirmado',
        'Estatus',
        'Faltantes',
        'Notas',
      ]
    : [
        'No.',
        'Plantel',
        'Grupo',
        'Nombre',
        'Apellidos',
        'Bautismo',
        'Primera Comunion',
        'Papa / Mama',
        'Telefono',
        'Padrino / Madrina',
        'Estado Civil Padrino',
        'Confirmacion Padrino',
        'Matrimonio Padrino',
        'Papeleta Entregada',
        'Pago Confirmado',
        'Estatus',
        'Faltantes',
        'Notas',
      ];

  const escapeCsv = (val) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = records.map((rec, idx) => {
    const evalInfo = evaluateConfirmationStatus(rec);
    const married = rec.sponsorMaritalStatus === 'Casado/a';
    const baseRow = isFirstCommunion
      ? [
          idx + 1,
          rec.plantel || '',
          rec.gradeGroup || '',
          rec.firstName || '',
          rec.lastName || '',
          rec.hasBaptism ? 'SI' : 'NO',
          rec.parentName || '',
          rec.contactPhone || '',
          rec.sponsorName || '',
          rec.sponsorMaritalStatus || 'Soltero/a',
          rec.hasSponsorConfirmation ? 'SI' : 'NO',
          married ? (rec.hasSponsorMarriage ? 'SI' : 'NO') : 'No aplica',
          rec.paid ? 'SI' : 'NO',
          evalInfo.label,
          evalInfo.missingDocs.join('; '),
          rec.notes || '',
        ]
      : [
          idx + 1,
          rec.plantel || '',
          rec.gradeGroup || '',
          rec.firstName || '',
          rec.lastName || '',
          rec.hasBaptism ? 'SI' : 'NO',
          rec.hasFirstCommunion ? 'SI' : 'NO',
          rec.parentName || '',
          rec.contactPhone || '',
          rec.sponsorName || '',
          rec.sponsorMaritalStatus || 'Soltero/a',
          rec.hasSponsorConfirmation ? 'SI' : 'NO',
          married ? (rec.hasSponsorMarriage ? 'SI' : 'NO') : 'No aplica',
          rec.paymentSlipDelivered ? 'SI' : 'NO',
          rec.paid ? 'SI' : 'NO',
          evalInfo.label,
          evalInfo.missingDocs.join('; '),
          rec.notes || '',
        ];
    return baseRow.map(escapeCsv).join(',');
  });

  const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Parsea un CSV simple (separado por comas o punto y coma) para importar grupos nuevos.
 */
export function parseConfirmationsCsv(
  csvText = '',
  defaultPlantel = 'Cordilleras',
  sacramentType = SACRAMENT_TYPES.CONFIRMACION
) {
  const lines = String(csvText || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const sep = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const splitRow = (line) => {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === sep && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitRow(lines[0]).map((h) => normalizeTextKey(h));
  const findCol = (patterns) =>
    headers.findIndex((h) => patterns.some((p) => h.includes(p)));

  const iFirst = findCol(['nombre del alumno', 'nombres', 'nombre']);
  const iLast = findCol(['apellido']);
  const iPlantel = findCol(['plantel']);
  const iGroup = findCol(['grupo', 'salon']);
  const iBaptism = findCol(['bautismo']);
  const iComm = findCol(['primera comunion', 'comunion']);
  const iParent = findCol(['papa', 'mama', 'tutor']);
  const iPhone = findCol(['contacto', 'telefono', 'celular']);
  const iSponsor = findCol(['padrino', 'madrina']);
  const iMarital = findCol(['estado civil', 'soltero', 'casado']);
  const iSConf = findCol(['confirmacion']);
  const iSMar = findCol(['matrimonio']);
  const iSlip = findCol(['papeleta']);
  const iPaid = findCol(['pago']);

  const toBool = (val) => {
    const v = normalizeTextKey(val);
    return v === 'si' || v === 'true' || v === '1' || v === 'x' || v === 'ok' || v === 'verdadero';
  };

  const parsed = [];
  for (let r = 1; r < lines.length; r += 1) {
    const cols = splitRow(lines[r]);
    const firstName = iFirst >= 0 ? cols[iFirst] || '' : '';
    const lastName = iLast >= 0 ? cols[iLast] || '' : '';
    if (!firstName && !lastName) continue;

    const rawMarital = iMarital >= 0 ? normalizeTextKey(cols[iMarital] || '') : '';
    const isMarried = rawMarital.includes('casad');

    parsed.push({
      sacramentType,
      plantel: (iPlantel >= 0 && cols[iPlantel]) || defaultPlantel,
      gradeGroup: (iGroup >= 0 && cols[iGroup]) || '3°A',
      firstName,
      lastName,
      hasBaptism: iBaptism >= 0 ? toBool(cols[iBaptism]) : false,
      hasFirstCommunion:
        sacramentType === SACRAMENT_TYPES.PRIMERA_COMUNION
          ? false
          : iComm >= 0
          ? toBool(cols[iComm])
          : false,
      parentName: iParent >= 0 ? cols[iParent] || '' : '',
      contactPhone: iPhone >= 0 ? cleanPhoneDigits(cols[iPhone]) : '',
      sponsorName: iSponsor >= 0 ? cols[iSponsor] || '' : '',
      sponsorMaritalStatus: isMarried ? 'Casado/a' : 'Soltero/a',
      hasSponsorConfirmation: iSConf >= 0 ? toBool(cols[iSConf]) : false,
      hasSponsorMarriage: isMarried && iSMar >= 0 ? toBool(cols[iSMar]) : false,
      paymentSlipDelivered:
        sacramentType === SACRAMENT_TYPES.PRIMERA_COMUNION
          ? false
          : iSlip >= 0
          ? toBool(cols[iSlip])
          : iPaid >= 0
          ? toBool(cols[iPaid])
          : false,
      paid: iPaid >= 0 ? toBool(cols[iPaid]) : false,
      notes: '',
    });
  }
  return parsed;
}
