import React, { useEffect, useState } from 'react';
import { ShieldCheck, Lock, XCircle } from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import { AccessPassCard } from '../common/AccessPassCard';
import { registrationService } from '../../services/registrationService';

export function PublicPassViewerView({ regId }) {
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!regId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    registrationService
      .getRegistrationById(regId)
      .then((res) => setRecord(res))
      .catch(() => setRecord(null))
      .finally(() => setLoading(false));
  }, [regId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-2">
            <LogoImage type="esfer" className="h-7 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-7 w-auto" />
          </div>
          <div className="h-10 w-10 rounded-full border-4 border-pastoral/20 border-t-pastoral animate-spin mx-auto" />
          <h1 className="text-lg font-black text-slate-900">Cargando tu Pase de Acceso...</h1>
        </div>
      </div>
    );
  }

  if (!record) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-black text-slate-900">Pase no encontrado</h1>
          <p className="text-sm text-slate-600">
            El enlace no corresponde a un pase activo. Verifica con el Departamento de Pastoral.
          </p>
        </div>
      </div>
    );
  }

  if (record.approvalStatus === 'pending') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-amber-200 p-8 shadow-soft text-center space-y-4">
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-2">
            <LogoImage type="esfer" className="h-7 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-7 w-auto" />
          </div>
          <div className="h-12 w-12 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-black text-slate-900">Solicitud en revisión</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Hola <strong>{record.fullName}</strong>, tu solicitud (folio{' '}
            <strong className="font-mono">{record.passCode}</strong>) aún está pendiente de
            aprobación por el Departamento de Pastoral. Cuando sea aprobada, aquí aparecerá tu pase
            listo para descargar.
          </p>
        </div>
      </div>
    );
  }

  if (record.approvalStatus === 'rejected') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-rose-200 p-8 shadow-soft text-center space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <XCircle className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-black text-slate-900">Solicitud no aprobada</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Esta solicitud de pase no fue aprobada. Si consideras que es un error, comunícate con el
            Departamento de Pastoral de ESFER Salesianos.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#141D4F] via-[#2B3890] to-[#3B4EC0] py-8 px-4">
      <div className="max-w-lg mx-auto rounded-3xl bg-white p-6 sm:p-8 shadow-2xl text-center space-y-5">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 text-emerald-800 px-3 py-1 text-[11px] font-black uppercase">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Pase de Acceso Aprobado</span>
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900">{record.fullName}</h1>
          <p className="text-xs text-slate-500">
            Guarda esta imagen en tu celular o imprímela en casa para mostrarla junto con tu INE en
            la entrada.
          </p>
        </div>

        <AccessPassCard record={record} eventTitle={record.eventTitle || ''} />
      </div>
    </div>
  );
}
