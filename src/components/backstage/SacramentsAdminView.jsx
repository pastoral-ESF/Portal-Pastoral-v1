import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Sparkles,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileSpreadsheet,
  Upload,
  Printer,
  MessageCircle,
  Pencil,
  Trash2,
  X,
  Receipt,
  Users,
  Check,
  RefreshCw,
  ShieldCheck,
  Building2,
} from 'lucide-react';
import {
  SACRAMENT_TYPES,
  CONFIRMATION_PLANTELES,
  FIRST_COMMUNION_PLANTELES,
  getPlantelesForSacrament,
  getDefaultGroupsForSacrament,
  getFullStudentName,
  buildDedupKey,
  cleanPhoneDigits,
  evaluateConfirmationStatus,
  buildWhatsAppReminderUrl,
  fetchSacramentRecords,
  saveSacramentRecord,
  deleteSacramentRecord,
  seedInitialKennedyConfirmations,
  exportConfirmationsCsv,
  parseConfirmationsCsv,
  INITIAL_KENNEDY_CONFIRMATIONS,
} from '../../services/sacramentsAdminService';
import { openConfirmationPaymentSlipsPrintWindow } from './PrintableConfirmationSlip';
import {
  printBySalonList,
  printMissingSacramentsReport,
} from '../../utils/sacramentsPrintHelpers';
import { SacramentSlipsModal } from './SacramentSlipsModal';
import { SacramentRecordModal, getPlantelButtonStyles } from './SacramentRecordModal';

const EMPTY_FORM = {
  id: null,
  sacramentType: SACRAMENT_TYPES.CONFIRMACION,
  cycle: '2026-2027',
  plantel: 'Kennedy',
  gradeGroup: '3°A',
  firstName: '',
  lastName: '',
  hasBaptism: false,
  hasFirstCommunion: false,
  parentName: '',
  contactPhone: '',
  sponsorName: '',
  sponsorMaritalStatus: 'Soltero/a',
  hasSponsorConfirmation: false,
  hasSponsorMarriage: false,
  paymentSlipDelivered: false,
  paid: false,
  notes: '',
};

function getPlantelBadgeCls(plantel) {
  if (plantel === 'Cordilleras') return 'bg-teal-50 border-teal-200 text-teal-800';
  if (plantel === 'Glandorff') return 'bg-amber-50 border-amber-200 text-amber-900';
  return 'bg-indigo-50 border-indigo-200 text-indigo-800';
}

