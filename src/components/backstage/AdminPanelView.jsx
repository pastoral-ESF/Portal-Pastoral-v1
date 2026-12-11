import React, { useState, useRef, useEffect } from 'react';
import {
  Megaphone,
  Inbox,
  Plus,
  Trash2,
  Pin,
  CheckCircle2,
  Clock,
  Lock,
  Database,
  Download,
  Upload,
  AlertTriangle,
  ShieldCheck,
  CloudUpload,
  Link2,
  ExternalLink,
  Save,
  Eye,
  EyeOff,
  Mail,
  BellRing,
} from 'lucide-react';
import { PLANTELES, PLANTEL_BADGE_STYLES } from '../../constants/config';
import { evaluationService } from '../../services/evaluationService';
import { registrationService } from '../../services/registrationService';
import { marcoFormativoService } from '../../services/marcoFormativoService';
import { transportPermitService } from '../../services/transportPermitService';
import { mjsDirectoryService } from '../../services/mjsDirectoryService';
import { mjsStudyService } from '../../services/mjsStudyService';
import { mjsSessionService } from '../../services/mjsSessionService';
import { automationService } from '../../services/automationService';

const BLANK_NOTICE = {
  title: '',
  body: '',
  plantel: 'General',
  tag: 'Aviso',
  pinned: false,
};

const DIRECTORY_PLANTELES = [
  'Glandorff',
  'Kennedy',
  'Cordilleras (Preescolar / Primaria)',
  'Cordilleras (Secundaria / Prepa)',
  'General',
];

