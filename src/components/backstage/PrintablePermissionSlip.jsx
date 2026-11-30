import React from 'react';
import { LogoImage } from '../common/LogoImage';

const MONTH_NAMES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

export function formatPermissionDateLabel(dateStr = '') {
  if (!dateStr) return 'en la fecha indicada';
  const [y, m, d] = String(dateStr).split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `el día ${d} de ${MONTH_NAMES[(m || 1) - 1]} de ${y}`;
}

export function buildDefaultPermissionBody({
  eventTitle = 'la actividad pastoral',
  dateText = '',
  locationText = '',
  plantel = 'General',
} = {}) {
  const cleanDate = String(dateText || '').trim() || 'en la fecha programada';
  const cleanLocation = String(locationText || '').trim() || `Plantel ${plantel}`;
  return `Yo, {TUTOR}, padre, madre o tutor(a) del alumno(a) {ALUMNO}, manifiesto que autorizo su participación en ${eventTitle}, organizado por la Pastoral de ESFER Salesianos, ${cleanDate} en ${cleanLocation}, comprometiéndome a favorecer su participación responsable y puntual en las actividades correspondientes y en la recuperación de las clases en que se ausente por esta actividad.`;
}

function renderFormattedBody(text, { parentName, studentName, gradeInfo }) {
  const paragraphs = String(text || '').split('\n');
  return paragraphs.map((paragraph, pIdx) => {
    const parts = paragraph.split(/(\{TUTOR\}|\{ALUMNO\})/g);
    return (
      <p key={pIdx} className="text-[11.5px] leading-[1.85] text-justify text-slate-800">
        {parts.map((part, i) => {
          if (part === '{TUTOR}') {
            return parentName ? (
              <span
                key={i}
                className="inline-block border-b border-slate-700 px-2 font-bold text-slate-900 min-w-[190px] text-center"
              >
                {parentName}
              </span>
            ) : (
              <span
                key={i}
                className="inline-block border-b border-slate-700 w-64 align-baseline"
              >
                &nbsp;
              </span>
            );
          }
          if (part === '{ALUMNO}') {
            return (
              <React.Fragment key={i}>
                {studentName ? (
                  <span className="inline-block border-b border-slate-700 px-2 font-bold text-slate-900 min-w-[180px] text-center">
                    {studentName}
                  </span>
                ) : (
                  <span className="inline-block border-b border-slate-700 w-60 align-baseline">
                    &nbsp;
                  </span>
                )}
                {gradeInfo ? (
                  <span className="text-[10.5px] font-semibold text-slate-700"> ({gradeInfo})</span>
                ) : null}
              </React.Fragment>
            );
          }
          return <React.Fragment key={i}>{part}</React.Fragment>;
        })}
      </p>
    );
  });
}

function PermissionSlipCard({ slip }) {
  const {
    eventTitle = 'Actividad Pastoral',
    plantel = 'General',
    dateText = '',
    locationText = '',
    customTitle = 'AUTORIZACIÓN DEL PADRE, MADRE O TUTOR',
    customBody = '',
    extraNote = '',
    // Datos prellenados (cuando imprime el participante tras inscribirse en línea)
    studentName = '',
    parentName = '',
    gradeInfo = '',
    contactPhone = '',
    medicalNotes = '',
    dateSigned = '',
  } = slip;

  const finalBody =
    String(customBody || '').trim() ||
    buildDefaultPermissionBody({ eventTitle, dateText, locationText, plantel });

  return (
    <div className="rounded-2xl border-2 border-[#2B3890] bg-white p-5 space-y-3 text-slate-900">
      {/* Encabezado institucional compacto */}
      <div className="flex items-center justify-between border-b border-slate-300 pb-2.5">
        <LogoImage type="esfer" className="h-9 w-auto object-contain" />
        <div className="text-center px-2">
          <div className="text-[11px] font-black uppercase tracking-wider text-[#1A235A]">
            {customTitle || 'AUTORIZACIÓN DEL PADRE, MADRE O TUTOR'}
          </div>
          <div className="text-[10px] font-bold text-[#2B3890]">
            Departamento de Pastoral · ESFER Salesianos
          </div>
        </div>
        <LogoImage type="pastoral" className="h-9 w-auto object-contain" />
      </div>

      {/* Cuerpo editable del permiso */}
      <div className="space-y-1.5">
        {renderFormattedBody(finalBody, { parentName, studentName, gradeInfo })}
      </div>

      {/* Nota adicional / médica si existe */}
      {(extraNote || medicalNotes) && (
        <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-1.5 text-[10px] text-slate-700 space-y-0.5">
          {extraNote && (
            <div>
              <strong>Indicaciones:</strong> {extraNote}
            </div>
          )}
          {medicalNotes && (
            <div className="text-rose-800">
              <strong>Observaciones médicas / alergias:</strong> {medicalNotes}
            </div>
          )}
        </div>
      )}

      {/* Firmas y datos de contacto */}
      <div className="pt-3 grid grid-cols-12 gap-4 items-end text-[11px]">
        <div className="col-span-6 space-y-5">
          <div>
            <div className="border-b border-slate-700 h-7" />
            <div className="text-[10px] font-bold text-slate-600 mt-1 text-center">
              Nombre y firma del padre, madre o tutor
            </div>
          </div>
        </div>

        <div className="col-span-6 space-y-2">
          <div className="flex items-end gap-1.5">
            <span className="font-bold text-slate-700 shrink-0">Teléfono de contacto:</span>
            <span className="flex-1 border-b border-slate-700 px-1.5 font-semibold text-slate-900 min-h-[16px]">
              {contactPhone || '\u00A0'}
            </span>
          </div>
          <div className="flex items-end gap-1.5">
            <span className="font-bold text-slate-700 shrink-0">Fecha:</span>
            <span className="flex-1 border-b border-slate-700 px-1.5 font-semibold text-slate-900 min-h-[16px]">
              {dateSigned || '\u00A0'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Formato imprimible / PDF (tamaño Carta) de Autorización de Padres o Tutores.
 * - copies === 2 (por defecto desde Pastoral): imprime 2 talones por hoja Carta con línea de corte.
 * - copies === 1 (prellenado por el participante): imprime 1 talón limpio listo para firmar.
 */
export function PrintablePermissionSlip({ slip }) {
  if (!slip) return null;
  const copies = slip.copies === 1 ? 1 : 2;

  return (
    <div
      className="print-only bg-white text-slate-900 px-6 py-5 max-w-[820px] mx-auto"
      style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
    >
      <PermissionSlipCard slip={slip} />

      {copies === 2 && (
        <>
          <div className="my-5 flex items-center gap-2 text-[9px] font-bold uppercase tracking-widest text-slate-400">
            <span className="flex-1 border-t border-dashed border-slate-400" />
            <span>✂ Cortar por la línea punteada</span>
            <span className="flex-1 border-t border-dashed border-slate-400" />
          </div>
          <PermissionSlipCard slip={slip} />
        </>
      )}
    </div>
  );
}
