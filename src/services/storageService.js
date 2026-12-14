/**
 * Capa de persistencia desacoplada (Storage Service)
 * --------------------------------------------------
 * Actualmente utiliza localStorage con datos iniciales realistas de demostración.
 * Su API está organizada por colecciones (cartasDescriptivas, quickEvents, notices,
 * mjsResources, accompanimentMessages) para poder migrar a Firebase Firestore en una
 * segunda fase sin reescribir ningún componente de React.
 */

import { doc, getDoc, onSnapshot, setDoc, updateDoc, deleteField } from 'firebase/firestore';
import { auth, firestoreDb, isFirebaseConfigured } from './firebase';
import { SEED_DATA } from '../data/seedData';
import {
  DEFAULT_EVALUATION_TEMPLATES,
  EVALUATION_TEMPLATES_VERSION,
} from '../data/evaluationTemplates';
import {
  portalCollectionsService,
  SHARDED_COLLECTION_MAP,
} from './portalCollectionsService';

const STORAGE_KEY = 'portal_pastoral_esfer_db_v1';
const FIRESTORE_DOC_PATH = ['portal_pastoral', 'state_v1'];

// Caché en memoria como fuente de verdad de la sesión actual:
// evita sobrescribir cambios recientes si localStorage excede cuota o está desfasado.
let memoryDb = null;

function resolveEvaluationTemplates(parsed = {}) {
  const existing = Array.isArray(parsed.evaluationTemplates) ? parsed.evaluationTemplates : [];
  if (existing.length === 0) {
    return structuredClone(DEFAULT_EVALUATION_TEMPLATES);
  }
  // Al subir a versión 7 (catálogo limpio v2), reemplaza las plantillas viejas dejando únicamente la base oficial
  // sin tocar las respuestas ya almacenadas en la colección "evaluations".
  if ((parsed.evaluationTemplatesVersion || 1) < EVALUATION_TEMPLATES_VERSION) {
    return structuredClone(DEFAULT_EVALUATION_TEMPLATES);
  }
  return existing;
}

function normalizeDb(parsed = {}) {
  return {
    pepsalDoc: parsed.pepsalDoc ?? structuredClone(SEED_DATA.pepsalDoc),
    portalSettings: parsed.portalSettings ?? structuredClone(SEED_DATA.portalSettings),
    mjsGroups: parsed.mjsGroups ?? structuredClone(SEED_DATA.mjsGroups),
    sacraments: parsed.sacraments ?? structuredClone(SEED_DATA.sacraments),
    multimedia: parsed.multimedia ?? structuredClone(SEED_DATA.multimedia),
    cartasDescriptivas: parsed.cartasDescriptivas ?? structuredClone(SEED_DATA.cartasDescriptivas),
    quickEvents: parsed.quickEvents ?? structuredClone(SEED_DATA.quickEvents),
    notices: parsed.notices ?? structuredClone(SEED_DATA.notices),
    mjsResources: parsed.mjsResources ?? structuredClone(SEED_DATA.mjsResources),
    accompanimentMessages:
      parsed.accompanimentMessages ?? structuredClone(SEED_DATA.accompanimentMessages),
    tasks: parsed.tasks ?? structuredClone(SEED_DATA.tasks),
    evaluationTemplatesVersion: EVALUATION_TEMPLATES_VERSION,
    evaluationTemplates: resolveEvaluationTemplates(parsed),
    eventEvaluationConfigs:
      parsed.eventEvaluationConfigs ?? structuredClone(SEED_DATA.eventEvaluationConfigs),
    customEvaluations: Array.isArray(parsed.customEvaluations)
      ? parsed.customEvaluations
      : [],
    eventRegistrationConfigs:
      parsed.eventRegistrationConfigs && typeof parsed.eventRegistrationConfigs === 'object'
        ? parsed.eventRegistrationConfigs
        : {},
    customRegistrations: Array.isArray(parsed.customRegistrations)
      ? parsed.customRegistrations
      : [],
  };
}

