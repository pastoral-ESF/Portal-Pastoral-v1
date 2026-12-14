import React, { lazy } from 'react';
import { ROLES } from '../../constants/config';
import { PublicHeader } from '../layout/PublicHeader';
import { PublicMobileNav } from '../layout/PublicMobileNav';
import { HomeView } from './HomeView';
import { PublicCalendarView } from './PublicCalendarView';
import { PublicRegistrationView } from './PublicRegistrationView';

const lazyNamed = (loader, exportName) =>
  lazy(() => loader().then((m) => ({ default: m[exportName] })));

const MjsDirectoryView = lazyNamed(() => import('./MjsDirectoryView'), 'MjsDirectoryView');
const SacramentsView = lazyNamed(() => import('./SacramentsView'), 'SacramentsView');
const MultimediaView = lazyNamed(() => import('./MultimediaView'), 'MultimediaView');
const AccompanimentBoxView = lazyNamed(
  () => import('./AccompanimentBoxView'),
  'AccompanimentBoxView'
);
const VafejeView = lazyNamed(() => import('./VafejeView'), 'VafejeView');
const PublicEvaluationView = lazyNamed(
  () => import('./PublicEvaluationView'),
  'PublicEvaluationView'
);
const PublicMarcoFormativoView = lazyNamed(
  () => import('./PublicMarcoFormativoView'),
  'PublicMarcoFormativoView'
);
const PublicMjsDirectoryFormView = lazyNamed(
  () => import('./PublicMjsDirectoryFormView'),
  'PublicMjsDirectoryFormView'
);
const PublicMjsStudyView = lazyNamed(() => import('./PublicMjsStudyView'), 'PublicMjsStudyView');
const PublicGateScannerView = lazyNamed(
  () => import('./PublicGateScannerView'),
  'PublicGateScannerView'
);
const PublicPassViewerView = lazyNamed(
  () => import('./PublicPassViewerView'),
  'PublicPassViewerView'
);
const PublicTransportPermitView = lazyNamed(
  () => import('./PublicTransportPermitView'),
  'PublicTransportPermitView'
);
const PublicTransportGateView = lazyNamed(
  () => import('./PublicTransportGateView'),
  'PublicTransportGateView'
);
const PublicFamilyGuideView = lazyNamed(
  () => import('./PublicFamilyGuideView'),
  'PublicFamilyGuideView'
);
const PublicMyPassesView = lazyNamed(() => import('./PublicMyPassesView'), 'PublicMyPassesView');
const PublicUniversalGateView = lazyNamed(
  () => import('./PublicUniversalGateView'),
  'PublicUniversalGateView'
);
const PublicManifestGateView = lazyNamed(
  () => import('./PublicManifestGateView'),
  'PublicManifestGateView'
);

