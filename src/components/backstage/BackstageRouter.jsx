import React, { lazy } from 'react';
import { BackstageShell } from '../layout/BackstageShell';

const lazyNamed = (loader, exportName) =>
  lazy(() => loader().then((m) => ({ default: m[exportName] })));

const DashboardView = lazyNamed(() => import('./DashboardView'), 'DashboardView');
const TasksView = lazyNamed(() => import('./TasksView'), 'TasksView');
const CartaPlannerView = lazyNamed(() => import('./CartaPlannerView'), 'CartaPlannerView');
const PepsalView = lazyNamed(() => import('./PepsalView'), 'PepsalView');
const MarcoFormativoView = lazyNamed(() => import('./MarcoFormativoView'), 'MarcoFormativoView');
const MjsManagementView = lazyNamed(() => import('./MjsManagementView'), 'MjsManagementView');
const PayrollAttendanceView = lazyNamed(
  () => import('./PayrollAttendanceView'),
  'PayrollAttendanceView'
);
const SacramentsAdminView = lazyNamed(() => import('./SacramentsAdminView'), 'SacramentsAdminView');
const CalendarManagerView = lazyNamed(() => import('./CalendarManagerView'), 'CalendarManagerView');
const EvaluationCenterView = lazyNamed(
  () => import('./EvaluationCenterView'),
  'EvaluationCenterView'
);
const EventEvaluationModal = lazyNamed(
  () => import('./EventEvaluationModal'),
  'EventEvaluationModal'
);
const RegistrationCenterView = lazyNamed(
  () => import('./RegistrationCenterView'),
  'RegistrationCenterView'
);
const EventRegistrationModal = lazyNamed(
  () => import('./EventRegistrationModal'),
  'EventRegistrationModal'
);
const MjsRepositoryView = lazyNamed(() => import('./MjsRepositoryView'), 'MjsRepositoryView');
const MeetingsMinutesView = lazyNamed(
  () => import('./MeetingsMinutesView'),
  'MeetingsMinutesView'
);
const AdminPanelView = lazyNamed(() => import('./AdminPanelView'), 'AdminPanelView');
const PortalContentEditorView = lazyNamed(
  () => import('./PortalContentEditorView'),
  'PortalContentEditorView'
);
const UsersProfileView = lazyNamed(() => import('./UsersProfileView'), 'UsersProfileView');
const AuditLogView = lazyNamed(() => import('./AuditLogView'), 'AuditLogView');