function readDb() {
  if (memoryDb) {
    return structuredClone(memoryDb);
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = normalizeDb(structuredClone(SEED_DATA));
      memoryDb = initial;
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      } catch {
        // ignore quota error
      }
      return structuredClone(initial);
    }
    const normalized = normalizeDb(JSON.parse(raw));
    memoryDb = normalized;
    return structuredClone(normalized);
  } catch (error) {
    console.warn('No se pudo leer localStorage, usando datos en memoria:', error);
    const fallback = normalizeDb(structuredClone(SEED_DATA));
    memoryDb = fallback;
    return structuredClone(fallback);
  }
}

function writeDb(db) {
  const prevDb = memoryDb;
  const normalized = normalizeDb(db);
  // Limpia cualquier campo `undefined` porque Firestore los rechaza en setDoc
  const safePayload = JSON.parse(JSON.stringify(normalized));
  // Seguridad: nunca persistir `googleAutomationSecret` en el documento público `state_v1`
  const cloudPortalSettings = { ...(safePayload.portalSettings || {}) };
  delete cloudPortalSettings.googleAutomationSecret;
  const cloudPayload = {
    ...safePayload,
    portalSettings: cloudPortalSettings,
  };
  memoryDb = cloudPayload;

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cloudPayload));
  } catch (error) {
    console.error('Error al guardar en localStorage:', error);
  }

  // Sincronización automática en la nube cuando Firebase está configurado
  if (isFirebaseConfigured && firestoreDb) {
    const ref = doc(firestoreDb, ...FIRESTORE_DOC_PATH);
    const isSharded = Boolean(cloudPayload.portalSettings?.shardedCollectionsReady);
    if (isSharded) {
      Object.keys(SHARDED_COLLECTION_MAP).forEach((key) => {
        portalCollectionsService
          .syncCollectionDelta(key, prevDb?.[key] || [], cloudPayload[key] || [])
          .catch((err) => {
            console.warn(`No se pudo sincronizar colección ${key}:`, err);
          });
      });
      const slimPayload = {
        ...cloudPayload,
        cartasDescriptivas: [],
        quickEvents: [],
        tasks: [],
        notices: [],
        mjsResources: [],
        _syncedAt: new Date().toISOString(),
      };
      setDoc(ref, slimPayload, { merge: true }).catch((err) => {
        console.warn('No se pudo sincronizar state_v1 aligerado:', err);
      });
    } else {
      setDoc(ref, { ...cloudPayload, _syncedAt: new Date().toISOString() }, { merge: true }).catch(
        (err) => {
          console.warn('No se pudo sincronizar con Firestore (se mantiene en local):', err);
        }
      );
    }
  }

  return cloudPayload;
}

