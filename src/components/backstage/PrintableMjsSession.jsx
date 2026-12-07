import React from 'react';
import { LogoImage } from '../common/LogoImage';
import { getPepsalAreaById } from '../../constants/pepsalCatalog';
import { MJS_MAIN_LOGO, getMjsAssociationLogo } from '../../constants/mjsLogos';

/**
 * Vista de impresión dedicada para Planeación de Sesión MJS (Hoja Carta / @media print).
 * Unificada en encabezados y colores con PrintableCarta (#2B3890 / #1A235A / border-slate-400),
 * incorporando junto al logo de ESFER Salesianos el logo del MJS y el logo de la asociación.
 */
export function PrintableMjsSession({ session }) {
  if (!session) return null;

  const pepsalArea = getPepsalAreaById(session.pepsalAreaId);
  const assocLogo = getMjsAssociationLogo(session.association);
  const games = Array.isArray(session.games) ? session.games : [];
  const annexes = Array.isArray(session.annexes) ? session.annexes : [];

  return (
    <div className="print-only bg-white text-slate-900 text-[11px] leading-snug">
      {/* Encabezado oficial unificado con Carta Descriptiva */}
      <div className="flex items-center justify-between border-b-2 border-[#2B3890] pb-3 mb-4 gap-3">
        <div className="flex items-center gap-2.5">
          <LogoImage type="esfer" className="h-12 w-auto" />
          <span className="h-9 w-px bg-slate-300" />
          <img
            src={MJS_MAIN_LOGO}
            alt="Movimiento Juvenil Salesiano"
            className="h-11 w-auto object-contain"
          />
          {assocLogo && (
            <>
              <span className="h-9 w-px bg-slate-300" />
              <img
                src={assocLogo}
                alt={session.association || 'Asociación MJS'}
                className="h-11 w-auto max-w-[68px] object-contain"
              />
            </>
          )}
          <div className="pl-1">
            <h1 className="text-base font-black tracking-tight text-[#1A235A] uppercase">
              ESFER SALESIANOS — Planeación de Sesión MJS
            </h1>
            <p className="text-[10px] font-semibold text-slate-600">
              Departamento de Pastoral · Movimiento Juvenil Salesiano · Chihuahua, Chih.
            </p>
          </div>
        </div>
        <div className="text-right text-[10px] font-semibold text-slate-600 shrink-0">
          <div>
            <span className="font-bold text-slate-800">Plantel:</span> {session.plantel || '—'}
          </div>
          <div>
            <span className="font-bold text-slate-800">Asociación:</span>{' '}
            {session.association || '—'}
          </div>
          {session.level && (
            <div>
              <span className="font-bold text-slate-800">Nivel:</span> {session.level}
            </div>
          )}
        </div>
      </div>

      {/* Tabla de Datos Generales */}
      <table className="w-full border border-slate-400 mb-4 print-avoid-break">
        <tbody>
          <tr>
            <td className="border border-slate-400 bg-slate-100 font-bold px-2.5 py-1.5 w-[22%]">
              TÍTULO DEL TEMA
            </td>
            <td className="border border-slate-400 px-2.5 py-1.5 font-extrabold text-xs" colSpan={3}>
              {session.title}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-400 bg-slate-100 font-bold px-2.5 py-1.5">
              ASOCIACIÓN MJS
            </td>
            <td className="border border-slate-400 px-2.5 py-1.5 w-[28%]">
              {session.association || '—'}
            </td>
            <td className="border border-slate-400 bg-slate-100 font-bold px-2.5 py-1.5 w-[20%]">
              FECHA DE LA SESIÓN
            </td>
            <td className="border border-slate-400 px-2.5 py-1.5">{session.date || '—'}</td>
          </tr>
          <tr>
            <td className="border border-slate-400 bg-slate-100 font-bold px-2.5 py-1.5">
              PLANTEL / SEDE
            </td>
            <td className="border border-slate-400 px-2.5 py-1.5">
              {session.plantel || '—'}
              {session.level ? ` · Nivel: ${session.level}` : ''}
            </td>
            <td className="border border-slate-400 bg-slate-100 font-bold px-2.5 py-1.5">
              ANIMADORES
            </td>
            <td className="border border-slate-400 px-2.5 py-1.5">
              {session.animators || session.authorName || '—'}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-400 bg-slate-100 font-bold px-2.5 py-1.5">
              OBJETIVO
            </td>
            <td className="border border-slate-400 px-2.5 py-1.5 whitespace-pre-line" colSpan={3}>
              {session.objective || '—'}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-400 bg-slate-100 font-bold px-2.5 py-1.5">
              RELACIÓN CON EL PEPSAL
            </td>
            <td className="border border-slate-400 px-2.5 py-1.5" colSpan={3}>
              {pepsalArea && (
                <div>
                  <strong>Dimensión:</strong> {pepsalArea.name}
                </div>
              )}
              {session.pepsalNote && (
                <div className={pepsalArea ? 'mt-0.5 whitespace-pre-line' : 'whitespace-pre-line'}>
                  {session.pepsalNote}
                </div>
              )}
              {!pepsalArea && !session.pepsalNote && '—'}
            </td>
          </tr>
          {session.materials && (
            <tr>
              <td className="border border-slate-400 bg-slate-100 font-bold px-2.5 py-1.5">
                MATERIALES GENERALES
              </td>
              <td className="border border-slate-400 px-2.5 py-1.5 whitespace-pre-line" colSpan={3}>
                {session.materials}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* JUEGOS Y DINÁMICAS */}
      {games.length > 0 && (
        <div className="mb-4 print-avoid-break">
          <div className="bg-[#2B3890] text-white font-extrabold uppercase tracking-wide px-3 py-1.5 text-[11px]">
            JUEGOS Y DINÁMICAS
          </div>
          <table className="w-full border border-slate-400">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-400 px-2.5 py-1.5 text-left w-[24%]">
                  Juego / Momento
                </th>
                <th className="border border-slate-400 px-2.5 py-1.5 text-left w-[18%]">
                  Duración / Materiales
                </th>
                <th className="border border-slate-400 px-2.5 py-1.5 text-left">
                  Explicación
                </th>
              </tr>
            </thead>
            <tbody>
              {games.map((g, idx) => (
                <tr key={g.id || idx}>
                  <td className="border border-slate-400 px-2.5 py-1.5 align-top">
                    <div className="font-extrabold text-slate-900">{g.name || `Juego ${idx + 1}`}</div>
                    {g.moment && <div className="text-[10px] text-slate-600">{g.moment}</div>}
                  </td>
                  <td className="border border-slate-400 px-2.5 py-1.5 align-top text-[10px]">
                    {g.duration && (
                      <div>
                        <strong>Duración:</strong> {g.duration}
                      </div>
                    )}
                    {g.materials && (
                      <div>
                        <strong>Materiales:</strong> {g.materials}
                      </div>
                    )}
                    {!g.duration && !g.materials && '—'}
                  </td>
                  <td className="border border-slate-400 px-2.5 py-1.5 align-top whitespace-pre-line">
                    {g.explanation || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* DESARROLLO DEL TEMA EN 4 SECCIONES */}
      <div className="mb-4">
        <div className="bg-[#2B3890] text-white font-extrabold uppercase tracking-wide px-3 py-1.5 text-[11px]">
          DESARROLLO DEL TEMA
        </div>
        <table className="w-full border border-slate-400">
          <tbody>
            <tr className="print-avoid-break">
              <td className="border border-slate-400 bg-slate-100 font-bold px-2.5 py-2 align-top w-[24%]">
                <div className="text-[#1A235A] font-black uppercase">1. Ubicación</div>
                <div className="text-[9.5px] font-normal text-slate-600 mt-0.5">
                  ¿Qué está sucediendo en la realidad? ¿Cómo se ha percibido? ¿Qué tanto sabes...?
                </div>
              </td>
              <td className="border border-slate-400 px-3 py-2 align-top whitespace-pre-line">
                {session.ubicacion || '—'}
              </td>
            </tr>

            <tr className="print-avoid-break">
              <td className="border border-slate-400 bg-slate-100 font-bold px-2.5 py-2 align-top">
                <div className="text-[#1A235A] font-black uppercase">2. Iluminación</div>
                <div className="text-[9.5px] font-normal text-slate-600 mt-0.5">
                  ¿Qué dice la Palabra de Dios? ¿Qué dicen los documentos de la Iglesia?
                </div>
              </td>
              <td className="border border-slate-400 px-3 py-2 align-top whitespace-pre-line">
                {session.bibleQuote && (
                  <div className="mb-1.5 font-bold text-[#1A235A]">
                    Cita bíblica: {session.bibleQuote}
                  </div>
                )}
                {session.iluminacion || '—'}
              </td>
            </tr>

            <tr className="print-avoid-break">
              <td className="border border-slate-400 bg-slate-100 font-bold px-2.5 py-2 align-top">
                <div className="text-[#1A235A] font-black uppercase">3. Apropiación</div>
                <div className="text-[9.5px] font-normal text-slate-600 mt-0.5">
                  ¿Cómo hacemos nuestro este tema?
                </div>
              </td>
              <td className="border border-slate-400 px-3 py-2 align-top whitespace-pre-line">
                {session.apropiacion || '—'}
              </td>
            </tr>

            <tr className="print-avoid-break">
              <td className="border border-slate-400 bg-slate-100 font-bold px-2.5 py-2 align-top">
                <div className="text-[#1A235A] font-black uppercase">4. Celebración</div>
                <div className="text-[9.5px] font-normal text-slate-600 mt-0.5">
                  Damos gracias a Dios con una oración
                </div>
              </td>
              <td className="border border-slate-400 px-3 py-2 align-top whitespace-pre-line">
                {session.celebracion || '—'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* ANEXOS */}
      {annexes.length > 0 && (
        <div className="mb-4 print-avoid-break">
          <div className="bg-[#2B3890] text-white font-extrabold uppercase tracking-wide px-3 py-1.5 text-[11px]">
            ANEXOS Y MATERIAL ADICIONAL
          </div>
          <table className="w-full border border-slate-400">
            <tbody>
              {annexes.map((ax, idx) => (
                <tr key={ax.id || idx}>
                  <td className="border border-slate-400 bg-slate-100 font-bold px-2.5 py-1.5 w-[28%] align-top">
                    {ax.title || `Anexo ${idx + 1}`}
                  </td>
                  <td className="border border-slate-400 px-2.5 py-1.5 align-top break-all">
                    {ax.url && <div className="font-semibold text-[#2B3890]">{ax.url}</div>}
                    {ax.notes && <div className="text-slate-700 mt-0.5">{ax.notes}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