const PLANTEL_DIRECTORY_GROUPS = [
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

function createEmptyPlantelDirectory() {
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

function mergePlantelDirectory(savedDir, legacyEmailsMap) {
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

function compilePlantelEmailsFromDirectory(dir) {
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

function countPlantelConfiguredEmails(dir, plantel) {
  const compiled = compilePlantelEmailsFromDirectory(dir)[plantel] || '';
  return compiled ? compiled.split(',').filter((s) => s.trim()).length : 0;
}

export function AdminPanelView({
  notices,
  messages,
  restrictedPlantel,
  isFullAdmin = false,
  fullDb = null,
  portalSettings = null,
  onSavePortalSettings,
  onAddNotice,
  onDeleteNotice,
  onToggleNoticePin,
  onToggleMessageStatus,
  onDeleteMessage,
  onImportBackupDb,
  onToast,
}) {
  const [noticeForm, setNoticeForm] = useState({
    ...BLANK_NOTICE,
    plantel: restrictedPlantel || 'General',
  });
  const [activeSubTab, setActiveSubTab] = useState('avisos'); // 'avisos' | 'buzon' | 'respaldo'
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pendingBackup, setPendingBackup] = useState(null);
  const [backupError, setBackupError] = useState('');
  const fileInputRef = useRef(null);

  // Configuración de Respaldo Automático en Google Drive (Apps Script)
  const [driveUrl, setDriveUrl] = useState(() => portalSettings?.googleAutomationUrl || '');
  const [driveSecret, setDriveSecret] = useState(
    () => portalSettings?.googleAutomationSecret || 'ESFER-Pastoral-2026'
  );
  const [autoBackupOnApprove, setAutoBackupOnApprove] = useState(
    () => portalSettings?.autoBackupCartaOnApprove !== false
  );
  const [autoEmailOnApprove, setAutoEmailOnApprove] = useState(
    () => Boolean(portalSettings?.autoEmailCartaOnApprove)
  );
  const [autoEmailRegConfirm, setAutoEmailRegConfirm] = useState(
    () => portalSettings?.autoEmailRegistrationConfirm !== false
  );
  const [reminderTeamEmails, setReminderTeamEmails] = useState(
    () => portalSettings?.reminderTeamEmails || ''
  );
  const [plantelDirectory, setPlantelDirectory] = useState(() =>
    mergePlantelDirectory(
      portalSettings?.plantelDirectory,
      portalSettings?.plantelNotificationEmails
    )
  );
  const [selectedDirPlantel, setSelectedDirPlantel] = useState('Glandorff');
  const [plantaFisicaEmails, setPlantaFisicaEmails] = useState(
    () =>
      portalSettings?.plantaFisicaEmails || {
        Glandorff: '',
        Kennedy: '',
        Cordilleras: '',
        General: '',
      }
  );
  const [showSecret, setShowSecret] = useState(false);
  const [testingDrive, setTestingDrive] = useState(false);
  const [backingUpDrive, setBackingUpDrive] = useState(false);
  const [testingReminder, setTestingReminder] = useState(''); // '' | 'weekly' | 'upcoming'
  const [driveStatus, setDriveStatus] = useState(null); // { ok, message, url }

  useEffect(() => {
    if (portalSettings?.googleAutomationUrl) {
      setDriveUrl(portalSettings.googleAutomationUrl);
    }
    if (portalSettings?.googleAutomationSecret) {
      setDriveSecret(portalSettings.googleAutomationSecret);
    }
    if (typeof portalSettings?.autoBackupCartaOnApprove === 'boolean') {
      setAutoBackupOnApprove(portalSettings.autoBackupCartaOnApprove);
    }
    if (typeof portalSettings?.autoEmailCartaOnApprove === 'boolean') {
      setAutoEmailOnApprove(portalSettings.autoEmailCartaOnApprove);
    }
    if (typeof portalSettings?.autoEmailRegistrationConfirm === 'boolean') {
      setAutoEmailRegConfirm(portalSettings.autoEmailRegistrationConfirm);
    }
    if (typeof portalSettings?.reminderTeamEmails === 'string') {
      setReminderTeamEmails(portalSettings.reminderTeamEmails);
    }
    if (portalSettings?.plantelDirectory || portalSettings?.plantelNotificationEmails) {
      setPlantelDirectory(
        mergePlantelDirectory(
          portalSettings?.plantelDirectory,
          portalSettings?.plantelNotificationEmails
        )
      );
    }
    if (portalSettings?.plantaFisicaEmails) {
      setPlantaFisicaEmails((prev) => ({
        ...prev,
        ...portalSettings.plantaFisicaEmails,
      }));
    }
  }, [portalSettings]);

  const updateDirectorySlot = (plantel, roleKey, field, value) => {
    setPlantelDirectory((prev) => ({
      ...prev,
      [plantel]: {
        ...(prev[plantel] || {}),
        [roleKey]: {
          ...(prev[plantel]?.[roleKey] || { name: '', email: '' }),
          [field]: value,
        },
      },
    }));
  };

  const updateDirectoryOtros = (plantel, value) => {
    setPlantelDirectory((prev) => ({
      ...prev,
      [plantel]: {
        ...(prev[plantel] || {}),
        otros: value,
      },
    }));
  };

  const buildDriveConfig = () => ({
    googleAutomationUrl: driveUrl.trim(),
    googleAutomationSecret: driveSecret.trim(),
    autoBackupCartaOnApprove: autoBackupOnApprove,
    autoEmailCartaOnApprove: autoEmailOnApprove,
    autoEmailRegistrationConfirm: autoEmailRegConfirm,
    reminderTeamEmails: reminderTeamEmails.trim(),
    plantelDirectory,
    plantelNotificationEmails: compilePlantelEmailsFromDirectory(plantelDirectory),
    plantaFisicaEmails,
  });

  const handleTestReminder = async (kind) => {
    setTestingReminder(kind);
    setDriveStatus(null);
    try {
      const cfg = buildDriveConfig();
      if (onSavePortalSettings) {
        onSavePortalSettings({ ...(portalSettings || {}), ...cfg });
      }
      const res =
        kind === 'weekly'
          ? await automationService.testWeeklyDigest(cfg, cfg.reminderTeamEmails)
          : kind === 'monthly'
          ? await automationService.testMonthlySummary(cfg, cfg.reminderTeamEmails)
          : await automationService.testUpcomingReminders(cfg, cfg.reminderTeamEmails);
      setDriveStatus({
        ok: true,
        message: res.message || 'Correo de prueba enviado correctamente.',
        url: '',
      });
      if (onToast) onToast('Correo de prueba enviado', 'success');
    } catch (err) {
      setDriveStatus({
        ok: false,
        message: err?.message || 'No se pudo enviar el correo de prueba.',
        url: '',
      });
      if (onToast) onToast('Error al enviar correo de prueba', 'error');
    } finally {
      setTestingReminder('');
    }
  };

  const handleSaveDriveConfig = () => {
    if (!onSavePortalSettings) return;
    onSavePortalSettings({
      ...(portalSettings || {}),
      ...buildDriveConfig(),
    });
    if (onToast) onToast('Configuración de respaldo en Google Drive guardada');
  };

  const handleTestDriveConnection = async () => {
    setTestingDrive(true);
    setDriveStatus(null);
    try {
      const cfg = buildDriveConfig();
      if (onSavePortalSettings && cfg.googleAutomationUrl && cfg.googleAutomationSecret) {
        onSavePortalSettings({ ...(portalSettings || {}), ...cfg });
      }
      const res = await automationService.ping(cfg);
      setDriveStatus({
        ok: true,
        message: `Conectado correctamente a la carpeta "${res.folderName}"`,
        url: res.folderUrl || '',
      });
      if (onToast) onToast('Conexión exitosa con Google Drive', 'success');
    } catch (err) {
      setDriveStatus({
        ok: false,
        message: err?.message || 'No se pudo conectar con Google Apps Script.',
        url: '',
      });
      if (onToast) onToast('Error al conectar con Google Drive', 'error');
    } finally {
      setTestingDrive(false);
    }
  };

  const collectFullBackupPayload = async ({ lightImages = false } = {}) => {
    const [
      evaluations,
      registrations,
      marcoFormativo,
      transportPermitsRaw,
      mjsDirectoryRaw,
      mjsStudyResponses,
      mjsSessions,
    ] = await Promise.all([
      evaluationService.listAllResponses().catch(() => []),
      registrationService.listAllRegistrations().catch(() => []),
      marcoFormativoService.listAllResponses().catch(() => []),
      transportPermitService.listAllPermits().catch(() => []),
      mjsDirectoryService.listAllMembers().catch(() => []),
      mjsStudyService.listAllResponses().catch(() => []),
      mjsSessionService.listAllSessions().catch(() => []),
    ]);

    const transportPermits = lightImages
      ? transportPermitsRaw.map(({ inePhotoDataUrl, ...rest }) => ({
          ...rest,
          hasInePhoto: Boolean(inePhotoDataUrl),
        }))
      : transportPermitsRaw;

    const mjsDirectory = lightImages
      ? mjsDirectoryRaw.map(({ photoDataUrl, ...rest }) => ({
          ...rest,
          hasPhoto: Boolean(photoDataUrl),
        }))
      : mjsDirectoryRaw;

    const cleanRegistrations = lightImages
      ? registrations.map(({ photoDataUrl, ...rest }) => ({
          ...rest,
          hasPhoto: Boolean(photoDataUrl),
        }))
      : registrations;

    return {
      format: 'portal-pastoral-esfer-backup',
      version: 3,
      exportedAt: new Date().toISOString(),
      db: fullDb,
      evaluations,
      registrations: cleanRegistrations,
      marcoFormativo,
      transportPermits,
      mjsDirectory,
      mjsStudyResponses,
      mjsSessions,
    };
  };

  const handleBackupFullDbToDrive = async () => {
    if (!fullDb) return;
    setBackingUpDrive(true);
    setDriveStatus(null);
    try {
      const cfg = buildDriveConfig();
      const payload = await collectFullBackupPayload({ lightImages: true });

      const res = await automationService.backupFullDb(cfg, payload);
      setDriveStatus({
        ok: true,
        message: `Respaldo guardado en Google Drive: ${res.fileName} (${payload.registrations.length} inscripciones, ${payload.transportPermits.length} permisos de traslado, ${payload.mjsDirectory.length} MJS)`,
        url: res.fileUrl || res.folderUrl || '',
      });
      if (onSavePortalSettings) {
        onSavePortalSettings({
          ...(portalSettings || {}),
          ...cfg,
          lastDriveBackupAt: new Date().toISOString(),
        });
      }
      if (onToast) onToast('Respaldo completo guardado en Google Drive', 'success');
    } catch (err) {
      setDriveStatus({
        ok: false,
        message: err?.message || 'No se pudo subir el respaldo a Google Drive.',
        url: '',
      });
      if (onToast) onToast('Error al respaldar en Google Drive', 'error');
    } finally {
      setBackingUpDrive(false);
    }
  };

  const handleExportBackup = async () => {
    if (!fullDb) return;
    setExporting(true);
    try {
      const payload = await collectFullBackupPayload({ lightImages: false });

      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `respaldo-portal-pastoral-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      if (onToast) {
        onToast(
          `Respaldo descargado (${(fullDb.cartasDescriptivas || []).length} cartas, ${payload.registrations.length} inscripciones, ${payload.transportPermits.length} permisos de traslado, ${payload.mjsDirectory.length} MJS)`
        );
      }
    } catch (err) {
      console.error(err);
      if (onToast) onToast('Error al generar el archivo de respaldo', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleSelectBackupFile = async (e) => {
    setBackupError('');
    setPendingBackup(null);
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const dbPayload =
        parsed?.format === 'portal-pastoral-esfer-backup' && parsed?.db
          ? parsed.db
          : parsed?.cartasDescriptivas || parsed?.quickEvents
          ? parsed
          : null;

      if (!dbPayload || typeof dbPayload !== 'object') {
        setBackupError(
          'El archivo seleccionado no corresponde a un respaldo válido del Portal Pastoral.'
        );
        return;
      }

      const evalList = Array.isArray(parsed?.evaluations) ? parsed.evaluations : [];
      setPendingBackup({
        fileName: file.name,
        exportedAt: parsed?.exportedAt || '',
        db: dbPayload,
        evaluations: evalList,
      });
    } catch {
      setBackupError('No se pudo leer el archivo JSON. Verifica que no esté dañado.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingBackup || !onImportBackupDb) return;
    setImporting(true);
    try {
      onImportBackupDb(pendingBackup.db);
      let importedEvals = 0;
      if (pendingBackup.evaluations.length > 0) {
        importedEvals = await evaluationService.importResponses(pendingBackup.evaluations);
      }
      setPendingBackup(null);
      if (onToast) {
        onToast(
          `Respaldo restaurado y sincronizado con Firebase (${importedEvals} evaluación(es) incluida(s))`
        );
      }
    } catch (err) {
      console.error(err);
      setBackupError(
        'Ocurrió un error al restaurar el respaldo. Verifica tu conexión y permisos en Firebase.'
      );
    } finally {
      setImporting(false);
    }
  };

  const handleNoticeSubmit = (e) => {
    e.preventDefault();
    if (!noticeForm.title.trim() || !noticeForm.body.trim()) return;
    onAddNotice({
      ...noticeForm,
      plantel: restrictedPlantel || noticeForm.plantel,
    });
    setNoticeForm({ ...BLANK_NOTICE, plantel: restrictedPlantel || 'General' });
  };

  const unreadCount = messages.filter((m) => m.status === 'Nuevo').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
            Administración: Avisos Oficiales y Buzón Privado
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Publica comunicados al Home público y atiende solicitudes confidenciales del Buzón de
            Acompañamiento.
          </p>
        </div>

        <div className="inline-flex bg-white border border-slate-200 rounded-2xl p-1 self-start">
          <button
            type="button"
            onClick={() => setActiveSubTab('avisos')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
              activeSubTab === 'avisos'
                ? 'bg-pastoral text-white shadow-sm'
                : 'text-slate-600 hover:text-pastoral'
            }`}
          >
            <Megaphone className="h-4 w-4" />
            <span>Avisos Oficiales ({notices.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('buzon')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
              activeSubTab === 'buzon'
                ? 'bg-pastoral text-white shadow-sm'
                : 'text-slate-600 hover:text-pastoral'
            }`}
          >
            <Inbox className="h-4 w-4" />
            <span>Buzón Privado</span>
            {unreadCount > 0 && (
              <span className="rounded-full bg-pastoral-red text-white px-1.5 py-0.5 text-[10px]">
                {unreadCount}
              </span>
            )}
          </button>
          {isFullAdmin && (
            <button
              type="button"
              onClick={() => setActiveSubTab('respaldo')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
                activeSubTab === 'respaldo'
                  ? 'bg-pastoral text-white shadow-sm'
                  : 'text-slate-600 hover:text-pastoral'
              }`}
            >
              <Database className="h-4 w-4" />
              <span>Respaldo</span>
            </button>
          )}
        </div>
      </div>

      {activeSubTab === 'avisos' && (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Crear aviso */}
          <form
            onSubmit={handleNoticeSubmit}
            className="lg:col-span-5 rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-card space-y-4 h-fit"
          >
            <div className="flex items-center gap-2">
              <Plus className="h-5 w-5 text-pastoral" />
              <h2 className="text-base font-extrabold text-slate-900">Publicar Aviso Oficial</h2>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                Título del aviso *
              </label>
              <input
                type="text"
                required
                value={noticeForm.title}
                onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
                placeholder="Ej. Horario especial de Misa del 24 de mayo"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                  Plantel
                </label>
                <select
                  value={restrictedPlantel || noticeForm.plantel}
                  disabled={Boolean(restrictedPlantel)}
                  onChange={(e) => setNoticeForm({ ...noticeForm, plantel: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white disabled:bg-slate-100"
                >
                  {PLANTELES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                  Etiqueta
                </label>
                <input
                  type="text"
                  value={noticeForm.tag}
                  onChange={(e) => setNoticeForm({ ...noticeForm, tag: e.target.value })}
                  placeholder="MJS, Familias, Sacramentos"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                Mensaje *
              </label>
              <textarea
                rows={4}
                required
                value={noticeForm.body}
                onChange={(e) => setNoticeForm({ ...noticeForm, body: e.target.value })}
                placeholder="Redacta el comunicado que aparecerá en el Home público..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={noticeForm.pinned}
                onChange={(e) => setNoticeForm({ ...noticeForm, pinned: e.target.checked })}
                className="rounded border-slate-300 text-pastoral focus:ring-pastoral"
              />
              <span>Fijar como aviso destacado en la parte superior</span>
            </label>

            <button
              type="submit"
              className="w-full rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-extrabold text-sm py-3 shadow-sm transition-colors"
            >
              Publicar en el Portal Público
            </button>
          </form>

          {/* Lista de avisos */}
          <div className="lg:col-span-7 space-y-3">
            {notices.map((n) => (
              <div
                key={n.id}
                className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {n.pinned && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-pastoral text-white px-2.5 py-0.5 text-[10px] font-bold">
                        <Pin className="h-3 w-3" /> Destacado
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        PLANTEL_BADGE_STYLES[n.plantel] || PLANTEL_BADGE_STYLES.General
                      }`}
                    >
                      {n.plantel}
                    </span>
                    <span className="text-xs text-slate-400">{n.date}</span>
                  </div>
                  <h3 className="font-extrabold text-slate-900">{n.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{n.body}</p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleNoticePin(n.id)}
                    className={`p-2 rounded-xl border transition-colors ${
                      n.pinned
                        ? 'bg-pastoral text-white border-pastoral'
                        : 'bg-slate-50 text-slate-500 border-slate-200 hover:text-pastoral'
                    }`}
                    title={n.pinned ? 'Quitar destacado' : 'Fijar como destacado'}
                  >
                    <Pin className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteNotice(n.id)}
                    className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    title="Eliminar aviso"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeSubTab === 'buzon' && (
        /* Bandeja Privada del Buzón de Acompañamiento */
        <div className="space-y-4">
          <div className="rounded-2xl bg-pastoral/5 border border-pastoral/15 p-4 flex items-center gap-3 text-xs sm:text-sm text-slate-700">
            <Lock className="h-5 w-5 text-pastoral shrink-0" />
            <span>
              <strong>Área confidencial:</strong> Las solicitudes enviadas desde el Buzón de
              Acompañamiento son visibles únicamente para la Coordinación de Pastoral.
            </span>
          </div>

          {messages.length === 0 ? (
            <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
              No hay solicitudes en el buzón por el momento.
            </div>
          ) : (
            <div className="space-y-3">
              {messages.map((msg) => {
                const isAttended = msg.status === 'Atendida';
                return (
                  <article
                    key={msg.id}
                    className={`rounded-3xl bg-white border p-5 shadow-card space-y-3 ${
                      isAttended ? 'border-slate-200 opacity-85' : 'border-pastoral/35 ring-1 ring-pastoral/10'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                            isAttended
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {isAttended ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" /> Atendida
                            </>
                          ) : (
                            <>
                              <Clock className="h-3 w-3" /> Nueva solicitud
                            </>
                          )}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                            PLANTEL_BADGE_STYLES[msg.plantel] || PLANTEL_BADGE_STYLES.General
                          }`}
                        >
                          {msg.plantel}
                        </span>
                        <span className="rounded-full bg-slate-100 text-slate-600 px-2.5 py-0.5 text-[11px] font-semibold">
                          {msg.level}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400">
                        {msg.createdAt ? new Date(msg.createdAt).toLocaleDateString('es-MX') : ''}
                      </span>
                    </div>

                    <div>
                      <div className="text-sm font-extrabold text-slate-900">{msg.senderName}</div>
                      <div className="text-xs font-semibold text-pastoral mt-0.5">
                        Contacto: {msg.contactMethod}
                      </div>
                    </div>

                    <p className="rounded-2xl bg-slate-50 border border-slate-200/70 p-3.5 text-sm text-slate-700 leading-relaxed">
                      {msg.message}
                    </p>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onToggleMessageStatus(msg.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition-colors ${
                          isAttended
                            ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{isAttended ? 'Marcar como Nueva' : 'Marcar como Atendida'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMessage(msg.id)}
                        className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        title="Eliminar solicitud"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'respaldo' && isFullAdmin && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-pastoral/5 border border-pastoral/15 p-4 flex items-start gap-3 text-xs sm:text-sm text-slate-700">
            <ShieldCheck className="h-5 w-5 text-pastoral shrink-0 mt-0.5" />
            <div>
              <strong>Respaldo y Migración de Base de Datos (Solo SDB / Coordinador):</strong>{' '}
              Descarga una copia completa en formato <code>.json</code> con todas tus Cartas
              Descriptivas, eventos modificados, pendientes, avisos, grupos MJS, configuración del
              portal, plantillas y respuestas de evaluación. Ideal para respaldos periódicos o
              para migrar a una cuenta institucional de Firebase.
            </div>
          </div>

          {/* Tarjeta principal: Respaldo Automático en Google Drive */}
          <section className="rounded-3xl bg-white border border-indigo-200 p-6 shadow-card space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="h-11 w-11 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                  <CloudUpload className="h-6 w-6" />
                </div>
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                    Google Drive · Apps Script
                  </span>
                  <h2 className="text-lg font-black text-slate-900 mt-1">
                    Respaldo Automático en Google Drive
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
                    Conecta tu Web App de Google Apps Script (<code>pastoral@esfersalesianos.edu.mx</code>)
                    para archivar automáticamente los PDFs de Cartas Descriptivas + Planta Física por
                    plantel y subir respaldos completos de la base de datos a tu Drive en 1 clic.
                  </p>
                </div>
              </div>
              {portalSettings?.lastDriveBackupAt && (
                <span className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-1.5 text-[11px] font-bold">
                  Último respaldo:{' '}
                  {new Date(portalSettings.lastDriveBackupAt).toLocaleString('es-MX', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2 space-y-1.5">
                <label className="block text-xs font-extrabold text-slate-700 uppercase">
                  URL de la Aplicación Web (termina en /exec)
                </label>
                <div className="relative">
                  <Link2 className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={driveUrl}
                    onChange={(e) => setDriveUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral focus:bg-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-slate-700 uppercase">
                  Clave secreta (SECRET_KEY)
                </label>
                <div className="relative">
                  <input
                    type={showSecret ? 'text' : 'password'}
                    value={driveSecret}
                    onChange={(e) => setDriveSecret(e.target.value)}
                    placeholder="ESFER-Pastoral-2026"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-3 pr-9 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    title={showSecret ? 'Ocultar clave' : 'Mostrar clave'}
                  >
                    {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <label className="flex items-start gap-3 rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={autoBackupOnApprove}
                onChange={(e) => setAutoBackupOnApprove(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-pastoral focus:ring-pastoral"
              />
              <div>
                <div className="text-xs sm:text-sm font-extrabold text-slate-800">
                  Archivar automáticamente en PDF al aprobar una Carta Descriptiva
                </div>
                <p className="text-[11px] text-slate-500">
                  Cada vez que se apruebe una carta, su PDF (y el de Planta Física si está activo) se
                  guardará automáticamente en Google Drive dentro de la carpeta de su plantel.
                </p>
              </div>
            </label>

            {driveStatus && (
              <div
                className={`rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold ${
                  driveStatus.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <span>{driveStatus.message}</span>
                {driveStatus.url && (
                  <a
                    href={driveStatus.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-emerald-300 px-3 py-1 text-emerald-800 hover:bg-emerald-100 transition-colors"
                  >
                    <span>Abrir en Google Drive</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleSaveDriveConfig}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-extrabold text-xs px-4 py-2.5 transition-colors"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Guardar configuración</span>
              </button>
              <button
                type="button"
                onClick={handleTestDriveConnection}
                disabled={testingDrive || !driveUrl.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 disabled:opacity-40 font-extrabold text-xs px-4 py-2.5 transition-colors"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{testingDrive ? 'Probando conexión...' : 'Probar conexión'}</span>
              </button>
              <button
                type="button"
                onClick={handleBackupFullDbToDrive}
                disabled={backingUpDrive || !driveUrl.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-40 text-white font-extrabold text-xs px-4 py-2.5 shadow-sm transition-colors"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                <span>
                  {backingUpDrive
                    ? 'Subiendo respaldo a Drive...'
                    : 'Respaldar base de datos en Drive ahora'}
                </span>
              </button>
            </div>

            {/* Subsección 1: Recordatorios Programados por Correo (Solo Equipo de Pastoral) */}
            <div className="pt-5 border-t border-slate-200 space-y-4">
              <div className="flex items-start gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <BellRing className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-slate-900">
                    Recordatorios Programados por Correo (Solo Equipo de Pastoral)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Resumen Semanal automático (lunes ~7:30 a.m.) y Aviso 48 horas antes de cada
                    evento (diario ~8:00 a.m., solo si hay actividades próximas). Únicamente se
                    envían a estos correos.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-slate-700 uppercase">
                  Correos del equipo de Pastoral (separados por coma)
                </label>
                <input
                  type="text"
                  value={reminderTeamEmails}
                  onChange={(e) => setReminderTeamEmails(e.target.value)}
                  placeholder="pastoral@esfersalesianos.edu.mx, agente1@esfersalesianos.edu.mx"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSaveDriveConfig}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-extrabold text-xs px-4 py-2.5 transition-colors"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Guardar correos</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTestReminder('weekly')}
                  disabled={Boolean(testingReminder) || !driveUrl.trim() || !reminderTeamEmails.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 disabled:opacity-40 font-extrabold text-xs px-4 py-2.5 transition-colors"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>
                    {testingReminder === 'weekly'
                      ? 'Enviando Resumen...'
                      : 'Probar Resumen Semanal'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTestReminder('upcoming')}
                  disabled={Boolean(testingReminder) || !driveUrl.trim() || !reminderTeamEmails.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 disabled:opacity-40 font-extrabold text-xs px-4 py-2.5 transition-colors"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  <span>
                    {testingReminder === 'upcoming'
                      ? 'Enviando Aviso 48 h...'
                      : 'Probar Recordatorio 48 h'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTestReminder('monthly')}
                  disabled={Boolean(testingReminder) || !driveUrl.trim() || !reminderTeamEmails.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 disabled:opacity-40 font-extrabold text-xs px-4 py-2.5 transition-colors"
                >
                  <Database className="h-3.5 w-3.5" />
                  <span>
                    {testingReminder === 'monthly'
                      ? 'Enviando Corte Mensual...'
                      : 'Probar Corte Mensual'}
                  </span>
                </button>
              </div>

              <label className="flex items-start gap-3 rounded-2xl bg-emerald-50/50 border border-emerald-200/80 p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoEmailRegConfirm}
                  onChange={(e) => setAutoEmailRegConfirm(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <div>
                  <div className="text-xs sm:text-sm font-extrabold text-slate-800">
                    Enviar correo de confirmación automático al inscribirse a un evento
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Cuando un participante capture su correo electrónico en cualquier formulario de
                    Inscripciones, recibirá automáticamente su confirmación con fecha, lugar e
                    indicaciones desde <code>pastoral@esfersalesianos.edu.mx</code>.
                  </p>
                </div>
              </label>
            </div>

            {/* Subsección 2: Envío Automático de Cartas Descriptivas y Planta Física */}
            <div className="pt-5 border-t border-slate-200 space-y-4">
              <div className="flex items-start gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                  <Mail className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-slate-900">
                    Envío Automático de Cartas Descriptivas y Planta Física
                  </h3>
                  <p className="text-xs text-slate-500">
                    Estos correos reciben únicamente las Cartas Descriptivas y solicitudes de
                    mobiliario (no reciben recordatorios semanales ni avisos de 48 h).
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-slate-700 uppercase">
                    Directorio por Puesto y Plantel (Cartas Descriptivas)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DIRECTORY_PLANTELES.map((pl) => {
                      const count = countPlantelConfiguredEmails(plantelDirectory, pl);
                      const active = selectedDirPlantel === pl;
                      return (
                        <button
                          key={pl}
                          type="button"
                          onClick={() => setSelectedDirPlantel(pl)}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-all ${
                            active
                              ? 'bg-pastoral border-pastoral text-white shadow-sm'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-pastoral/40'
                          }`}
                        >
                          <span>{pl}</span>
                          <span
                            className={`rounded-md px-1.5 py-0.2 text-[10px] font-black ${
                              active
                                ? 'bg-white/20 text-white'
                                : count > 0
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-500'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-50/80 border border-slate-200 p-4 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="text-xs font-black text-pastoral-deep uppercase tracking-wide">
                      Plantel {selectedDirPlantel} · Puestos con copia de Carta Descriptiva
                    </span>
                    <span className="text-[11px] font-bold text-slate-500">
                      {countPlantelConfiguredEmails(plantelDirectory, selectedDirPlantel)} correo(s)
                      activo(s)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {PLANTEL_DIRECTORY_GROUPS.map((group) => (
                      <div
                        key={group.groupTitle}
                        className="rounded-2xl bg-white border border-slate-200/90 p-3.5 space-y-2.5"
                      >
                        <div className="text-[11px] font-black uppercase tracking-wider text-indigo-800 border-b border-slate-100 pb-1.5">
                          {group.groupTitle}
                        </div>
                        <div className="space-y-2">
                          {group.roles.map((roleItem) => {
                            const slot = plantelDirectory[selectedDirPlantel]?.[roleItem.key] || {
                              name: '',
                              email: '',
                            };
                            return (
                              <div key={roleItem.key} className="space-y-1">
                                <label className="block text-[11px] font-bold text-slate-600">
                                  {roleItem.label}
                                </label>
                                <div className="grid grid-cols-1 sm:grid-cols-5 gap-1.5">
                                  <input
                                    type="text"
                                    value={slot.name}
                                    onChange={(e) =>
                                      updateDirectorySlot(
                                        selectedDirPlantel,
                                        roleItem.key,
                                        'name',
                                        e.target.value
                                      )
                                    }
                                    placeholder="Nombre (opcional)"
                                    className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/20 focus:border-pastoral focus:bg-white"
                                  />
                                  <input
                                    type="email"
                                    value={slot.email}
                                    onChange={(e) =>
                                      updateDirectorySlot(
                                        selectedDirPlantel,
                                        roleItem.key,
                                        'email',
                                        e.target.value
                                      )
                                    }
                                    placeholder="correo@esfersalesianos.edu.mx"
                                    className="sm:col-span-3 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/20 focus:border-pastoral focus:bg-white"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Espacio opcional para otros correos adicionales del plantel */}
                  <div className="space-y-1 pt-1">
                    <label className="block text-[11px] font-bold text-slate-600">
                      Otros correos adicionales en {selectedDirPlantel} (opcional, separados por coma)
                    </label>
                    <input
                      type="text"
                      value={plantelDirectory[selectedDirPlantel]?.otros || ''}
                      onChange={(e) => updateDirectoryOtros(selectedDirPlantel, e.target.value)}
                      placeholder="direccion@esfersalesianos.edu.mx, ..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/20 focus:border-pastoral"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-extrabold text-emerald-800 uppercase">
                  Correos de Planta Física por Plantel (reciben solo solicitudes de mobiliario)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {['Glandorff', 'Kennedy', 'Cordilleras', 'General'].map((pl) => (
                    <div key={`pf-${pl}`} className="space-y-1">
                      <label className="block text-[11px] font-bold text-emerald-700">
                        Planta Física · {pl}
                      </label>
                      <input
                        type="text"
                        value={plantaFisicaEmails[pl] || ''}
                        onChange={(e) =>
                          setPlantaFisicaEmails((prev) => ({
                            ...prev,
                            [pl]: e.target.value,
                          }))
                        }
                        placeholder="plantafisica@esfersalesianos.edu.mx"
                        className="w-full rounded-xl border border-emerald-200 bg-emerald-50/40 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400/30 focus:border-emerald-500 focus:bg-white"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <label className="flex items-start gap-3 rounded-2xl bg-indigo-50/60 border border-indigo-200/80 p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoEmailOnApprove}
                  onChange={(e) => setAutoEmailOnApprove(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-pastoral focus:ring-pastoral"
                />
                <div>
                  <div className="text-xs sm:text-sm font-extrabold text-slate-800">
                    Enviar correo automáticamente con PDF al aprobar una Carta Descriptiva
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Al pulsar <strong>Aprobar Carta</strong>, se enviará automáticamente el PDF a los
                    correos configurados de ese plantel (y el PDF de Planta Física al encargado de
                    Planta Física si la actividad requiere mobiliario).
                  </p>
                </div>
              </label>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSaveDriveConfig}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep text-white font-extrabold text-xs px-4 py-2.5 shadow-sm transition-colors"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Guardar configuración de Cartas y Planta Física</span>
                </button>
              </div>
            </div>
          </section>

          <div className="grid md:grid-cols-2 gap-6">
            {/* Tarjeta 1: Exportar */}
            <section className="rounded-3xl bg-white border border-slate-200 p-6 shadow-card flex flex-col justify-between space-y-5">
              <div className="space-y-2">
                <div className="h-11 w-11 rounded-2xl bg-pastoral/10 text-pastoral flex items-center justify-center">
                  <Download className="h-5 w-5" />
                </div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  1. Descargar respaldo completo
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Genera un archivo <code>.json</code> en tu computadora con toda la información
                  actual de Firebase. Guárdalo en Google Drive o en una carpeta segura del
                  Departamento de Pastoral.
                </p>
                {fullDb && (
                  <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2">
                      <span className="text-slate-400 font-semibold block">Cartas Descriptivas</span>
                      <span className="font-black text-slate-900">
                        {(fullDb.cartasDescriptivas || []).length}
                      </span>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2">
                      <span className="text-slate-400 font-semibold block">Eventos Calendario</span>
                      <span className="font-black text-slate-900">
                        {(fullDb.quickEvents || []).length}
                      </span>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2">
                      <span className="text-slate-400 font-semibold block">Pendientes</span>
                      <span className="font-black text-slate-900">
                        {(fullDb.tasks || []).length}
                      </span>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2">
                      <span className="text-slate-400 font-semibold block">Plantillas Eval.</span>
                      <span className="font-black text-slate-900">
                        {(fullDb.evaluationTemplates || []).length}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleExportBackup}
                disabled={exporting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-60 text-white font-extrabold text-sm py-3.5 shadow-sm transition-colors"
              >
                <Download className="h-4 w-4" />
                <span>{exporting ? 'Generando respaldo...' : 'Descargar respaldo (.json)'}</span>
              </button>
            </section>

            {/* Tarjeta 2: Importar / Restaurar */}
            <section className="rounded-3xl bg-white border border-slate-200 p-6 shadow-card flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="h-11 w-11 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center">
                  <Upload className="h-5 w-5" />
                </div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  2. Importar / Restaurar respaldo
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Selecciona un archivo <code>respaldo-portal-pastoral-*.json</code> para cargar
                  todos tus datos en esta base de datos (por ejemplo, al estrenar el Firebase
                  institucional de la escuela).
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleSelectBackupFile}
                  className="hidden"
                />

                {backupError && (
                  <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                    {backupError}
                  </div>
                )}

                {pendingBackup && (
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-3">
                    <div className="flex items-start gap-2 text-amber-900">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <div className="text-xs">
                        <div className="font-extrabold">
                          Archivo listo: {pendingBackup.fileName}
                        </div>
                        {pendingBackup.exportedAt && (
                          <div className="text-amber-700">
                            Exportado el{' '}
                            {new Date(pendingBackup.exportedAt).toLocaleString('es-MX')}
                          </div>
                        )}
                      </div>
                    </div>

                    <ul className="text-xs text-amber-900 space-y-1 pl-1">
                      <li>
                        • <strong>{(pendingBackup.db.cartasDescriptivas || []).length}</strong>{' '}
                        Cartas Descriptivas
                      </li>
                      <li>
                        • <strong>{(pendingBackup.db.quickEvents || []).length}</strong> Eventos de
                        calendario
                      </li>
                      <li>
                        • <strong>{(pendingBackup.db.tasks || []).length}</strong> Pendientes ·{' '}
                        <strong>{(pendingBackup.db.notices || []).length}</strong> Avisos
                      </li>
                      <li>
                        • <strong>{pendingBackup.evaluations.length}</strong> Respuestas de
                        evaluación
                      </li>
                    </ul>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleConfirmImport}
                        disabled={importing}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-extrabold text-xs px-4 py-2.5"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>
                          {importing ? 'Restaurando...' : 'Confirmar restauración'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingBackup(null)}
                        disabled={importing}
                        className="rounded-xl bg-white border border-amber-300 text-amber-900 font-bold text-xs px-3.5 py-2.5"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {!pendingBackup && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-extrabold text-sm py-3.5 transition-colors"
                >
                  <Upload className="h-4 w-4" />
                  <span>Seleccionar archivo de respaldo (.json)</span>
                </button>
              )}
            </section>
          </div>

          {/* Guía breve para migrar a cuenta de la escuela */}
          <div className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-card space-y-2">
            <h3 className="text-sm font-extrabold text-slate-900">
              Guía rápida para migrar a la cuenta Firebase de la escuela
            </h3>
            <ol className="text-xs sm:text-sm text-slate-600 space-y-1.5 list-decimal pl-5">
              <li>
                Pulsa <strong>Descargar respaldo (.json)</strong> aquí antes de cambiar de cuenta.
              </li>
              <li>
                Crea el proyecto Firebase en la cuenta de la escuela (activa Authentication y
                Firestore con las mismas reglas) y actualiza las 6 llaves{' '}
                <code>VITE_FIREBASE_*</code> en <code>.env</code> y en los{' '}
                <strong>Secrets de GitHub</strong>.
              </li>
              <li>
                Inicia sesión en el Portal conectado a la nueva base de datos, entra a{' '}
                <strong>Administración → Respaldo</strong> y sube tu archivo <code>.json</code>.
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