function generateId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export const storageService = {
  getAllData() {
    return readDb();
  },

  subscribeRemote(onData) {
    if (!isFirebaseConfigured || !firestoreDb) {
      return () => {};
    }
    const ref = doc(firestoreDb, ...FIRESTORE_DOC_PATH);
    let active = true;
    let shardedUnsub = null;
    let shardedStarted = false;
    const shardedCache = {};
    let latestStateV1Raw = null;

    const mergeAndEmit = (rawRemote, fromCache) => {
      if (!active || !rawRemote) return;
      const mergedInput = { ...rawRemote };
      if (rawRemote?.portalSettings?.shardedCollectionsReady) {
        Object.keys(SHARDED_COLLECTION_MAP).forEach((key) => {
          if (Array.isArray(shardedCache[key])) {
            mergedInput[key] = shardedCache[key];
          } else if (Array.isArray(memoryDb?.[key]) && memoryDb[key].length > 0) {
            mergedInput[key] = memoryDb[key];
          }
        });
      }
      const remote = normalizeDb(mergedInput);
      memoryDb = remote;
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(remote));
      } catch {
        // ignore
      }
      onData(remote, { fromCache });
    };

    const ensureShardedListeners = () => {
      if (shardedStarted || !active) return;
      shardedStarted = true;
      portalCollectionsService
        .fetchAllSharded()
        .then((fetched) => {
          if (!active || !fetched) return;
          Object.assign(shardedCache, fetched);
          if (latestStateV1Raw) mergeAndEmit(latestStateV1Raw, false);
        })
        .catch(() => {});
      shardedUnsub = portalCollectionsService.subscribeSharded((key, list, fromCache) => {
        if (!active) return;
        shardedCache[key] = list;
        if (latestStateV1Raw) mergeAndEmit(latestStateV1Raw, Boolean(fromCache));
      });
    };

    const processSnapshot = (snap, forceServer = false) => {
      if (!active || !snap.exists()) return;
      const rawRemote = snap.data();
      latestStateV1Raw = rawRemote;
      const needsTemplateMigration =
        (rawRemote?.evaluationTemplatesVersion || 1) < EVALUATION_TEMPLATES_VERSION;
      if (rawRemote?.portalSettings?.shardedCollectionsReady) {
        ensureShardedListeners();
      }
      const remote = normalizeDb(rawRemote);
      // Si Firestore aún tenía plantillas de una versión anterior y hay usuario autenticado, migrar state_v1
      if (needsTemplateMigration && auth?.currentUser) {
        setDoc(
          ref,
          {
            evaluationTemplatesVersion: EVALUATION_TEMPLATES_VERSION,
            evaluationTemplates: JSON.parse(JSON.stringify(remote.evaluationTemplates)),
            _syncedAt: new Date().toISOString(),
          },
          { merge: true }
        ).catch((err) => {
          console.warn('No se pudo migrar evaluationTemplates en Firestore:', err);
        });
      }
      mergeAndEmit(rawRemote, forceServer ? false : Boolean(snap.metadata?.fromCache));
    };

    // Lectura rápida directa (HTTP) para que en redes móviles, Wi-Fi escolar o visor de WhatsApp
    // cargue en milisegundos sin quedarse esperando al stream de onSnapshot.
    getDoc(ref)
      .then((snap) => processSnapshot(snap, true))
      .catch((err) => {
        console.warn('Lectura inicial getDoc en Firestore falló (continúa onSnapshot):', err);
      });

    const unsub = onSnapshot(
      ref,
      (snap) => processSnapshot(snap, false),
      (err) => {
        console.warn('Error en suscripción de Firestore:', err);
      }
    );

    return () => {
      active = false;
      unsub();
      if (shardedUnsub) shardedUnsub();
    };
  },

  async migrateStateToShardedCollections() {
    const db = readDb();
    const summary = await portalCollectionsService.migrateLegacyState(db);
    db.portalSettings = {
      ...(db.portalSettings || {}),
      shardedCollectionsReady: true,
      shardedMigratedAt: new Date().toISOString(),
    };
    const nextDb = writeDb(db);
    return { db: nextDb, summary };
  },

  resetDemoData() {
    const fresh = structuredClone(SEED_DATA);
    return writeDb(fresh);
  },

  // --- DOCUMENTO PEPSAL ---
  savePepsalDoc(pepsalDoc) {
    const db = readDb();
    db.pepsalDoc = { ...db.pepsalDoc, ...pepsalDoc, updatedAt: new Date().toISOString() };
    return writeDb(db);
  },

  // --- CONTENIDO EDITABLE DEL PORTAL PÚBLICO ---
  savePortalSettings(settings) {
    const db = readDb();
    db.portalSettings = { ...db.portalSettings, ...settings };
    return writeDb(db);
  },

  saveMjsGroups(mjsGroups) {
    const db = readDb();
    db.mjsGroups = mjsGroups;
    return writeDb(db);
  },

  saveSacraments(sacraments) {
    const db = readDb();
    db.sacraments = sacraments;
    return writeDb(db);
  },

  saveMultimedia(multimedia) {
    const db = readDb();
    db.multimedia = multimedia;
    return writeDb(db);
  },

  // --- PLANTILLAS Y CONFIGURACIÓN DE EVALUACIONES POR EVENTO ---
  saveEvaluationTemplates(templates) {
    const db = readDb();
    db.evaluationTemplates = templates;
    return writeDb(db);
  },

  saveEventEvaluationConfig(eventId, config) {
    const db = readDb();
    db.eventEvaluationConfigs = {
      ...(db.eventEvaluationConfigs || {}),
      [eventId]: {
        ...config,
        updatedAt: new Date().toISOString(),
      },
    };
    return writeDb(db);
  },

  // --- CARTAS DESCRIPTIVAS ---
  saveCarta(carta) {
    const db = readDb();
    if (carta.id) {
      db.cartasDescriptivas = db.cartasDescriptivas.map((item) =>
        item.id === carta.id ? { ...item, ...carta, updatedAt: new Date().toISOString() } : item
      );
    } else {
      const newCarta = {
        ...carta,
        id: generateId('carta'),
        createdAt: new Date().toISOString(),
      };
      db.cartasDescriptivas = [newCarta, ...db.cartasDescriptivas];
      // Si se creó desde un evento rápido que ya tenía inscripción o evaluación configurada,
      // heredamos esa configuración al nuevo ID de Carta para no perder el vínculo.
      if (newCarta.linkedQuickEventId) {
        const linkedId = newCarta.linkedQuickEventId;
        if (db.eventRegistrationConfigs?.[linkedId] && !db.eventRegistrationConfigs[newCarta.id]) {
          db.eventRegistrationConfigs = {
            ...db.eventRegistrationConfigs,
            [newCarta.id]: { ...db.eventRegistrationConfigs[linkedId] },
          };
        }
        if (db.eventEvaluationConfigs?.[linkedId] && !db.eventEvaluationConfigs[newCarta.id]) {
          db.eventEvaluationConfigs = {
            ...db.eventEvaluationConfigs,
            [newCarta.id]: { ...db.eventEvaluationConfigs[linkedId] },
          };
        }
      }
    }
    return writeDb(db);
  },

  deleteCarta(cartaId) {
    const db = readDb();
    db.cartasDescriptivas = db.cartasDescriptivas.filter((c) => c.id !== cartaId);
    return writeDb(db);
  },

  approveCarta(cartaId, approverName = 'Departamento de Pastoral') {
    const db = readDb();
    db.cartasDescriptivas = db.cartasDescriptivas.map((c) =>
      c.id === cartaId
        ? {
            ...c,
            status: 'Aprobado',
            approvedBy: approverName,
            approvedAt: new Date().toISOString(),
          }
        : c
    );
    return writeDb(db);
  },

  saveCartaPlantaFisica(cartaId, plantaFisica) {
    const db = readDb();
    db.cartasDescriptivas = db.cartasDescriptivas.map((c) =>
      c.id === cartaId
        ? {
            ...c,
            plantaFisica: {
              ...plantaFisica,
              updatedAt: new Date().toISOString(),
            },
          }
        : c
    );
    return writeDb(db);
  },

  // --- PENDIENTES (TAREAS POR USUARIO / PLANTEL / PASTORAL GENERAL) ---
  addTask(task) {
    const db = readDb();
    const newTask = {
      ...task,
      id: generateId('task'),
      done: false,
      createdAt: new Date().toISOString(),
    };
    db.tasks = [newTask, ...(db.tasks || [])];
    return writeDb(db);
  },

  updateTask(taskId, updates) {
    const db = readDb();
    db.tasks = (db.tasks || []).map((t) =>
      t.id === taskId ? { ...t, ...updates, updatedAt: new Date().toISOString() } : t
    );
    return writeDb(db);
  },

  toggleTaskDone(taskId) {
    const db = readDb();
    db.tasks = (db.tasks || []).map((t) =>
      t.id === taskId ? { ...t, done: !t.done, completedAt: !t.done ? new Date().toISOString() : null } : t
    );
    return writeDb(db);
  },

  deleteTask(taskId) {
    const db = readDb();
    db.tasks = (db.tasks || []).filter((t) => t.id !== taskId);
    return writeDb(db);
  },

  saveCartaEvaluation(cartaId, evaluation) {
    const db = readDb();
    db.cartasDescriptivas = db.cartasDescriptivas.map((c) =>
      c.id === cartaId
        ? {
            ...c,
            status: 'Realizado',
            esaDimensionId: evaluation.esaDimensionId || c.esaDimensionId,
            esaSubdimensionId: evaluation.esaSubdimensionId || c.esaSubdimensionId,
            evaluation: {
              ...evaluation,
              evaluatedAt: new Date().toISOString(),
            },
          }
        : c
    );
    return writeDb(db);
  },

  // --- EVENTOS RÁPIDOS DE CALENDARIO ---
  saveQuickEvent(event) {
    const db = readDb();
    if (event.id) {
      db.quickEvents = db.quickEvents.map((e) => (e.id === event.id ? { ...e, ...event } : e));
    } else {
      const newEvent = {
        ...event,
        id: generateId('evt'),
      };
      db.quickEvents = [newEvent, ...db.quickEvents];
    }
    return writeDb(db);
  },

  deleteQuickEvent(eventId) {
    const db = readDb();
    db.quickEvents = db.quickEvents.filter((e) => e.id !== eventId);
    return writeDb(db);
  },

  toggleQuickEventVisibility(eventId) {
    const db = readDb();
    db.quickEvents = db.quickEvents.map((e) =>
      e.id === eventId
        ? { ...e, visibility: e.visibility === 'publico' ? 'interno' : 'publico' }
        : e
    );
    return writeDb(db);
  },

  importNotionEvents(notionEvents) {
    const db = readDb();
    const existingIds = new Set((db.quickEvents || []).map((e) => e.id));
    const toAdd = notionEvents.filter((e) => !existingIds.has(e.id));
    db.quickEvents = [...(db.quickEvents || []), ...toAdd];
    return { db: writeDb(db), addedCount: toAdd.length };
  },

  // --- AVISOS OFICIALES ---
  addNotice(notice) {
    const db = readDb();
    const newNotice = {
      ...notice,
      id: generateId('notice'),
      date: notice.date || new Date().toISOString().slice(0, 10),
    };
    db.notices = [newNotice, ...db.notices];
    return writeDb(db);
  },

  deleteNotice(noticeId) {
    const db = readDb();
    db.notices = db.notices.filter((n) => n.id !== noticeId);
    return writeDb(db);
  },

  toggleNoticePin(noticeId) {
    const db = readDb();
    db.notices = db.notices.map((n) => (n.id === noticeId ? { ...n, pinned: !n.pinned } : n));
    return writeDb(db);
  },

  // --- REPOSITORIO MJS ---
  addMjsResource(resource) {
    const db = readDb();
    const newResource = {
      ...resource,
      id: generateId('res'),
      createdAt: new Date().toISOString().slice(0, 10),
    };
    db.mjsResources = [newResource, ...db.mjsResources];
    return writeDb(db);
  },

  deleteMjsResource(resourceId) {
    const db = readDb();
    db.mjsResources = db.mjsResources.filter((r) => r.id !== resourceId);
    return writeDb(db);
  },

  // --- BUZÓN DE ACOMPAÑAMIENTO ---
  addAccompanimentMessage(msg) {
    const db = readDb();
    const newMsg = {
      ...msg,
      id: generateId('msg'),
      status: 'Nuevo',
      createdAt: new Date().toISOString(),
    };
    db.accompanimentMessages = [newMsg, ...db.accompanimentMessages];
    return writeDb(db);
  },

  toggleMessageStatus(msgId) {
    const db = readDb();
    db.accompanimentMessages = db.accompanimentMessages.map((m) =>
      m.id === msgId ? { ...m, status: m.status === 'Atendida' ? 'Nuevo' : 'Atendida' } : m
    );
    return writeDb(db);
  },

  deleteAccompanimentMessage(msgId) {
    const db = readDb();
    db.accompanimentMessages = db.accompanimentMessages.filter((m) => m.id !== msgId);
    return writeDb(db);
  },

  // --- RESPALDO / MIGRACIÓN COMPLETA ---
  importFullDb(rawDb) {
    if (!rawDb || typeof rawDb !== 'object') {
      throw new Error('El archivo de respaldo no tiene un formato válido.');
    }
    return writeDb(rawDb);
  },

  // --- EVALUACIONES INSTITUCIONALES / LIBRES (SIN CALENDARIO) ---
  saveCustomEvaluation(item) {
    const db = readDb();
    const list = Array.isArray(db.customEvaluations) ? db.customEvaluations : [];
    if (item.id && list.some((e) => e.id === item.id)) {
      db.customEvaluations = list.map((e) =>
        e.id === item.id ? { ...e, ...item, updatedAt: new Date().toISOString() } : e
      );
    } else {
      const created = {
        ...item,
        id: item.id || generateId('eval-inst'),
        source: 'custom-eval',
        category: item.category || 'Institucional / PEPSAL',
        createdAt: new Date().toISOString(),
      };
      db.customEvaluations = [created, ...list];
    }
    return writeDb(db);
  },

  deleteCustomEvaluation(evalId) {
    const db = readDb();
    db.customEvaluations = (db.customEvaluations || []).filter((e) => e.id !== evalId);
    return writeDb(db);
  },

  // --- INSCRIPCIONES A EVENTOS ---
  saveEventRegistrationConfig(eventId, config) {
    const db = readDb();
    db.eventRegistrationConfigs = {
      ...(db.eventRegistrationConfigs || {}),
      [eventId]: {
        ...config,
        updatedAt: new Date().toISOString(),
      },
    };
    return writeDb(db);
  },

  saveCustomRegistration(item) {
    const db = readDb();
    const list = Array.isArray(db.customRegistrations) ? db.customRegistrations : [];
    if (item.id && list.some((e) => e.id === item.id)) {
      db.customRegistrations = list.map((e) =>
        e.id === item.id ? { ...e, ...item, updatedAt: new Date().toISOString() } : e
      );
    } else {
      const created = {
        ...item,
        id: item.id || generateId('reg-inst'),
        source: 'custom-reg',
        category: item.category || 'Inscripción / Evento',
        createdAt: new Date().toISOString(),
      };
      db.customRegistrations = [created, ...list];
    }
    return writeDb(db);
  },

  deleteCustomRegistration(regEventId) {
    const db = readDb();
    db.customRegistrations = (db.customRegistrations || []).filter((e) => e.id !== regEventId);
    if (db.eventRegistrationConfigs && db.eventRegistrationConfigs[regEventId]) {
      const nextConfigs = { ...db.eventRegistrationConfigs };
      delete nextConfigs[regEventId];
      db.eventRegistrationConfigs = nextConfigs;
    }
    return writeDb(db);
  },

  deleteEventRegistrationConfig(eventId) {
    const db = readDb();
    if (db.eventRegistrationConfigs && db.eventRegistrationConfigs[eventId]) {
      const nextConfigs = { ...db.eventRegistrationConfigs };
      delete nextConfigs[eventId];
      db.eventRegistrationConfigs = nextConfigs;
    }
    db.customRegistrations = (db.customRegistrations || []).filter((e) => e.id !== eventId);
    const saved = writeDb(db);
    if (isFirebaseConfigured && firestoreDb && eventId) {
      const ref = doc(firestoreDb, ...FIRESTORE_DOC_PATH);
      updateDoc(ref, {
        [`eventRegistrationConfigs.${eventId}`]: deleteField(),
      }).catch(() => {});
    }
    return saved;
  },

  // --- APERTURA DE NUEVO CICLO ESCOLAR (CLONAR PASTORAL E IMPORTAR CALENDARIO) ---
  cloneCartasToCycle(clonedItems = []) {
    const db = readDb();
    const existing = Array.isArray(db.cartasDescriptivas) ? db.cartasDescriptivas : [];
    const now = Date.now();
    const created = clonedItems.map((item, idx) => ({
      ...item,
      id: `carta-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'En planeación',
      approvedBy: null,
      approvedAt: null,
      linkedQuickEventId: '',
      createdAt: new Date().toISOString(),
      schedule: (item.schedule || []).map((row, rIdx) => ({
        ...row,
        id: `sch-${now}-${idx}-${rIdx}`,
      })),
      commissions: (item.commissions || []).map((row, cIdx) => ({
        ...row,
        id: `com-${now}-${idx}-${cIdx}`,
      })),
    }));
    db.cartasDescriptivas = [...created, ...existing];
    return { db: writeDb(db), addedCount: created.length };
  },

  importCycleQuickEvents(events = [], targetCycle = '') {
    const db = readDb();
    const existing = Array.isArray(db.quickEvents) ? db.quickEvents : [];
    const existingKeys = new Set(
      existing.map((e) => `${e.date || ''}::${String(e.title || '').trim().toLowerCase()}::${e.plantel || ''}`)
    );
    const now = Date.now();
    const toAdd = [];
    (events || []).forEach((ev, idx) => {
      const title = String(ev.title || '').trim();
      const date = String(ev.date || '').trim();
      if (!title || !date) return;
      const plantel = ev.plantel || 'General';
      const dedupeKey = `${date}::${title.toLowerCase()}::${plantel}`;
      if (existingKeys.has(dedupeKey)) return;
      existingKeys.add(dedupeKey);
      toAdd.push({
        id: `cycle-${now}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        title,
        date,
        endDate: ev.endDate || '',
        startTime: ev.startTime || '',
        endTime: ev.endTime || '',
        plantel,
        location: ev.location || '',
        category: ev.category || 'Institucional',
        visibility: ev.visibility === 'publico' ? 'publico' : 'interno',
        description: ev.description || '',
        cycleId: targetCycle || ev.cycleId || '',
        status: 'Aprobado',
        createdAt: new Date().toISOString(),
      });
    });
    if (toAdd.length === 0) {
      return { db, addedCount: 0 };
    }
    db.quickEvents = [...existing, ...toAdd];
    return { db: writeDb(db), addedCount: toAdd.length };
  },
};

