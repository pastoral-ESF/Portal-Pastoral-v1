import React, { useState, useRef, useEffect } from 'react';
import { Megaphone, Inbox, Database } from 'lucide-react';
import { evaluationService } from '../../services/evaluationService';
import { registrationService } from '../../services/registrationService';
import { marcoFormativoService } from '../../services/marcoFormativoService';
import { transportPermitService } from '../../services/transportPermitService';
import { mjsDirectoryService } from '../../services/mjsDirectoryService';
import { mjsStudyService } from '../../services/mjsStudyService';
import { mjsSessionService } from '../../services/mjsSessionService';
import { automationService } from '../../services/automationService';
import { generateStrongSecret } from '../../services/automationConfigService';
import { storageService } from '../../services/storageService';
import {
  DIRECTORY_PLANTELES,
  createEmptyPlantelDirectory,
  mergePlantelDirectory,
  compilePlantelEmailsFromDirectory,
} from '../../utils/plantelDirectoryHelpers';
import { AdminNoticesTab } from './AdminNoticesTab';
import { AdminInboxTab } from './AdminInboxTab';
import { AdminBackupTab } from './AdminBackupTab';

const BLANK_NOTICE = {
  title: '',
  body: '',
  plantel: 'General',
  tag: 'Aviso',
  pinned: false,
};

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
  const [migratingCollections, setMigratingCollections] = useState(false);
  const fileInputRef = useRef(null);

  // Configuración de Respaldo Automático en Google Drive (Apps Script)
  const [driveUrl, setDriveUrl] = useState(() => portalSettings?.googleAutomationUrl || '');
  const [driveSecret, setDriveSecret] = useState(
    () => portalSettings?.googleAutomationSecret || ''
  );
  const [publicMailerSecret, setPublicMailerSecret] = useState(
    () => portalSettings?.googlePublicMailerSecret || ''
  );
  const [calendarFeedToken, setCalendarFeedToken] = useState(
    () => portalSettings?.calendarFeedToken || ''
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
  const [autoRemindRegistered48h, setAutoRemindRegistered48h] = useState(
    () => portalSettings?.autoRemindRegistered48h !== false
  );
  const [autoRemindPlantaFisica, setAutoRemindPlantaFisica] = useState(
    () => portalSettings?.autoRemindPlantaFisica !== false
  );
  const [googleTeamCalendarId, setGoogleTeamCalendarId] = useState(
    () => portalSettings?.googleTeamCalendarId || ''
  );
  const [googleTeamCalendarAutoSync, setGoogleTeamCalendarAutoSync] = useState(
    () => portalSettings?.googleTeamCalendarAutoSync !== false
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
  const [showUrl, setShowUrl] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [showPublicSecret, setShowPublicSecret] = useState(false);
  const [showFeedToken, setShowFeedToken] = useState(false);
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
    if (portalSettings?.googlePublicMailerSecret) {
      setPublicMailerSecret(portalSettings.googlePublicMailerSecret);
    }
    if (portalSettings?.calendarFeedToken) {
      setCalendarFeedToken(portalSettings.calendarFeedToken);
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
    if (typeof portalSettings?.autoRemindRegistered48h === 'boolean') {
      setAutoRemindRegistered48h(portalSettings.autoRemindRegistered48h);
    }
    if (typeof portalSettings?.autoRemindPlantaFisica === 'boolean') {
      setAutoRemindPlantaFisica(portalSettings.autoRemindPlantaFisica);
    }
    if (typeof portalSettings?.googleTeamCalendarId === 'string') {
      setGoogleTeamCalendarId(portalSettings.googleTeamCalendarId);
    }
    if (typeof portalSettings?.googleTeamCalendarAutoSync === 'boolean') {
      setGoogleTeamCalendarAutoSync(portalSettings.googleTeamCalendarAutoSync);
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
    googlePublicMailerSecret: publicMailerSecret.trim(),
    calendarFeedToken: calendarFeedToken.trim(),
    autoBackupCartaOnApprove: autoBackupOnApprove,
    autoEmailCartaOnApprove: autoEmailOnApprove,
    autoEmailRegistrationConfirm: autoEmailRegConfirm,
    autoRemindRegistered48h,
    autoRemindPlantaFisica,
    googleTeamCalendarId: googleTeamCalendarId.trim(),
    googleTeamCalendarAutoSync,
    reminderTeamEmails: reminderTeamEmails.trim(),
    plantelDirectory,
    plantelNotificationEmails: compilePlantelEmailsFromDirectory(plantelDirectory),
    plantaFisicaEmails,
  });

  const handleGenerateStrongSecret = (kind) => {
    const next = generateStrongSecret(36);
    if (kind === 'public') {
      setPublicMailerSecret(next);
      setShowPublicSecret(true);
      onToast?.('Clave pública limitada generada. Guarda configuración y pégala en Code.gs.', 'info');
      return;
    }
    if (kind === 'feed') {
      const token = generateStrongSecret(32);
      setCalendarFeedToken(token);
      setShowFeedToken(true);
      onToast?.('Token privado de Feed .ics generado. Guarda configuración y pégalo en ICS_FEED_TOKEN.', 'info');
      return;
    }
    setDriveSecret(next);
    setShowSecret(true);
    onToast?.('Nueva SECRET_KEY fuerte generada. Guarda configuración y actualízala en Code.gs.', 'info');
  };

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
          : kind === 'participants'
          ? await automationService.testParticipantReminders(cfg, cfg.reminderTeamEmails)
          : kind === 'planta'
          ? await automationService.testPlantaFisicaReminders(cfg, cfg.reminderTeamEmails)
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

  const handleMigrateToCollections = async () => {
    setMigratingCollections(true);
    try {
      const { summary } = await storageService.migrateStateToShardedCollections();
      if (onToast) {
        onToast(
          `Colecciones separadas sincronizadas: ${summary.cartasDescriptivas || 0} cartas, ${
            summary.quickEvents || 0
          } eventos, ${summary.tasks || 0} pendientes y ${summary.notices || 0} avisos.`,
          'success'
        );
      }
    } catch (err) {
      console.error('Error migrando colecciones:', err);
      if (onToast) {
        onToast(
          'No se pudieron migrar las colecciones. Verifica primero que las reglas de Firestore estén actualizadas.',
          'error'
        );
      }
    } finally {
      setMigratingCollections(false);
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
        <AdminNoticesTab
          noticeForm={noticeForm}
          setNoticeForm={setNoticeForm}
          restrictedPlantel={restrictedPlantel}
          notices={notices}
          onSubmit={handleNoticeSubmit}
          onTogglePin={onToggleNoticePin}
          onDeleteNotice={onDeleteNotice}
        />
      )}

      {activeSubTab === 'buzon' && (
        <AdminInboxTab
          messages={messages}
          onToggleMessageStatus={onToggleMessageStatus}
          onDeleteMessage={onDeleteMessage}
        />
      )}

      {activeSubTab === 'respaldo' && isFullAdmin && (
        <AdminBackupTab
          fullDb={fullDb}
          portalSettings={portalSettings}
          driveUrl={driveUrl}
          setDriveUrl={setDriveUrl}
          showUrl={showUrl}
          setShowUrl={setShowUrl}
          driveSecret={driveSecret}
          setDriveSecret={setDriveSecret}
          publicMailerSecret={publicMailerSecret}
          setPublicMailerSecret={setPublicMailerSecret}
          calendarFeedToken={calendarFeedToken}
          setCalendarFeedToken={setCalendarFeedToken}
          showSecret={showSecret}
          setShowSecret={setShowSecret}
          showPublicSecret={showPublicSecret}
          setShowPublicSecret={setShowPublicSecret}
          showFeedToken={showFeedToken}
          setShowFeedToken={setShowFeedToken}
          onGenerateStrongSecret={handleGenerateStrongSecret}
          autoBackupOnApprove={autoBackupOnApprove}
          setAutoBackupOnApprove={setAutoBackupOnApprove}
          autoEmailOnApprove={autoEmailOnApprove}
          setAutoEmailOnApprove={setAutoEmailOnApprove}
          autoEmailRegConfirm={autoEmailRegConfirm}
          setAutoEmailRegConfirm={setAutoEmailRegConfirm}
          autoRemindRegistered48h={autoRemindRegistered48h}
          setAutoRemindRegistered48h={setAutoRemindRegistered48h}
          autoRemindPlantaFisica={autoRemindPlantaFisica}
          setAutoRemindPlantaFisica={setAutoRemindPlantaFisica}
          googleTeamCalendarId={googleTeamCalendarId}
          setGoogleTeamCalendarId={setGoogleTeamCalendarId}
          googleTeamCalendarAutoSync={googleTeamCalendarAutoSync}
          setGoogleTeamCalendarAutoSync={setGoogleTeamCalendarAutoSync}
          reminderTeamEmails={reminderTeamEmails}
          setReminderTeamEmails={setReminderTeamEmails}
          plantelDirectory={plantelDirectory}
          selectedDirPlantel={selectedDirPlantel}
          setSelectedDirPlantel={setSelectedDirPlantel}
          updateDirectorySlot={updateDirectorySlot}
          updateDirectoryOtros={updateDirectoryOtros}
          plantaFisicaEmails={plantaFisicaEmails}
          setPlantaFisicaEmails={setPlantaFisicaEmails}
          testingDrive={testingDrive}
          backingUpDrive={backingUpDrive}
          testingReminder={testingReminder}
          driveStatus={driveStatus}
          handleSaveDriveConfig={handleSaveDriveConfig}
          handleTestDriveConnection={handleTestDriveConnection}
          handleBackupFullDbToDrive={handleBackupFullDbToDrive}
          handleTestReminder={handleTestReminder}
          exporting={exporting}
          handleExportBackup={handleExportBackup}
          fileInputRef={fileInputRef}
          handleSelectBackupFile={handleSelectBackupFile}
          backupError={backupError}
          pendingBackup={pendingBackup}
          setPendingBackup={setPendingBackup}
          importing={importing}
          handleConfirmImport={handleConfirmImport}
          migratingCollections={migratingCollections}
          handleMigrateToCollections={handleMigrateToCollections}
        />
      )}
    </div>
  );
}
