import React, { Suspense, lazy } from 'react';

const lazyNamed = (loader, exportName) =>
  lazy(() => loader().then((m) => ({ default: m[exportName] })));

const PrintableCarta = lazyNamed(() => import('./PrintableCarta'), 'PrintableCarta');
const PrintablePlantaFisica = lazyNamed(
  () => import('./PrintablePlantaFisica'),
  'PrintablePlantaFisica'
);
const PrintableEvaluationReport = lazyNamed(
  () => import('./PrintableEvaluationReport'),
  'PrintableEvaluationReport'
);
const PrintableAttendanceList = lazyNamed(
  () => import('./PrintableAttendanceList'),
  'PrintableAttendanceList'
);
const PrintablePermissionSlip = lazyNamed(
  () => import('./PrintablePermissionSlip'),
  'PrintablePermissionSlip'
);
const PrintableMarcoFormativo = lazyNamed(
  () => import('./PrintableMarcoFormativo'),
  'PrintableMarcoFormativo'
);
const PrintableMjsSession = lazyNamed(
  () => import('./PrintableMjsSession'),
  'PrintableMjsSession'
);
const PrintableQrPoster = lazyNamed(() => import('./PrintableQrPoster'), 'PrintableQrPoster');

export function PrintableLayer({ printJob }) {
  if (!printJob) return null;
  return (
    <Suspense fallback={null}>
      {printJob.type === 'carta' && <PrintableCarta carta={printJob.data} />}
      {printJob.type === 'plantaFisica' && <PrintablePlantaFisica solicitud={printJob.data} />}
      {printJob.type === 'evalReport' && <PrintableEvaluationReport report={printJob.data} />}
      {printJob.type === 'attendanceList' && <PrintableAttendanceList report={printJob.data} />}
      {printJob.type === 'permissionSlip' && <PrintablePermissionSlip slip={printJob.data} />}
      {printJob.type === 'marcoFormativo' && <PrintableMarcoFormativo report={printJob.data} />}
      {printJob.type === 'mjsSession' && <PrintableMjsSession session={printJob.data} />}
      {printJob.type === 'qrPoster' && <PrintableQrPoster poster={printJob.data} />}
    </Suspense>
  );
}
