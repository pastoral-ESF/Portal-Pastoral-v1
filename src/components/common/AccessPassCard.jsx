import React, { useEffect, useRef, useState } from 'react';
import { Download, Printer, Share2, ShieldCheck } from 'lucide-react';
import { buildQrImageUrl } from '../../services/evaluationService';

// Tabla oficial Code 39 (compatible con lectores láser 1D y 2D USB)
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

function drawCode39Barcode(ctx, rawText, centerX, topY, maxWidth, height) {
  const clean = `*${String(rawText || '')
    .toUpperCase()
    .replace(/[^0-9A-Z-. ]/g, '')}*`;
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
    if (m.bar) {
      ctx.fillRect(x, topY, Math.max(1, w), height);
    }
    x += w;
  });
  ctx.restore();
}

function loadImageSafe(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapLines(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${cur} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      cur = test;
    } else {
      lines.push(cur);
      cur = words[i];
      if (lines.length === maxLines - 1) {
        lines.push(words.slice(i).join(' '));
        return lines;
      }
    }
  }
  lines.push(cur);
  return lines.slice(0, maxLines);
}

/**
 * Genera y muestra el Pase Digital de Acceso (PNG HD 720x1140) con foto,
 * eventos autorizados, código QR (celular) y código de barras Code39 (lector USB).
 */
