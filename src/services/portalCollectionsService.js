import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  writeBatch,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';

export const SHARDED_COLLECTION_MAP = {
  cartasDescriptivas: 'portalCartas',
  quickEvents: 'portalQuickEvents',
  tasks: 'portalTasks',
  notices: 'portalNotices',
  mjsResources: 'portalMjsResources',
};

const MAX_BATCH_OPS = 380;

function stripUndefined(obj) {
  return JSON.parse(JSON.stringify(obj));
}

async function commitBatchChunks(ops = []) {
  if (!firestoreDb || ops.length === 0) return;
  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const slice = ops.slice(i, i + MAX_BATCH_OPS);
    const batch = writeBatch(firestoreDb);
    slice.forEach((op) => {
      if (op.type === 'set') {
        batch.set(op.ref, op.data);
      } else if (op.type === 'delete') {
        batch.delete(op.ref);
      }
    });
    await batch.commit();
  }
}

export const portalCollectionsService = {
  async fetchAllSharded() {
    if (!isFirebaseConfigured || !firestoreDb) return null;
    const entries = await Promise.all(
      Object.entries(SHARDED_COLLECTION_MAP).map(async ([stateKey, colName]) => {
        const snap = await getDocs(collection(firestoreDb, colName));
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        return [stateKey, list];
      })
    );
    return Object.fromEntries(entries);
  },

  subscribeSharded(onChange) {
    if (!isFirebaseConfigured || !firestoreDb) return () => {};
    const unsubs = Object.entries(SHARDED_COLLECTION_MAP).map(([stateKey, colName]) =>
      onSnapshot(
        collection(firestoreDb, colName),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          onChange(stateKey, list, snap.metadata?.fromCache);
        },
        (err) => {
          console.warn(`Error en suscripción de ${colName}:`, err);
        }
      )
    );
    return () => unsubs.forEach((u) => u());
  },

  async syncCollectionDelta(stateKey, prevList = [], nextList = []) {
    if (!isFirebaseConfigured || !firestoreDb) return;
    const colName = SHARDED_COLLECTION_MAP[stateKey];
    if (!colName) return;

    const prevMap = new Map((prevList || []).filter((x) => x?.id).map((x) => [x.id, JSON.stringify(x)]));
    const nextMap = new Map((nextList || []).filter((x) => x?.id).map((x) => [x.id, x]));
    const ops = [];

    nextMap.forEach((item, id) => {
      const serialized = JSON.stringify(item);
      if (prevMap.get(id) !== serialized) {
        ops.push({
          type: 'set',
          ref: doc(firestoreDb, colName, String(id)),
          data: stripUndefined(item),
        });
      }
    });

    prevMap.forEach((_, id) => {
      if (!nextMap.has(id)) {
        ops.push({
          type: 'delete',
          ref: doc(firestoreDb, colName, String(id)),
        });
      }
    });

    await commitBatchChunks(ops);
  },

  async migrateLegacyState(fullDb = {}) {
    if (!isFirebaseConfigured || !firestoreDb) {
      throw new Error('Firebase no está configurado.');
    }
    const summary = {};
    for (const [stateKey, colName] of Object.entries(SHARDED_COLLECTION_MAP)) {
      const items = Array.isArray(fullDb[stateKey]) ? fullDb[stateKey] : [];
      const ops = items
        .filter((item) => item && item.id)
        .map((item) => ({
          type: 'set',
          ref: doc(firestoreDb, colName, String(item.id)),
          data: stripUndefined(item),
        }));
      await commitBatchChunks(ops);
      summary[stateKey] = ops.length;
    }
    return summary;
  },
};
