import React from 'react';
import { LogoImage } from '../common/LogoImage';
import { AGUINALDO_ACTUAL } from '../../constants/config';
import { buildQrImageUrl } from '../../services/evaluationService';

/**
 * Cartel imprimible tamaño Carta (1 página) con Código QR para pegar en auditorios,
 * salones o puertas del templo.
 * Soporta dos modos visuales diferenciados:
 * - 'evaluation' (azul institucional + acento dorado)
 * - 'registration' (verde esmeralda + textos claros de inscripción)
 */
export function PrintableQrPoster({ poster }) {
  if (!poster) return null;

  const {
    mode = 'evaluation',
    eventTitle,
    eventDate,
    plantel,
    url,
    audienceLabel = '',
    audiences = [],
    maxCapacity = 0,
    deadline = '',
  } = poster;

  const isRegistration = mode === 'registration';
  const qrSrc = buildQrImageUrl(url, 420);

  return (
    <div
      className="print-only bg-white text-slate-900 p-6 max-w-[760px] mx-auto"
      style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
    >
      <div
        className={`rounded-[28px] border-4 p-7 text-center space-y-5 ${
          isRegistration ? 'border-[#059669]' : 'border-[#2B3890]'
        }`}
      >
        {/* Logos institucionales */}
        <div className="flex items-center justify-between border-b-2 border-slate-200 pb-4">
          <LogoImage type="esfer" className="h-14 w-auto object-contain" />
          <div className="px-3">
            <div
              className={`text-xs font-black uppercase tracking-widest ${
                isRegistration ? 'text-[#047857]' : 'text-[#2B3890]'
              }`}
            >
              ESFER Salesianos Chihuahua
            </div>
            <div className="text-[11px] font-bold text-slate-500">
              Departamento de Pastoral
            </div>
          </div>
          <LogoImage type="pastoral" className="h-14 w-auto object-contain" />
        </div>

        {/* Título llamativo */}
        <div className="space-y-2 pt-1">
          <div
            className={`inline-block rounded-full px-5 py-1 text-xs font-black uppercase tracking-widest ${
              isRegistration
                ? 'bg-[#D1FAE5] text-[#065F46] border border-[#6EE7B7]'
                : 'bg-[#FBB03B] text-[#1A235A]'
            }`}
          >
            {isRegistration ? '¡Regístrate y participa!' : '¡Tu opinión es muy importante!'}
          </div>
          <h1
            className={`text-3xl font-black leading-tight ${
              isRegistration ? 'text-[#064E3B]' : 'text-[#1A235A]'
            }`}
          >
            {isRegistration ? 'INSCRÍBETE A ESTA ACTIVIDAD' : 'EVALÚA ESTA EXPERIENCIA'}
          </h1>
          <div
            className={`text-xl font-extrabold pt-1 ${
              isRegistration ? 'text-[#047857]' : 'text-[#2B3890]'
            }`}
          >
            {eventTitle}
          </div>
          <div className="text-xs font-bold text-slate-600">
            Plantel {plantel || 'General'}
            {eventDate ? ` · ${eventDate}` : ''}
          </div>
          {isRegistration ? (
            <div className="pt-1 flex flex-wrap justify-center gap-2">
              <span className="inline-block rounded-full bg-[#059669] text-white px-4 py-1 text-xs font-extrabold">
                {maxCapacity > 0
                  ? `Cupo limitado: ${maxCapacity} lugares`
                  : 'Registro de Participantes Abierto'}
              </span>
              {deadline && (
                <span className="inline-block rounded-full bg-slate-100 text-slate-700 border border-slate-300 px-3.5 py-1 text-xs font-bold">
                  Cierre: {deadline}
                </span>
              )}
            </div>
          ) : audienceLabel ? (
            <div className="pt-1">
              <span className="inline-block rounded-full bg-[#2B3890] text-white px-4 py-1 text-xs font-extrabold">
                Perfil: {audienceLabel}
              </span>
            </div>
          ) : audiences.length > 1 ? (
            <div className="text-xs font-semibold text-slate-500 pt-1">
              Disponible para: {audiences.join(' · ')}
            </div>
          ) : null}
        </div>

        {/* Código QR grande centrado */}
        <div className="flex justify-center py-2">
          <div
            className={`rounded-3xl border-4 bg-white p-5 shadow-md inline-block ${
              isRegistration ? 'border-[#065F46]' : 'border-[#1A235A]'
            }`}
          >
            <img
              src={qrSrc}
              alt={isRegistration ? 'Código QR de inscripción' : 'Código QR de evaluación'}
              className="h-72 w-72 object-contain mx-auto"
            />
          </div>
        </div>

        {/* Instrucciones en 3 pasos */}
        <div className="grid grid-cols-3 gap-3 pt-1 text-center">
          <div
            className={`rounded-2xl border p-3 ${
              isRegistration
                ? 'bg-emerald-50/60 border-emerald-200'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div
              className={`text-lg font-black ${
                isRegistration ? 'text-[#059669]' : 'text-[#2B3890]'
              }`}
            >
              1
            </div>
            <div className="text-xs font-bold text-slate-800">Abre la cámara</div>
            <div className="text-[11px] text-slate-500">de tu celular</div>
          </div>
          <div
            className={`rounded-2xl border p-3 ${
              isRegistration
                ? 'bg-emerald-50/60 border-emerald-200'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div
              className={`text-lg font-black ${
                isRegistration ? 'text-[#059669]' : 'text-[#2B3890]'
              }`}
            >
              2
            </div>
            <div className="text-xs font-bold text-slate-800">Escanea el QR</div>
            <div className="text-[11px] text-slate-500">sin iniciar sesión</div>
          </div>
          <div
            className={`rounded-2xl border p-3 ${
              isRegistration
                ? 'bg-emerald-50/60 border-emerald-200'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div
              className={`text-lg font-black ${
                isRegistration ? 'text-[#059669]' : 'text-[#2B3890]'
              }`}
            >
              3
            </div>
            <div className="text-xs font-bold text-slate-800">
              {isRegistration ? 'Registra tus datos' : 'Responde rápido'}
            </div>
            <div className="text-[11px] text-slate-500">
              {isRegistration ? 'toma menos de 1 min' : 'toma menos de 2 min'}
            </div>
          </div>
        </div>

        {/* Pie */}
        <div className="border-t border-slate-200 pt-3 space-y-1">
          <div className="text-[10px] font-semibold text-slate-400 break-all">{url}</div>
          <div
            className={`text-xs font-bold italic ${
              isRegistration ? 'text-[#065F46]' : 'text-[#1A235A]'
            }`}
          >
            «{AGUINALDO_ACTUAL.title}» · {AGUINALDO_ACTUAL.motto}
          </div>
        </div>
      </div>
    </div>
  );
}