export function AccessPassCard({ record, eventTitle = '' }) {
  const canvasRef = useRef(null);
  const [passUrl, setPassUrl] = useState('');

  const isAlumni = String(record?.visitorType || '').toLowerCase().includes('exalumno');
  const passCode = record?.passCode || record?.id || 'ESFER-00000';
  const qrPayload = record?.id || passCode;

  useEffect(() => {
    if (!record) return;
    let cancelled = false;

    const renderPass = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const W = 720;
      const H = 1140;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');

      const [photoImg, esferLogo, pastoralLogo, qrImg] = await Promise.all([
        loadImageSafe(record.photoDataUrl),
        loadImageSafe('/assets/logo-esfer.webp'),
        loadImageSafe('/assets/logo-pastoral.webp'),
        loadImageSafe(buildQrImageUrl(qrPayload, 280)),
      ]);
      if (cancelled) return;

      // Fondo limpio blanco con banda superior de color por tipo de visitante
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, W, H);

      const headerGrad = ctx.createLinearGradient(0, 0, W, 310);
      if (isAlumni) {
        headerGrad.addColorStop(0, '#78350F');
        headerGrad.addColorStop(0.55, '#B45309');
        headerGrad.addColorStop(1, '#D97706');
      } else {
        headerGrad.addColorStop(0, '#141D4F');
        headerGrad.addColorStop(0.55, '#2B3890');
        headerGrad.addColorStop(1, '#3B4EC0');
      }
      ctx.fillStyle = headerGrad;
      ctx.fillRect(0, 0, W, 310);

      // Marco exterior sutil
      ctx.strokeStyle = isAlumni ? '#D97706' : '#2B3890';
      ctx.lineWidth = 10;
      drawRoundedRect(ctx, 12, 12, W - 24, H - 24, 34);
      ctx.stroke();

      // Píldora de logos ESFER + Pastoral
      const logos = [esferLogo, pastoralLogo].filter(Boolean);
      if (logos.length > 0) {
        const pillW = 240;
        const pillH = 58;
        const pillX = (W - pillW) / 2;
        const pillY = 34;
        ctx.fillStyle = 'rgba(255,255,255,0.96)';
        drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 29);
        ctx.fill();

        const slotW = pillW / logos.length;
        logos.forEach((lg, i) => {
          const ratio = Math.min((slotW - 24) / lg.naturalWidth, 38 / lg.naturalHeight);
          const dw = lg.naturalWidth * ratio;
          const dh = lg.naturalHeight * ratio;
          ctx.drawImage(
            lg,
            pillX + i * slotW + (slotW - dw) / 2,
            pillY + (pillH - dh) / 2,
            dw,
            dh
          );
          if (i < logos.length - 1) {
            ctx.strokeStyle = '#E2E8F0';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(pillX + slotW, pillY + 14);
            ctx.lineTo(pillX + slotW, pillY + pillH - 14);
            ctx.stroke();
          }
        });
      }

      // Etiqueta PASE DE ACCESO + Título del evento
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FDE047';
      ctx.font = '900 20px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('PASE DE ACCESO OFICIAL · ESFER SALESIANOS', W / 2, 122);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 32px "Segoe UI", system-ui, sans-serif';
      const titleLines = wrapLines(ctx, eventTitle || record.eventTitle || 'Evento Pastoral', W - 80, 2);
      titleLines.forEach((line, idx) => {
        ctx.fillText(line, W / 2, 162 + idx * 36);
      });

      // Foto circular del visitante sobre la transición del encabezado
      const cx = W / 2;
      const cy = 310;
      const r = 108;

      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.25)';
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 10, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
      ctx.fillStyle = isAlumni ? '#F59E0B' : '#2B3890';
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      if (photoImg) {
        const minSide = Math.min(photoImg.naturalWidth, photoImg.naturalHeight);
        const sx = (photoImg.naturalWidth - minSide) / 2;
        const sy = (photoImg.naturalHeight - minSide) / 2;
        ctx.drawImage(photoImg, sx, sy, minSide, minSide, cx - r, cy - r, r * 2, r * 2);
      } else {
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
      ctx.restore();

      // Badge tipo de visitante
      const badgeLabel = isAlumni ? 'EXALUMNO ESFER' : 'FAMILIA ESFER';
      ctx.fillStyle = isAlumni ? '#FEF3C7' : '#E0E7FF';
      drawRoundedRect(ctx, W / 2 - 135, 434, 270, 38, 19);
      ctx.fill();
      ctx.fillStyle = isAlumni ? '#92400E' : '#1E3A8A';
      ctx.font = '900 18px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(badgeLabel, W / 2, 454);

      // Nombre del visitante
      ctx.fillStyle = '#0F172A';
      let nameSize = 36;
      ctx.font = `900 ${nameSize}px "Segoe UI", system-ui, sans-serif`;
      while (ctx.measureText(record.fullName || '').width > W - 90 && nameSize > 22) {
        nameSize -= 2;
        ctx.font = `900 ${nameSize}px "Segoe UI", system-ui, sans-serif`;
      }
      ctx.fillText(record.fullName || '', W / 2, 504);

      // Subtítulo de vínculo
      ctx.fillStyle = '#475569';
      ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
      const relationLine = isAlumni
        ? [
            record.alumniGeneration ? `Generación ${record.alumniGeneration}` : 'Exalumno',
            record.plantel ? `Plantel ${record.plantel}` : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : [
            record.visitorRelationship || 'Familiar',
            record.studentName ? `de ${record.studentName}` : '',
          ]
            .filter(Boolean)
            .join(' ');
      ctx.fillText(relationLine, W / 2, 542, W - 90);

      if (!isAlumni && (record.plantel || record.gradeGroup)) {
        ctx.fillStyle = '#64748B';
        ctx.font = '600 18px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(
          [record.plantel ? `Plantel ${record.plantel}` : '', record.gradeGroup || '']
            .filter(Boolean)
            .join(' · '),
          W / 2,
          572,
          W - 90
        );
      }

      // Caja de eventos autorizados
      const sessions = Array.isArray(record.allowedSessionLabels)
        ? record.allowedSessionLabels
        : [];
      const boxY = 602;
      const boxH = Math.max(92, 46 + sessions.length * 30);
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, 52, boxY, W - 104, boxH, 20);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isAlumni ? '#B45309' : '#2B3890';
      ctx.font = '900 15px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('EVENTOS AUTORIZADOS EN ESTE PASE', W / 2, boxY + 24);

      ctx.fillStyle = '#0F172A';
      ctx.font = '800 19px "Segoe UI", system-ui, sans-serif';
      (sessions.length > 0 ? sessions : ['Acceso general autorizado']).forEach((sLabel, idx) => {
        ctx.fillText(`✓  ${sLabel}`, W / 2, boxY + 56 + idx * 28, W - 140);
      });

      // QR Code centrado
      const qrTop = boxY + boxH + 22;
      const qrSize = 200;
      if (qrImg) {
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 2;
        drawRoundedRect(ctx, W / 2 - qrSize / 2 - 10, qrTop - 10, qrSize + 20, qrSize + 20, 18);
        ctx.fill();
        ctx.stroke();
        ctx.drawImage(qrImg, W / 2 - qrSize / 2, qrTop, qrSize, qrSize);
      }

      // Código de barras Code 39 (para lectores USB) + Folio legible
      const barcodeTop = qrTop + qrSize + 26;
      drawCode39Barcode(ctx, passCode, W / 2, barcodeTop, 480, 52);

      ctx.fillStyle = '#0F172A';
      ctx.font = '900 24px "Consolas", "Courier New", monospace';
      ctx.fillText(passCode, W / 2, barcodeTop + 76);

      ctx.fillStyle = '#64748B';
      ctx.font = '700 13.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(
        'Requisito en puerta: presentar este pase + identificación oficial (INE) · Intransferible',
        W / 2,
        H - 36
      );

      setPassUrl(canvas.toDataURL('image/png'));
    };

    renderPass();
    return () => {
      cancelled = true;
    };
  }, [record, eventTitle, isAlumni, passCode, qrPayload]);

  const handleDownload = () => {
    if (!passUrl) return;
    const a = document.createElement('a');
    a.href = passUrl;
    a.download = `pase-acceso-${passCode}.png`;
    a.click();
  };

  const handlePrintPass = () => {
    if (!passUrl) return;
    const w = window.open('', '_blank', 'width=520,height=780');
    if (!w) {
      handleDownload();
      return;
    }
    w.document.write(
      `<!doctype html><html><head><title>Pase ${passCode}</title><style>body{margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh;background:#fff}img{max-width:420px;width:100%;height:auto}@media print{body{display:block;text-align:center}}</style></head><body><img src="${passUrl}" onload="window.print()" /></body></html>`
    );
    w.document.close();
  };

  const handleShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], `pase-acceso-${passCode}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            title: `Pase de Acceso · ${passCode}`,
            text: `Pase de acceso de ${record.fullName} (${passCode})`,
            files: [file],
          });
          return;
        } catch {
          // fall through
        }
      }
      handleDownload();
    }, 'image/png');
  };

  return (
    <div className="space-y-4">
      <canvas ref={canvasRef} className="hidden" />

      <div className="rounded-3xl bg-slate-100 border border-slate-200 p-3 max-w-sm mx-auto shadow-inner">
        {passUrl ? (
          <img
            src={passUrl}
            alt={`Pase de acceso ${passCode}`}
            className="w-full h-auto rounded-2xl shadow-md"
          />
        ) : (
          <div className="aspect-[720/1140] rounded-2xl bg-slate-200/70 flex items-center justify-center text-xs font-bold text-slate-500">
            Generando pase digital...
          </div>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={handleDownload}
          disabled={!passUrl}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-40 text-white font-extrabold text-xs px-4 py-2.5 shadow-sm"
        >
          <Download className="h-4 w-4" />
          <span>Guardar pase (PNG)</span>
        </button>
        <button
          type="button"
          onClick={handlePrintPass}
          disabled={!passUrl}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs px-4 py-2.5"
        >
          <Printer className="h-4 w-4" />
          <span>Imprimir en casa</span>
        </button>
        <button
          type="button"
          onClick={handleShare}
          disabled={!passUrl}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-4 py-2.5 shadow-sm"
        >
          <Share2 className="h-4 w-4" />
          <span>Compartir</span>
        </button>
      </div>

      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
        <span>Guarda esta imagen en tu celular o imprímela para escanearla en la entrada.</span>
      </div>
    </div>
  );
}
