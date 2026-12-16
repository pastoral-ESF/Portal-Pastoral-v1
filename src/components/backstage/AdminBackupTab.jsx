import React from 'react';
import {
  ShieldCheck,
  CloudUpload,
  Link2,
  Eye,
  EyeOff,
  CheckCircle2,
  ExternalLink,
  Save,
  BellRing,
  Mail,
  Database,
  Download,
  Upload,
  AlertTriangle,
  Sparkles,
  Copy,
  Code2,
  ChevronDown,
  ChevronUp,
  KeyRound,
} from 'lucide-react';
import {
  APPS_SCRIPT_GEMINI_SNIPPET,
  APPS_SCRIPT_CALENDAR_EVAL_ICS_SNIPPET,
} from '../../services/automationService';
import { APPS_SCRIPT_MEETING_SNIPPET } from '../../services/meetingAiHelpers';
import {
  DIRECTORY_PLANTELES,
  PLANTEL_DIRECTORY_GROUPS,
  countPlantelConfiguredEmails,
} from '../../utils/plantelDirectoryHelpers';

export function AdminBackupTab({
  fullDb,
  portalSettings,
  driveUrl,
  setDriveUrl,
  showUrl,
  setShowUrl,
  driveSecret,
  setDriveSecret,
  publicMailerSecret,
  setPublicMailerSecret,
  calendarFeedToken,
  setCalendarFeedToken,
  showSecret,
  setShowSecret,
  showPublicSecret,
  setShowPublicSecret,
  showFeedToken,
  setShowFeedToken,
  onGenerateStrongSecret,
  autoBackupOnApprove,
  setAutoBackupOnApprove,
  autoEmailOnApprove,
  setAutoEmailOnApprove,
  autoEmailRegConfirm,
  setAutoEmailRegConfirm,
  autoRemindRegistered48h,
  setAutoRemindRegistered48h,
  autoRemindPlantaFisica,
  setAutoRemindPlantaFisica,
  googleTeamCalendarId,
  setGoogleTeamCalendarId,
  googleTeamCalendarAutoSync,
  setGoogleTeamCalendarAutoSync,
  reminderTeamEmails,
  setReminderTeamEmails,
  plantelDirectory,
  selectedDirPlantel,
  setSelectedDirPlantel,
  updateDirectorySlot,
  updateDirectoryOtros,
  plantaFisicaEmails,
  setPlantaFisicaEmails,
  testingDrive,
  backingUpDrive,
  testingReminder,
  driveStatus,
  handleSaveDriveConfig,
  handleTestDriveConnection,
  handleBackupFullDbToDrive,
  handleTestReminder,
  exporting,
  handleExportBackup,
  fileInputRef,
  handleSelectBackupFile,
  backupError,
  pendingBackup,
  setPendingBackup,
  importing,
  handleConfirmImport,
  migratingCollections,
  handleMigrateToCollections,
}) {
  const alreadySharded = Boolean(portalSettings?.shardedCollectionsReady);
  const [showGeminiSnippet, setShowGeminiSnippet] = React.useState(false);
  const [geminiSnippetKind, setGeminiSnippetKind] = React.useState('meetings');
  const [copiedGeminiSnippet, setCopiedGeminiSnippet] = React.useState(false);

  const activeSnippetText =
    geminiSnippetKind === 'meetings'
      ? APPS_SCRIPT_MEETING_SNIPPET
      : geminiSnippetKind === 'calendar_evals'
      ? APPS_SCRIPT_CALENDAR_EVAL_ICS_SNIPPET
      : APPS_SCRIPT_GEMINI_SNIPPET;

  const handleCopyGeminiSnippet = async () => {
    try {
      await navigator.clipboard.writeText(activeSnippetText);
      setCopiedGeminiSnippet(true);
      setTimeout(() => setCopiedGeminiSnippet(false), 2500);
    } catch {
      // ignore clipboard errors on restricted origins
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-pastoral/5 border border-pastoral/15 p-4 flex items-start gap-3 text-xs sm:text-sm text-slate-700">
        <ShieldCheck className="h-5 w-5 text-pastoral shrink-0 mt-0.5" />
        <div>
          <strong>Respaldo y Migración de Base de Datos (Solo SDB / Coordinador):</strong>{' '}
          Descarga una copia completa en formato <code>.json</code> con todas tus Cartas
          Descriptivas, eventos modificados, pendientes, avisos, grupos MJS, configuración del
          portal, plantillas y respuestas de evaluación.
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

        <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] sm:text-xs text-emerald-950">
          <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <strong>Almacenamiento privado activo:</strong> tu <code>SECRET_KEY</code> se guarda en{' '}
            <code>portalPrivate/automation</code> (inaccesible al público). Puedes separar una clave
            pública limitada únicamente para confirmaciones de inscripción y avisos de puerta.
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-extrabold text-slate-700 uppercase">
              URL de la Aplicación Web (termina en /exec)
            </label>
            <div className="relative">
              <Link2 className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showUrl ? 'url' : 'password'}
                value={driveUrl}
                onChange={(e) => setDriveUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-9 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowUrl?.((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                title={showUrl ? 'Ocultar URL' : 'Mostrar URL'}
              >
                {showUrl ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-extrabold text-slate-700 uppercase">
                Clave privada equipo (SECRET_KEY)
              </label>
              <button
                type="button"
                onClick={() => onGenerateStrongSecret?.('admin')}
                className="inline-flex items-center gap-1 text-[10px] font-extrabold text-indigo-700 hover:text-indigo-900"
              >
                <KeyRound className="h-3 w-3" />
                <span>Generar clave fuerte</span>
              </button>
            </div>
            <div className="relative">
              <input
                type={showSecret ? 'text' : 'password'}
                value={driveSecret}
                onChange={(e) => setDriveSecret(e.target.value)}
                placeholder="Clave secreta privada de 36+ caracteres"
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

          <div className="md:col-span-2 space-y-1.5 rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-extrabold text-slate-700 uppercase">
                Clave pública limitada (PUBLIC_MAILER_KEY · opcional recomendada)
              </label>
              <button
                type="button"
                onClick={() => onGenerateStrongSecret?.('public')}
                className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700 hover:text-emerald-900"
              >
                <KeyRound className="h-3 w-3" />
                <span>Generar clave pública</span>
              </button>
            </div>
            <div className="relative">
              <input
                type={showPublicSecret ? 'text' : 'password'}
                value={publicMailerSecret || ''}
                onChange={(e) => setPublicMailerSecret?.(e.target.value)}
                placeholder="Solo permite enviar confirmaciones públicas (nunca Gemini, nómina ni Drive)"
                className="w-full rounded-xl border border-slate-200 bg-white pl-3 pr-9 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={() => setShowPublicSecret?.((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                title={showPublicSecret ? 'Ocultar clave' : 'Mostrar clave'}
              >
                {showPublicSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Si la dejas vacía, los formularios públicos no usarán tu <code>SECRET_KEY</code> privada.
              Al configurarla aquí y en <code>Code.gs</code>, los papás reciben sus correos sin exponer
              tu clave principal ni Gemini.
            </p>
          </div>

          <div className="md:col-span-2 space-y-1.5 rounded-2xl bg-indigo-50/50 border border-indigo-200/80 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-extrabold text-slate-700 uppercase">
                Token privado para Feed .ics sincronizable (ICS_FEED_TOKEN)
              </label>
              <button
                type="button"
                onClick={() => onGenerateStrongSecret?.('feed')}
                className="inline-flex items-center gap-1 text-[10px] font-extrabold text-indigo-700 hover:text-indigo-900"
              >
                <KeyRound className="h-3 w-3" />
                <span>Generar token de calendario</span>
              </button>
            </div>
            <div className="relative">
              <input
                type={showFeedToken ? 'text' : 'password'}
                value={calendarFeedToken || ''}
                onChange={(e) => setCalendarFeedToken?.(e.target.value)}
                placeholder="Permite suscribir Google Calendar / Apple Calendar al feed del equipo"
                className="w-full rounded-xl border border-slate-200 bg-white pl-3 pr-9 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => setShowFeedToken?.((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                title={showFeedToken ? 'Ocultar token' : 'Mostrar token'}
              >
                {showFeedToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Guarda este mismo token en Apps Script → Propiedades del script como{' '}
              <code>ICS_FEED_TOKEN</code> para activar el botón <strong>Sincronizar (.ics)</strong>{' '}
              en Calendarios.
            </p>
          </div>

          <div className="md:col-span-2 space-y-2 rounded-2xl bg-emerald-50/50 border border-emerald-200/80 p-3.5">
            <label className="block text-xs font-extrabold text-emerald-950 uppercase">
              ID de Google Calendar del Equipo (Sincronización instantánea en ~2 s)
            </label>
            <input
              type="text"
              value={googleTeamCalendarId || ''}
              onChange={(e) => setGoogleTeamCalendarId?.(e.target.value)}
              placeholder="Ej. c_abc123456@group.calendar.google.com"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500"
            />
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer pt-0.5">
              <input
                type="checkbox"
                checked={googleTeamCalendarAutoSync !== false}
                onChange={(e) => setGoogleTeamCalendarAutoSync?.(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>
                Actualizar Google Calendar automáticamente al crear, mover o eliminar eventos en el
                Portal
              </span>
            </label>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Crea un calendario secundario en{' '}
              <a
                href="https://calendar.google.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-emerald-800 underline"
              >
                calendar.google.com
              </a>{' '}
              (con <code>pastoral@esfersalesianos.edu.mx</code>), compártelo con tu equipo y copia
              su <strong>ID de calendario</strong> desde Configuración → Integrar calendario.
            </p>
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

        {/* Asistente IA Gemini para Planeador MJS */}
        <div className="pt-5 border-t border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900">
                  Asistente IA para MJS y Reuniones / Minutas (Google Gemini)
                </h3>
                <p className="text-xs text-slate-500 max-w-2xl">
                  Tu Google Apps Script actúa como puente seguro para que la clave de Gemini nunca
                  quede expuesta en el navegador.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowGeminiSnippet((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-800 px-3.5 py-2 text-xs font-extrabold transition-colors"
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>{showGeminiSnippet ? 'Ocultar código Apps Script' : 'Ver código e instrucciones IA'}</span>
              {showGeminiSnippet ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>

          {showGeminiSnippet && (
            <div className="rounded-2xl border border-violet-200 bg-violet-50/50 p-4 space-y-3">
              <ol className="text-xs text-slate-700 space-y-1.5 list-decimal pl-4">
                <li>
                  Entra a{' '}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-violet-700 underline"
                  >
                    Google AI Studio (aistudio.google.com/apikey)
                  </a>{' '}
                  con la cuenta de Pastoral y crea una clave gratuita (<strong>Create API key</strong>).
                </li>
                <li>
                  En tu Google Apps Script → menú izquierdo <strong>Configuración del proyecto</strong>{' '}
                  (engrane) → <strong>Propiedades de la secuencia de comandos</strong> → agrega la
                  propiedad <code>GEMINI_API_KEY</code> con esa clave.
                </li>
                <li>
                  Agrega la función <code>handleGenerateMjsSession(data)</code> y el{' '}
                  <code>case &apos;generateMjsSession&apos;:</code> dentro de tu <code>doPost(e)</code>.
                </li>
                <li>
                  Haz clic en <strong>Implementar → Gestionar implementaciones → Editar (lápiz) → Nueva versión</strong>.
                </li>
              </ol>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setGeminiSnippetKind('meetings')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition-colors ${
                    geminiSnippetKind === 'meetings'
                      ? 'bg-violet-600 text-white'
                      : 'bg-white border border-violet-200 text-violet-800'
                  }`}
                >
                  Reuniones y Minutas (Audio + Síntesis)
                </button>
                <button
                  type="button"
                  onClick={() => setGeminiSnippetKind('mjs')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition-colors ${
                    geminiSnippetKind === 'mjs'
                      ? 'bg-violet-600 text-white'
                      : 'bg-white border border-violet-200 text-violet-800'
                  }`}
                >
                  Sesiones MJS
                </button>
                <button
                  type="button"
                  onClick={() => setGeminiSnippetKind('calendar_evals')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition-colors ${
                    geminiSnippetKind === 'calendar_evals'
                      ? 'bg-violet-600 text-white'
                      : 'bg-white border border-violet-200 text-violet-800'
                  }`}
                >
                  Calendario IA, Evaluaciones, Familias e ICS
                </button>
              </div>

              <div className="relative">
                <div className="flex items-center justify-between bg-slate-900 text-slate-200 px-3.5 py-2 rounded-t-xl text-[11px] font-bold">
                  <span>
                    Fragmento para Code.gs (
                    {geminiSnippetKind === 'meetings'
                      ? 'Reuniones y Minutas'
                      : geminiSnippetKind === 'calendar_evals'
                      ? 'Calendario IA, Evaluaciones, Familias e ICS'
                      : 'Sesiones MJS'}
                    )
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyGeminiSnippet}
                    className="inline-flex items-center gap-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white px-2.5 py-1 text-[11px] font-extrabold"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{copiedGeminiSnippet ? '¡Copiado!' : 'Copiar código'}</span>
                  </button>
                </div>
                <pre className="rounded-b-xl bg-slate-950 text-emerald-300 p-3.5 text-[11px] overflow-x-auto max-h-64 leading-relaxed font-mono">
                  {activeSnippetText}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Recordatorios Programados por Correo */}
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
                Resumen Semanal automático (lunes ~7:30 a.m.) y Aviso 48 horas antes de cada evento
                (diario ~8:00 a.m., solo si hay actividades próximas). Únicamente se envían a estos
                correos.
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
                {testingReminder === 'weekly' ? 'Enviando Resumen...' : 'Probar Resumen Semanal'}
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
            <button
              type="button"
              onClick={() => handleTestReminder('participants')}
              disabled={Boolean(testingReminder) || !driveUrl.trim() || !reminderTeamEmails.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 disabled:opacity-40 font-extrabold text-xs px-4 py-2.5 transition-colors"
            >
              <BellRing className="h-3.5 w-3.5" />
              <span>
                {testingReminder === 'participants'
                  ? 'Probando Familias...'
                  : 'Probar Recordatorio 48h Familias'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleTestReminder('planta')}
              disabled={Boolean(testingReminder) || !driveUrl.trim() || !reminderTeamEmails.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-900 disabled:opacity-40 font-extrabold text-xs px-4 py-2.5 transition-colors"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>
                {testingReminder === 'planta'
                  ? 'Probando Planta Física...'
                  : 'Probar Aviso Planta Física'}
              </span>
            </button>
          </div>

          <label className="flex items-start gap-3 rounded-2xl bg-sky-50/50 border border-sky-200/80 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={autoRemindRegistered48h}
              onChange={(e) => setAutoRemindRegistered48h(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
            />
            <div>
              <div className="text-xs sm:text-sm font-extrabold text-slate-800">
                Recordatorio automático 48 h antes a familias y alumnos inscritos
              </div>
              <p className="text-[11px] text-slate-600">
                Envía automáticamente fecha, horario, lugar y folio de pase a quienes se
                inscribieron a un evento próximo (requiere disparador diario en Apps Script).
              </p>
            </div>
          </label>

          <label className="flex items-start gap-3 rounded-2xl bg-teal-50/50 border border-teal-200/80 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={autoRemindPlantaFisica}
              onChange={(e) => setAutoRemindPlantaFisica(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            <div>
              <div className="text-xs sm:text-sm font-extrabold text-slate-800">
                Aviso recordatorio automático a Planta Física (1 a 5 días antes del evento)
              </div>
              <p className="text-[11px] text-slate-600">
                Envía la lista exacta de mobiliario y equipo de Cartas Descriptivas aprobadas a los
                correos de Planta Física de cada plantel.
              </p>
            </div>
          </label>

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

        {/* Envío Automático de Cartas Descriptivas y Planta Física */}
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
                Estos correos reciben únicamente las Cartas Descriptivas y solicitudes de mobiliario
                (no reciben recordatorios semanales ni avisos de 48 h).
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
        <section className="rounded-3xl bg-white border border-slate-200 p-6 shadow-card flex flex-col justify-between space-y-5">
          <div className="space-y-2">
            <div className="h-11 w-11 rounded-2xl bg-pastoral/10 text-pastoral flex items-center justify-center">
              <Download className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-extrabold text-slate-900">
              1. Descargar respaldo completo
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Genera un archivo <code>.json</code> en tu computadora con toda la información actual
              de Firebase. Guárdalo en Google Drive o en una carpeta segura del Departamento de
              Pastoral.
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
                  <span className="font-black text-slate-900">{(fullDb.tasks || []).length}</span>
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

        <section className="rounded-3xl bg-white border border-slate-200 p-6 shadow-card flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="h-11 w-11 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center">
              <Upload className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-extrabold text-slate-900">
              2. Importar / Restaurar respaldo
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Selecciona un archivo <code>respaldo-portal-pastoral-*.json</code> para cargar todos
              tus datos en esta base de datos.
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
                    <div className="font-extrabold">Archivo listo: {pendingBackup.fileName}</div>
                    {pendingBackup.exportedAt && (
                      <div className="text-amber-700">
                        Exportado el {new Date(pendingBackup.exportedAt).toLocaleString('es-MX')}
                      </div>
                    )}
                  </div>
                </div>

                <ul className="text-xs text-amber-900 space-y-1 pl-1">
                  <li>
                    • <strong>{(pendingBackup.db.cartasDescriptivas || []).length}</strong> Cartas
                    Descriptivas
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
                    • <strong>{pendingBackup.evaluations.length}</strong> Respuestas de evaluación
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
                    <span>{importing ? 'Restaurando...' : 'Confirmar restauración'}</span>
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

      {/* Optimización de Arquitectura: Colecciones Separadas (evita límite 1 MB en state_v1) */}
      <section className="rounded-3xl bg-white border border-emerald-200 p-6 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800 uppercase">
            <Database className="h-3 w-3" />
            <span>{alreadySharded ? 'Colecciones separadas activas' : 'Optimización disponible'}</span>
          </div>
          <h3 className="text-base font-black text-slate-900">
            Separar Cartas, Calendario, Pendientes y Avisos de <code>state_v1</code>
          </h3>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
            Firestore limita cada documento a 1 MB. Esta herramienta copia automáticamente tus
            Cartas Descriptivas, Eventos del Calendario, Tareas, Avisos y Recursos MJS a
            colecciones individuales y aligera <code>portal_pastoral/state_v1</code> sin perder datos.
          </p>
        </div>
        <button
          type="button"
          onClick={handleMigrateToCollections}
          disabled={migratingCollections}
          className="shrink-0 inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-xs px-5 py-3 shadow-sm transition-colors"
        >
          <Database className="h-4 w-4" />
          <span>
            {migratingCollections
              ? 'Migrando colecciones...'
              : alreadySharded
              ? 'Re-sincronizar colecciones separadas'
              : 'Migrar a colecciones separadas'}
          </span>
        </button>
      </section>
    </div>
  );
}
