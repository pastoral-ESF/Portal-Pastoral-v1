import React, { useEffect, useRef, useState } from 'react';
import { Download, Printer, Car, ShieldCheck, MessageCircle } from 'lucide-react';
import { buildQrImageUrl } from '../../services/evaluationService';

const CODE39_MAP = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', A: 'wnnnnwnnw', B: 'nnwnnwnnw',
  C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn',
  G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
  K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww',
  O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn',
  S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw',
  W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn',
  '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn',
};

function drawCode39(ctx, rawText, centerX, topY, maxWidth, height) {
  const clean = `*${String(rawText || '').toUpperCase().replace(/[^0-9A-Z-. ]/g, '')}*`;
  const modules = [];
  for (let i = 0; i < clean.length; i++) {
    const pattern = CODE39_MAP[clean[i]];
    if (!pattern) continue;
    for (let j = 0; j < pattern.length; j++) {
      modules.push({ bar: j % 2 === 0, wide: pattern[j] === 'w' });
    }
    modules.push({ bar: false, wide: false });
  }
  const totalUnits = modules.reduce((acc, m) => acc + (m.wide ? 2.6 : 1), 0);
  const unitW = Math.min(2.6, maxWidth / totalUnits);
  const totalW = totalUnits * unitW;
  let x = centerX - totalW / 2;
  ctx.save();
  ctx.fillStyle = '#0F172A';
  modules.forEach((m) => {
    const w = (m.wide ? 2.6 : 1) * unitW;
    if (m.bar) ctx.fillRect(x, topY, Math.max(1, w), height);
    x += w;
  });
  ctx.restore();
}