/**
 * Helper para combinar eventos de Cartas Descriptivas + Eventos Rápidos
 * en una sola colección unificada de calendario.
 */
export function buildUnifiedCalendarEvents(db, { onlyPublic = false } = {}) {
  const cartas = db.cartasDescriptivas || [];
  const linkedQuickIds = new Set(
    cartas.map((c) => c.linkedQuickEventId).filter(Boolean)
  );

  const fromCartas = cartas.map((c) => ({
    id: c.id,
    source: 'carta',
    cartaId: c.id,
    linkedQuickEventId: c.linkedQuickEventId || '',
    title: c.name,
    date: c.date,
    endDate: c.endDate || '',
    startTime: c.startTime || '09:00',
    endTime: c.endTime || '12:00',
    plantel: c.plantel === 'Otro' && c.customPlantel ? c.customPlantel : c.plantel,
    location: c.location,
    category: c.category || 'Pastoral',
    visibility: c.visibility || 'interno',
    status: c.status,
    description: c.objective,
  }));

  const fromQuick = (db.quickEvents || [])
    .filter((e) => !linkedQuickIds.has(e.id))
    .map((e) => ({
      ...e,
      source: 'quick',
      status: e.status || 'Aprobado',
    }));

  return [...fromCartas, ...fromQuick]
    .filter((ev) => (onlyPublic ? ev.visibility === 'publico' : true))
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
}
