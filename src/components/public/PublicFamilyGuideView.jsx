import React from 'react';
import {
  BookOpen,
  Car,
  QrCode,
  ShieldCheck,
  Printer,
  HelpCircle,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Calendar,
  Lock,
  FileText,
} from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import {
  DEFAULT_TRANSPORT_SETTINGS,
  resolvePermitCampaign,
  buildTransportPermitLink,
} from '../../services/transportPermitService';
import { buildRegistrationLink } from '../../services/registrationService';
import { buildQrImageUrl } from '../../services/evaluationService';

function esc(s = '') {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function openFamilyGuidePrintWindow({ eventTitle, permDates, permitUrl, accessPassUrl }) {
  const origin = window.location.origin;
  const permitQr = buildQrImageUrl(permitUrl, 150);
  const passQr = accessPassUrl ? buildQrImageUrl(accessPassUrl, 150) : '';
  const w = window.open('', '_blank', 'width=860,height=980');
  if (!w) return;

  w.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Guía Rápida para Familias · ${esc(eventTitle)}</title>
  <style>
    @page { size: letter portrait; margin: 0.45in; }
    * { box-sizing: border-box; font-family: "Segoe UI", system-ui, sans-serif; }
    body { margin: 0; color: #1e293b; font-size: 11.5px; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #2B3890; padding-bottom: 10px; margin-bottom: 14px; }
    .hdr img { height: 44px; width: auto; object-fit: contain; }
    .hdr-mid { text-align: center; flex: 1; padding: 0 12px; }
    .hdr-mid .tag { font-size: 10px; font-weight: 800; color: #2B3890; text-transform: uppercase; letter-spacing: 0.06em; }
    .hdr-mid h1 { margin: 2px 0 0; font-size: 17px; font-weight: 900; color: #141D4F; }
    .sec { border: 1.5px solid #cbd5e1; border-radius: 14px; padding: 11px 14px; margin-bottom: 11px; page-break-inside: avoid; }
    .sec h2 { margin: 0 0 6px; font-size: 13px; font-weight: 900; color: #1A235A; display: flex; align-items: center; gap: 6px; }
    .num { display: inline-flex; width: 20px; height: 20px; border-radius: 6px; background: #2B3890; color: #fff; font-size: 11px; font-weight: 900; align-items: center; justify-content: center; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .grid3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin: 8px 0; }
    .box-blue { background: #EFF6FF; border: 1px solid #BFDBFE; border-radius: 10px; padding: 9px 11px; }
    .box-green { background: #ECFDF5; border: 1px solid #A7F3D0; border-radius: 10px; padding: 9px 11px; }
    .box-amber { background: #FFFBEB; border: 1px solid #FDE68A; border-radius: 10px; padding: 9px 11px; margin-top: 8px; }
    .box-gray { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 8px 10px; }
    .box-title { font-size: 11px; font-weight: 900; color: #0F172A; margin-bottom: 3px; text-transform: uppercase; }
    ol { margin: 4px 0 0; padding-left: 18px; }
    ol li { margin-bottom: 4px; }
    .qr-row { display: flex; justify-content: space-around; align-items: center; gap: 16px; margin-top: 8px; }
    .qr-card { display: flex; align-items: center; gap: 10px; background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 10px; padding: 8px 12px; flex: 1; }
    .qr-card img { width: 68px; height: 68px; object-fit: contain; }
    .url { font-family: Consolas, monospace; font-size: 9px; color: #2B3890; word-break: break-all; margin-top: 2px; }
    .foot { text-align: center; font-size: 10px; color: #64748b; margin-top: 8px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="hdr">
    <img src="${origin}/assets/logo-esfer.webp" alt="ESFER Salesianos" />
    <div class="hdr-mid">
      <div class="tag">Guía Rápida para Familias · ${esc(eventTitle)}</div>
      <h1>Permisos de Traslado y Pases de Acceso Digitales</h1>
    </div>
    <img src="${origin}/assets/logo-pastoral.webp" alt="Pastoral" />
  </div>

  <div class="sec">
    <h2><span class="num">1</span> ¿Cuál trámite necesito llenar?</h2>
    <div class="grid2">
      <div class="box-blue">
        <div class="box-title">Permiso de Traslado (Para alumnos)</div>
        Lo llena el <strong>padre, madre o tutor</strong> para autorizar cómo se traslada su hijo(a): <strong>Auto propio</strong>, <strong>Auto de compañero</strong> o <strong>Transporte escolar</strong> (y permanencia vespertina en fechas habilitadas).
      </div>
      <div class="box-green">
        <div class="box-title">Pase de Acceso (Para visitantes)</div>
        Lo llena cada <strong>papá, mamá, familiar o exalumno</strong> que asistirá como público a los eventos de ${esc(eventTitle)}. Genera un <strong>Pase Digital con foto y código QR</strong>.
      </div>
    </div>
  </div>

  <div class="sec">
    <h2><span class="num">2</span> Cómo tramitar el Permiso de Traslado (Triple Candado)</h2>
    <div class="grid3">
      <div class="box-gray">
        <div class="box-title">1. Foto de INE</div>
        Toma o sube foto de la INE del padre/madre que autoriza (uso exclusivo y confidencial de Pastoral).
      </div>
      <div class="box-gray">
        <div class="box-title">2. Firma en pantalla</div>
        Firma con tu dedo (o mouse) sobre la Carta Responsiva oficial de ESFER Salesianos.
      </div>
      <div class="box-gray">
        <div class="box-title">3. Copia a tu correo</div>
        Recibes una copia automática inmediata en tu correo para saber exactamente qué se autorizó.
      </div>
    </div>
    <div class="box-blue" style="margin-top:8px;">
      <strong>¡Muy importante! Comparte el Pase Digital con tu hijo(a):</strong> Al terminar de firmar el permiso, presiona <em>“Guardar Pase (PNG)”</em> y <strong>envíaselo por WhatsApp a tu hijo(a)</strong> (o imprímeselo). <strong>Todos los alumnos</strong> —ya sea en Auto propio, Auto de compañero o Transporte escolar— deben llevar su Pase Digital consigo para registrar su <strong>entrada y salida</strong> en puerta o al abordar el camión.
    </div>
    <div class="box-amber">
      <strong>Auto Propio (Tarjetón de Parabrisas):</strong> Además del Pase Digital en el celular de tu hijo(a), presiona <em>“Imprimir Tarjetón de Parabrisas”</em> y colócalo visible en el tablero del auto para agilizar el acceso al estacionamiento.
    </div>
    <div class="box-green" style="margin-top:8px;">
      <strong>Permanencia vespertina en Plantel Cordilleras:</strong> Únicamente habilitada para <strong>${esc(permDates.join(' y '))}</strong>. Marca solo los días que autorices (en Transporte escolar o Auto de compañero deberás indicar quién lo recoge o cómo se regresa). Si no marcas ningún día, queda <strong>sin permiso de permanencia</strong>.
    </div>
  </div>

  <div class="sec">
    <h2><span class="num">3</span> Cómo tramitar tu Pase de Acceso Digital (Familias y Exalumnos)</h2>
    <ol>
      <li>Abre el enlace de Pases y elige si eres <strong>Familia ESFER</strong> o <strong>Exalumno</strong>.</li>
      <li>Tómate o sube una <strong>foto clara de tu rostro</strong> para identificación rápida en puerta.</li>
      <li>Escribe el <strong>nombre completo de tu hijo(a)</strong> (nombre y dos apellidos) y selecciona su plantel.</li>
      <li>Guarda tu <strong>Pase Digital (PNG)</strong> en tu galería. Al llegar al colegio, muestra tu QR y ten a la mano tu <strong>INE física</strong>.</li>
    </ol>
  </div>

  <div class="sec">
    <h2><span class="num">4</span> Preguntas frecuentes y accesos directos</h2>
    <div class="grid2" style="margin-bottom:8px;">
      <div class="box-gray">
        <strong>¿Por qué quedó “En revisión”?</strong> Ocurre si eres Exalumno, si el apellido del tutor difiere del alumno (tíos/abuelos) o por una diferencia al escribir el nombre. Pastoral lo valida y te llega tu pase por correo.
      </div>
      <div class="box-gray">
        <strong>¿Y si me llega un correo que yo NO autoricé?</strong> Comunícate de inmediato con Pastoral o Dirección indicando el folio para cancelar el permiso al instante.
      </div>
    </div>
    <div class="box-green" style="margin-bottom:8px;">
      <strong>Avisos automáticos por correo al escanear:</strong> Cada vez que en puerta se escanee el pase de tu hijo(a) al entrar o salir, recibirás automáticamente un correo con la hora exacta para tu tranquilidad.
    </div>
    <div class="qr-row">
      <div class="qr-card">
        <img src="${permitQr}" alt="QR Permiso Traslado" ${!passQr ? 'onload="setTimeout(()=>window.print(),250)"' : ''} />
        <div>
          <div class="box-title">Permiso de Traslado</div>
          <div>Escanea para abrir el formulario</div>
          <div class="url">${esc(permitUrl)}</div>
        </div>
      </div>
      ${
        passQr
          ? `<div class="qr-card">
              <img src="${passQr}" alt="QR Pase Acceso" onload="setTimeout(()=>window.print(),250)" />
              <div>
                <div class="box-title">Pases de Acceso</div>
                <div>Escanea para tramitar tu pase</div>
                <div class="url">${esc(accessPassUrl)}</div>
              </div>
            </div>`
          : ''
      }
    </div>
  </div>

  <div class="foot">ESFER Salesianos · Departamento de Pastoral · Chihuahua, Chih.</div>
</body>
</html>`);
  w.document.close();
}

function openRetiroGuidePrintWindow({ campaign, permitUrl }) {
  const origin = window.location.origin;
  const permitQr = buildQrImageUrl(permitUrl, 160);
  const title = campaign.eventTitle || 'Retiro / Experiencia Pastoral';
  const w = window.open('', '_blank', 'width=860,height=980');
  if (!w) return;

  w.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Guía para Familias · ${esc(title)}</title>
  <style>
    @page { size: letter portrait; margin: 0.45in; }
    * { box-sizing: border-box; font-family: "Segoe UI", system-ui, sans-serif; }
    body { margin: 0; color: #1e293b; font-size: 11.5px; line-height: 1.48; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #4C1D95; padding-bottom: 10px; margin-bottom: 14px; }
    .hdr img { height: 44px; width: auto; object-fit: contain; }
    .hdr-mid { text-align: center; flex: 1; padding: 0 12px; }
    .hdr-mid .tag { font-size: 10px; font-weight: 800; color: #6D28D9; text-transform: uppercase; letter-spacing: 0.06em; }
    .hdr-mid h1 { margin: 2px 0 0; font-size: 17px; font-weight: 900; color: #141D4F; }
    .sec { border: 1.5px solid #cbd5e1; border-radius: 14px; padding: 11px 14px; margin-bottom: 11px; page-break-inside: avoid; }
    .sec h2 { margin: 0 0 6px; font-size: 13px; font-weight: 900; color: #1A235A; display: flex; align-items: center; gap: 6px; }
    .num { display: inline-flex; width: 20px; height: 20px; border-radius: 6px; background: #6D28D9; color: #fff; font-size: 11px; font-weight: 900; align-items: center; justify-content: center; }
    .grid3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin: 8px 0; }
    .box-violet { background: #F5F3FF; border: 1px solid #DDD6FE; border-radius: 10px; padding: 9px 11px; }
    .box-blue { background: #EFF6FF; border: 1px solid #BFDBFE; border-radius: 10px; padding: 9px 11px; margin-top: 8px; }
    .box-amber { background: #FFFBEB; border: 1px solid #FDE68A; border-radius: 10px; padding: 9px 11px; margin-top: 8px; }
    .box-gray { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 8px 10px; }
    .box-title { font-size: 11px; font-weight: 900; color: #0F172A; margin-bottom: 3px; text-transform: uppercase; }
    .qr-card { display: flex; align-items: center; gap: 14px; background: #F8FAFC; border: 1.5px solid #CBD5E1; border-radius: 12px; padding: 10px 14px; margin-top: 8px; }
    .qr-card img { width: 82px; height: 82px; object-fit: contain; }
    .url { font-family: Consolas, monospace; font-size: 9.5px; color: #2B3890; word-break: break-all; margin-top: 3px; }
    .foot { text-align: center; font-size: 10px; color: #64748b; margin-top: 10px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="hdr">
    <img src="${origin}/assets/logo-esfer.webp" alt="ESFER Salesianos" />
    <div class="hdr-mid">
      <div class="tag">Guía Rápida para Familias · Experiencia Pastoral</div>
      <h1>${esc(title)}</h1>
    </div>
    <img src="${origin}/assets/logo-pastoral.webp" alt="Pastoral" />
  </div>

  <div class="sec">
    <h2><span class="num">1</span> Datos de la Experiencia</h2>
    <div class="box-violet">
      ${campaign.eventDatesText ? `<div><strong>Fecha(s):</strong> ${esc(campaign.eventDatesText)}</div>` : ''}
      ${campaign.scheduleText ? `<div><strong>Horario:</strong> ${esc(campaign.scheduleText)}</div>` : ''}
      ${campaign.locationText ? `<div><strong>Lugar / Sede:</strong> ${esc(campaign.locationText)}</div>` : ''}
    </div>
    ${
      campaign.guideNotes
        ? `<div class="box-amber"><strong>Indicaciones / Qué llevar:</strong><br/>${esc(campaign.guideNotes).replace(/\n/g, '<br/>')}</div>`
        : ''
    }
  </div>

  <div class="sec">
    <h2><span class="num">2</span> Cómo llenar la Carta Responsiva Digital (Triple Candado)</h2>
    <div class="grid3">
      <div class="box-gray">
        <div class="box-title">1. Foto de INE</div>
        Adjunta foto de la INE del padre, madre o tutor que autoriza (uso confidencial de Pastoral).
      </div>
      <div class="box-gray">
        <div class="box-title">2. Firma en pantalla</div>
        Firma con tu dedo o mouse la Carta Responsiva oficial de ESFER Salesianos.
      </div>
      <div class="box-gray">
        <div class="box-title">3. Copia a tu correo</div>
        Recibes una copia automática en tu correo al instante como respaldo de seguridad.
      </div>
    </div>
    <div class="box-gray" style="margin-top:6px;">
      <strong>Información importante que te pedirá el formulario:</strong> alergias o cuidados médicos, personas autorizadas para recoger al alumno, autorización de uso de imagen institucional y modalidad de traslado.
    </div>
    <div class="box-blue">
      <strong>¡Muy importante! Comparte el Pase Digital con tu hijo(a):</strong> Al terminar, presiona <em>“Guardar Pase (PNG)”</em> y <strong>envíaselo por WhatsApp a tu hijo(a)</strong> (o imprímeselo) para que lo lleve consigo al abordar el transporte o al llegar a la sede.
    </div>
    ${
      campaign.notifyParentOnScan !== false
        ? `<div class="box-amber" style="background:#ECFDF5;border-color:#A7F3D0;color:#065F46;">
            <strong>Avisos automáticos por correo al escanear:</strong> ${
              campaign.scanOrder === 'exit_return'
                ? 'Recibirás automáticamente un correo con la hora exacta cuando tu hijo(a) <strong>salga del plantel</strong> rumbo a la sede y otro aviso cuando <strong>regrese al plantel</strong>.'
                : 'Recibirás automáticamente un correo con la hora exacta cuando escaneemos el pase de tu hijo(a) al <strong>entrar</strong> y al <strong>salir</strong> de la actividad.'
            }
          </div>`
        : ''
    }
  </div>

  <div class="sec">
    <h2><span class="num">3</span> Acceso directo al Permiso y Carta Responsiva</h2>
    <div class="qr-card">
      <img src="${permitQr}" alt="QR Permiso" onload="setTimeout(()=>window.print(),250)" />
      <div>
        <div class="box-title">Escanea este código QR para llenar el permiso</div>
        <div>Exclusivo para padres, madres o tutores de ESFER Salesianos.</div>
        <div class="url">${esc(permitUrl)}</div>
      </div>
    </div>
  </div>

  <div class="foot">ESFER Salesianos · Departamento de Pastoral · Chihuahua, Chih.</div>
</body>
</html>`);
  w.document.close();
}

export function PublicFamilyGuideView({
  portalSettings = null,
  campaignId = '',
  accessPassEventId = '',
  accessPassEventTitle = '',
}) {
  const campaign = resolvePermitCampaign(portalSettings, campaignId) || {
    ...DEFAULT_TRANSPORT_SETTINGS,
    ...(portalSettings?.transportPermits || {}),
  };
  const isRetiro = campaign.templateType === 'retiro';
  const eventTitle = campaign.eventTitle || 'Semana Cultural 2027';
  const permDates =
    Array.isArray(campaign.permanenceDates) && campaign.permanenceDates.length > 0
      ? campaign.permanenceDates
      : DEFAULT_TRANSPORT_SETTINGS.permanenceDates;

  const permitUrl = buildTransportPermitLink(campaign.id || 'semana-cultural');
  const accessPassUrl = accessPassEventId ? buildRegistrationLink(accessPassEventId) : '';

  if (isRetiro) {
    return (
      <div className="min-h-screen bg-slate-50 pb-12">
        <header className="bg-gradient-to-br from-[#312E81] via-[#4C1D95] to-[#6D28D9] text-white px-4 pt-6 pb-10">
          <div className="max-w-3xl mx-auto space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5 bg-white/95 rounded-full px-4 py-1.5 shadow-sm">
                <LogoImage type="esfer" className="h-7 w-auto" />
                <span className="h-4 w-px bg-slate-200" />
                <LogoImage type="pastoral" className="h-7 w-auto" />
              </div>
              <button
                type="button"
                onClick={() => openRetiroGuidePrintWindow({ campaign, permitUrl })}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-pastoral-gold hover:bg-amber-400 text-pastoral-deep font-black text-xs px-4 py-2 shadow-sm"
              >
                <Printer className="h-4 w-4" />
                <span>Imprimir / Guardar PDF</span>
              </button>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-pastoral-gold">
              <BookOpen className="h-3.5 w-3.5" />
              <span>Guía Rápida para Familias · Experiencia Pastoral</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black leading-tight">{eventTitle}</h1>
            <p className="text-xs sm:text-sm text-indigo-100 leading-relaxed">
              Información clave y pasos para llenar en 2 minutos la Carta Responsiva Digital de tu
              hijo(a).
            </p>
          </div>
        </header>

        <main className="max-w-3xl mx-auto px-4 -mt-5 space-y-5">
          <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-card space-y-3">
            <div className="flex items-center gap-2">
              <span className="h-7 w-7 rounded-xl bg-violet-700 text-white font-black text-xs flex items-center justify-center">
                1
              </span>
              <h2 className="text-base sm:text-lg font-black text-slate-900">
                Datos de la Experiencia
              </h2>
            </div>
            <div className="rounded-2xl bg-violet-50/70 border border-violet-200 p-4 space-y-1 text-xs sm:text-sm text-slate-800">
              {campaign.eventDatesText && (
                <div>
                  <strong>Fecha(s):</strong> {campaign.eventDatesText}
                </div>
              )}
              {campaign.scheduleText && (
                <div>
                  <strong>Horario:</strong> {campaign.scheduleText}
                </div>
              )}
              {campaign.locationText && (
                <div>
                  <strong>Lugar / Sede:</strong> {campaign.locationText}
                </div>
              )}
            </div>
            {campaign.guideNotes && (
              <div className="rounded-2xl bg-amber-50/80 border border-amber-200 p-4 space-y-1">
                <div className="text-xs font-black text-amber-950 uppercase">
                  Indicaciones / Qué llevar
                </div>
                <p className="text-xs sm:text-sm text-amber-950/90 whitespace-pre-line leading-relaxed">
                  {campaign.guideNotes}
                </p>
              </div>
            )}
            <a
              href={permitUrl}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-700 hover:bg-violet-800 text-white font-extrabold text-xs px-4 py-2.5 shadow-sm"
            >
              <span>Llenar Carta Responsiva y Permiso</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </section>

          <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-card space-y-4">
            <div className="flex items-center gap-2">
              <span className="h-7 w-7 rounded-xl bg-pastoral text-white font-black text-xs flex items-center justify-center">
                2
              </span>
              <h2 className="text-base sm:text-lg font-black text-slate-900">
                Cómo llenar el Permiso (Triple Candado)
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                <div className="text-xs font-black text-pastoral flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>1. Foto de INE</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Adjunta foto de la INE del padre, madre o tutor que autoriza (uso confidencial de
                  Pastoral).
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                <div className="text-xs font-black text-pastoral flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-blue-600 shrink-0" />
                  <span>2. Firma en pantalla</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Firma con tu dedo o mouse sobre la Carta Responsiva oficial de ESFER Salesianos.
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                <div className="text-xs font-black text-pastoral flex items-center gap-1.5">
                  <Lock className="h-4 w-4 text-indigo-600 shrink-0" />
                  <span>3. Copia a tu correo</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Recibes una copia automática en tu correo al instante como respaldo de seguridad.
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-indigo-50/90 border-2 border-indigo-300 p-4 space-y-1.5">
              <div className="text-xs font-black text-indigo-950 uppercase flex items-center gap-1.5">
                <QrCode className="h-4 w-4 text-indigo-700" />
                <span>¡Muy importante! Comparte el Pase Digital con tu hijo(a)</span>
              </div>
              <p className="text-xs text-indigo-950/90 leading-relaxed">
                Al finalizar el permiso, presiona <strong>“Guardar Pase (PNG)”</strong> y{' '}
                <strong>envíaselo por WhatsApp a tu hijo(a)</strong> (o imprímeselo) para que lo
                lleve consigo al abordar el transporte o al llegar a la sede.
              </p>
            </div>
            {campaign.notifyParentOnScan !== false && (
              <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200 p-4 space-y-1.5">
                <div className="text-xs font-black text-emerald-950 uppercase flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>Avisos automáticos por correo al escanear el pase</span>
                </div>
                <p className="text-xs text-emerald-950/90 leading-relaxed">
                  {campaign.scanOrder === 'exit_return'
                    ? 'Para tu tranquilidad, recibirás automáticamente un correo en la dirección que registraste con la hora exacta cuando tu hijo(a) salga del plantel rumbo a la sede, y un segundo aviso cuando regrese al plantel.'
                    : 'Para tu tranquilidad, recibirás automáticamente un correo en la dirección que registraste con la hora exacta cuando escaneemos el pase de tu hijo(a) al entrar a la actividad y nuevamente al salir.'}
                </p>
              </div>
            )}
            <div className="pt-2 border-t border-slate-100 text-center text-[11px] font-semibold text-slate-500">
              ESFER Salesianos · Departamento de Pastoral · Chihuahua, Chih.
            </div>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-12 print:bg-white print:pb-0">
      {/* Encabezado */}
      <header className="bg-gradient-to-br from-[#141D4F] via-[#2B3890] to-[#3B4EC0] text-white px-4 pt-6 pb-10 print:bg-none print:text-slate-900 print:pt-2 print:pb-4 print:border-b-2 print:border-[#2B3890]">
        <div className="max-w-3xl mx-auto space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2.5 bg-white/95 rounded-full px-4 py-1.5 shadow-sm print:shadow-none print:px-0">
              <LogoImage type="esfer" className="h-7 w-auto" />
              <span className="h-4 w-px bg-slate-200" />
              <LogoImage type="pastoral" className="h-7 w-auto" />
            </div>

            <button
              type="button"
              onClick={() =>
                openFamilyGuidePrintWindow({
                  eventTitle,
                  permDates,
                  permitUrl,
                  accessPassUrl,
                })
              }
              className="print:hidden inline-flex items-center gap-1.5 rounded-2xl bg-pastoral-gold hover:bg-amber-400 text-pastoral-deep font-black text-xs px-4 py-2 shadow-sm"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimir / Guardar PDF</span>
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-pastoral-gold print:hidden">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Guía Rápida para Familias · ESFER Salesianos</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black leading-tight print:text-2xl print:text-[#1A235A]">
            Manual de Permisos de Traslado y Pases de Acceso
          </h1>
          <p className="text-xs sm:text-sm text-indigo-100 leading-relaxed print:text-slate-600">
            Todo lo que necesitas saber para tramitar en 2 minutos el permiso de traslado de tu
            hijo(a) y los pases digitales de acceso familiar para <strong>{eventTitle}</strong>.
          </p>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 -mt-5 print:mt-4 space-y-5">
        {/* 1. ¿Cuál trámite necesito? */}
        <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-card print:shadow-none print:rounded-2xl space-y-4">
          <div className="flex items-center gap-2">
            <span className="h-7 w-7 rounded-xl bg-pastoral text-white font-black text-xs flex items-center justify-center">
              1
            </span>
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              ¿Cuál trámite necesito llenar?
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="rounded-2xl bg-blue-50/70 border border-blue-200 p-4 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-blue-900">
                <Car className="h-4 w-4 text-blue-700" />
                <span>Permiso de Traslado (Para alumnos)</span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                Lo llena <strong>el padre, madre o tutor</strong> para autorizar cómo se traslada
                su hijo(a) durante preparación y {eventTitle}: <strong>Auto propio</strong>,{' '}
                <strong>Auto de compañero</strong> o <strong>Transporte escolar</strong> (y si
                permanece por la tarde en fechas habilitadas).
              </p>
              <a
                href={permitUrl}
                className="print:hidden inline-flex items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-extrabold text-xs px-3.5 py-2 mt-1"
              >
                <span>Ir a Permiso de Traslado</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-emerald-900">
                <QrCode className="h-4 w-4 text-emerald-700" />
                <span>Pase de Acceso (Para visitantes)</span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                Lo llena cada <strong>papá, mamá, familiar o exalumno</strong> que asistirá como
                público a los eventos vespertinos o de la {eventTitle}. Genera un{' '}
                <strong>Pase Digital con foto y código QR</strong> para entrar ágilmente en puerta.
              </p>
              {accessPassUrl && (
                <a
                  href={accessPassUrl}
                  className="print:hidden inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs px-3.5 py-2 mt-1"
                >
                  <span>Ir a Pases ({accessPassEventTitle || eventTitle})</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        </section>

        {/* 2. Paso a paso: Permiso de Traslado y Triple Candado */}
        <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-card print:shadow-none print:rounded-2xl space-y-4">
          <div className="flex items-center gap-2">
            <span className="h-7 w-7 rounded-xl bg-blue-700 text-white font-black text-xs flex items-center justify-center">
              2
            </span>
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              Cómo tramitar el Permiso de Traslado (Triple Candado)
            </h2>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Para proteger a nuestros alumnos y evitar permisos apócrifos, la autorización digital
            cuenta con un <strong>Triple Candado de seguridad</strong>:
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
              <div className="text-xs font-black text-pastoral flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>1. Foto de INE</span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Toma o sube una foto de la INE del padre/madre que autoriza (uso exclusivo y
                confidencial de Pastoral).
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
              <div className="text-xs font-black text-pastoral flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-blue-600 shrink-0" />
                <span>2. Firma en pantalla</span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Firma con tu dedo (o mouse) sobre la Carta Responsiva oficial de ESFER Salesianos.
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
              <div className="text-xs font-black text-pastoral flex items-center gap-1.5">
                <Lock className="h-4 w-4 text-indigo-600 shrink-0" />
                <span>3. Copia a tu correo</span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Recibes una copia automática en tu correo al instante. Así siempre sabes qué se
                autorizó.
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-indigo-50/90 border-2 border-indigo-300 p-4 space-y-1.5">
            <div className="text-xs font-black text-indigo-950 uppercase flex items-center gap-1.5">
              <QrCode className="h-4 w-4 text-indigo-700" />
              <span>¡Muy importante! Comparte el Pase Digital con tu hijo(a)</span>
            </div>
            <p className="text-xs text-indigo-950/90 leading-relaxed">
              Al finalizar y firmar el permiso, presiona <strong>“Guardar Pase (PNG)”</strong> y{' '}
              <strong>envíaselo por WhatsApp a tu hijo(a)</strong> (o imprímeselo).{' '}
              <strong>Todos los alumnos</strong> —ya sea en <em>Auto propio</em>,{' '}
              <em>Auto de compañero</em> o <em>Transporte escolar</em>— deben llevar siempre su
              Pase Digital consigo para escanear su <strong>entrada y salida</strong> en puerta o al
              abordar el camión.
            </p>
          </div>

          <div className="rounded-2xl bg-amber-50/80 border border-amber-200 p-4 space-y-2">
            <div className="text-xs font-black text-amber-950 uppercase flex items-center gap-1.5">
              <Car className="h-4 w-4 text-amber-700" />
              <span>Si tu hijo(a) lleva Auto Propio: Tarjetón de Parabrisas</span>
            </div>
            <p className="text-xs text-amber-950/90 leading-relaxed">
              Además del Pase Digital en el celular de tu hijo(a), presiona{' '}
              <strong>“Imprimir Tarjetón de Parabrisas”</strong>, imprímelo en hoja tamaño carta y
              colócalo visible en el tablero/parabrisas del auto para agilizar el acceso al
              estacionamiento.
            </p>
          </div>

          <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200 p-4 space-y-2">
            <div className="text-xs font-black text-emerald-950 uppercase flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-emerald-700" />
              <span>Permanencia vespertina en Plantel Cordilleras</span>
            </div>
            <p className="text-xs text-emerald-950/90 leading-relaxed">
              Las únicas fechas habilitadas para permanecer por la tarde son:{' '}
              <strong>{permDates.join(' y ')}</strong>. Marca únicamente los días que autorices.
              Si el alumno va en <strong>Transporte escolar</strong> o{' '}
              <strong>Auto de compañero</strong>, el formulario te pedirá indicar quién lo recoge o
              cómo se regresa al terminar. Si no marcas ningún día, quedará registrado{' '}
              <strong>sin permiso de permanencia</strong>.
            </p>
          </div>
        </section>

        {/* 3. Paso a paso: Pase de Acceso Digital */}
        <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-card print:shadow-none print:rounded-2xl space-y-3.5">
          <div className="flex items-center gap-2">
            <span className="h-7 w-7 rounded-xl bg-emerald-700 text-white font-black text-xs flex items-center justify-center">
              3
            </span>
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              Cómo tramitar tu Pase de Acceso Digital (Familias y Exalumnos)
            </h2>
          </div>

          <ol className="space-y-2 text-xs sm:text-sm text-slate-700 list-decimal list-inside">
            <li>
              <strong>Abre el enlace de Pases</strong> y elige si eres <strong>Familia ESFER</strong>{' '}
              o <strong>Exalumno</strong>.
            </li>
            <li>
              <strong>Tómate o sube una foto clara de tu rostro</strong> (se imprimirá en tu pase
              para identificación rápida en puerta).
            </li>
            <li>
              <strong>Escribe el nombre completo de tu hijo(a)</strong> (nombre y dos apellidos) y
              selecciona su plantel. El sistema valida automáticamente contra el padrón escolar.
            </li>
            <li>
              <strong>Guarda tu Pase Digital (PNG)</strong> en la galería de tu celular. Al llegar
              al colegio, muestra tu código QR y ten a la mano tu <strong>INE física</strong>.
            </li>
          </ol>
        </section>

        {/* 4. Preguntas frecuentes */}
        <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-card print:shadow-none print:rounded-2xl space-y-3.5">
          <div className="flex items-center gap-2">
            <span className="h-7 w-7 rounded-xl bg-indigo-700 text-white font-black text-xs flex items-center justify-center">
              4
            </span>
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              Preguntas frecuentes
            </h2>
          </div>

          <div className="space-y-3 text-xs text-slate-700">
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="font-black text-slate-900 flex items-center gap-1.5">
                <HelpCircle className="h-3.5 w-3.5 text-pastoral shrink-0" />
                <span>¿Por qué mi pase o permiso quedó “En revisión”?</span>
              </div>
              <p className="mt-1 leading-relaxed text-slate-600">
                Esto ocurre cuando el apellido del tutor no coincide exactamente con el del alumno
                (por ejemplo, tíos, abuelos o padrinos), cuando es un pase de <strong>Exalumno</strong>,
                o si hubo una pequeña diferencia al escribir el nombre. El equipo de Pastoral lo
                valida en breve y, en cuanto se aprueba, te llega el enlace de tu pase por correo.
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="font-black text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                <span>¿Qué hago si me llega un correo de un permiso que yo NO autoricé?</span>
              </div>
              <p className="mt-1 leading-relaxed text-slate-600">
                Comunícate de inmediato con el Departamento de Pastoral o Dirección de tu plantel
                indicando el folio del correo para cancelar el permiso al instante.
              </p>
            </div>

            <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200 p-3.5">
              <div className="font-black text-emerald-950 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>¿Cómo sabré cuando mi hijo(a) llegó o salió?</span>
              </div>
              <p className="mt-1 leading-relaxed text-emerald-950/90">
                Cada vez que en puerta escaneemos el pase de tu hijo(a) al <strong>entrar</strong>{' '}
                o al <strong>salir</strong>, recibirás automáticamente un{' '}
                <strong>correo con la hora exacta</strong> en la dirección que registraste en el
                permiso.
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="font-black text-slate-900 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>¿Qué pasa si el día del evento se descarga o se olvida el celular?</span>
              </div>
              <p className="mt-1 leading-relaxed text-slate-600">
                No te preocupes: en puerta podemos buscarte por nombre o placas con tu identificación
                oficial. Además, siempre puedes abrir tus pases vigentes en 1 toque desde{' '}
                <a
                  href={`${window.location.origin}/#mis-pases`}
                  className="font-extrabold text-pastoral underline"
                >
                  Mis Pases (#mis-pases)
                </a>{' '}
                sin buscarlos en tu galería.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 text-center text-[11px] font-semibold text-slate-500">
            ESFER Salesianos · Departamento de Pastoral · Chihuahua, Chih.
          </div>
        </section>
      </main>
    </div>
  );
}
