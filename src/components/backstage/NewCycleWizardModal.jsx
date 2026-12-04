import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Copy,
  Upload,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Download,
  Sparkles,
  FileSpreadsheet,
  ArrowRight,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { PLANTEL_BADGE_STYLES } from '../../constants/config';
import {
  DEFAULT_ACTIVE_CYCLE,
  getItemCycle,
  getNextCycle,
  shiftIsoDateByDays,
  shiftIsoDateByOneYear,
  isFixedFeastActivity,
  getWeekdayName,
  getWeekendWarning,
} from '../../utils/schoolCycle';

/**
 * Parser CSV ligero (soporta comillas, comas o punto y coma, y UTF-8 BOM)
 */
function parseCsvRows(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const firstLine = lines[0];
  const delimiter =
    (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';

  const splitLine = (line) => {
    const cells = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  };

  const headers = splitLine(lines[0]).map((h) =>
    h
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  );

  const findCol = (patterns) =>
    headers.findIndex((h) => patterns.some((p) => h.includes(p)));

  const idxTitle = findCol(['titulo', 'nombre', 'evento', 'actividad', 'name', 'title']);
  const idxDate = findCol(['fecha', 'date', 'inicio', 'start']);
  const idxEndDate = findCol(['fin', 'end']);
  const idxPlantel = findCol(['plantel', 'sede', 'campus']);
  const idxCategory = findCol(['categoria', 'departamento', 'depto', 'area', 'category', 'tipo']);
  const idxLocation = findCol(['lugar', 'ubicacion', 'location']);
  const idxVisibility = findCol(['visibilidad', 'publico', 'visibility']);

  if (idxTitle === -1 || idxDate === -1) return [];

  const normalizeDate = (raw) => {
    const s = String(raw || '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dmy) {
      return `${dmy[3]}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
    }
    return '';
  };

  const normalizePlantel = (raw) => {
    const v = String(raw || '').trim();
    if (!v) return 'General';
    if (/glandorff/i.test(v)) return 'Glandorff';
    if (/kennedy/i.test(v)) return 'Kennedy';
    if (/cordilleras/i.test(v)) return 'Cordilleras';
    if (/tsjb|templo/i.test(v)) return 'TSJB (Templo San Juan Bosco)';
    return 'General';
  };

  const events = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitLine(lines[i]);
    const title = cols[idxTitle] || '';
    const date = normalizeDate(cols[idxDate] || '');
    if (!title || !date) continue;
    const endDate = idxEndDate >= 0 ? normalizeDate(cols[idxEndDate] || '') : '';
    const visRaw = idxVisibility >= 0 ? String(cols[idxVisibility] || '').toLowerCase() : '';
    events.push({
      title,
      date,
      endDate: endDate && endDate > date ? endDate : '',
      plantel: idxPlantel >= 0 ? normalizePlantel(cols[idxPlantel]) : 'General',
      category: idxCategory >= 0 && cols[idxCategory] ? cols[idxCategory] : 'Institucional',
      location: idxLocation >= 0 ? cols[idxLocation] || '' : '',
      visibility: /public|públic/.test(visRaw) ? 'publico' : 'interno',
    });
  }
  return events;
}

export function NewCycleWizardModal({
  open,
  onClose,
  cartas = [],
  quickEvents = [],
  availableCycles = [DEFAULT_ACTIVE_CYCLE, '2027-2028'],
  activeCycle = DEFAULT_ACTIVE_CYCLE,
  onCloneCartas,
  onImportCycleEvents,
  onSelectCycle,
  onToast,
}) {
  const [tab, setTab] = useState('clone'); // 'clone' | 'import'
  const [sourceCycle, setSourceCycle] = useState(
    activeCycle === 'Todos' ? DEFAULT_ACTIVE_CYCLE : activeCycle
  );
  const [targetCycle, setTargetCycle] = useState(() =>
    getNextCycle(activeCycle === 'Todos' ? DEFAULT_ACTIVE_CYCLE : activeCycle)
  );
  const [rows, setRows] = useState([]);

  // Estado del importador CSV
  const [csvEvents, setCsvEvents] = useState([]);
  const [csvFileName, setCsvFileName] = useState('');
  const [csvError, setCsvError] = useState('');
  const fileInputRef = useRef(null);

  const sourceCartas = useMemo(
    () => (cartas || []).filter((c) => getItemCycle(c) === sourceCycle),
    [cartas, sourceCycle]
  );

  // Eventos ya existentes en el ciclo destino (para detectar cruces de fecha)
  const targetConflictMap = useMemo(() => {
    const map = new Map();
    const add = (date, plantel, title) => {
      if (!date) return;
      const key = `${date}::${plantel || 'General'}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(title);
      if (plantel !== 'General') {
        const genKey = `${date}::General`;
        if (!map.has(genKey)) map.set(genKey, []);
        map.get(genKey).push(title);
      }
    };
    (cartas || [])
      .filter((c) => getItemCycle(c) === targetCycle)
      .forEach((c) => add(c.date, c.plantel, c.name));
    (quickEvents || [])
      .filter((e) => getItemCycle(e) === targetCycle)
      .forEach((e) => add(e.date, e.plantel, e.title));
    return map;
  }, [cartas, quickEvents, targetCycle]);

  useEffect(() => {
    if (!open) return;
    const nextRows = sourceCartas.map((c) => {
      const fixed = isFixedFeastActivity(c.name, c.date);
      const mode = fixed ? 'fixed' : '364';
      const newDate = fixed ? shiftIsoDateByOneYear(c.date) : shiftIsoDateByDays(c.date, 364);
      const newEndDate =
        c.endDate && c.endDate > c.date
          ? fixed
            ? shiftIsoDateByOneYear(c.endDate)
            : shiftIsoDateByDays(c.endDate, 364)
          : '';
      return {
        carta: c,
        selected: true,
        mode, // '364' | 'fixed'
        newDate,
        newEndDate,
      };
    });
    setRows(nextRows);
  }, [open, sourceCartas]);

  const selectedCount = useMemo(() => rows.filter((r) => r.selected).length, [rows]);

  const applyBulkMode = (mode) => {
    setRows((prev) =>
      prev.map((r) => {
        const useFixed =
          mode === 'fixed' ? true : mode === '364' ? false : isFixedFeastActivity(r.carta.name, r.carta.date);
        const rowMode = useFixed ? 'fixed' : '364';
        return {
          ...r,
          mode: rowMode,
          newDate: useFixed
            ? shiftIsoDateByOneYear(r.carta.date)
            : shiftIsoDateByDays(r.carta.date, 364),
          newEndDate:
            r.carta.endDate && r.carta.endDate > r.carta.date
              ? useFixed
                ? shiftIsoDateByOneYear(r.carta.endDate)
                : shiftIsoDateByDays(r.carta.endDate, 364)
              : '',
        };
      })
    );
  };

  const updateRowDate = (idx, nextDate) => {
    setRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, newDate: nextDate } : r))
    );
  };

  const nudgeRowDays = (idx, delta) => {
    setRows((prev) =>
      prev.map((r, i) =>
        i === idx
          ? {
              ...r,
              newDate: shiftIsoDateByDays(r.newDate, delta),
              newEndDate: r.newEndDate ? shiftIsoDateByDays(r.newEndDate, delta) : '',
            }
          : r
      )
    );
  };

  const toggleRowMode = (idx) => {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        const nextMode = r.mode === '364' ? 'fixed' : '364';
        return {
          ...r,
          mode: nextMode,
          newDate:
            nextMode === 'fixed'
              ? shiftIsoDateByOneYear(r.carta.date)
              : shiftIsoDateByDays(r.carta.date, 364),
        };
      })
    );
  };

  const handleConfirmClone = () => {
    const toClone = rows
      .filter((r) => r.selected)
      .map((r) => {
        const c = r.carta;
        const pf =
          c.plantaFisica && c.plantaFisica.enabled !== false
            ? {
                ...c.plantaFisica,
                date:
                  r.newEndDate && r.newEndDate > r.newDate
                    ? `${r.newDate} al ${r.newEndDate}`
                    : r.newDate,
              }
            : null;
        return {
          ...c,
          cycleId: targetCycle,
          date: r.newDate,
          endDate: r.newEndDate || '',
          plantaFisica: pf,
        };
      });

    if (toClone.length === 0) return;
    if (onCloneCartas) {
      onCloneCartas(toClone, targetCycle);
    }
    if (onSelectCycle) {
      onSelectCycle(targetCycle);
    }
    onClose();
  };

  const handleCsvFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvError('');
    setCsvFileName(file.name);
    try {
      const text = await file.text();
      const parsed = parseCsvRows(text);
      if (parsed.length === 0) {
        setCsvError(
          'No se encontraron eventos válidos. Asegúrate de que el archivo CSV tenga columnas "Título" (o Nombre/Evento) y "Fecha" (YYYY-MM-DD o DD/MM/AAAA).'
        );
        setCsvEvents([]);
      } else {
        setCsvEvents(parsed);
      }
    } catch {
      setCsvError('No se pudo leer el archivo CSV.');
      setCsvEvents([]);
    }
  };

  const handleDownloadSampleCsv = () => {
    const sample = [
      'Título,Fecha,Fecha Fin,Plantel,Categoría,Lugar,Visibilidad',
      'Inicio de Clases Ciclo 2027-2028,2027-08-23,,General,Dirección,Todos los planteles,publico',
      'Consejo Técnico Escolar,2027-09-24,,General,Académico,Sala de maestros,interno',
      'Exámenes Parciales Secundaria,2027-10-18,2027-10-22,Glandorff,Académico,Aulas,interno',
    ].join('\n');
    const blob = new Blob(['\uFEFF' + sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `plantilla-calendario-${targetCycle}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmImportCsv = () => {
    if (csvEvents.length === 0) return;
    if (onImportCycleEvents) {
      onImportCycleEvents(csvEvents, targetCycle);
    }
    if (onSelectCycle) {
      onSelectCycle(targetCycle);
    }
    setCsvEvents([]);
    setCsvFileName('');
    if (onToast) {
      onToast(`Calendario importado al ciclo ${targetCycle}`, 'success');
    }
    onClose();
  };

  const cycleTargetChoices = Array.from(
    new Set([
      ...availableCycles,
      getNextCycle(sourceCycle),
      getNextCycle(getNextCycle(DEFAULT_ACTIVE_CYCLE)),
    ])
  ).sort();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Asistente de Nuevo Ciclo Escolar"
      subtitle="Prepara el siguiente ciclo escolar clonando tu planeación de Pastoral e importando el calendario general sin perder el histórico."
      maxWidth="max-w-4xl"
    >
      <div className="space-y-5">
        {/* Pestañas */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setTab('clone')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-colors ${
              tab === 'clone'
                ? 'bg-pastoral text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Copy className="h-3.5 w-3.5" />
            <span>1. Clonar Cartas de Pastoral</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('import')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-colors ${
              tab === 'import'
                ? 'bg-pastoral text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>2. Importar Calendario General (CSV / Notion)</span>
          </button>
        </div>

        {tab === 'clone' && (
          <div className="space-y-4">
            {/* Selectores de ciclo origen -> destino */}
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div>
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase">
                    Ciclo base
                  </label>
                  <select
                    value={sourceCycle}
                    onChange={(e) => {
                      const nextSrc = e.target.value;
                      setSourceCycle(nextSrc);
                      setTargetCycle(getNextCycle(nextSrc));
                    }}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-800"
                  >
                    {availableCycles.map((cyc) => (
                      <option key={cyc} value={cyc}>
                        Ciclo {cyc}
                      </option>
                    ))}
                  </select>
                </div>

                <ArrowRight className="h-4 w-4 text-slate-400 mt-4" />

                <div>
                  <label className="block text-[10px] font-extrabold text-pastoral uppercase">
                    Ciclo destino
                  </label>
                  <select
                    value={targetCycle}
                    onChange={(e) => setTargetCycle(e.target.value)}
                    className="rounded-xl border border-pastoral bg-white px-3 py-1.5 text-xs font-extrabold text-pastoral-deep"
                  >
                    {cycleTargetChoices.map((cyc) => (
                      <option key={cyc} value={cyc}>
                        Ciclo {cyc}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyBulkMode('smart')}
                  className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 px-2.5 py-1.5 text-[11px] font-extrabold"
                  title="Fiestas salesianas fijas (+1 año) y demás actividades (+364 días, mismo día de semana)"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Inteligente</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyBulkMode('364')}
                  className="rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 px-2.5 py-1.5 text-[11px] font-bold"
                >
                  Todas +364 días
                </button>
                <button
                  type="button"
                  onClick={() => applyBulkMode('fixed')}
                  className="rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 px-2.5 py-1.5 text-[11px] font-bold"
                >
                  Todas +1 año fijo
                </button>
              </div>
            </div>

            {rows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                No hay Cartas Descriptivas registradas en el ciclo <strong>{sourceCycle}</strong>.
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-600">
                    {selectedCount} de {rows.length} Cartas seleccionadas (se copian como{' '}
                    <strong>En planeación</strong> con objetivo, horario, comisiones, ESA y PEPSAL).
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setRows((p) => p.map((r) => ({ ...r, selected: true })))}
                      className="text-pastoral font-bold hover:underline"
                    >
                      Todas
                    </button>
                    <button
                      type="button"
                      onClick={() => setRows((p) => p.map((r) => ({ ...r, selected: false })))}
                      className="text-slate-500 font-bold hover:underline"
                    >
                      Ninguna
                    </button>
                  </div>
                </div>

                <div className="max-h-[46vh] overflow-y-auto rounded-2xl border border-slate-200 divide-y divide-slate-100">
                  {rows.map((row, idx) => {
                    const weekend = getWeekendWarning(row.newDate);
                    const conflictList =
                      targetConflictMap.get(`${row.newDate}::${row.carta.plantel || 'General'}`) || [];
                    return (
                      <div
                        key={row.carta.id || idx}
                        className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                          row.selected ? 'bg-white' : 'bg-slate-50/70 opacity-60'
                        }`}
                      >
                        <label className="flex items-start gap-2.5 min-w-0 cursor-pointer flex-1">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, selected: e.target.checked } : r
                                )
                              )
                            }
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-pastoral"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                                  PLANTEL_BADGE_STYLES[row.carta.plantel] ||
                                  PLANTEL_BADGE_STYLES.General
                                }`}
                              >
                                {row.carta.plantel}
                              </span>
                              <span className="text-xs font-extrabold text-slate-900 truncate">
                                {row.carta.name}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Ciclo {sourceCycle}: {row.carta.date || 'Sin fecha'} (
                              {getWeekdayName(row.carta.date)})
                            </div>
                            {(weekend || conflictList.length > 0) && (
                              <div className="flex flex-wrap gap-1.5 mt-1">
                                {weekend && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-extrabold">
                                    <AlertTriangle className="h-3 w-3" />
                                    {weekend}
                                  </span>
                                )}
                                {conflictList.length > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 text-rose-800 px-2 py-0.5 text-[10px] font-extrabold">
                                    <AlertTriangle className="h-3 w-3" />
                                    Cruce: {conflictList[0]}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </label>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleRowMode(idx)}
                            className={`rounded-lg border px-2 py-1 text-[10px] font-extrabold ${
                              row.mode === 'fixed'
                                ? 'bg-amber-50 border-amber-200 text-amber-800'
                                : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                            }`}
                            title="Cambiar entre +364 días (mismo día de semana) y +1 año fijo"
                          >
                            {row.mode === 'fixed' ? '+1 año' : '+364 d'}
                          </button>
                          <input
                            type="date"
                            value={row.newDate}
                            onChange={(e) => updateRowDate(idx, e.target.value)}
                            className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold text-slate-800"
                          />
                          <span className="text-[11px] font-extrabold text-slate-500 w-7 text-center">
                            {getWeekdayName(row.newDate)}
                          </span>
                          <button
                            type="button"
                            onClick={() => nudgeRowDays(idx, -1)}
                            className="rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-200 px-1.5 py-1 text-[10px] font-bold text-slate-700"
                            title="Recorrer 1 día antes"
                          >
                            -1d
                          </button>
                          <button
                            type="button"
                            onClick={() => nudgeRowDays(idx, 1)}
                            className="rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-200 px-1.5 py-1 text-[10px] font-bold text-slate-700"
                            title="Recorrer 1 día después"
                          >
                            +1d
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmClone}
                    disabled={selectedCount === 0}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-40 text-white px-5 py-2.5 text-xs font-extrabold shadow-sm"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>
                      Clonar {selectedCount} Carta(s) al Ciclo {targetCycle}
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'import' && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-slate-900">
                    Importar Calendario General (Dirección / otros departamentos)
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Sube un archivo <code>.csv</code> (exportado de Notion, Excel o Google Sheets)
                    con columnas <strong>Título</strong> y <strong>Fecha</strong> (opcionales:
                    Plantel, Categoría, Lugar, Visibilidad).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 hover:border-pastoral text-slate-700 hover:text-pastoral px-3 py-2 text-xs font-extrabold shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Plantilla CSV</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <label className="block text-[10px] font-extrabold text-pastoral uppercase mb-1">
                    Ciclo destino
                  </label>
                  <select
                    value={targetCycle}
                    onChange={(e) => setTargetCycle(e.target.value)}
                    className="rounded-xl border border-pastoral bg-white px-3 py-2 text-xs font-extrabold text-pastoral-deep"
                  >
                    {cycleTargetChoices.map((cyc) => (
                      <option key={cyc} value={cyc}>
                        Ciclo {cyc}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-4">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-extrabold shadow-sm"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{csvFileName ? `Archivo: ${csvFileName}` : 'Seleccionar archivo CSV'}</span>
                  </button>
                </div>
              </div>
            </div>

            {csvError && (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 text-xs font-bold text-rose-700">
                {csvError}
              </div>
            )}

            {csvEvents.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>
                    Listos {csvEvents.length} evento(s) para importar al Ciclo {targetCycle} (vista
                    previa de los primeros 12):
                  </span>
                </div>
                <div className="max-h-56 overflow-y-auto rounded-2xl border border-slate-200 divide-y divide-slate-100 text-xs">
                  {csvEvents.slice(0, 12).map((ev, i) => (
                    <div key={i} className="px-3 py-2 flex items-center justify-between gap-2 bg-white">
                      <div className="min-w-0">
                        <span className="font-extrabold text-slate-900">{ev.title}</span>
                        <span className="text-slate-400 ml-2">{ev.category}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-slate-600 font-bold">{ev.plantel}</span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 font-bold text-slate-700">
                          <Calendar className="h-3 w-3" />
                          {ev.date}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmImportCsv}
                disabled={csvEvents.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white px-5 py-2.5 text-xs font-extrabold shadow-sm"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>
                  Importar {csvEvents.length} evento(s) al Ciclo {targetCycle}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
