import React from 'react';
import { LogoImage } from '../common/LogoImage';

export function PrintableMarcoFormativo({ report }) {
  if (!report) return null;

  const { filters = {}, totalResponses = 0, dimensions = [], responses = [] } = report;

  const filterBadges = [
    filters.plantel && filters.plantel !== 'Todos' ? `Plantel: ${filters.plantel}` : 'Todos los planteles ESFER',
    filters.section && filters.section !== 'Todas' ? `Sección: ${filters.section}` : 'Todas las secciones',
    filters.grade && filters.grade !== 'Todos' ? `Grado: ${filters.grade}` : 'Todos los grados',
    filters.role && filters.role !== 'Todos' ? `Rol: ${filters.role}` : 'Todos los roles',
  ];

  return (
    <div className="print-only bg-white p-0 text-slate-900">
      {/* Hoja imprimible */}
      <div className="w-full bg-white space-y-5">
        {/* Encabezado */}
        <header className="flex items-center justify-between gap-4 pb-4 border-b-2 border-pastoral">
          <div className="flex items-center gap-3">
            <LogoImage type="esfer" className="h-11 w-auto" />
            <LogoImage type="pastoral" className="h-11 w-auto" />
            <div>
              <h1 className="text-lg sm:text-xl font-black text-pastoral-deep leading-tight">
                Marco Formativo · Caracterización de Destinatarios
              </h1>
              <p className="text-xs text-slate-500">
                Síntesis cualitativa · Departamento de Pastoral · Chihuahua
              </p>
            </div>
          </div>
          <div className="text-right text-xs text-slate-500">
            <div className="font-extrabold text-slate-800">{totalResponses} aporte(s)</div>
            <div>{new Date().toLocaleDateString('es-MX')}</div>
          </div>
        </header>

        {/* Filtros activos */}
        <div className="flex flex-wrap gap-2 text-[11px] font-bold text-slate-600">
          {filterBadges.map((b) => (
            <span
              key={b}
              className="rounded-full bg-slate-100 border border-slate-200 px-3 py-1"
            >
              {b}
            </span>
          ))}
        </div>

        {/* Tablas por dimensión */}
        <div className="space-y-6">
          {dimensions.map((dim) => (
            <section key={dim.id} className="break-inside-avoid-page space-y-2">
              <div className="bg-pastoral text-white px-4 py-2 rounded-t-xl text-sm font-black">
                {dim.number}. {dim.promptTitle}
              </div>
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="w-1/2 border border-slate-300 px-3 py-2 text-left font-black text-emerald-900">
                      Elementos positivos notorios
                    </th>
                    <th className="w-1/2 border border-slate-300 px-3 py-2 text-left font-black text-amber-900">
                      Áreas de oportunidad
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {responses.map((r) => {
                    const pos = r.dimensions?.[dim.id]?.positive || '';
                    const opp = r.dimensions?.[dim.id]?.opportunity || '';
                    if (!pos && !opp) return null;
                    return (
                      <tr key={r.id} className="align-top">
                        <td className="border border-slate-300 px-3 py-2.5 space-y-1">
                          <div className="text-[10px] font-extrabold text-slate-500">
                            {r.grade} · {r.plantel} · {r.role}
                            {r.respondentName ? ` (${r.respondentName})` : ''}
                          </div>
                          <div className="text-slate-800 whitespace-pre-line leading-relaxed">
                            {pos}
                          </div>
                        </td>
                        <td className="border border-slate-300 px-3 py-2.5 space-y-1">
                          <div className="text-[10px] font-extrabold text-slate-500">
                            {r.grade} · {r.plantel} · {r.role}
                            {r.respondentName ? ` (${r.respondentName})` : ''}
                          </div>
                          <div className="text-slate-800 whitespace-pre-line leading-relaxed">
                            {opp}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