function loadImg(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function rrect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function escapeHtml(s = '') {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Abre una ventana limpia lista para imprimir el Tarjetón de Parabrisas (Auto Propio)
 * en hoja carta horizontal, legible a distancia en el estacionamiento.
 */
export function openWindshieldPlacardPrint(permit) {
  if (!permit) return;
  const code = permit.permitCode || permit.id || 'TR-00000';
  const qrPayload = permit.id || code;
  const qrUrl = buildQrImageUrl(qrPayload, 260);
  const origin = window.location.origin;
  const w = window.open('', '_blank', 'width=980,height=720');
  if (!w) return;

  w.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Tarjetón de Parabrisas · ${escapeHtml(permit.plate || code)}</title>
  <style>
    @page { size: letter landscape; margin: 0.45in; }
    * { box-sizing: border-box; font-family: "Segoe UI", system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: #fff; color: #0f172a; }
    .card {
      border: 8px solid #1A235A;
      border-radius: 26px;
      padding: 24px 30px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-height: 6.9in;
    }
    .top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 4px solid #F5C451;
      padding-bottom: 14px;
    }
    .logos { display: flex; align-items: center; gap: 16px; }
    .logos img { height: 58px; width: auto; object-fit: contain; }
    .tag {
      background: #1A235A;
      color: #F5C451;
      font-weight: 900;
      font-size: 18px;
      padding: 10px 20px;
      border-radius: 999px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .center {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 28px;
      margin: 18px 0;
    }
    .info { flex: 1; }
    .plate-label {
      font-size: 15px;
      font-weight: 900;
      letter-spacing: 0.12em;
      color: #475569;
      text-transform: uppercase;
    }
    .plate-box {
      margin-top: 6px;
      background: #FEF3C7;
      border: 4px solid #D97706;
      border-radius: 18px;
      padding: 14px 24px;
      font-size: 64px;
      font-weight: 900;
      letter-spacing: 0.08em;
      color: #0F172A;
      text-align: center;
      font-family: Consolas, "Courier New", monospace;
    }
    .car-desc {
      margin-top: 10px;
      font-size: 20px;
      font-weight: 800;
      color: #1E293B;
      text-align: center;
    }
    .student {
      margin-top: 18px;
      font-size: 28px;
      font-weight: 900;
      color: #1A235A;
    }
    .meta {
      margin-top: 4px;
      font-size: 18px;
      font-weight: 700;
      color: #475569;
    }
    .qr-col {
      width: 220px;
      text-align: center;
      border: 3px solid #CBD5E1;
      border-radius: 20px;
      padding: 14px;
      background: #F8FAFC;
    }
    .qr-col img { width: 185px; height: 185px; object-fit: contain; }
    .folio {
      margin-top: 8px;
      font-family: Consolas, monospace;
      font-size: 20px;
      font-weight: 900;
      color: #0F172A;
    }
    .bottom {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 2px solid #CBD5E1;
      padding-top: 12px;
      font-size: 15px;
      font-weight: 700;
      color: #334155;
    }
    .emg { color: #B91C1C; font-weight: 900; font-size: 17px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="top">
      <div class="logos">
        <img src="${origin}/assets/logo-esfer.webp" alt="ESFER Salesianos" />
        <img src="${origin}/assets/logo-pastoral.webp" alt="Pastoral" />
      </div>
      <div class="tag">AUTO PROPIO AUTORIZADO · ${escapeHtml(permit.eventTitle || 'SEMANA CULTURAL')}</div>
    </div>

    <div class="center">
      <div class="info">
        <div class="plate-label">Placas del Vehículo Autorizado</div>
        <div class="plate-box">${escapeHtml((permit.plate || 'SIN PLACAS').toUpperCase())}</div>
        ${permit.carModelColor ? `<div class="car-desc">${escapeHtml(permit.carModelColor)}</div>` : ''}
        <div class="student">${escapeHtml(permit.studentName || '')}</div>
        <div class="meta">Plantel ${escapeHtml(permit.plantel || '')} · Grupo ${escapeHtml(permit.gradeGroup || '')} · Autorizó: ${escapeHtml(permit.parentName || '')}</div>
        ${
          Array.isArray(permit.permanenceDates) && permit.permanenceDates.length > 0
            ? `<div style="margin-top:8px;display:inline-block;background:#D1FAE5;color:#065F46;border:2px solid #059669;border-radius:10px;padding:4px 12px;font-size:13px;font-weight:900;">PERMANENCIA VESPERTINA: ${escapeHtml(permit.permanenceDates.join(' y '))}${permit.permanenceReturnPlan ? ` · Regreso: ${escapeHtml(permit.permanenceReturnPlan)}` : ''}</div>`
            : `<div style="margin-top:8px;display:inline-block;background:#F1F5F9;color:#475569;border:1px solid #CBD5E1;border-radius:10px;padding:4px 12px;font-size:12px;font-weight:800;">SIN PERMANENCIA VESPERTINA AUTORIZADA</div>`
        }
      </div>

      <div class="qr-col">
        <img src="${qrUrl}" alt="QR ${escapeHtml(code)}" onload="setTimeout(()=>window.print(), 250)" />
        <div class="folio">${escapeHtml(code)}</div>
      </div>
    </div>

    <div class="bottom">
      <div>COLOCAR EN LUGAR VISIBLE EN EL PARABRISAS · ESFER SALESIANOS CHIHUAHUA</div>
      <div class="emg">EMERGENCIA: ${escapeHtml(permit.emergencyContactName || '')} · ${escapeHtml(permit.emergencyPhone || '')}</div>
    </div>
  </div>
</body>
</html>`);
  w.document.close();
}

export function TransportPassCard({ permit }) {
  const canvasRef = useRef(null);
  const [imgUrl, setImgUrl] = useState('');
  const code = permit?.permitCode || permit?.id || 'TR-00000';
  const qrPayload = permit?.id || code;

  useEffect(() => {
    if (!permit) return;
    let cancelled = false;

    const render = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const W = 720;
      const H = 1040;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');

      const [esferLogo, pastoralLogo, qrImg] = await Promise.all([
        loadImg('/assets/logo-esfer.webp'),
        loadImg('/assets/logo-pastoral.webp'),
        loadImg(buildQrImageUrl(qrPayload, 280)),
      ]);
      if (cancelled) return;

      const isRetiro = permit.templateType === 'retiro';
      const isAdult = permit.participantType === 'adult';
      const profLow = String(permit.participantProfile || '').toLowerCase();
      const plantelLow = String(permit.plantel || '').toLowerCase();
      const isInvitadoOrTsjb =
        profLow.includes('invitado') ||
        profLow.includes('externo') ||
        plantelLow.includes('tsjb') ||
        plantelLow.includes('templo') ||
        plantelLow.includes('otro') ||
        plantelLow.includes('invitado') ||
        (!isAdult && !['cordilleras', 'kennedy', 'glandorff'].includes(plantelLow));

      const retiroPalette = isInvitadoOrTsjb
        ? {
            a: '#064E3B',
            b: '#0D9488',
            border: '#0D9488',
            badgeBg: '#CCFBF1',
            badgeFg: '#115E59',
            label: isAdult
              ? 'PASE DE PARTICIPANTE · INVITADO'
              : 'PASE Y PERMISO · INVITADO / TSJB',
          }
        : isAdult
          ? {
              a: '#312E81',
              b: '#6D28D9',
              border: '#6D28D9',
              badgeBg: '#EDE9FE',
              badgeFg: '#4C1D95',
              label: profLow.includes('exalumno')
                ? 'PASE DE PARTICIPANTE · EXALUMNO'
                : 'PASE DE PARTICIPANTE · ANIMADOR / ASESOR',
            }
          : {
              a: '#141D4F',
              b: '#2B3890',
              border: '#2B3890',
              badgeBg: '#DBEAFE',
              badgeFg: '#1E3A8A',
              label: 'PASE Y PERMISO · ALUMNO ESFER',
            };

      const palette = isRetiro
        ? retiroPalette
        : permit.mode === 'own_car'
          ? { a: '#141D4F', b: '#2B3890', border: '#2B3890', badgeBg: '#DBEAFE', badgeFg: '#1E3A8A', label: 'AUTO PROPIO AUTORIZADO' }
          : permit.mode === 'peer_car'
            ? { a: '#78350F', b: '#D97706', border: '#D97706', badgeBg: '#FEF3C7', badgeFg: '#92400E', label: 'AUTO DE COMPAÑERO AUTORIZADO' }
            : { a: '#064E3B', b: '#059669', border: '#059669', badgeBg: '#D1FAE5', badgeFg: '#065F46', label: 'TRANSPORTE ESCOLAR AUTORIZADO' };

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, W, H);

      const grad = ctx.createLinearGradient(0, 0, W, 220);
      grad.addColorStop(0, palette.a);
      grad.addColorStop(1, palette.b);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, 220);

      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 10;
      rrect(ctx, 12, 12, W - 24, H - 24, 32);
      ctx.stroke();

      // Logos pill
      const logos = [esferLogo, pastoralLogo].filter(Boolean);
      if (logos.length > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.96)';
        rrect(ctx, W / 2 - 120, 30, 240, 56, 28);
        ctx.fill();
        const slot = 240 / logos.length;
        logos.forEach((lg, i) => {
          const r = Math.min((slot - 24) / lg.naturalWidth, 36 / lg.naturalHeight);
          const dw = lg.naturalWidth * r;
          const dh = lg.naturalHeight * r;
          ctx.drawImage(lg, W / 2 - 120 + i * slot + (slot - dw) / 2, 30 + (56 - dh) / 2, dw, dh);
        });
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FDE047';
      ctx.font = '900 18px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(
        isRetiro
          ? 'PASE DIGITAL DE PARTICIPACIÓN · ESFER SALESIANOS'
          : 'PERMISO DE TRASLADO Y SALIDA · ESFER SALESIANOS',
        W / 2,
        122
      );

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 30px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(permit.eventTitle || 'Semana Cultural 2027', W / 2, 166, W - 80);

      // Badge modalidad
      ctx.fillStyle = palette.badgeBg;
      rrect(ctx, 70, 250, W - 140, 44, 22);
      ctx.fill();
      ctx.fillStyle = palette.badgeFg;
      ctx.font = '900 18px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(palette.label, W / 2, 273);

      // Alumno
      ctx.fillStyle = '#0F172A';
      let sz = 36;
      ctx.font = `900 ${sz}px "Segoe UI", system-ui, sans-serif`;
      while (ctx.measureText(permit.studentName || '').width > W - 90 && sz > 22) {
        sz -= 2;
        ctx.font = `900 ${sz}px "Segoe UI", system-ui, sans-serif`;
      }
      ctx.fillText(permit.studentName || '', W / 2, 336);

      ctx.fillStyle = '#475569';
      ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
      const minorSub = permit.gradeGroup
        ? `Plantel ${permit.plantel || ''} · Grupo ${permit.gradeGroup}`
        : `${permit.plantel || 'Comunidad ESFER'}${permit.studentAge ? ` · ${permit.studentAge} años` : ''}`;
      ctx.fillText(
        isAdult
          ? `${permit.participantProfile || 'Exalumno / Externo'} · ${permit.studentAge ? `${permit.studentAge} años` : 'Mayor de edad'}`
          : minorSub,
        W / 2,
        374
      );

      // Detalles del traslado
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      rrect(ctx, 56, 404, W - 112, 114, 20);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = '900 23px "Segoe UI", system-ui, sans-serif';
      if (isRetiro) {
        const locDate = [permit.locationText, permit.eventDatesText].filter(Boolean).join(' · ');
        ctx.fillText(
          permit.retiroTransport === 'bus_esfer'
            ? 'TRANSPORTE PROPORCIONADO POR ESFER'
            : isAdult
              ? 'RESPONSIVA PERSONAL FIRMADA'
              : 'AUTORIZACIÓN DE PADRES FIRMADA',
          W / 2,
          438,
          W - 140
        );
        ctx.fillStyle = '#475569';
        ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(
          !isAdult && permit.authorizedPickup
            ? `Recoge: ${permit.authorizedPickup}`
            : locDate || 'Participación confirmada · ESFER Salesianos',
          W / 2,
          470,
          W - 140
        );
      } else if (permit.mode === 'own_car') {
        ctx.fillText(`PLACAS: ${(permit.plate || '—').toUpperCase()}`, W / 2, 438);
        ctx.fillStyle = '#475569';
        ctx.font = '700 17px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(permit.carModelColor || 'Vehículo particular autorizado', W / 2, 470, W - 140);
      } else if (permit.mode === 'peer_car') {
        ctx.fillText(`CONDUCTOR: ${permit.driverName || '—'}`, W / 2, 438, W - 140);
        ctx.fillStyle = '#475569';
        ctx.font = '800 19px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(`PLACAS: ${(permit.plate || '—').toUpperCase()}`, W / 2, 470);
      } else {
        ctx.fillText('AUTOBÚS ESCOLAR (KENNEDY ↔ CORDILLERAS)', W / 2, 438, W - 140);
        ctx.fillStyle = '#475569';
        ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
        ctx.fillText('Salida 7:30 am · Regreso 2:15 pm', W / 2, 470, W - 140);
      }
      ctx.fillStyle = '#64748B';
      ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(
        isAdult
          ? `Contacto de emergencia: ${permit.emergencyContactName || 'Registrado'}`
          : `Autorizado por: ${permit.parentName || ''}`,
        W / 2,
        498,
        W - 140
      );

      // Segundo bloque: Alergias + Uso de imagen (Retiro) o Permanencia Vespertina (Semana Cultural)
      if (isRetiro) {
        const showAllergies = permit.askAllergies !== false || Boolean(permit.allergies);
        const showImage = permit.askImageConsent !== false;
        const alg = String(permit.allergies || 'Ninguna').trim();
        const hasAllergy =
          showAllergies && alg && alg.toLowerCase() !== 'ninguna' && alg.toLowerCase() !== 'no';
        ctx.fillStyle = hasAllergy ? '#FEF3C7' : '#ECFDF5';
        ctx.strokeStyle = hasAllergy ? '#F59E0B' : '#10B981';
        ctx.lineWidth = 2;
        rrect(ctx, 56, 530, W - 112, 74, 16);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = hasAllergy ? '#92400E' : '#065F46';
        ctx.font = '900 15px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(
          showAllergies
            ? `ALERGIAS / CUIDADOS: ${alg}`
            : `EMERGENCIA: ${permit.emergencyContactName || 'Registrado'}`,
          W / 2,
          556,
          W - 140
        );
        ctx.fillStyle = hasAllergy ? '#B45309' : '#047857';
        ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
        const deniedImage = permit.askImageConsent !== false && permit.imageConsent === false;
        ctx.fillText(
          deniedImage
            ? `⚠ NO autoriza uso de imagen · Emergencia: ${permit.emergencyPhone || '—'}`
            : `Tel. de Emergencia: ${permit.emergencyPhone || '—'}`,
          W / 2,
          584,
          W - 140
        );
      } else {
        const permDates = Array.isArray(permit.permanenceDates) ? permit.permanenceDates.filter(Boolean) : [];
        const hasPerm = permDates.length > 0;
        ctx.fillStyle = hasPerm ? '#ECFDF5' : '#FEF2F2';
        ctx.strokeStyle = hasPerm ? '#10B981' : '#FCA5A5';
        ctx.lineWidth = 2;
        rrect(ctx, 56, 530, W - 112, 74, 16);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = hasPerm ? '#065F46' : '#991B1B';
        ctx.font = '900 15px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(
          hasPerm
            ? `PERMANENCIA AUTORIZADA: ${permDates.join(' · ')}`
            : 'SIN PERMANENCIA VESPERTINA AUTORIZADA',
          W / 2,
          556,
          W - 140
        );
        ctx.fillStyle = hasPerm ? '#047857' : '#B91C1C';
        ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(
          hasPerm
            ? `Regreso / Recoge: ${permit.permanenceReturnPlan || 'Según autorización de padres'}`
            : 'No puede permanecer por la tarde (regresa en horario matutino / camión 2:15 pm)',
          W / 2,
          584,
          W - 140
        );
      }

      // QR + Barcode
      if (qrImg) {
        ctx.drawImage(qrImg, W / 2 - 110, 622, 220, 220);
      }
      drawCode39(ctx, code, W / 2, 858, 460, 52);

      ctx.fillStyle = '#0F172A';
      ctx.font = '900 26px "Consolas", monospace';
      ctx.fillText(code, W / 2, 936);

      ctx.fillStyle = '#64748B';
      ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(
        isRetiro
          ? 'Muestra este pase al llegar a la sede · Responsiva firmada digitalmente'
          : 'Escanea este pase al entrar y salir del plantel · Responsiva firmada digitalmente',
        W / 2,
        996
      );

      setImgUrl(canvas.toDataURL('image/png'));
    };

    render();
    return () => {
      cancelled = true;
    };
  }, [permit, code]);

  const handleDownload = () => {
    if (!imgUrl) return;
    const a = document.createElement('a');
    a.href = imgUrl;
    a.download = permit?.templateType === 'retiro' ? `pase-${code}.png` : `permiso-traslado-${code}.png`;
    a.click();
  };

  const handleShareWhatsApp = async () => {
    if (!imgUrl) return;
    const eventName = permit?.eventTitle || 'Actividad ESFER Salesianos';
    const student = permit?.studentName || '';
    const myPassesUrl = `${window.location.origin}/#mis-pases`;
    const shareText = `Aquí está el Pase Digital de *${student}* para *${eventName}* (Folio: ${code}).\n\nTambién puedes abrirlo en cualquier momento desde:\n${myPassesUrl}`;
    const filename =
      permit?.templateType === 'retiro' ? `pase-${code}.png` : `permiso-traslado-${code}.png`;

    try {
      if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare) {
        const res = await fetch(imgUrl);
        const blob = await res.blob();
        const file = new File([blob], filename, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `Pase Digital · ${student}`,
            text: shareText,
          });
          return;
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }

    // Respaldo en computadora o navegadores sin compartir archivo nativo
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-4">
      <canvas ref={canvasRef} className="hidden" />
      <div className="rounded-3xl bg-slate-100 border border-slate-200 p-3 max-w-sm mx-auto shadow-inner">
        {imgUrl ? (
          <img src={imgUrl} alt={`Permiso ${code}`} className="w-full h-auto rounded-2xl shadow-md" />
        ) : (
          <div className="aspect-[720/980] rounded-2xl bg-slate-200/70 flex items-center justify-center text-xs font-bold text-slate-500">
            {permit?.templateType === 'retiro' ? 'Generando pase digital...' : 'Generando pase de traslado...'}
          </div>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={handleShareWhatsApp}
          disabled={!imgUrl}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-[#25D366] hover:bg-[#1ebe5d] disabled:opacity-40 text-white font-extrabold text-xs px-4 py-2.5 shadow-sm"
        >
          <MessageCircle className="h-4 w-4" />
          <span>Compartir por WhatsApp</span>
        </button>

        <button
          type="button"
          onClick={handleDownload}
          disabled={!imgUrl}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-40 text-white font-extrabold text-xs px-4 py-2.5 shadow-sm"
        >
          <Download className="h-4 w-4" />
          <span>Guardar Pase (PNG)</span>
        </button>

        {permit?.mode === 'own_car' && (
          <button
            type="button"
            onClick={() => openWindshieldPlacardPrint(permit)}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs px-4 py-2.5 shadow-sm"
          >
            <Car className="h-4 w-4" />
            <span>Imprimir Tarjetón de Parabrisas</span>
          </button>
        )}
      </div>

      {permit?.mode === 'own_car' && (
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          <Printer className="h-3.5 w-3.5 shrink-0" />
          <span>
            Recuerda imprimir el <strong>Tarjetón de Parabrisas</strong> y colocarlo visible en el
            tablero del automóvil.
          </span>
        </div>
      )}

      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
        <span>Muestra este código al entrar y salir para registrar tu movimiento en puerta.</span>
      </div>
    </div>
  );
}