export function BackstageRouter({
  backstageRole,
  currentUser,
  onCurrentUserUpdated,
  backstageTab,
  setBackstageTab,
  onExitToPublic,
  onLogout,
  onLockBiometrics = null,
  unreadInboxCount,
  pendingTasksCount,
  activeCycle,
  availableCycles,
  setActiveCycle,
  onOpenCycleWizard,
  isPastoralTeam,
  isFullAdmin,
  isCoordinatorOnly,
  auxPlantel,
  db,
  scopedCartas,
  scopedUnifiedEvents,
  scopedQuickEvents,
  scopedNotices,
  scopedMessages,
  editingCartaIntent,
  setEditingCartaIntent,
  taskEventIntent,
  setTaskEventIntent,
  evaluatingEvent,
  setEvaluatingEvent,
  registeringEvent,
  setRegisteringEvent,
  registrationCenterEventId,
  setRegistrationCenterEventId,
  hasPendingNotionImport,
  handlers,
  automationConfigured,
  onToast,
}) {
  return (
    <BackstageShell
      role={backstageRole}
      currentUser={currentUser}
      activeTab={backstageTab}
      onSelectTab={setBackstageTab}
      onExitToPublic={onExitToPublic}
      onLogout={onLogout}
      onLockBiometrics={onLockBiometrics}
      unreadInboxCount={unreadInboxCount}
      pendingTasksCount={pendingTasksCount}
      activeCycle={activeCycle}
      availableCycles={availableCycles}
      onSelectCycle={setActiveCycle}
      onOpenCycleWizard={isFullAdmin ? onOpenCycleWizard : null}
      onToast={onToast}
    >
      {backstageTab === 'dashboard' && isPastoralTeam && (
        <DashboardView
          cartas={scopedCartas}
          unifiedEvents={scopedUnifiedEvents}
          tasks={db.tasks || []}
          messages={scopedMessages}
          eventRegistrationConfigs={db.eventRegistrationConfigs || {}}
          eventEvaluationConfigs={db.eventEvaluationConfigs || {}}
          portalSettings={db.portalSettings}
          currentUser={currentUser}
          onNewCarta={() => {
            setEditingCartaIntent('NEW');
            setBackstageTab('planeador');
          }}
          onEditCarta={(carta) => {
            setEditingCartaIntent(carta);
            setBackstageTab('planeador');
          }}
          onPrintCarta={handlers.handlePrintCarta}
          onToggleTaskDone={handlers.handleToggleTaskDone}
          onQuickEventClick={() => setBackstageTab('calendario')}
          onGoToTasks={() => setBackstageTab('pendientes')}
          onGoToCartas={() => setBackstageTab('planeador')}
          onGoToRegistrations={() => setBackstageTab('inscripciones')}
          onGoToEvaluation={() => setBackstageTab('evaluacion')}
          onGoToInbox={() => setBackstageTab('admin')}
        />
      )}

      {backstageTab === 'pendientes' && isPastoralTeam && (
        <TasksView
          tasks={db.tasks || []}
          currentUser={currentUser}
          unifiedEvents={scopedUnifiedEvents}
          preselectedEvent={taskEventIntent}
          onClearPreselectedEvent={() => setTaskEventIntent(null)}
          onAddTask={handlers.handleAddTask}
          onUpdateTask={handlers.handleUpdateTask}
          onToggleTaskDone={handlers.handleToggleTaskDone}
          onDeleteTask={handlers.handleDeleteTask}
          onToast={onToast}
        />
      )}

      {backstageTab === 'planeador' && isPastoralTeam && (
        <CartaPlannerView
          cartas={scopedCartas}
          pepsalDoc={db.pepsalDoc}
          currentUser={currentUser}
          restrictedPlantel={auxPlantel}
          initialEditingCarta={editingCartaIntent}
          onClearInitialEdit={() => setEditingCartaIntent(null)}
          onSaveCarta={handlers.handleSaveCarta}
          onApproveCarta={isFullAdmin ? handlers.handleApproveCarta : null}
          onSavePlantaFisica={handlers.handleSavePlantaFisica}
          onPrintPlantaFisica={handlers.handlePrintPlantaFisica}
          onOpenEvaluation={(ev) => setEvaluatingEvent(ev)}
          onOpenRegistration={(ev) => setRegisteringEvent(ev)}
          onDeriveTask={(ev) => {
            setTaskEventIntent(ev);
            setBackstageTab('pendientes');
          }}
          portalSettings={db.portalSettings}
          eventEvaluationConfigs={db.eventEvaluationConfigs || {}}
          eventRegistrationConfigs={db.eventRegistrationConfigs || {}}
          onDeleteCarta={handlers.handleDeleteCarta}
          onPrintCarta={handlers.handlePrintCarta}
          onBackupCartaToDrive={automationConfigured ? handlers.handleBackupCartaToDrive : null}
          onSendCartaEmail={automationConfigured ? handlers.handleSendCartaEmail : null}
          onOpenPepsalTab={() => setBackstageTab('pepsal')}
        />
      )}

      {backstageTab === 'pepsal' && isPastoralTeam && (
        <PepsalView
          pepsalDoc={db.pepsalDoc}
          cartas={scopedCartas}
          onSavePepsalDoc={handlers.handleSavePepsalDoc}
          onCreateCartaWithPepsal={(areaId) => {
            setEditingCartaIntent({ presetPepsalAreaId: areaId });
            setBackstageTab('planeador');
          }}
        />
      )}

      {backstageTab === 'marco-formativo' && isPastoralTeam && (
        <MarcoFormativoView
          isOpen={db.portalSettings?.marcoFormativoOpen !== false}
          canManage={isFullAdmin}
          restrictedPlantel={auxPlantel}
          onToggleOpen={isFullAdmin ? handlers.handleToggleMarcoFormativoOpen : null}
          onPrintReport={handlers.handlePrintMarcoFormativo}
          onPrintQrPoster={handlers.handlePrintQrPoster}
          onToast={onToast}
        />
      )}

      {backstageTab === 'calendario' && isPastoralTeam && (
        <CalendarManagerView
          unifiedEvents={scopedUnifiedEvents}
          quickEvents={scopedQuickEvents}
          restrictedPlantel={auxPlantel}
          canImportNotion={isFullAdmin}
          hasPendingNotionImport={hasPendingNotionImport}
          onImportNotion={handlers.handleImportNotionCalendar}
          onToggleQuickVisibility={handlers.handleToggleQuickVisibility}
          onSaveQuickEvent={handlers.handleSaveQuickEvent}
          onDeleteQuickEvent={handlers.handleDeleteQuickEvent}
          onDeleteCarta={handlers.handleDeleteCarta}
          onCreateCartaFromEvent={(ev) => {
            setEditingCartaIntent({ presetFromEvent: ev });
            setBackstageTab('planeador');
          }}
          onOpenLinkedCarta={(cartaId) => {
            const found = (db.cartasDescriptivas || []).find((c) => c.id === cartaId);
            if (found) {
              setEditingCartaIntent(found);
              setBackstageTab('planeador');
            }
          }}
          onOpenEvaluation={(ev) => setEvaluatingEvent(ev)}
          onOpenRegistration={(ev) => setRegisteringEvent(ev)}
          onDeriveTask={(ev) => {
            setTaskEventIntent(ev);
            setBackstageTab('pendientes');
          }}
          portalSettings={db.portalSettings}
          eventEvaluationConfigs={db.eventEvaluationConfigs || {}}
          eventRegistrationConfigs={db.eventRegistrationConfigs || {}}
          onToast={onToast}
        />
      )}

      {backstageTab === 'inscripciones' && isPastoralTeam && (
        <RegistrationCenterView
          unifiedEvents={scopedUnifiedEvents}
          customRegistrations={db.customRegistrations || []}
          eventRegistrationConfigs={db.eventRegistrationConfigs || {}}
          portalSettings={db.portalSettings}
          onSavePortalSettings={handlers.handleSavePortalSettings}
          initialEventId={registrationCenterEventId}
          onClearInitialEvent={() => setRegistrationCenterEventId('')}
          canManageAll={isFullAdmin}
          restrictedPlantel={auxPlantel}
          onCreateCustomRegistration={handlers.handleCreateCustomRegistration}
          onDeleteCustomRegistration={handlers.handleDeleteCustomRegistration}
          onDeleteEventRegistration={handlers.handleDeleteEventRegistration}
          onOpenRegistration={(ev) => setRegisteringEvent(ev)}
          onPrintAttendanceList={handlers.handlePrintAttendanceList}
          onToast={onToast}
        />
      )}

      {backstageTab === 'evaluacion' && isPastoralTeam && (
        <EvaluationCenterView
          templates={db.evaluationTemplates || []}
          customEvaluations={db.customEvaluations || []}
          eventEvaluationConfigs={db.eventEvaluationConfigs || {}}
          portalSettings={db.portalSettings}
          onSavePortalSettings={handlers.handleSavePortalSettings}
          canEditTemplates={isFullAdmin}
          restrictedPlantel={auxPlantel}
          onSaveTemplates={handlers.handleSaveEvaluationTemplates}
          onCreateCustomEvaluation={handlers.handleCreateCustomEvaluation}
          onDeleteCustomEvaluation={handlers.handleDeleteCustomEvaluation}
          onOpenEvaluation={(ev) => setEvaluatingEvent(ev)}
          onPrintReport={handlers.handlePrintEvaluationReport}
          onToast={onToast}
        />
      )}

      {backstageTab === 'repositorio' && (
        <MjsRepositoryView
          resources={db.mjsResources}
          role={backstageRole}
          currentUser={currentUser}
          portalSettings={db.portalSettings}
          unifiedEvents={scopedUnifiedEvents}
          tasks={db.tasks || []}
          onAddTask={isPastoralTeam ? handlers.handleAddTask : null}
          onAddResource={handlers.handleAddMjsResource}
          onDeleteResource={handlers.handleDeleteMjsResource}
          onPrintSession={handlers.handlePrintMjsSession}
          onToast={onToast}
        />
      )}

      {backstageTab === 'reuniones' && isPastoralTeam && (
        <MeetingsMinutesView
          currentUser={currentUser}
          portalSettings={db.portalSettings}
          unifiedEvents={scopedUnifiedEvents}
          tasks={db.tasks || []}
          onAddTask={handlers.handleAddTask}
          onToast={onToast}
        />
      )}

      {backstageTab === 'gestion-mjs' && isCoordinatorOnly && (
        <MjsManagementView
          isOpen={db.portalSettings?.mjsDirectoryOpen !== false}
          onToggleOpen={handlers.handleToggleMjsDirectoryOpen}
          isStudyOpen={db.portalSettings?.mjsStudyOpen !== false}
          onToggleStudyOpen={handlers.handleToggleMjsStudyOpen}
          privacyEnabled={db.portalSettings?.mjsDirectoryPrivacyEnabled !== false}
          privacyText={db.portalSettings?.mjsDirectoryPrivacyText || ''}
          onSavePrivacyConfig={handlers.handleSaveMjsPrivacyConfig}
          onPrintQrPoster={handlers.handlePrintQrPoster}
          onToast={onToast}
        />
      )}

      {backstageTab === 'nomina' && isCoordinatorOnly && (
        <PayrollAttendanceView
          portalSettings={db.portalSettings}
          currentUser={currentUser}
          onToast={onToast}
        />
      )}

      {backstageTab === 'sacramentos-admin' && isPastoralTeam && (
        <SacramentsAdminView
          currentUser={currentUser}
          restrictedPlantel={auxPlantel}
          activeCycle={activeCycle}
          onToast={onToast}
        />
      )}

      {backstageTab === 'admin' && isPastoralTeam && (
        <AdminPanelView
          notices={scopedNotices}
          messages={scopedMessages}
          restrictedPlantel={auxPlantel}
          isFullAdmin={isFullAdmin}
          fullDb={db}
          portalSettings={db.portalSettings}
          onSavePortalSettings={handlers.handleSavePortalSettings}
          onAddNotice={handlers.handleAddNotice}
          onDeleteNotice={handlers.handleDeleteNotice}
          onToggleNoticePin={handlers.handleToggleNoticePin}
          onToggleMessageStatus={handlers.handleToggleMessageStatus}
          onDeleteMessage={handlers.handleDeleteMessage}
          onImportBackupDb={handlers.handleImportBackupDb}
          onToast={onToast}
        />
      )}

      {backstageTab === 'editor' && isFullAdmin && (
        <PortalContentEditorView
          portalSettings={db.portalSettings}
          mjsGroups={db.mjsGroups}
          sacraments={db.sacraments}
          multimedia={db.multimedia}
          onSavePortalSettings={handlers.handleSavePortalSettings}
          onSaveMjsGroups={handlers.handleSaveMjsGroups}
          onSaveSacraments={handlers.handleSaveSacraments}
          onSaveMultimedia={handlers.handleSaveMultimedia}
        />
      )}

      {backstageTab === 'bitacora' && isFullAdmin && <AuditLogView onToast={onToast} />}

      {backstageTab === 'perfil' && isFullAdmin && (
        <UsersProfileView
          currentUser={currentUser}
          onCurrentUserUpdated={onCurrentUserUpdated}
          onLockBiometrics={onLockBiometrics}
          onToast={onToast}
        />
      )}

      <EventEvaluationModal
        open={Boolean(evaluatingEvent)}
        event={evaluatingEvent}
        config={evaluatingEvent ? (db.eventEvaluationConfigs || {})[evaluatingEvent.id] : null}
        templates={db.evaluationTemplates || []}
        onClose={() => setEvaluatingEvent(null)}
        onSaveConfig={handlers.handleSaveEventEvaluationConfig}
        onPrintQrPoster={handlers.handlePrintQrPoster}
        onToast={onToast}
      />

      <EventRegistrationModal
        open={Boolean(registeringEvent)}
        event={registeringEvent}
        portalSettings={db.portalSettings}
        onSavePortalSettings={handlers.handleSavePortalSettings}
        config={
          registeringEvent
            ? (db.eventRegistrationConfigs || {})[registeringEvent.id] ||
              (registeringEvent.linkedQuickEventId
                ? (db.eventRegistrationConfigs || {})[registeringEvent.linkedQuickEventId]
                : null)
            : null
        }
        onClose={() => setRegisteringEvent(null)}
        onSaveConfig={handlers.handleSaveEventRegistrationConfig}
        onUpdateCustomEvent={handlers.handleUpdateCustomRegistration}
        onPrintQrPoster={handlers.handlePrintQrPoster}
        onPrintPermissionSlip={handlers.handlePrintPermissionSlip}
        onOpenCenter={(eventId) => {
          setRegistrationCenterEventId(eventId);
          setBackstageTab('inscripciones');
        }}
        onToast={onToast}
      />
    </BackstageShell>
  );
}
