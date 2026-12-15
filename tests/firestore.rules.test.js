import fs from 'node:fs';
import path from 'node:path';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  collection,
  setLogLevel,
} from 'firebase/firestore';
import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';

const PROJECT_ID = 'portal-pastoral-esfer-test';
const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');

let testEnv;

function getEmulatorHostPort() {
  const raw = process.env.FIRESTORE_EMULATOR_HOST;
  if (raw && raw.includes(':')) {
    const [host, portStr] = raw.split(':');
    return { host, port: Number(portStr) || 8080 };
  }
  return { host: '127.0.0.1', port: 8080 };
}

beforeAll(async () => {
  setLogLevel('error');
  const { host, port } = getEmulatorHostPort();
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: fs.readFileSync(RULES_PATH, 'utf8'),
      host,
      port,
    },
  });
});

afterAll(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', 'uid-sdb'), {
      uid: 'uid-sdb',
      role: 'sdb',
      name: 'P. Director',
      email: 'sdb@esfer.test',
      plantel: 'General',
    });
    await setDoc(doc(db, 'users', 'uid-coord'), {
      uid: 'uid-coord',
      role: 'coordinador',
      name: 'Coordinación',
      email: 'coord@esfer.test',
      plantel: 'General',
    });
    await setDoc(doc(db, 'users', 'uid-aux'), {
      uid: 'uid-aux',
      role: 'auxiliar',
      name: 'Auxiliar Kennedy',
      email: 'aux@esfer.test',
      plantel: 'Kennedy',
    });
    await setDoc(doc(db, 'users', 'uid-anim-existing'), {
      uid: 'uid-anim-existing',
      role: 'animador',
      name: 'Animador Activo',
      email: 'animador.activo@esfer.test',
      plantel: 'Kennedy',
      mjsAssociations: ['CJDB'],
    });
    await setDoc(doc(db, 'mjsAuthorizedAnimators', 'nuevo.anim@esfer.test'), {
      email: 'nuevo.anim@esfer.test',
      authorized: true,
      plantel: 'Kennedy',
      associations: ['CJDB', 'ADS'],
    });
    await setDoc(doc(db, 'portal_pastoral', 'state_v1'), {
      notices: [{ id: 'n1', title: 'Aviso público' }],
    });
    await setDoc(doc(db, 'registrations', 'reg-secret-id-123456'), {
      eventId: 'evt-1',
      fullName: 'Juan Pérez',
      attended: false,
      checkIns: [],
      permissionSigned: false,
    });
    await setDoc(doc(db, 'transportPermits', 'perm-secret-id-123456'), {
      campaignId: 'camp-1',
      studentName: 'Juan Pérez',
      permitCode: 'TR-12345',
      movements: [],
      lastMovement: null,
    });
    await setDoc(doc(db, 'evaluations', 'eval-1'), {
      eventId: 'evt-1',
      rating: 5,
    });
    await setDoc(doc(db, 'marcoFormativoResponses', 'mf-1'), {
      answer: 'Excelente',
    });
    await setDoc(doc(db, 'sacramentRecords', 'sac-1'), {
      studentName: 'María López',
      paid: true,
    });
    await setDoc(doc(db, 'payrollReports', 'pay-1'), {
      total: 10000,
    });
    await setDoc(doc(db, 'payrollConfig', 'cfg-1'), {
      rules: 'default',
    });
    await setDoc(doc(db, 'activityLogs', 'log-1'), {
      action: 'LOGIN',
      actor: 'coord@esfer.test',
    });
    await setDoc(doc(db, 'gateManifests', 'tok-random-32-chars-minimum-secret'), {
      campaignId: 'camp-1',
      entries: [{ id: 'perm-secret-id-123456', permitCode: 'TR-12345' }],
    });
  });
});

