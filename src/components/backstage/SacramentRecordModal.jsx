import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ShieldCheck, X, Check } from 'lucide-react';
import {
  SACRAMENT_TYPES,
  SPONSOR_MARITAL_OPTIONS,
  getPlantelesForSacrament,
  getDefaultGroupsForSacrament,
  cleanPhoneDigits,
} from '../../services/sacramentsAdminService';

export function getPlantelButtonStyles(plantel, isActive) {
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

export function SacramentRecordModal({
  open,
  onClose,
  formState,
  setFormState,
  restrictedPlantel,
  saving,
  onSubmit,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  const modalPlanteles = getPlantelesForSacrament(formState.sacramentType);
  const modalIsFirstCommunion = formState.sacramentType === SACRAMENT_TYPES.PRIMERA_COMUNION;
  const modalGroups = getDefaultGroupsForSacrament(formState.sacramentType, formState.plantel);

  const modalContent = (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 bg-white/95 border-b border-slate-100 px-5 py-4 flex items-center justify-between">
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
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="flex-1 min-h-0 p-5 space-y-5 overflow-y-auto">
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
                <label className="block text-xs font-bold text-slate-700 mb-1">Apellidos *</label>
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
                <label className="block text-xs font-bold text-slate-700 mb-1">Estado civil</label>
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
              onClick={onClose}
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
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