export function PublicRouteRenderer({
  mode,
  routes,
  db,
  allUnifiedEvents,
  publicEvents,
  remoteLoaded,
  currentUser,
  onAuthenticatedUser,
  isPastoralTeam,
  backstageRole,
  publicTab,
  onPublicNavigate,
  onOpenBackstage,
  onSubmitAccompaniment,
  onPrintPermissionSlip,
  onReturnToPublic,
  onToast,
}) {
  const {
    evalRoute,
    regRoute,
    studyRoute,
    gateRoute,
    passRoute,
    transportPermitRoute,
    transportGateRoute,
    familyGuideRoute,
    manifestGateRoute,
  } = routes;

  if (mode === 'evaluate' && evalRoute) {
    const resolvedEvent =
      [...allUnifiedEvents, ...(db.customEvaluations || [])].find(
        (e) => e.id === evalRoute.eventId || e.linkedQuickEventId === evalRoute.eventId
      ) || null;
    const evalConfigs = db.eventEvaluationConfigs || {};
    const resolvedConfig =
      evalConfigs[evalRoute.eventId] ||
      (resolvedEvent?.id ? evalConfigs[resolvedEvent.id] : null) ||
      (resolvedEvent?.linkedQuickEventId ? evalConfigs[resolvedEvent.linkedQuickEventId] : null);
    return (
      <PublicEvaluationView
        event={resolvedEvent}
        config={resolvedConfig}
        templates={db.evaluationTemplates || []}
        preselectedTemplateId={evalRoute.templateId}
        preselectedAudience={evalRoute.audience}
        currentUser={currentUser}
        onAuthenticatedUser={onAuthenticatedUser}
        syncing={!remoteLoaded}
      />
    );
  }

  if (mode === 'register' && regRoute) {
    const resolvedEvent =
      [...allUnifiedEvents, ...(db.customRegistrations || [])].find(
        (e) => e.id === regRoute.eventId || e.linkedQuickEventId === regRoute.eventId
      ) || null;
    const regConfigs = db.eventRegistrationConfigs || {};
    const resolvedConfig =
      regConfigs[regRoute.eventId] ||
      (resolvedEvent?.id ? regConfigs[resolvedEvent.id] : null) ||
      (resolvedEvent?.linkedQuickEventId ? regConfigs[resolvedEvent.linkedQuickEventId] : null);
    return (
      <PublicRegistrationView
        event={resolvedEvent}
        config={resolvedConfig}
        portalSettings={db.portalSettings}
        onPrintPermissionSlip={onPrintPermissionSlip}
        syncing={!remoteLoaded}
      />
    );
  }

  if (mode === 'study' && studyRoute) {
    return (
      <PublicMarcoFormativoView
        isOpen={db.portalSettings?.marcoFormativoOpen !== false}
        syncing={!remoteLoaded}
      />
    );
  }

  if (mode === 'mjs-directory') {
    return (
      <PublicMjsDirectoryFormView
        isOpen={db.portalSettings?.mjsDirectoryOpen !== false}
        privacyEnabled={db.portalSettings?.mjsDirectoryPrivacyEnabled !== false}
        privacyText={db.portalSettings?.mjsDirectoryPrivacyText || ''}
        syncing={!remoteLoaded}
      />
    );
  }

  if (mode === 'mjs-study') {
    return (
      <PublicMjsStudyView
        isOpen={db.portalSettings?.mjsStudyOpen !== false}
        syncing={!remoteLoaded}
      />
    );
  }

  if (mode === 'gate-scanner' && gateRoute) {
    const resolvedEvent =
      [...allUnifiedEvents, ...(db.customRegistrations || [])].find(
        (e) => e.id === gateRoute.eventId || e.linkedQuickEventId === gateRoute.eventId
      ) || null;
    const regConfigs = db.eventRegistrationConfigs || {};
    const resolvedConfig =
      regConfigs[gateRoute.eventId] ||
      (resolvedEvent?.id ? regConfigs[resolvedEvent.id] : null) ||
      (resolvedEvent?.linkedQuickEventId ? regConfigs[resolvedEvent.linkedQuickEventId] : null);
    return (
      <PublicGateScannerView
        event={resolvedEvent}
        config={resolvedConfig}
        isLoggedInStaff={isPastoralTeam || backstageRole === ROLES.ANIMADOR}
        syncing={!remoteLoaded}
      />
    );
  }

  if (mode === 'manifest-gate' && manifestGateRoute) {
    return (
      <PublicManifestGateView
        token={manifestGateRoute.token}
        portalSettings={db.portalSettings}
      />
    );
  }

  if (mode === 'view-pass' && passRoute) {
    return <PublicPassViewerView regId={passRoute.regId} />;
  }

  if (mode === 'transport-permit') {
    return (
      <PublicTransportPermitView
        portalSettings={db.portalSettings}
        campaignId={transportPermitRoute?.campaignId || 'semana-cultural'}
        prefill={transportPermitRoute?.prefill || null}
        syncing={!remoteLoaded}
      />
    );
  }

  if (mode === 'transport-gate') {
    return (
      <PublicTransportGateView
        portalSettings={db.portalSettings}
        campaignId={transportGateRoute?.campaignId || 'semana-cultural'}
        isLoggedInStaff={isPastoralTeam || backstageRole === ROLES.ANIMADOR}
        syncing={!remoteLoaded}
      />
    );
  }

  if (mode === 'family-guide') {
    const allEvs = [...allUnifiedEvents, ...(db.customRegistrations || [])];
    const regConfigs = db.eventRegistrationConfigs || {};
    const activeAccessPassEv = allEvs.find((ev) => {
      const cfg =
        regConfigs[ev.id] ||
        (ev.linkedQuickEventId ? regConfigs[ev.linkedQuickEventId] : null);
      return cfg?.enabled && cfg?.accessPass?.enabled;
    });
    return (
      <PublicFamilyGuideView
        portalSettings={db.portalSettings}
        campaignId={familyGuideRoute?.campaignId || 'semana-cultural'}
        accessPassEventId={activeAccessPassEv?.id || ''}
        accessPassEventTitle={activeAccessPassEv?.title || ''}
      />
    );
  }

  if (mode === 'my-passes') {
    return <PublicMyPassesView portalSettings={db.portalSettings} onGoHome={onReturnToPublic} />;
  }

  if (mode === 'universal-gate') {
    return (
      <PublicUniversalGateView
        portalSettings={db.portalSettings}
        allEvents={[...allUnifiedEvents, ...(db.customRegistrations || [])]}
        eventRegistrationConfigs={db.eventRegistrationConfigs || {}}
        currentUser={currentUser}
        syncing={!remoteLoaded}
      />
    );
  }

  if (mode === 'public') {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50 pb-20 lg:pb-0">
        <PublicHeader
          activeTab={publicTab}
          onSelectTab={onPublicNavigate}
          onOpenBackstage={onOpenBackstage}
          backstageRole={backstageRole}
        />

        <main key={publicTab} className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 v11-view-enter">
          {publicTab === 'home' && (
            <HomeView
              notices={db.notices}
              upcomingPublicEvents={publicEvents}
              portalSettings={db.portalSettings}
              onNavigate={onPublicNavigate}
            />
          )}
          {publicTab === 'calendario' && (
            <PublicCalendarView
              events={publicEvents}
              eventRegistrationConfigs={db.eventRegistrationConfigs || {}}
              onToast={onToast}
            />
          )}
          {publicTab === 'mjs' && (
            <MjsDirectoryView
              groups={db.mjsGroups}
              defaultWhatsappPhone={db.portalSettings?.whatsappPhone}
            />
          )}
          {publicTab === 'sacramentos' && <SacramentsView sacraments={db.sacraments} />}
          {publicTab === 'multimedia' && <MultimediaView multimedia={db.multimedia} />}
          {publicTab === 'buzon' && (
            <AccompanimentBoxView onSubmitMessage={onSubmitAccompaniment} />
          )}
          {publicTab === 'vafeje' && (
            <VafejeView portalSettings={db.portalSettings} onNavigate={onPublicNavigate} />
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white mt-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <div className="font-semibold text-slate-700">
              Portal Pastoral · ESFER Salesianos Chihuahua (Glandorff · Kennedy · Cordilleras)
            </div>
            <div>«Buenos cristianos y honestos ciudadanos» · San Juan Bosco</div>
          </div>
        </footer>

        <PublicMobileNav activeTab={publicTab} onSelectTab={onPublicNavigate} />
      </div>
    );
  }

  return null;
}
