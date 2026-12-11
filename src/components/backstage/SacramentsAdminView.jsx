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
  SPONSOR_MARITAL_OPTIONS,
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

function escapeHtml(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function openPrintableWindow(title, htmlBody) {
  const win = window.open('', '_blank', 'width=980,height=760');
  if (!win) return false;
  win.document.open();
  win.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 24px;
      background: #fff;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 2px solid #1A235A;
      padding-bottom: 10px;
      margin-bottom: 18px;
    }
    .header h1 {
      margin: 0;
      font-size: 18px;
      color: #1A235A;
    }
    .header p {
      margin: 3px 0 0;
      font-size: 11px;
      color: #475569;
    }
    .meta {
      text-align: right;
      font-size: 11px;
      color: #475569;
    }
    .group-block {
      margin-bottom: 22px;
      page-break-inside: avoid;
    }
    .group-title {
      background: #1A235A;
      color: #fff;
      padding: 6px 10px;
      font-size: 13px;
      font-weight: 700;
      border-radius: 6px 6px 0 0;
      display: flex;
      justify-content: space-between;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 6px 8px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #f1f5f9;
      color: #1e293b;
      font-weight: 700;
      font-size: 10px;
      text-transform: uppercase;
    }
    tr:nth-child(even) td { background: #f8fafc; }
    .badge {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
    }
    .b-ok { background: #dcfce7; color: #166534; }
    .b-pay { background: #fef3c7; color: #92400e; }
    .b-miss { background: #ffe4e6; color: #9f1239; }
    .footer {
      margin-top: 24px;
      border-top: 1px solid #e2e8f0;
      padding-top: 8px;
      font-size: 10px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body { padding: 10mm; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:14px;text-align:right;">
    <button onclick="window.print()" style="background:#1A235A;color:#fff;border:none;padding:8px 16px;border-radius:8px;font-weight:700;cursor:pointer;">
      Imprimir / Guardar PDF
    </button>
  </div>
  ${htmlBody}
  <div class="footer">
    <span>Departamento de Pastoral · ESFER Salesianos</span>
    <span>Generado: ${new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' })}</span>
  </div>
</body>
</html>`);
  win.document.close();
  return true;
}

function getPlantelButtonStyles(plantel, isActive) {
  if (plantel === 'Kennedy') {
    return isActive
      ? {
          card: 'bg-indigo-600 border-indigo-600 text-white shadow-md',
          sub: 'text-white/85',
        }
      : {
          card: 'bg-indigo-50/50 border-indigo-200/80 text-indigo-950 hover:border-indigo-400 hover:bg-indigo-50',
          sub: 'text-indigo-700/80',
        };
  }
  if (plantel === 'Glandorff') {
    return isActive
      ? {
          card: 'bg-amber-600 border-amber-600 text-white shadow-md',
          sub: 'text-white/85',
        }
      : {
          card: 'bg-amber-50/60 border-amber-200/90 text-amber-950 hover:border-amber-400 hover:bg-amber-50',
          sub: 'text-amber-800/80',
        };
  }
  return isActive
    ? {
        card: 'bg-teal-600 border-teal-600 text-white shadow-md',
        sub: 'text-white/85',
      }
    : {
        card: 'bg-teal-50/50 border-teal-200/80 text-teal-950 hover:border-teal-400 hover:bg-teal-50',
        sub: 'text-teal-700/80',
      };
}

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

    const grouped = new Map();
    filteredRecords.forEach((r) => {
      const key = `${r.plantel || activePlanteles[0]} · ${r.gradeGroup || 'Sin grupo'}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(r);
    });

    const blocksHtml = Array.from(grouped.entries())
      .map(([groupLabel, list]) => {
        const rowsHtml = list
          .map((rec, idx) => {
            const ev = evaluateConfirmationStatus(rec);
            const badgeClass =
              ev.status === 'ready' ? 'b-ok' : ev.status === 'pending_payment' ? 'b-pay' : 'b-miss';
            const missingNote =
              ev.missingDocs.length > 0
                ? `<div style="font-size:9px;color:#9f1239;margin-top:2px;">Falta: ${escapeHtml(ev.missingDocs.join(', '))}</div>`
                : '';
            return `<tr>
              <td style="text-align:center;width:30px;">${idx + 1}</td>
              <td><strong>${escapeHtml(getFullStudentName(rec))}</strong></td>
              <td>${escapeHtml(rec.sponsorName || '—')}<div style="font-size:9px;color:#64748b;">${escapeHtml(rec.sponsorMaritalStatus || '')}</div></td>
              <td>${escapeHtml(rec.parentName || '—')}</td>
              <td style="white-space:nowrap;">${escapeHtml(rec.contactPhone || '—')}</td>
              <td><span class="badge ${badgeClass}">${escapeHtml(ev.shortLabel)}</span>${missingNote}</td>
            </tr>`;
          })
          .join('');

        return `<div class="group-block">
          <div class="group-title">
            <span>${escapeHtml(sacramentTitle)} · ${escapeHtml(groupLabel)}</span>
            <span>${list.length} ${list.length === 1 ? childSingular : isFirstCommunion ? 'niños' : 'alumnos'}</span>
          </div>
          <table>
            <thead>
              <tr>
                <th>No.</th>
                <th>${escapeHtml(childCap)}</th>
                <th>Padrino / Madrina</th>
                <th>Papá / Mamá</th>
                <th>Teléfono</th>
                <th>Estatus</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>`;
      })
      .join('');

    const htmlBody = `
      <div class="header">
        <div>
          <h1>Listas por Salón · ${escapeHtml(sacramentTitle)}</h1>
          <p>Departamento de Pastoral · ESFER Salesianos</p>
        </div>
        <div class="meta">
          <div><strong>Plantel:</strong> ${escapeHtml(plantelFilter)}</div>
          <div><strong>Total listado:</strong> ${filteredRecords.length}</div>
        </div>
      </div>
      ${blocksHtml}
    `;

    const opened = openPrintableWindow(`Listas por Salón - ${sacramentTitle}`, htmlBody);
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

    const rowsHtml = pendingList
      .map((rec, idx) => {
        const ev = evaluateConfirmationStatus(rec);
        const pendingItems = [...ev.missingDocs];
        if (!rec.paid) {
          if (isFirstCommunion) {
            pendingItems.push('Confirmar pago');
          } else {
            pendingItems.push(
              rec.paymentSlipDelivered ? 'Confirmar pago (papeleta entregada)' : 'Papeleta y pago'
            );
          }
        }
        if (ev.warnings.length > 0) {
          ev.warnings.forEach((w) => pendingItems.push(`Dato faltante: ${w}`));
        }

        return `<tr>
          <td style="text-align:center;width:30px;">${idx + 1}</td>
          <td><strong>${escapeHtml(getFullStudentName(rec))}</strong><div style="font-size:9px;color:#64748b;">${escapeHtml(rec.plantel)} · ${escapeHtml(rec.gradeGroup)}</div></td>
          <td>${escapeHtml(rec.parentName || '—')}</td>
          <td style="white-space:nowrap;">${escapeHtml(rec.contactPhone || 'Sin teléfono')}</td>
          <td style="color:#9f1239;font-weight:600;">${escapeHtml(pendingItems.join(' · '))}</td>
        </tr>`;
      })
      .join('');

    const htmlBody = `
      <div class="header">
        <div>
          <h1>Reporte de Faltantes · ${escapeHtml(sacramentTitle)}</h1>
          <p>${
            isFirstCommunion
              ? 'Documentos pendientes y pagos por confirmar'
              : 'Documentos pendientes, papeletas y pagos por confirmar'
          }</p>
        </div>
        <div class="meta">
          <div><strong>Plantel:</strong> ${escapeHtml(plantelFilter)}</div>
          <div><strong>Pendientes:</strong> ${pendingList.length}</div>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th>No.</th>
            <th>${escapeHtml(childCap)} / Grupo</th>
            <th>Papá / Mamá</th>
            <th>Teléfono</th>
            <th>Pendientes</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;

    const opened = openPrintableWindow(`Reporte de Faltantes - ${sacramentTitle}`, htmlBody);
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

      {/* Modal Imprimir Papeletas en Bloque (solo Confirmaciones) */}
      {batchSlipOpen && !isFirstCommunion && (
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
                onClick={() => setBatchSlipOpen(false)}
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
                {[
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
                ].map((opt) => (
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
                    <p className="text-xs font-extrabold text-slate-900">
                      2 copias por alumno
                    </p>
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
                    <p className="text-xs font-extrabold text-slate-900">
                      2 alumnos por hoja
                    </p>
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
                  onClick={() => setBatchSlipOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={batchMarking || (batchSlipCandidates[batchSlipScope] || []).length === 0}
                  onClick={handleConfirmBatchSlips}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1A235A] hover:bg-[#2B3890] px-5 py-2 text-xs font-extrabold text-white shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  {batchMarking
                    ? 'Generando...'
                    : `Generar ${(batchSlipCandidates[batchSlipScope] || []).length} papeleta${
                        (batchSlipCandidates[batchSlipScope] || []).length === 1 ? '' : 's'
                      } (PDF)`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Crear / Editar Expediente */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm border-b border-slate-100 px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-indigo-700" />
                <h2 className="text-base font-extrabold text-slate-900">
                  {formState.id
                    ? `Editar expediente · ${modalIsFirstCommunion ? 'Primera Comunión' : 'Confirmación'}`
                    : modalIsFirstCommunion
                    ? 'Nuevo niño(a) · Primeras Comuniones'
                    : 'Nuevo alumno · Confirmaciones'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-5 space-y-5">
              {/* 1. Datos del niño / alumno */}
              <div className="space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-indigo-800">
                  1. Datos del {modalIsFirstCommunion ? 'niño(a)' : 'alumno'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nombre(s) del {modalIsFirstCommunion ? 'niño(a)' : 'alumno'} *
                    </label>
                    <input
                      type="text"
                      required
                      value={formState.firstName}
                      onChange={(e) => setFormState((s) => ({ ...s, firstName: e.target.value }))}
                      placeholder="Ej. María José"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Apellidos *
                    </label>
                    <input
                      type="text"
                      required
                      value={formState.lastName}
                      onChange={(e) => setFormState((s) => ({ ...s, lastName: e.target.value }))}
                      placeholder="Ej. Pizarro Tarín"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Plantel</label>
                    <div className="grid grid-cols-2 gap-2">
                      {modalPlanteles.map((p) => {
                        const selected = formState.plantel === p;
                        const locked = Boolean(restrictedPlantel && restrictedPlantel !== p);
                        const styles = getPlantelButtonStyles(p, selected);
                        return (
                          <button
                            key={p}
                            type="button"
                            disabled={locked}
                            onClick={() => setFormState((s) => ({ ...s, plantel: p }))}
                            className={`rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition-all disabled:opacity-40 cursor-pointer ${
                              selected
                                ? styles.card
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                            }`}
                          >
                            Plantel {p}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Grupo {modalIsFirstCommunion ? '(o Extemporáneo / Otro)' : ''}
                    </label>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {modalGroups.map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setFormState((s) => ({ ...s, gradeGroup: g }))}
                          className={`rounded-lg px-2.5 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                            formState.gradeGroup === g
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {g}
                        </button>
                      ))}
                      <input
                        type="text"
                        value={formState.gradeGroup}
                        onChange={(e) => setFormState((s) => ({ ...s, gradeGroup: e.target.value }))}
                        placeholder={modalIsFirstCommunion ? 'Otro (ej. 4°A)' : 'Otro'}
                        className="w-28 rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-bold text-slate-800 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(formState.hasBaptism)}
                      onChange={(e) => setFormState((s) => ({ ...s, hasBaptism: e.target.checked }))}
                      className="rounded text-indigo-600"
                    />
                    Entregó Acta de Bautismo
                  </label>
                  {!modalIsFirstCommunion && (
                    <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(formState.hasFirstCommunion)}
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, hasFirstCommunion: e.target.checked }))
                        }
                        className="rounded text-indigo-600"
                      />
                      Entregó Boleta de Primera Comunión
                    </label>
                  )}
                </div>
              </div>

              {/* 2. Familia */}
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-black uppercase tracking-wider text-indigo-800">
                  2. Papá / Mamá y contacto
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nombre de Papá o Mamá
                    </label>
                    <input
                      type="text"
                      value={formState.parentName}
                      onChange={(e) => setFormState((s) => ({ ...s, parentName: e.target.value }))}
                      placeholder="Nombre completo"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Teléfono de contacto (10 dígitos)
                    </label>
                    <input
                      type="tel"
                      value={formState.contactPhone}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          contactPhone: cleanPhoneDigits(e.target.value),
                        }))
                      }
                      placeholder="6141234567"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Padrino / Madrina */}
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-black uppercase tracking-wider text-indigo-800">
                  3. Padrino o Madrina
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nombre completo del Padrino / Madrina
                    </label>
                    <input
                      type="text"
                      value={formState.sponsorName}
                      onChange={(e) => setFormState((s) => ({ ...s, sponsorName: e.target.value }))}
                      placeholder="Nombre y apellidos"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Estado civil
                    </label>
                    <select
                      value={formState.sponsorMaritalStatus}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormState((s) => ({
                          ...s,
                          sponsorMaritalStatus: val,
                          hasSponsorMarriage: val === 'Casado/a' ? s.hasSponsorMarriage : false,
                        }));
                      }}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:border-indigo-500 focus:outline-none"
                    >
                      {SPONSOR_MARITAL_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(formState.hasSponsorConfirmation)}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, hasSponsorConfirmation: e.target.checked }))
                      }
                      className="rounded text-indigo-600"
                    />
                    Entregó Boleta de Confirmación
                  </label>

                  {formState.sponsorMaritalStatus === 'Casado/a' ? (
                    <label className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs font-bold text-indigo-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(formState.hasSponsorMarriage)}
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, hasSponsorMarriage: e.target.checked }))
                        }
                        className="rounded text-indigo-600"
                      />
                      Entregó Acta de Matrimonio (requerida por ser casado/a)
                    </label>
                  ) : (
                    <span className="inline-flex items-center rounded-xl border border-dashed border-slate-200 px-3 py-2 text-xs text-slate-400">
                      Acta de Matrimonio: No aplica para soltero/a
                    </span>
                  )}
                </div>
              </div>

              {/* 4. Pago */}
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-black uppercase tracking-wider text-indigo-800">
                  {modalIsFirstCommunion ? '4. Confirmación de Pago' : '4. Papeleta y Pago'}
                </h3>
                <div className="flex flex-wrap gap-3">
                  {!modalIsFirstCommunion && (
                    <label className="inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(formState.paymentSlipDelivered)}
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, paymentSlipDelivered: e.target.checked }))
                        }
                        className="rounded text-sky-600"
                      />
                      Papeleta de pago entregada
                    </label>
                  )}
                  <label className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(formState.paid)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setFormState((s) => ({
                          ...s,
                          paid: checked,
                          paymentSlipDelivered: modalIsFirstCommunion
                            ? false
                            : checked
                            ? true
                            : s.paymentSlipDelivered,
                        }));
                      }}
                      className="rounded text-emerald-600"
                    />
                    Pago confirmado
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Notas / Observaciones (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={formState.notes}
                    onChange={(e) => setFormState((s) => ({ ...s, notes: e.target.value }))}
                    placeholder="Ej. Traerá acta original la próxima semana, extemporáneo de 4°B, etc."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Botones */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1A235A] hover:bg-[#2B3890] px-5 py-2 text-xs font-extrabold text-white shadow-sm disabled:opacity-60 cursor-pointer"
                >
                  <Check className="h-4 w-4" />
                  {saving
                    ? 'Guardando...'
                    : formState.id
                    ? 'Guardar cambios'
                    : modalIsFirstCommunion
                    ? 'Registrar niño(a)'
                    : 'Registrar alumno'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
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
