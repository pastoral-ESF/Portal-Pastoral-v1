import React from 'react';
import { Receipt, Printer, X } from 'lucide-react';

export function SacramentSlipsModal({
  open,
  onClose,
  batchSlipScope,
  setBatchSlipScope,
  batchSlipLayout,
  setBatchSlipLayout,
  batchMarkDelivered,
  setBatchMarkDelivered,
  batchMarking,
  batchSlipCandidates,
  plantelFilter,
  groupFilter,
  onConfirm,
}) {
  if (!open) return null;

  const scopeOptions = [
    {
      id: 'unpaid_no_slip',
      title: 'Falta pago y aún sin papeleta entregada',
      sub: 'Recomendado para no repetir papeletas ya entregadas',
      count: batchSlipCandidates.unpaid_no_slip.length,
    },
    {
      id: 'docs_ok_unpaid',
      title: 'Papeles completos · Falta pago (amarillos)',
      sub: 'Solo alumnos que ya entregaron toda su documentación',
      count: batchSlipCandidates.docs_ok_unpaid.length,
    },
    {
      id: 'all_unpaid',
      title: 'Todos los que faltan de pagar',
      sub: 'Incluye alumnos con papeleta entregada que aún no pagan',
      count: batchSlipCandidates.all_unpaid.length,
    },
    {
      id: 'all_filtered',
      title: 'Todos los alumnos mostrados en el filtro actual',
      sub: `Plantel: ${plantelFilter} · Grupo: ${groupFilter}`,
      count: batchSlipCandidates.all_filtered.length,
    },
  ];

  const selectedCount = (batchSlipCandidates[batchSlipScope] || []).length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-sky-700" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Imprimir Papeletas en Bloque
              </h2>
              <p className="text-[11px] text-slate-500">
                Sacramento de la Confirmación 2027 · $400.00 en efectivo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600">
              1. ¿De quiénes quieres generar la papeleta?
            </label>
            {scopeOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBatchSlipScope(opt.id)}
                className={`w-full flex items-center justify-between gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                  batchSlipScope === opt.id
                    ? 'border-sky-600 bg-sky-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div>
                  <p className="text-xs font-extrabold text-slate-900">{opt.title}</p>
                  <p className="text-[11px] text-slate-500">{opt.sub}</p>
                </div>
                <span
                  className={`rounded-xl px-2.5 py-1 text-xs font-black shrink-0 ${
                    batchSlipScope === opt.id
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {opt.count}
                </span>
              </button>
            ))}
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-3">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600">
              2. Formato de impresión (hoja carta)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBatchSlipLayout('duplicate_per_page')}
                className={`rounded-2xl border-2 p-3 text-left transition-all cursor-pointer ${
                  batchSlipLayout === 'duplicate_per_page'
                    ? 'border-indigo-600 bg-indigo-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <p className="text-xs font-extrabold text-slate-900">2 copias por alumno</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Copia Familia + Copia Pastoral en cada hoja (1 hoja por alumno)
                </p>
              </button>
              <button
                type="button"
                onClick={() => setBatchSlipLayout('two_students_per_page')}
                className={`rounded-2xl border-2 p-3 text-left transition-all cursor-pointer ${
                  batchSlipLayout === 'two_students_per_page'
                    ? 'border-indigo-600 bg-indigo-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <p className="text-xs font-extrabold text-slate-900">2 alumnos por hoja</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Dos alumnos distintos por hoja carta (ahorro de papel)
                </p>
              </button>
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={batchMarkDelivered}
              onChange={(e) => setBatchMarkDelivered(e.target.checked)}
              className="mt-0.5 rounded text-sky-600"
            />
            <span className="text-xs text-slate-700">
              <strong className="text-slate-900">
                Marcar automáticamente como &quot;Papeleta entregada&quot;
              </strong>{' '}
              al generar este bloque.
            </span>
          </label>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={batchMarking || selectedCount === 0}
              onClick={onConfirm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1A235A] hover:bg-[#2B3890] px-5 py-2 text-xs font-extrabold text-white shadow-sm disabled:opacity-50 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              {batchMarking
                ? 'Generando...'
                : `Generar ${selectedCount} papeleta${selectedCount === 1 ? '' : 's'} (PDF)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