export function SacramentsAdminView({
  currentUser,
  restrictedPlantel = null,
  activeCycle = '2026-2027',
  onToast,
}) {
  const [subTab, setSubTab] = useState(() =>
    restrictedPlantel === 'Glandorff'
      ? SACRAMENT_TYPES.PRIMERA_COMUNION
      : SACRAMENT_TYPES.CONFIRMACION
  );
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [plantelFilter, setPlantelFilter] = useState(restrictedPlantel || 'Todos');
  const [groupFilter, setGroupFilter] = useState('Todos');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [formState, setFormState] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [batchSlipOpen, setBatchSlipOpen] = useState(false);
  const [batchSlipScope, setBatchSlipScope] = useState('unpaid_no_slip'); // 'unpaid_no_slip' | 'docs_ok_unpaid' | 'all_unpaid' | 'all_filtered'
  const [batchSlipLayout, setBatchSlipLayout] = useState('duplicate_per_page'); // 'duplicate_per_page' | 'two_students_per_page'
  const [batchMarkDelivered, setBatchMarkDelivered] = useState(false);
  const [batchMarking, setBatchMarking] = useState(false);
  const csvInputRef = useRef(null);
  const listSectionRef = useRef(null);

  const isFirstCommunion = subTab === SACRAMENT_TYPES.PRIMERA_COMUNION;
  const activePlanteles = getPlantelesForSacrament(subTab);
  const sacramentTitle = isFirstCommunion ? 'Primeras Comuniones' : 'Confirmaciones';
  const childSingular = isFirstCommunion ? 'niño(a)' : 'alumno';
  const childCap = isFirstCommunion ? 'Niño(a)' : 'Alumno';

  // Al cambiar de sacramento o usuario restringido, asegurar filtro de plantel válido
  useEffect(() => {
    if (restrictedPlantel) {
      setPlantelFilter(restrictedPlantel);
    } else if (plantelFilter !== 'Todos' && !activePlanteles.includes(plantelFilter)) {
      setPlantelFilter('Todos');
    }
    setGroupFilter('Todos');
    setStatusFilter('Todos');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab, restrictedPlantel]);

  const handleSelectKpiFilter = (nextStatus) => {
    setStatusFilter((prev) => (prev === nextStatus ? 'Todos' : nextStatus));
    setTimeout(() => {
      listSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const loadRecords = async () => {
    setLoading(true);
    try {
      let data = await fetchSacramentRecords();
      const confCount = data.filter(
        (r) => (r.sacramentType || SACRAMENT_TYPES.CONFIRMACION) === SACRAMENT_TYPES.CONFIRMACION
      ).length;

      // Precarga automática de los 22 de Kennedy la primera vez (sin duplicar)
      if (confCount === 0 && (!restrictedPlantel || restrictedPlantel === 'Kennedy')) {
        const seeded = await seedInitialKennedyConfirmations(
          data,
          currentUser?.name || 'Carga inicial Excel'
        );
        if (seeded.length > 0) {
          data = [...seeded, ...data];
          onToast?.(`Se cargaron ${seeded.length} registros de Confirmaciones (Kennedy).`, 'success');
        }
      }
      setRecords(data);
    } catch (err) {
      console.error('Error cargando registros de sacramentos:', err);
      onToast?.('No se pudieron cargar los registros de Sacramentos.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirmationAll = useMemo(() => {
    return records.filter(
      (r) =>
        (r.sacramentType || SACRAMENT_TYPES.CONFIRMACION) === SACRAMENT_TYPES.CONFIRMACION &&
        CONFIRMATION_PLANTELES.includes(r.plantel)
    );
  }, [records]);

  const firstCommunionAll = useMemo(() => {
    return records.filter(
      (r) =>
        r.sacramentType === SACRAMENT_TYPES.PRIMERA_COMUNION &&
        FIRST_COMMUNION_PLANTELES.includes(r.plantel)
    );
  }, [records]);

  const activeSacramentRecords = isFirstCommunion ? firstCommunionAll : confirmationAll;

  const countByPlantel = useMemo(() => {
    const counts = {};
    activePlanteles.forEach((p) => {
      counts[p] = 0;
    });
    activeSacramentRecords.forEach((r) => {
      if (counts[r.plantel] !== undefined) counts[r.plantel] += 1;
    });
    return counts;
  }, [activeSacramentRecords, activePlanteles]);

  const scopedRecords = useMemo(() => {
    return activeSacramentRecords.filter((r) => {
      if (restrictedPlantel && r.plantel !== restrictedPlantel) return false;
      if (plantelFilter !== 'Todos' && r.plantel !== plantelFilter) return false;
      return true;
    });
  }, [activeSacramentRecords, restrictedPlantel, plantelFilter]);

  const availableGroups = useMemo(() => {
    const base = getDefaultGroupsForSacrament(
      subTab,
      plantelFilter !== 'Todos' ? plantelFilter : null
    );
    const set = new Set(base);
    scopedRecords.forEach((r) => {
      if (r.gradeGroup) set.add(r.gradeGroup);
    });
    return Array.from(set);
  }, [scopedRecords, subTab, plantelFilter]);

  const stats = useMemo(() => {
    let ready = 0;
    let pendingPayment = 0;
    let missingDocs = 0;
    let slipDelivered = 0;
    scopedRecords.forEach((r) => {
      const ev = evaluateConfirmationStatus(r);
      if (ev.status === 'ready') ready += 1;
      else if (ev.status === 'pending_payment') pendingPayment += 1;
      else missingDocs += 1;
      if (r.paymentSlipDelivered || r.paid) slipDelivered += 1;
    });
    return {
      total: scopedRecords.length,
      ready,
      pendingPayment,
      missingDocs,
      slipDelivered,
    };
  }, [scopedRecords]);

  const missingBaseKennedyCount = useMemo(() => {
    if (isFirstCommunion) return 0;
    if (restrictedPlantel && restrictedPlantel !== 'Kennedy') return 0;
    const keys = new Set(confirmationAll.map((r) => buildDedupKey(r)));
    return INITIAL_KENNEDY_CONFIRMATIONS.filter((seed) => !keys.has(buildDedupKey(seed))).length;
  }, [confirmationAll, restrictedPlantel, isFirstCommunion]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedRecords
      .filter((r) => {
        if (groupFilter !== 'Todos' && r.gradeGroup !== groupFilter) return false;
        const ev = evaluateConfirmationStatus(r);
        if (statusFilter === 'ready' && ev.status !== 'ready') return false;
        if (statusFilter === 'pending_payment' && ev.status !== 'pending_payment') return false;
        if (statusFilter === 'missing_docs' && ev.status !== 'missing_docs') return false;
        if (statusFilter === 'slip_delivered' && !(r.paymentSlipDelivered && !r.paid)) return false;
        if (statusFilter === 'slip_delivered_all' && !(r.paymentSlipDelivered || r.paid)) return false;

        if (q) {
          const haystack = [
            r.firstName,
            r.lastName,
            r.parentName,
            r.contactPhone,
            r.sponsorName,
            r.gradeGroup,
            r.plantel,
            r.notes,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const pCmp = (a.plantel || '').localeCompare(b.plantel || '', 'es');
        if (pCmp !== 0) return pCmp;
        const gCmp = (a.gradeGroup || '').localeCompare(b.gradeGroup || '', 'es');
        if (gCmp !== 0) return gCmp;
        return `${a.lastName || ''} ${a.firstName || ''}`.localeCompare(
          `${b.lastName || ''} ${b.firstName || ''}`,
          'es'
        );
      });
  }, [scopedRecords, groupFilter, statusFilter, searchQuery]);

  const handleToggleField = async (rec, field) => {
    const nextVal = !rec[field];
    const updated = { ...rec, [field]: nextVal };
    if (field === 'paid' && nextVal && rec.sacramentType !== SACRAMENT_TYPES.PRIMERA_COMUNION) {
      updated.paymentSlipDelivered = true;
    }

    setRecords((prev) => prev.map((item) => (item.id === rec.id ? updated : item)));
    try {
      const saved = await saveSacramentRecord(updated, currentUser?.name || '');
      setRecords((prev) => prev.map((item) => (item.id === rec.id ? saved : item)));
    } catch (err) {
      console.error('Error guardando cambio rápido:', err);
      setRecords((prev) => prev.map((item) => (item.id === rec.id ? rec : item)));
      onToast?.('No se pudo guardar el cambio. Intenta de nuevo.', 'error');
    }
  };

  const handleOpenCreate = () => {
    const defaultPlantel =
      restrictedPlantel && activePlanteles.includes(restrictedPlantel)
        ? restrictedPlantel
        : plantelFilter !== 'Todos' && activePlanteles.includes(plantelFilter)
        ? plantelFilter
        : activePlanteles[0];
    setFormState({
      ...EMPTY_FORM,
      sacramentType: subTab,
      cycle: activeCycle && activeCycle !== 'Todos' ? activeCycle : '2026-2027',
      plantel: defaultPlantel,
      gradeGroup: groupFilter !== 'Todos' ? groupFilter : '3°A',
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (rec) => {
    setFormState({
      ...EMPTY_FORM,
      ...rec,
    });
    setModalOpen(true);
  };

  const handleSaveForm = async (e) => {
    e.preventDefault();
    const firstName = String(formState.firstName || '').trim();
    const lastName = String(formState.lastName || '').trim();
    if (!firstName || !lastName) {
      onToast?.(`Escribe el nombre y los apellidos del ${childSingular}.`, 'error');
      return;
    }

    if (!formState.id) {
      const newKey = buildDedupKey(formState);
      const duplicate = activeSacramentRecords.find((r) => buildDedupKey(r) === newKey);
      if (duplicate) {
        onToast?.(
          `Ya existe un registro de ${getFullStudentName(duplicate)} en ${duplicate.plantel} (${duplicate.gradeGroup}).`,
          'error'
        );
        return;
      }
    }

    setSaving(true);
    try {
      const payloadToSave =
        formState.sacramentType === SACRAMENT_TYPES.PRIMERA_COMUNION
          ? { ...formState, hasFirstCommunion: false, paymentSlipDelivered: false }
          : formState;

      const saved = await saveSacramentRecord(payloadToSave, currentUser?.name || '');
      setRecords((prev) => {
        const exists = prev.some((item) => item.id === saved.id);
        return exists ? prev.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...prev];
      });
      setModalOpen(false);
      onToast?.(
        formState.id
          ? `Registro de ${getFullStudentName(saved)} actualizado.`
          : `${getFullStudentName(saved)} agregado a ${sacramentTitle}.`,
        'success'
      );
    } catch (err) {
      console.error('Error guardando registro de sacramento:', err);
      onToast?.('No se pudo guardar el registro.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (rec) => {
    const ok = window.confirm(
      `¿Eliminar el registro de ${getFullStudentName(rec)} (${rec.plantel} · ${rec.gradeGroup})? Esta acción no se puede deshacer.`
    );
    if (!ok) return;
    try {
      await deleteSacramentRecord(rec.id);
      setRecords((prev) => prev.filter((item) => item.id !== rec.id));
      onToast?.('Registro eliminado.', 'info');
    } catch (err) {
      console.error('Error eliminando registro:', err);
      onToast?.('No se pudo eliminar el registro.', 'error');
    }
  };

  const handleSyncKennedyBase = async () => {
    setSeeding(true);
    try {
      const inserted = await seedInitialKennedyConfirmations(
        records,
        currentUser?.name || 'Sincronización Excel'
      );
      if (inserted.length > 0) {
        setRecords((prev) => [...inserted, ...prev]);
        onToast?.(`Se agregaron ${inserted.length} registros faltantes de Kennedy.`, 'success');
      } else {
        onToast?.('Todos los registros base de Kennedy ya estaban cargados.', 'info');
      }
    } catch (err) {
      console.error(err);
      onToast?.('No se pudo sincronizar la lista base.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleImportCsvFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const defaultPlantel =
        restrictedPlantel && activePlanteles.includes(restrictedPlantel)
          ? restrictedPlantel
          : plantelFilter !== 'Todos' && activePlanteles.includes(plantelFilter)
          ? plantelFilter
          : activePlanteles[0];
      const parsed = parseConfirmationsCsv(text, defaultPlantel, subTab);
      if (parsed.length === 0) {
        onToast?.('No se encontraron filas válidas en el archivo CSV.', 'error');
        return;
      }

      const existingKeys = new Set(activeSacramentRecords.map((r) => buildDedupKey(r)));
      let added = 0;
      let skipped = 0;
      const newlySaved = [];

      for (const row of parsed) {
        const key = buildDedupKey(row);
        if (existingKeys.has(key)) {
          skipped += 1;
          continue;
        }
        const saved = await saveSacramentRecord(row, currentUser?.name || 'Importación CSV');
        newlySaved.push(saved);
        existingKeys.add(key);
        added += 1;
      }

      if (newlySaved.length > 0) {
        setRecords((prev) => [...newlySaved, ...prev]);
      }
      onToast?.(
        `Importación lista: ${added} agregados${skipped ? `, ${skipped} omitidos por duplicado` : ''}.`,
        'success'
      );
    } catch (err) {
      console.error('Error importando CSV:', err);
      onToast?.('Error al leer el archivo CSV.', 'error');
    }
  };

  const handlePrintBySalon = () => {
    if (filteredRecords.length === 0) {
      onToast?.('No hay registros para imprimir con los filtros actuales.', 'info');
      return;
    }
    const opened = printBySalonList({
      filteredRecords,
      activePlanteles,
      sacramentTitle,
      childSingular,
      childCap,
      isFirstCommunion,
      plantelFilter,
    });
    if (!opened) {
      onToast?.('Permite las ventanas emergentes para generar el PDF.', 'error');
    }
  };

  const handlePrintMissingReport = () => {
    const pendingList = filteredRecords.filter(
      (r) => evaluateConfirmationStatus(r).status !== 'ready'
    );
    if (pendingList.length === 0) {
      onToast?.('¡Excelente! Todos los registros filtrados están completos y pagados.', 'success');
      return;
    }
    const opened = printMissingSacramentsReport({
      pendingList,
      sacramentTitle,
      childCap,
      isFirstCommunion,
      plantelFilter,
    });
    if (!opened) {
      onToast?.('Permite las ventanas emergentes para generar el PDF.', 'error');
    }
  };

  const handlePrintSingleSlip = (rec) => {
    const opened = openConfirmationPaymentSlipsPrintWindow([rec], {
      layoutMode: 'duplicate_per_page',
    });
    if (!opened) {
      onToast?.('Permite las ventanas emergentes para imprimir la papeleta.', 'error');
    }
  };

  const batchSlipCandidates = useMemo(() => {
    if (isFirstCommunion) return { unpaid_no_slip: [], docs_ok_unpaid: [], all_unpaid: [], all_filtered: [] };
    const unpaidNoSlip = filteredRecords.filter((r) => !r.paid && !r.paymentSlipDelivered);
    const docsOkUnpaid = filteredRecords.filter(
      (r) => evaluateConfirmationStatus(r).status === 'pending_payment'
    );
    const allUnpaid = filteredRecords.filter((r) => !r.paid);
    return {
      unpaid_no_slip: unpaidNoSlip,
      docs_ok_unpaid: docsOkUnpaid,
      all_unpaid: allUnpaid,
      all_filtered: filteredRecords,
    };
  }, [filteredRecords, isFirstCommunion]);

  const handleConfirmBatchSlips = async () => {
    const targetList = batchSlipCandidates[batchSlipScope] || [];
    if (targetList.length === 0) {
      onToast?.('No hay alumnos en la selección elegida para imprimir papeletas.', 'info');
      return;
    }

    const opened = openConfirmationPaymentSlipsPrintWindow(targetList, {
      layoutMode: batchSlipLayout,
    });
    if (!opened) {
      onToast?.('Permite las ventanas emergentes para generar las papeletas en PDF.', 'error');
      return;
    }

    if (batchMarkDelivered) {
      setBatchMarking(true);
      try {
        const toMark = targetList.filter((r) => !r.paymentSlipDelivered);
        for (const rec of toMark) {
          const updated = await saveSacramentRecord(
            { ...rec, paymentSlipDelivered: true },
            currentUser?.name || ''
          );
          setRecords((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        }
        if (toMark.length > 0) {
          onToast?.(
            `Se generaron ${targetList.length} papeletas y se marcaron ${toMark.length} como entregadas.`,
            'success'
          );
        }
      } catch (err) {
        console.error('Error marcando papeletas entregadas:', err);
        onToast?.('Las papeletas se generaron, pero hubo un error al marcarlas entregadas.', 'error');
      } finally {
        setBatchMarking(false);
      }
    }

    setBatchSlipOpen(false);
  };

  const modalPlanteles = getPlantelesForSacrament(formState.sacramentType);
  const modalIsFirstCommunion = formState.sacramentType === SACRAMENT_TYPES.PRIMERA_COMUNION;
  const modalGroups = getDefaultGroupsForSacrament(formState.sacramentType, formState.plantel);

  return (
    <div className="space-y-5">
      {/* Encabezado principal */}
      <div className="rounded-3xl bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#1A235A] p-5 sm:p-6 text-white shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-pastoral-gold mb-2">
              <Sparkles className="h-3.5 w-3.5" />
              Administración Pastoral · Uso Interno
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Control de Sacramentos
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/90 mt-1 max-w-2xl">
              {isFirstCommunion
                ? 'Primeras Comuniones (Glandorff y Cordilleras): control de Acta de Bautismo, documentos de padrinos, confirmación de pago y listas por salón.'
                : 'Confirmaciones (Kennedy y Cordilleras): seguimiento de expedientes, documentos de alumno y padrinos, papeletas, pagos confirmados y listas por salón.'}
            </p>
          </div>

          {/* Sub-pestañas separadas: Confirmaciones vs Primeras Comuniones */}
          <div className="inline-flex rounded-2xl bg-white/10 p-1 backdrop-blur-sm self-start sm:self-center">
            <button
              type="button"
              onClick={() => setSubTab(SACRAMENT_TYPES.CONFIRMACION)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-all cursor-pointer ${
                !isFirstCommunion
                  ? 'bg-white text-[#1A235A] shadow-sm'
                  : 'text-white/85 hover:text-white'
              }`}
            >
              <span>Confirmaciones</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                  !isFirstCommunion ? 'bg-indigo-100 text-indigo-800' : 'bg-white/20 text-white'
                }`}
              >
                {
                  confirmationAll.filter((r) => !restrictedPlantel || r.plantel === restrictedPlantel)
                    .length
                }
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab(SACRAMENT_TYPES.PRIMERA_COMUNION)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-all cursor-pointer ${
                isFirstCommunion
                  ? 'bg-white text-[#1A235A] shadow-sm'
                  : 'text-white/85 hover:text-white'
              }`}
            >
              <span>Primeras Comuniones</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                  isFirstCommunion ? 'bg-amber-100 text-amber-900' : 'bg-white/20 text-white'
                }`}
              >
                {
                  firstCommunionAll.filter(
                    (r) => !restrictedPlantel || r.plantel === restrictedPlantel
                  ).length
                }
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Selector grande y claro de Planteles según el sacramento activo */}
      <div className="rounded-3xl bg-white border border-slate-200 p-3 sm:p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#1A235A]" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
              Plantel · {sacramentTitle} ({activePlanteles.join(' y ')})
            </span>
          </div>
          {restrictedPlantel && !activePlanteles.includes(restrictedPlantel) && (
            <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-3 py-0.5">
              {sacramentTitle} aplica únicamente a {activePlanteles.join(' y ')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {!restrictedPlantel && (
            <button
              type="button"
              onClick={() => {
                setPlantelFilter('Todos');
                setGroupFilter('Todos');
              }}
              className={`flex items-center justify-between rounded-2xl border-2 px-4 py-3 text-left transition-all cursor-pointer ${
                plantelFilter === 'Todos'
                  ? 'bg-[#1A235A] border-[#1A235A] text-white shadow-md'
                  : 'bg-slate-50/80 border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-100/70'
              }`}
            >
              <div>
                <p className="text-sm font-extrabold leading-tight">Todos los planteles</p>
                <p
                  className={`text-[11px] mt-0.5 ${
                    plantelFilter === 'Todos' ? 'text-blue-200' : 'text-slate-500'
                  }`}
                >
                  {activePlanteles.join(' + ')}
                </p>
              </div>
              <span
                className={`rounded-xl px-3 py-1 text-sm font-black ${
                  plantelFilter === 'Todos'
                    ? 'bg-white/20 text-white'
                    : 'bg-white border border-slate-200 text-slate-800'
                }`}
              >
                {activeSacramentRecords.length}
              </span>
            </button>
          )}

          {activePlanteles
            .filter((p) => !restrictedPlantel || restrictedPlantel === p)
            .map((p) => {
              const isActive = plantelFilter === p;
              const styles = getPlantelButtonStyles(p, isActive);
              const groupSummary = isFirstCommunion
                ? 'Grupos 3°A – 3°C + Extemporáneos'
                : p === 'Kennedy'
                ? 'Grupos 3°A – 3°D'
                : 'Grupos 3°A – 3°C';

              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setPlantelFilter(p);
                    setGroupFilter('Todos');
                  }}
                  className={`flex items-center justify-between rounded-2xl border-2 px-4 py-3 text-left transition-all cursor-pointer ${styles.card}`}
                >
                  <div>
                    <p className="text-sm font-extrabold leading-tight">Plantel {p}</p>
                    <p className={`text-[11px] mt-0.5 ${styles.sub}`}>{groupSummary}</p>
                  </div>
                  <span
                    className={`rounded-xl px-3 py-1 text-sm font-black ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-white border border-slate-200 text-slate-800'
                    }`}
                  >
                    {countByPlantel[p] || 0}
                  </span>
                </button>
              );
            })}
        </div>
      </div>

      {/* KPIs clicables para filtrar directamente la lista */}
      <div
        className={`grid grid-cols-2 ${
          isFirstCommunion ? 'lg:grid-cols-4' : 'sm:grid-cols-3 lg:grid-cols-5'
        } gap-3`}
      >
        <button
          type="button"
          onClick={() => handleSelectKpiFilter('Todos')}
          className={`rounded-2xl bg-white border p-4 shadow-sm text-left transition-all cursor-pointer hover:shadow-md ${
            statusFilter === 'Todos'
              ? 'border-indigo-500 ring-2 ring-indigo-500/25'
              : 'border-slate-200 hover:border-indigo-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Total registrados</span>
            <Users className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-1">{stats.total}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {plantelFilter === 'Todos' ? 'Todos los planteles' : `Plantel ${plantelFilter}`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleSelectKpiFilter('ready')}
          className={`rounded-2xl bg-emerald-50/70 border p-4 shadow-sm text-left transition-all cursor-pointer hover:shadow-md ${
            statusFilter === 'ready'
              ? 'border-emerald-600 ring-2 ring-emerald-500/30'
              : 'border-emerald-200 hover:border-emerald-400'
          }`}
        >
          <div className="flex items-center justify-between text-emerald-700 text-xs font-bold">
            <span>Listos y pagados</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-emerald-800 mt-1">{stats.ready}</p>
          <p className="text-[11px] text-emerald-700/80 mt-0.5">
            {statusFilter === 'ready' ? 'Mostrando solo estos ✓' : 'Clic para ver lista'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleSelectKpiFilter('pending_payment')}
          className={`rounded-2xl bg-amber-50/70 border p-4 shadow-sm text-left transition-all cursor-pointer hover:shadow-md ${
            statusFilter === 'pending_payment'
              ? 'border-amber-600 ring-2 ring-amber-500/30'
              : 'border-amber-200 hover:border-amber-400'
          }`}
        >
          <div className="flex items-center justify-between text-amber-800 text-xs font-bold">
            <span>Papeles OK · Falta pago</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="text-2xl font-black text-amber-900 mt-1">{stats.pendingPayment}</p>
          <p className="text-[11px] text-amber-800/80 mt-0.5">
            {statusFilter === 'pending_payment' ? 'Mostrando solo estos ✓' : 'Clic para ver lista'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleSelectKpiFilter('missing_docs')}
          className={`rounded-2xl bg-rose-50/70 border p-4 shadow-sm text-left transition-all cursor-pointer hover:shadow-md ${
            statusFilter === 'missing_docs'
              ? 'border-rose-600 ring-2 ring-rose-500/30'
              : 'border-rose-200 hover:border-rose-400'
          }`}
        >
          <div className="flex items-center justify-between text-rose-700 text-xs font-bold">
            <span>Faltan documentos</span>
            <AlertCircle className="h-4 w-4 text-rose-600" />
          </div>
          <p className="text-2xl font-black text-rose-800 mt-1">{stats.missingDocs}</p>
          <p className="text-[11px] text-rose-700/80 mt-0.5">
            {statusFilter === 'missing_docs' ? 'Mostrando faltantes ✓' : 'Clic para ver faltantes'}
          </p>
        </button>

        {!isFirstCommunion && (
          <button
            type="button"
            onClick={() => handleSelectKpiFilter('slip_delivered_all')}
            className={`rounded-2xl bg-sky-50/70 border p-4 shadow-sm text-left transition-all cursor-pointer hover:shadow-md col-span-2 sm:col-span-1 ${
              statusFilter === 'slip_delivered_all'
                ? 'border-sky-600 ring-2 ring-sky-500/30'
                : 'border-sky-200 hover:border-sky-400'
            }`}
          >
            <div className="flex items-center justify-between text-sky-800 text-xs font-bold">
              <span>Papeletas entregadas</span>
              <Receipt className="h-4 w-4 text-sky-600" />
            </div>
            <p className="text-2xl font-black text-sky-900 mt-1">{stats.slipDelivered}</p>
            <p className="text-[11px] text-sky-800/80 mt-0.5">
              {statusFilter === 'slip_delivered_all'
                ? 'Mostrando solo estos ✓'
                : 'Incluye pagos confirmados'}
            </p>
          </button>
        )}
      </div>

      {/* Barra de filtros y acciones */}
      <div className="rounded-3xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1A235A] hover:bg-[#2B3890] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {isFirstCommunion ? 'Nuevo niño(a)' : 'Nuevo alumno'}
            </button>

            <button
              type="button"
              onClick={handlePrintBySalon}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-3 py-2 text-xs font-bold text-indigo-900 transition-colors cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Listas por salón (PDF)
            </button>

            <button
              type="button"
              onClick={handlePrintMissingReport}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-900 transition-colors cursor-pointer"
            >
              <AlertCircle className="h-3.5 w-3.5" />
              Faltantes (PDF)
            </button>

            {!isFirstCommunion && (
              <button
                type="button"
                onClick={() => setBatchSlipOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 px-3 py-2 text-xs font-extrabold text-sky-900 transition-colors cursor-pointer"
                title="Imprimir papeletas de pago prellenadas en bloque"
              >
                <Receipt className="h-3.5 w-3.5" />
                Papeletas en bloque (PDF)
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                exportConfirmationsCsv(
                  filteredRecords,
                  `${sacramentTitle.replace(/\s+/g, '_')}_${plantelFilter}_${new Date()
                    .toISOString()
                    .slice(0, 10)}.csv`,
                  subTab
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-900 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Exportar CSV
            </button>

            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
              title={`Importar registros de ${sacramentTitle} desde un archivo CSV`}
            >
              <Upload className="h-3.5 w-3.5" />
              Importar CSV
            </button>
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleImportCsvFile}
              className="hidden"
            />
          </div>

          {missingBaseKennedyCount > 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSyncKennedyBase}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 px-3 py-2 text-xs font-bold text-amber-900 transition-colors cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${seeding ? 'animate-spin' : ''}`} />
              Cargar {missingBaseKennedyCount} faltantes de Excel Kennedy
            </button>
          )}
        </div>

        {/* Filtros */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Buscar ${childSingular}, papá, padrino o tel...`}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-xs font-medium text-slate-800 focus:bg-white focus:border-indigo-400 focus:outline-none"
            />
          </div>

          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-bold text-slate-700 focus:bg-white focus:border-indigo-400 focus:outline-none"
          >
            <option value="Todos">Todos los grupos</option>
            {availableGroups.map((g) => (
              <option key={g} value={g}>
                {g === 'Extemporáneo' ? 'Extemporáneo' : `Grupo ${g}`}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-bold text-slate-700 focus:bg-white focus:border-indigo-400 focus:outline-none"
          >
            <option value="Todos">Todos los estatus</option>
            <option value="ready">🟢 Listos y pagados</option>
            <option value="pending_payment">🟡 Papeles OK · Falta pago</option>
            <option value="missing_docs">🔴 Faltan documentos</option>
            {!isFirstCommunion && (
              <>
                <option value="slip_delivered_all">🧾 Con papeleta entregada (todos)</option>
                <option value="slip_delivered">🧾 Papeleta entregada (sin pagar)</option>
              </>
            )}
          </select>
        </div>
      </div>

      {/* Lista de expedientes */}
      <div
        ref={listSectionRef}
        className="rounded-3xl bg-white border border-slate-200 shadow-sm overflow-hidden scroll-mt-24"
      >
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-slate-700">
            Mostrando <span className="text-indigo-700">{filteredRecords.length}</span> de{' '}
            {scopedRecords.length} expedientes · {sacramentTitle}
          </p>
          <p className="text-[11px] text-slate-500">
            Tip: haz clic directo en cualquier casilla (
            {isFirstCommunion
              ? 'Bautismo, Padrino, Pago confirmado'
              : 'Bautismo, 1ª Com., Padrino, Papeleta, Pagó'}
            ) para actualizar al instante.
          </p>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Cargando expedientes de {sacramentTitle}...
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-bold text-slate-700">
              No hay registros en {sacramentTitle} con los filtros seleccionados.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Puedes agregar el primer registro con el botón &quot;
              {isFirstCommunion ? 'Nuevo niño(a)' : 'Nuevo alumno'}&quot; o importar un archivo CSV.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredRecords.map((rec, index) => {
              const ev = evaluateConfirmationStatus(rec);
              const isMarried = rec.sponsorMaritalStatus === 'Casado/a';
              const waUrl = buildWhatsAppReminderUrl(rec);

              return (
                <div
                  key={rec.id}
                  className="p-4 hover:bg-slate-50/70 transition-colors flex flex-col gap-3"
                >
                  {/* Fila superior */}
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <span className="h-7 w-7 rounded-lg bg-slate-100 text-slate-600 text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-extrabold text-slate-900">
                            {getFullStudentName(rec)}
                          </h3>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${getPlantelBadgeCls(
                              rec.plantel
                            )}`}
                          >
                            {rec.plantel} · {rec.gradeGroup}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${ev.badgeCls}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${ev.dotCls}`} />
                            {ev.label}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1 mt-1.5 text-xs text-slate-600">
                          <div className="truncate">
                            <span className="font-bold text-slate-700">Papá/Mamá:</span>{' '}
                            {rec.parentName ? (
                              <span>{rec.parentName}</span>
                            ) : (
                              <span className="text-rose-600 italic">Sin capturar</span>
                            )}
                            {rec.contactPhone ? (
                              <span className="ml-1.5 text-slate-500 font-mono text-[11px]">
                                · {rec.contactPhone}
                              </span>
                            ) : (
                              <span className="ml-1.5 text-rose-600 text-[11px] font-semibold">
                                · Sin tel.
                              </span>
                            )}
                          </div>

                          <div className="truncate">
                            <span className="font-bold text-slate-700">Padrino/Madrina:</span>{' '}
                            {rec.sponsorName ? (
                              <span>{rec.sponsorName}</span>
                            ) : (
                              <span className="text-rose-600 italic">Sin capturar</span>
                            )}
                            <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                              {rec.sponsorMaritalStatus || 'Soltero/a'}
                            </span>
                          </div>
                        </div>

                        {ev.missingDocs.length > 0 && (
                          <p className="text-[11px] font-semibold text-rose-700 mt-1">
                            Falta: {ev.missingDocs.join(' · ')}
                          </p>
                        )}
                        {rec.notes && (
                          <p className="text-[11px] text-slate-500 italic mt-0.5">
                            Nota: {rec.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Acciones por fila */}
                    <div className="flex items-center gap-1.5 shrink-0 self-end lg:self-start">
                      {!isFirstCommunion && (
                        <button
                          type="button"
                          onClick={() => handlePrintSingleSlip(rec)}
                          className="inline-flex items-center gap-1 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 px-2.5 py-1.5 text-[11px] font-bold text-sky-900 transition-colors cursor-pointer"
                          title="Imprimir Papeleta de Pago prellenada de este alumno"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          Papeleta
                        </button>
                      )}

                      {waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 transition-colors"
                          title="Enviar recordatorio por WhatsApp al papá/mamá con los faltantes exactos"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp
                        </a>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 rounded-xl bg-slate-100 border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 cursor-not-allowed"
                          title="Agrega el teléfono de 10 dígitos para enviar WhatsApp"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Sin tel.
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => handleOpenEdit(rec)}
                        className="rounded-xl border border-slate-200 bg-white hover:bg-slate-100 p-1.5 text-slate-600 transition-colors cursor-pointer"
                        title="Editar expediente"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(rec)}
                        className="rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 p-1.5 text-slate-500 transition-colors cursor-pointer"
                        title="Eliminar expediente"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Fila inferior: checklist rápido de 1 clic */}
                  <div className="flex flex-wrap items-center gap-1.5 pl-0 lg:pl-10">
                    <QuickCheckPill
                      label="Acta de Bautismo"
                      checked={Boolean(rec.hasBaptism)}
                      onClick={() => handleToggleField(rec, 'hasBaptism')}
                    />
                    {!isFirstCommunion && (
                      <QuickCheckPill
                        label="1ª Comunión"
                        checked={Boolean(rec.hasFirstCommunion)}
                        onClick={() => handleToggleField(rec, 'hasFirstCommunion')}
                      />
                    )}
                    <QuickCheckPill
                      label="Conf. Padrino"
                      checked={Boolean(rec.hasSponsorConfirmation)}
                      onClick={() => handleToggleField(rec, 'hasSponsorConfirmation')}
                    />
                    {isMarried ? (
                      <QuickCheckPill
                        label="Matrimonio Padrino"
                        checked={Boolean(rec.hasSponsorMarriage)}
                        onClick={() => handleToggleField(rec, 'hasSponsorMarriage')}
                      />
                    ) : (
                      <span
                        className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-400"
                        title="Padrino soltero: no requiere acta de matrimonio"
                      >
                        Matrimonio: No aplica
                      </span>
                    )}

                    <span className="h-4 w-px bg-slate-200 mx-1 hidden sm:inline-block" />

                    {!isFirstCommunion && (
                      <QuickCheckPill
                        label="Papeleta entregada"
                        checked={Boolean(rec.paymentSlipDelivered)}
                        tone="sky"
                        onClick={() => handleToggleField(rec, 'paymentSlipDelivered')}
                      />
                    )}
                    <QuickCheckPill
                      label="Pago confirmado"
                      checked={Boolean(rec.paid)}
                      tone="emerald"
                      onClick={() => handleToggleField(rec, 'paid')}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <SacramentSlipsModal
        open={batchSlipOpen && !isFirstCommunion}
        onClose={() => setBatchSlipOpen(false)}
        batchSlipScope={batchSlipScope}
        setBatchSlipScope={setBatchSlipScope}
        batchSlipLayout={batchSlipLayout}
        setBatchSlipLayout={setBatchSlipLayout}
        batchMarkDelivered={batchMarkDelivered}
        setBatchMarkDelivered={setBatchMarkDelivered}
        batchMarking={batchMarking}
        batchSlipCandidates={batchSlipCandidates}
        plantelFilter={plantelFilter}
        groupFilter={groupFilter}
        onConfirm={handleConfirmBatchSlips}
      />

      <SacramentRecordModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        formState={formState}
        setFormState={setFormState}
        restrictedPlantel={restrictedPlantel}
        saving={saving}
        onSubmit={handleSaveForm}
      />
    </div>
  );
}

function QuickCheckPill({ label, checked, onClick, tone = 'indigo' }) {
  const checkedStyles =
    tone === 'emerald'
      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
      : tone === 'sky'
      ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
      : 'bg-indigo-600 text-white border-indigo-600 shadow-xs';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-all cursor-pointer ${
        checked
          ? checkedStyles
          : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
      }`}
    >
      <span
        className={`h-3.5 w-3.5 rounded flex items-center justify-center ${
          checked ? 'bg-white/25 text-white' : 'border border-slate-300 bg-slate-50'
        }`}
      >
        {checked && <Check className="h-2.5 w-2.5 stroke-[3]" />}
      </span>
      {label}
    </button>
  );
}
