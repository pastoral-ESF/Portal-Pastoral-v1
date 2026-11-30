import React from 'react';
import { LogoImage } from '../common/LogoImage';
import { AGUINALDO_ACTUAL } from '../../constants/config';

/**
 * Lista de Asistencia e Inscripciones imprimible / PDF (tamaño Carta).
 * Visible únicamente durante @media print (clase "print-only").
 */
export function PrintableAttendanceList({ report }) {
  if (!report) return null;

  const {
    title = 'Lista de Inscripciones y Asistencia',
    date = '',
    plantel = 'General',
    registrations = [],
    trackPermission = false,
    trackPayment = false,
    filterNote = '',
  } = report;

  const issuedAt = new Date().toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const attendedCount = registrations.filter((r) => r.attended).length;

  return (
    <div
      className="print-only bg-white text-slate-900 p-6 max-w-[820px] mx-auto"
      style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
    >
      {/* Encabezado institucional */}
      <div className="flex items-center justify-between border-b-2 border-[#2B3890] pb-3 mb-4">
        <LogoImage type="esfer" className="h-11 w-auto object-contain" />
        <div className="text-center px-3">
          <div className="text-sm font-black uppercase tracking-wider text-[#1A235A]">
            ESFER SALESIANOS — Lista de Asistencia
          </div>
          <div className="text-xs font-bold text-[#2B3890]">
            Departamento de Pastoral · Chihuahua
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Emitido el {issuedAt}</div>
        </div>
        <LogoImage type="pastoral" className="h-11 w-auto object-contain" />
      </div>

      {/* Resumen del evento */}
      <div className="rounded-xl border border-slate-300 bg-slate-50 p-3.5 mb-4 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-black text-slate-900 leading-tight">{title}</h1>
          <div className="text-[11px] text-slate-600 mt-0.5">
            <strong>Plantel:</strong> {plantel}
            {date ? (
              <>
                {' '}
                · <strong>Fecha:</strong> {date}
              </>
            ) : null}
            {filterNote ? (
              <>
                {' '}
                · <strong>Filtro:</strong> {filterNote}
              </>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="text-center rounded-lg border border-slate-300 bg-white px-3 py-1">
            <div className="text-[9px] font-bold uppercase text-slate-500">Inscritos</div>
            <div className="text-base font-black text-[#1A235A]">{registrations.length}</div>
          </div>
          <div className="text-center rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1">
            <div className="text-[9px] font-bold uppercase text-emerald-700">Asistieron</div>
            <div className="text-base font-black text-emerald-800">{attendedCount}</div>
          </div>
        </div>
      </div>

      {/* Tabla de participantes */}
      <table className="w-full border-collapse text-[10.5px]">
        <thead>
          <tr className="bg-[#2B3890] text-white">
            <th className="border border-slate-300 px-2 py-1.5 text-center w-7">#</th>
            <th className="border border-slate-300 px-2 py-1.5 text-left">Nombre completo</th>
            <th className="border border-slate-300 px-2 py-1.5 text-left">Plantel / Nivel</th>
            <th className="border border-slate-300 px-2 py-1.5 text-left">Contacto / Emergencia</th>
            {trackPermission && (
              <th className="border border-slate-300 px-1.5 py-1.5 text-center w-12">Permiso</th>
            )}
            {trackPayment && (
              <th className="border border-slate-300 px-1.5 py-1.5 text-center w-12">Cuota</th>
            )}
            <th className="border border-slate-300 px-1.5 py-1.5 text-center w-12">Asist.</th>
            <th className="border border-slate-300 px-2 py-1.5 text-center w-24">Firma</th>
          </tr>
        </thead>
        <tbody>
          {registrations.map((r, idx) => (
            <tr key={r.id || idx} className="even:bg-slate-50 break-inside-avoid">
              <td className="border border-slate-300 px-1.5 py-1.5 text-center font-bold text-slate-500">
                {idx + 1}
              </td>
              <td className="border border-slate-300 px-2 py-1.5">
                <div className="font-bold text-slate-900">{r.fullName}</div>
                <div className="text-[9px] text-slate-500">
                  {[
                    r.age ? `${r.age} años` : '',
                    r.audience,
                    r.mjsGroup && r.mjsGroup !== 'No participa' ? `MJS: ${r.mjsGroup}` : '',
                    r.shirtSize ? `Talla ${r.shirtSize}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
                {r.medicalNotes && (
                  <div className="text-[9px] font-bold text-rose-700">
                    Médico: {r.medicalNotes}
                  </div>
                )}
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-slate-700">
                <div className="font-semibold">{r.plantel || '—'}</div>
                <div className="text-[9px] text-slate-500">
                  {[r.level, r.gradeGroup].filter(Boolean).join(' · ')}
                </div>
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-slate-700">
                {r.phone && <div>Tel: {r.phone}</div>}
                {r.emergencyPhone && (
                  <div className="text-[9px] font-semibold text-amber-900">
                    Emerg: {r.emergencyContact ? `${r.emergencyContact} · ` : ''}
                    {r.emergencyPhone}
                  </div>
                )}
              </td>
              {trackPermission && (
                <td className="border border-slate-300 px-1.5 py-1.5 text-center font-bold">
                  {r.permissionSigned ? '✓' : '☐'}
                </td>
              )}
              {trackPayment && (
                <td className="border border-slate-300 px-1.5 py-1.5 text-center font-bold">
                  {r.paid ? '✓' : '☐'}
                </td>
              )}
              <td className="border border-slate-300 px-1.5 py-1.5 text-center font-bold">
                {r.attended ? '✓' : '☐'}
              </td>
              <td className="border border-slate-300 px-2 py-1.5" />
            </tr>
          ))}
        </tbody>
      </table>

      {/* Pie institucional */}
      <div className="border-t border-slate-300 pt-2.5 mt-5 flex items-center justify-between text-[10px] text-slate-500">
        <span>ESFER Salesianos Chihuahua · Departamento de Pastoral</span>
        <span className="italic">
          Aguinaldo {AGUINALDO_ACTUAL.year}: «{AGUINALDO_ACTUAL.title}»
        </span>
      </div>
    </div>
  );
}