describe('Firestore Security Rules - Portal Pastoral ESFER', () => {
  it('1. Sin sesión: bloquea listados internos, permite crear formularios públicos y publicInbox, bloquea escribir portal_pastoral', async () => {
    const anon = testEnv.unauthenticatedContext().firestore();

    await assertFails(getDocs(collection(anon, 'registrations')));
    await assertFails(getDocs(collection(anon, 'evaluations')));
    await assertFails(getDoc(doc(anon, 'evaluations', 'eval-1')));
    await assertFails(getDocs(collection(anon, 'marcoFormativoResponses')));
    await assertFails(getDoc(doc(anon, 'marcoFormativoResponses', 'mf-1')));
    await assertFails(getDocs(collection(anon, 'sacramentRecords')));
    await assertFails(getDoc(doc(anon, 'sacramentRecords', 'sac-1')));
    await assertFails(getDocs(collection(anon, 'payrollReports')));
    await assertFails(getDoc(doc(anon, 'payrollReports', 'pay-1')));

    await assertSucceeds(
      addDoc(collection(anon, 'registrations'), {
        eventId: 'evt-1',
        fullName: 'Alumna Nueva',
        createdAt: '2026-12-14T10:00:00Z',
      })
    );
    await assertSucceeds(
      addDoc(collection(anon, 'evaluations'), {
        eventId: 'evt-1',
        rating: 5,
      })
    );
    await assertSucceeds(
      addDoc(collection(anon, 'publicInbox'), {
        senderName: 'Familia',
        message: 'Necesito apoyo',
        status: 'nuevo',
      })
    );

    await assertSucceeds(getDoc(doc(anon, 'portal_pastoral', 'state_v1')));
    await assertFails(
      setDoc(doc(anon, 'portal_pastoral', 'state_v1'), { hacked: true })
    );
    await assertFails(
      updateDoc(doc(anon, 'portal_pastoral', 'state_v1'), { notices: [] })
    );
  });

  it('2. Sin sesión: get de inscripción por ID y update limitado a attended/checkIns, prohíbe cambiar name u otros campos', async () => {
    const anon = testEnv.unauthenticatedContext().firestore();
    const regRef = doc(anon, 'registrations', 'reg-secret-id-123456');

    const snap = await assertSucceeds(getDoc(regRef));
    expect(snap.exists()).toBe(true);

    await assertSucceeds(
      updateDoc(regRef, {
        attended: true,
        checkIns: [{ ts: '2026-12-14T12:00:00Z' }],
        updatedAt: '2026-12-14T12:00:00Z',
      })
    );

    await assertFails(
      updateDoc(regRef, {
        fullName: 'Nombre Alterado',
        attended: true,
      })
    );
    await assertFails(deleteDoc(regRef));

    const permRef = doc(anon, 'transportPermits', 'perm-secret-id-123456');
    await assertSucceeds(getDoc(permRef));
    await assertSucceeds(
      updateDoc(permRef, {
        movements: [{ type: 'salida', at: '2026-12-14T12:00:00Z' }],
        lastMovement: 'salida',
        updatedAt: '2026-12-14T12:00:00Z',
      })
    );
    await assertFails(
      updateDoc(permRef, {
        studentName: 'Otro Alumno',
        movements: [],
      })
    );
  });

  it('3. Usuario con sesión sin perfil: no puede leer datos internos ni auto-asignarse rol en users/{uid}', async () => {
    const noProfile = testEnv
      .authenticatedContext('uid-unknown', { email: 'intruso@gmail.com' })
      .firestore();

    await assertFails(getDocs(collection(noProfile, 'registrations')));
    await assertFails(getDocs(collection(noProfile, 'sacramentRecords')));
    await assertFails(getDocs(collection(noProfile, 'payrollReports')));
    await assertFails(getDocs(collection(noProfile, 'activityLogs')));
    await assertFails(getDocs(collection(noProfile, 'mjsSessions')));
    await assertFails(getDocs(collection(noProfile, 'users')));

    await assertFails(
      setDoc(doc(noProfile, 'users', 'uid-unknown'), {
        uid: 'uid-unknown',
        role: 'coordinador',
        email: 'intruso@gmail.com',
      })
    );
    await assertFails(
      setDoc(doc(noProfile, 'users', 'uid-unknown'), {
        uid: 'uid-unknown',
        role: 'animador',
        email: 'intruso@gmail.com',
        plantel: 'Kennedy',
        mjsAssociations: ['CJDB'],
      })
    );
    await assertFails(
      updateDoc(doc(noProfile, 'portal_pastoral', 'state_v1'), { x: 1 })
    );
  });

  it('4. Animador autorizado: exige email_verified para auto-activar perfil animador, falla con coordinador, no lee nómina/sacramentos ni escala su rol', async () => {
    const unverifiedAnim = testEnv
      .authenticatedContext('uid-new-anim', {
        email: 'Nuevo.Anim@esfer.test',
        email_verified: false,
      })
      .firestore();

    // Falla si su correo todavía no está verificado
    await assertFails(
      setDoc(doc(unverifiedAnim, 'users', 'uid-new-anim'), {
        uid: 'uid-new-anim',
        role: 'animador',
        email: 'nuevo.anim@esfer.test',
        name: 'Nuevo Animador',
        plantel: 'Kennedy',
        mjsAssociations: ['CJDB', 'ADS'],
      })
    );

    const newAnim = testEnv
      .authenticatedContext('uid-new-anim', {
        email: 'Nuevo.Anim@esfer.test',
        email_verified: true,
      })
      .firestore();

    // Falla si intenta darse rol coordinador
    await assertFails(
      setDoc(doc(newAnim, 'users', 'uid-new-anim'), {
        uid: 'uid-new-anim',
        role: 'coordinador',
        email: 'nuevo.anim@esfer.test',
        plantel: 'Kennedy',
        mjsAssociations: ['CJDB', 'ADS'],
      })
    );

    // Falla si intenta alterar asociaciones o plantel respecto a la autorización
    await assertFails(
      setDoc(doc(newAnim, 'users', 'uid-new-anim'), {
        uid: 'uid-new-anim',
        role: 'animador',
        email: 'nuevo.anim@esfer.test',
        plantel: 'Cordilleras',
        mjsAssociations: ['CJDB', 'ADS'],
      })
    );

    // Éxito con datos exactos autorizados y rol animador
    await assertSucceeds(
      setDoc(doc(newAnim, 'users', 'uid-new-anim'), {
        uid: 'uid-new-anim',
        role: 'animador',
        email: 'nuevo.anim@esfer.test',
        name: 'Nuevo Animador',
        plantel: 'Kennedy',
        mjsAssociations: ['CJDB', 'ADS'],
      })
    );

    // Puede actualizar solo su nombre
    await assertSucceeds(
      updateDoc(doc(newAnim, 'users', 'uid-new-anim'), {
        name: 'Nombre Corregido',
        updatedAt: '2026-12-14T12:05:00Z',
      })
    );

    // No puede cambiarse el rol ni el plantel
    await assertFails(
      updateDoc(doc(newAnim, 'users', 'uid-new-anim'), {
        role: 'coordinador',
      })
    );

    // No puede leer nómina, sacramentos ni listados de inscripciones
    await assertFails(getDocs(collection(newAnim, 'payrollConfig')));
    await assertFails(getDocs(collection(newAnim, 'payrollReports')));
    await assertFails(getDocs(collection(newAnim, 'sacramentRecords')));
    await assertFails(getDocs(collection(newAnim, 'registrations')));
    await assertFails(getDocs(collection(newAnim, 'activityLogs')));
  });

  it('5. Auxiliar: puede leer sacramentos y listar inscripciones; no puede leer nómina ni cambiar roles', async () => {
    const aux = testEnv
      .authenticatedContext('uid-aux', { email: 'aux@esfer.test' })
      .firestore();

    await assertSucceeds(getDocs(collection(aux, 'sacramentRecords')));
    await assertSucceeds(getDocs(collection(aux, 'registrations')));
    await assertSucceeds(getDocs(collection(aux, 'users')));

    await assertFails(getDocs(collection(aux, 'payrollConfig')));
    await assertFails(getDocs(collection(aux, 'payrollReports')));
    await assertFails(
      updateDoc(doc(aux, 'users', 'uid-anim-existing'), { role: 'coordinador' })
    );
    await assertFails(
      setDoc(doc(aux, 'users', 'uid-created-by-aux'), {
        uid: 'uid-created-by-aux',
        role: 'auxiliar',
        email: 'otro@esfer.test',
      })
    );
    await assertFails(deleteDoc(doc(aux, 'users', 'uid-anim-existing')));
  });

  it('6. Coordinador / SDB: puede administrar users, nómina y sacramentos', async () => {
    const coord = testEnv
      .authenticatedContext('uid-coord', { email: 'coord@esfer.test' })
      .firestore();
    const sdb = testEnv
      .authenticatedContext('uid-sdb', { email: 'sdb@esfer.test' })
      .firestore();

    await assertSucceeds(getDocs(collection(coord, 'payrollConfig')));
    await assertSucceeds(getDocs(collection(coord, 'payrollReports')));
    await assertSucceeds(
      setDoc(doc(coord, 'payrollReports', 'pay-2'), { total: 15000 })
    );
    await assertSucceeds(getDocs(collection(coord, 'sacramentRecords')));
    await assertSucceeds(
      setDoc(doc(coord, 'users', 'uid-nuevo-aux'), {
        uid: 'uid-nuevo-aux',
        role: 'auxiliar',
        email: 'aux2@esfer.test',
        plantel: 'Glandorff',
      })
    );
    await assertSucceeds(
      updateDoc(doc(sdb, 'users', 'uid-nuevo-aux'), { role: 'coordinador' })
    );
    await assertSucceeds(deleteDoc(doc(sdb, 'users', 'uid-nuevo-aux')));
  });

  it('7. activityLogs: inmutable, nadie puede editar ni borrar (ni SDB/Coordinador)', async () => {
    const sdb = testEnv
      .authenticatedContext('uid-sdb', { email: 'sdb@esfer.test' })
      .firestore();
    const anim = testEnv
      .authenticatedContext('uid-anim-existing', { email: 'animador.activo@esfer.test' })
      .firestore();

    await assertSucceeds(
      addDoc(collection(anim, 'activityLogs'), { action: 'VIEW', actor: 'animador' })
    );
    await assertSucceeds(getDocs(collection(sdb, 'activityLogs')));
    await assertFails(
      updateDoc(doc(sdb, 'activityLogs', 'log-1'), { action: 'TAMPERED' })
    );
    await assertFails(deleteDoc(doc(sdb, 'activityLogs', 'log-1')));
  });

  it('8. passLookup: get y create público solo con { kind, refId, createdAt }; bloquea list, update, delete y campos extra', async () => {
    const anon = testEnv.unauthenticatedContext().firestore();
    const key = 'a'.repeat(64);
    const ref = doc(anon, 'passLookup', key);

    await assertFails(
      setDoc(ref, {
        kind: 'permit',
        refId: 'perm-secret-id-123456',
        createdAt: '2026-12-14T12:00:00Z',
        studentName: 'PII prohibida',
      })
    );
    await assertFails(
      setDoc(ref, {
        kind: 'otro',
        refId: 'perm-secret-id-123456',
        createdAt: '2026-12-14T12:00:00Z',
      })
    );

    await assertSucceeds(
      setDoc(ref, {
        kind: 'permit',
        refId: 'perm-secret-id-123456',
        createdAt: '2026-12-14T12:00:00Z',
      })
    );
    await assertSucceeds(getDoc(ref));

    await assertFails(getDocs(collection(anon, 'passLookup')));
    await assertFails(updateDoc(ref, { refId: 'otro-id' }));
    await assertFails(deleteDoc(ref));
  });

  it('9. gateManifests: sin sesión solo get por token exacto; equipo crea, actualiza y borra', async () => {
    const anon = testEnv.unauthenticatedContext().firestore();
    const aux = testEnv
      .authenticatedContext('uid-aux', { email: 'aux@esfer.test' })
      .firestore();
    const token = 'tok-random-32-chars-minimum-secret';

    await assertSucceeds(getDoc(doc(anon, 'gateManifests', token)));
    await assertFails(getDocs(collection(anon, 'gateManifests')));
    await assertFails(
      setDoc(doc(anon, 'gateManifests', 'tok-anon'), { entries: [] })
    );
    await assertFails(
      updateDoc(doc(anon, 'gateManifests', token), { entries: [] })
    );
    await assertFails(deleteDoc(doc(anon, 'gateManifests', token)));

    await assertSucceeds(
      setDoc(doc(aux, 'gateManifests', 'tok-team-new'), { entries: [] })
    );
    await assertSucceeds(
      updateDoc(doc(aux, 'gateManifests', 'tok-team-new'), {
        updatedAt: '2026-12-14T12:10:00Z',
      })
    );
    await assertSucceeds(deleteDoc(doc(aux, 'gateManifests', 'tok-team-new')));
  });

  it('10. dedupeKeys: sin sesión create y get permitidos; segundo create con misma clave falla; list prohibido', async () => {
    const anon = testEnv.unauthenticatedContext().firestore();
    const ref = doc(anon, 'dedupeKeys', 'hash-duplicado-123');

    await assertSucceeds(
      setDoc(ref, {
        kind: 'permit',
        createdAt: '2026-12-14T12:00:00Z',
      })
    );
    await assertSucceeds(getDoc(ref));

    // Segundo setDoc sin merge en clave existente ejecuta update en Firestore -> debe fallar
    await assertFails(
      setDoc(ref, {
        kind: 'permit',
        createdAt: '2026-12-14T12:01:00Z',
      })
    );
    await assertFails(getDocs(collection(anon, 'dedupeKeys')));
  });

  it('11. eventCounters: contador público sin PII solo incrementa en +1', async () => {
    const anon = testEnv.unauthenticatedContext().firestore();
    const ref = doc(anon, 'eventCounters', 'evt-1');

    await assertSucceeds(
      setDoc(ref, { count: 1, updatedAt: '2026-12-14T12:00:00Z' })
    );
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(
      updateDoc(ref, { count: 2, updatedAt: '2026-12-14T12:01:00Z' })
    );
    await assertFails(
      updateDoc(ref, { count: 99, updatedAt: '2026-12-14T12:02:00Z' })
    );
    await assertFails(getDocs(collection(anon, 'eventCounters')));
  });

  it('12. Colecciones separadas (portalCartas/QuickEvents/Tasks/Notices/MjsResources): lectura pública, escritura solo staff con perfil', async () => {
    const anon = testEnv.unauthenticatedContext().firestore();
    const noProfile = testEnv
      .authenticatedContext('uid-unknown', { email: 'intruso@gmail.com' })
      .firestore();
    const anim = testEnv
      .authenticatedContext('uid-anim-existing', { email: 'animador.activo@esfer.test' })
      .firestore();

    for (const col of [
      'portalCartas',
      'portalQuickEvents',
      'portalTasks',
      'portalNotices',
      'portalMjsResources',
    ]) {
      await assertSucceeds(getDocs(collection(anon, col)));
      await assertFails(setDoc(doc(anon, col, 'doc-1'), { title: 'x' }));
      await assertFails(setDoc(doc(noProfile, col, 'doc-1'), { title: 'x' }));
      await assertSucceeds(setDoc(doc(anim, col, 'doc-1'), { title: 'OK' }));
      await assertSucceeds(deleteDoc(doc(anim, col, 'doc-1')));
    }
  });

  it('13. portalPrivate: sin sesión o sin perfil no lee ni escribe; animador/auxiliar solo lee; coordinador/sdb administra', async () => {
    const anon = testEnv.unauthenticatedContext().firestore();
    const noProfile = testEnv
      .authenticatedContext('uid-unknown', { email: 'intruso@gmail.com' })
      .firestore();
    const anim = testEnv
      .authenticatedContext('uid-anim-existing', { email: 'animador.activo@esfer.test' })
      .firestore();
    const aux = testEnv
      .authenticatedContext('uid-aux', { email: 'aux@esfer.test' })
      .firestore();
    const coord = testEnv
      .authenticatedContext('uid-coord', { email: 'coord@esfer.test' })
      .firestore();

    await assertSucceeds(
      setDoc(doc(coord, 'portalPrivate', 'automation'), {
        googleAutomationUrl: 'https://script.google.com/macros/s/test/exec',
        googleAutomationSecret: 'super-secret-key',
      })
    );
    await assertSucceeds(getDoc(doc(anim, 'portalPrivate', 'automation')));
    await assertSucceeds(getDoc(doc(aux, 'portalPrivate', 'automation')));

    await assertFails(getDoc(doc(anon, 'portalPrivate', 'automation')));
    await assertFails(getDocs(collection(anon, 'portalPrivate')));
    await assertFails(getDoc(doc(noProfile, 'portalPrivate', 'automation')));
    await assertFails(setDoc(doc(anon, 'portalPrivate', 'automation'), { a: 1 }));
    await assertFails(setDoc(doc(anim, 'portalPrivate', 'automation'), { a: 1 }));
    await assertFails(setDoc(doc(aux, 'portalPrivate', 'automation'), { a: 1 }));
  });

  it('14. pastoralMinutes: solo equipo pastoral (sdb, coordinador, auxiliar) lee y edita; animador y anónimo bloqueados', async () => {
    const anon = testEnv.unauthenticatedContext().firestore();
    const noProfile = testEnv
      .authenticatedContext('uid-unknown', { email: 'intruso@gmail.com' })
      .firestore();
    const anim = testEnv
      .authenticatedContext('uid-anim-existing', { email: 'animador.activo@esfer.test' })
      .firestore();
    const aux = testEnv
      .authenticatedContext('uid-aux', { email: 'aux@esfer.test' })
      .firestore();
    const coord = testEnv
      .authenticatedContext('uid-coord', { email: 'coord@esfer.test' })
      .firestore();

    await assertSucceeds(
      setDoc(doc(aux, 'pastoralMinutes', 'min-1'), {
        title: 'Reunión Mensual Diciembre',
        date: '2026-12-15',
      })
    );
    await assertSucceeds(getDoc(doc(coord, 'pastoralMinutes', 'min-1')));
    await assertSucceeds(getDocs(collection(aux, 'pastoralMinutes')));
    await assertSucceeds(
      updateDoc(doc(coord, 'pastoralMinutes', 'min-1'), { title: 'Reunión Actualizada' })
    );

    await assertFails(getDoc(doc(anon, 'pastoralMinutes', 'min-1')));
    await assertFails(getDocs(collection(anon, 'pastoralMinutes')));
    await assertFails(getDoc(doc(noProfile, 'pastoralMinutes', 'min-1')));
    await assertFails(getDoc(doc(anim, 'pastoralMinutes', 'min-1')));
    await assertFails(getDocs(collection(anim, 'pastoralMinutes')));
    await assertFails(setDoc(doc(anim, 'pastoralMinutes', 'min-2'), { title: 'No autorizado' }));
  });
});
