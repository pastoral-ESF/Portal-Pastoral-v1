// Servicio de Permisos de Traslado (Auto Propio, Auto de Compañero y Transporte Escolar)
// Colección Firestore: "transportPermits"

import {
  collection,
  addDoc,
  updateDoc,
  getDocs,
  getDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';
import { random5DigitCode } from '../utils/cryptoHelpers';

const LOCAL_PERMITS_KEY = 'portal_pastoral_transport_permits_v1';

export const TRANSPORT_MODES = [
  {
    id: 'own_car',
    label: 'Auto propio',
    shortLabel: 'Auto propio',
    description: 'El alumno se traslada manejando su propio automóvil',
    badgeCls: 'bg-blue-100 text-blue-900 border-blue-200',
  },
  {
    id: 'peer_car',
    label: 'Auto de compañero',
    shortLabel: 'Auto compañero',
    description: 'El alumno viaja en el automóvil de otro compañero autorizado',
    badgeCls: 'bg-amber-100 text-amber-900 border-amber-200',
  },
  {
    id: 'bus',
    label: 'Transporte escolar (Kennedy ↔ Cordilleras)',
    shortLabel: 'Transporte escolar',
    description: 'Traslado en autobús proporcionado por ESFER Salesianos',
    badgeCls: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  },
];

export const DEFAULT_TRANSPORT_SETTINGS = {
  id: 'semana-cultural',
  templateType: 'semana_cultural', // 'semana_cultural' | 'retiro'
  enabled: true,
  eventTitle: 'Semana Cultural 2027',
  prepDatesText: '14 y 15 de enero',
  eventDatesText: '18 al 22 de enero de 2027',
  locationText: 'Plantel Cordilleras',
  scheduleText: '7:30 am a 2:15 pm',
  permanenceDates: ['Lunes 18 de enero de 2027', 'Viernes 22 de enero de 2027'],
  requireStudentRoster: true,
  requireInePhoto: true,
  allowAdultSelfSign: false,
  notifyParentOnScan: true,
  scanOrder: 'entry_exit', // 'entry_exit' (Llegada a sede) | 'exit_return' (Salida del plantel -> Regreso)
  gatePinEnabled: false,
  gatePin: '',
  askTransportOption: true,
  askAllergies: true,
  askAuthorizedPickup: true,
  askImageConsent: true,
};

export const DEFAULT_RETIRO_CAMPAIGN = {
  templateType: 'retiro',
  enabled: true,
  eventTitle: '',
  eventDatesText: '',
  locationText: '',
  scheduleText: '',
  guideNotes: '',
  requireStudentRoster: false,
  requireInePhoto: true,
  allowAdultSelfSign: false,
  notifyParentOnScan: true,
  scanOrder: 'entry_exit', // 'entry_exit' (Llegada a sede) | 'exit_return' (Salida del plantel -> Regreso)
  gatePinEnabled: false,
  gatePin: '',
  askTransportOption: false,
  askAllergies: true,
  askAuthorizedPickup: true,
  askImageConsent: true,
};

export function getAllPermitCampaigns(portalSettings = null) {
  const legacySemana = {
    ...DEFAULT_TRANSPORT_SETTINGS,
    ...(portalSettings?.transportPermits || {}),
    id: 'semana-cultural',
    templateType: 'semana_cultural',
  };
  const extra = Array.isArray(portalSettings?.transportPermitCampaigns)
    ? portalSettings.transportPermitCampaigns.filter((c) => c && c.id && c.id !== 'semana-cultural')
    : [];
  return [legacySemana, ...extra];
}

export function resolvePermitCampaign(portalSettings = null, campaignId = '') {
  const all = getAllPermitCampaigns(portalSettings);
  const cleanId = String(campaignId || '').trim();
  if (!cleanId || cleanId === 'semana-cultural') return all[0];
  return all.find((c) => c.id === cleanId) || null;
}

export function getPermitCampaignId(permit) {
  return permit?.campaignId || 'semana-cultural';
}

export function getPermitPermanenceDates(permit) {
  if (Array.isArray(permit?.permanenceDates) && permit.permanenceDates.length > 0) {
    return permit.permanenceDates.filter(Boolean);
  }
  return [];
}

export function formatPermanenceLabel(permit) {
  const dates = getPermitPermanenceDates(permit);
  if (dates.length > 0) return dates.join(' y ');
  if (permit?.stayAtCordilleras) return 'Autorizada (sin fecha específica)';
  return 'Sin permanencia vespertina';
}

export function getTransportModeMeta(modeId) {
  return TRANSPORT_MODES.find((m) => m.id === modeId) || TRANSPORT_MODES[0];
}

export function generatePermitCode() {
  return `TR-${random5DigitCode()}`;
}

export function compressInePhoto(file, maxSide = 640, quality = 0.72) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || '').startsWith('image/')) {
      reject(new Error('Selecciona una imagen válida de la INE (JPG, PNG o WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la fotografía de la INE.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('No se pudo procesar la fotografía de la INE.'));
      img.onload = () => {
        try {
          const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
          const w = Math.max(1, Math.round(img.naturalWidth * ratio));
          const h = Math.max(1, Math.round(img.naturalHeight * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          reject(new Error('No se pudo comprimir la fotografía de la INE.'));
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function readLocalPermits() {
  try {
    const raw = window.localStorage.getItem(LOCAL_PERMITS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLocalPermits(list) {
  try {
    window.localStorage.setItem(LOCAL_PERMITS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export const transportPermitService = {
  async submitPermit(payload) {
    const now = new Date().toISOString();
    const clean = JSON.parse(
      JSON.stringify({
        ...payload,
        movements: [],
        lastMovement: null,
        createdAt: now,
        updatedAt: now,
      })
    );

    if (isFirebaseConfigured && firestoreDb) {
      const ref = await addDoc(collection(firestoreDb, 'transportPermits'), clean);
      return { id: ref.id, ...clean };
    }

    const created = {
      id: `trp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...clean,
    };
    writeLocalPermits([created, ...readLocalPermits()]);
    return created;
  },

  async listAllPermits() {
    if (isFirebaseConfigured && firestoreDb) {
      const q = query(
        collection(firestoreDb, 'transportPermits'),
        orderBy('createdAt', 'desc')
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    return readLocalPermits();
  },

  async getPermitById(permitId) {
    if (!permitId) return null;
    if (isFirebaseConfigured && firestoreDb) {
      const snap = await getDoc(doc(firestoreDb, 'transportPermits', permitId));
      return snap.exists() ? { id: snap.id, ...snap.data() } : null;
    }
    return readLocalPermits().find((p) => p.id === permitId) || null;
  },

  async findExistingPermit({
    campaignId = 'semana-cultural',
    linkedRegistrationId = '',
    studentName = '',
    studentMatricula = '',
  }) {
    const all = await this.listAllPermits();
    const targetCid = campaignId || 'semana-cultural';
    const norm = (s = '') =>
      String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    const cleanName = norm(studentName);
    const cleanRegId = String(linkedRegistrationId || '').trim();
    const cleanMat = String(studentMatricula || '').trim().toUpperCase();
    if (!cleanRegId && !cleanName && !cleanMat) return null;
    return (
      all.find((p) => {
        if (p.approvalStatus === 'rejected') return false;
        if (getPermitCampaignId(p) !== targetCid) return false;
        if (cleanRegId && p.linkedRegistrationId === cleanRegId) return true;
        if (cleanMat && String(p.studentMatricula || '').trim().toUpperCase() === cleanMat) return true;
        if (cleanName && norm(p.studentName) === cleanName) return true;
        return false;
      }) || null
    );
  },

  async updatePermit(permitId, updates) {
    const clean = JSON.parse(
      JSON.stringify({ ...updates, updatedAt: new Date().toISOString() })
    );
    if (isFirebaseConfigured && firestoreDb) {
      await updateDoc(doc(firestoreDb, 'transportPermits', permitId), clean);
      return;
    }
    const next = readLocalPermits().map((p) =>
      p.id === permitId ? { ...p, ...clean } : p
    );
    writeLocalPermits(next);
  },

  async recordMovement(permitId, existingMovements = [], direction = null, scanOrder = 'entry_exit') {
    const list = Array.isArray(existingMovements) ? existingMovements : [];
    const prevType = list.length > 0 ? list[list.length - 1]?.type : null;
    const isExitFirst = scanOrder === 'exit_return';
    const nextType =
      direction ||
      (prevType
        ? prevType === 'ENTRADA'
          ? 'SALIDA'
          : 'ENTRADA'
        : isExitFirst
          ? 'SALIDA'
          : 'ENTRADA');
    const movement = {
      type: nextType,
      at: new Date().toISOString(),
    };
    const nextMovements = [...list, movement];
    await this.updatePermit(permitId, {
      movements: nextMovements,
      lastMovement: movement,
    });
    return { movements: nextMovements, lastMovement: movement };
  },

  async deletePermit(permitId) {
    if (isFirebaseConfigured && firestoreDb) {
      await deleteDoc(doc(firestoreDb, 'transportPermits', permitId));
      return;
    }
    writeLocalPermits(readLocalPermits().filter((p) => p.id !== permitId));
  },
};

export function buildTransportPermitLink(campaignId = '', prefill = null) {
  if (typeof window === 'undefined') return '';
  const cleanId = String(campaignId || '').trim();
  const base =
    !cleanId || cleanId === 'semana-cultural'
      ? `${window.location.origin}/#permiso-traslado`
      : `${window.location.origin}/#permiso-traslado=${encodeURIComponent(cleanId)}`;
  if (!prefill || typeof prefill !== 'object') return base;
  const params = new URLSearchParams();
  Object.entries(prefill).forEach(([k, v]) => {
    const val = String(v || '').trim();
    if (val) params.set(k, val);
  });
  const qs = params.toString();
  if (!qs) return base;
  return base.includes('=') ? `${base}&${qs}` : `${base}=semana-cultural&${qs}`;
}

export function buildTransportGateLink(campaignId = '') {
  if (typeof window === 'undefined') return '';
  const cleanId = String(campaignId || '').trim();
  if (!cleanId || cleanId === 'semana-cultural') {
    return `${window.location.origin}/#puerta-traslado`;
  }
  return `${window.location.origin}/#puerta-traslado=${encodeURIComponent(cleanId)}`;
}

export function buildFamilyGuideLink(campaignId = '') {
  if (typeof window === 'undefined') return '';
  const cleanId = String(campaignId || '').trim();
  if (!cleanId || cleanId === 'semana-cultural') {
    return `${window.location.origin}/#guia-familias`;
  }
  return `${window.location.origin}/#guia-familias=${encodeURIComponent(cleanId)}`;
}
