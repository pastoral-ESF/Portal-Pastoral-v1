import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Download,
  Share2,
  Copy,
  MessageCircle,
  Sparkles,
  Palette,
  Check,
  Cake,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { MJS_MAIN_LOGO, getMjsAssociationLogo } from '../../constants/mjsLogos';

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const THEMES = [
  {
    id: 'salesiano',
    label: 'Azul Salesiano',
    swatch: 'from-[#141D4F] via-[#2B3890] to-[#3E52C2]',
    bgStops: ['#111A4A', '#24348B', '#3549B2'],
    frameColor: '#F5C451',
    accentColor: '#FFD978',
    buntingColors: ['#F5C451', '#EF4444', '#38BDF8', '#10B981', '#F97316', '#A855F7'],
    confettiColors: ['#F5C451', '#38BDF8', '#F472B6', '#34D399', '#FBBF24', '#FFFFFF'],
  },
  {
    id: 'fiesta',
    label: 'Fiesta MJS',
    swatch: 'from-[#0F4C81] via-[#0EA5E9] to-[#2563EB]',
    bgStops: ['#0B3960', '#0284C7', '#1D4ED8'],
    frameColor: '#FDE047',
    accentColor: '#FEF08A',
    buntingColors: ['#FDE047', '#FB7185', '#4ADE80', '#F97316', '#C084FC', '#FFFFFF'],
    confettiColors: ['#FDE047', '#FB7185', '#4ADE80', '#FFFFFF', '#F97316', '#E879F9'],
  },
  {
    id: 'coral',
    label: 'Coral Festivo',
    swatch: 'from-[#701A75] via-[#BE185D] to-[#EA580C]',
    bgStops: ['#581C87', '#BE185D', '#DB2777'],
    frameColor: '#FDE68A',
    accentColor: '#FEF3C7',
    buntingColors: ['#FDE047', '#38BDF8', '#F472B6', '#34D399', '#FBBF24', '#FFFFFF'],
    confettiColors: ['#FDE68A', '#FFFFFF', '#38BDF8', '#F9A8D4', '#A7F3D0', '#FBBF24'],
  },
];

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

function drawFourPointStar(ctx, cx, cy, outerR, innerR, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 3) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        lines.push(rest);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function cleanPhoneDigits(phone = '') {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `52${digits}`;
  return digits;
}

function getInitials(fullName = '') {
  return String(fullName || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
}

export function MjsBirthdayCardModal({ open, onClose, member, onToast }) {
  const canvasRef = useRef(null);
  const [themeId, setThemeId] = useState('salesiano');
  const [customMessage, setCustomMessage] = useState(
    'Que Dios, María Auxiliadora y Don Bosco te bendigan siempre con mucha alegría, salud y amistad.'
  );
  const [previewUrl, setPreviewUrl] = useState('');
  const [rendering, setRendering] = useState(false);
  const [copied, setCopied] = useState(false);

  const theme = useMemo(() => THEMES.find((t) => t.id === themeId) || THEMES[0], [themeId]);

  const birthDateLabel = useMemo(() => {
    if (!member?.birthDate) return '';
    const m = String(member.birthDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    const day = Number(m[3]);
    const monthName = MONTH_NAMES[Number(m[2]) - 1] || '';
    return `${day} de ${monthName}`;
  }, [member]);

  useEffect(() => {
    if (!open || !member) return;
    let cancelled = false;

    const renderCard = async () => {
      setRendering(true);
      const canvas = canvasRef.current;
      if (!canvas) return;
      const W = 1080;
      const H = 1080;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');

      const primaryAssoc = (member.associations || [])[0] || '';
      const assocLogoSrc = getMjsAssociationLogo(primaryAssoc);

      const [memberImg, esferLogo, pastoralLogo, mjsLogo, assocLogo] = await Promise.all([
        loadImageSafe(member.photoDataUrl),
        loadImageSafe('/assets/logo-esfer.webp'),
        loadImageSafe('/assets/logo-pastoral.webp'),
        loadImageSafe(MJS_MAIN_LOGO),
        loadImageSafe(assocLogoSrc),
      ]);

      if (cancelled) return;

      // 1. Fondo degradado
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      bgGrad.addColorStop(0, theme.bgStops[0]);
      bgGrad.addColorStop(0.5, theme.bgStops[1]);
      bgGrad.addColorStop(1, theme.bgStops[2]);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Resplandor radial central detrás de la foto
      const glow = ctx.createRadialGradient(W / 2, 485, 60, W / 2, 485, 420);
      glow.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
      glow.addColorStop(0.6, 'rgba(255, 217, 120, 0.08)');
      glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      // 2. Confeti decorativo (determinístico para que no brinque al editar texto)
      const confettiPositions = [
        [95, 195, 10, 0.4], [140, 290, 14, 1.1], [88, 420, 11, 2.2], [135, 560, 13, 0.7],
        [92, 710, 12, 1.8], [150, 860, 10, 0.3], [985, 210, 12, 1.4], [935, 315, 10, 2.5],
        [990, 465, 14, 0.9], [940, 610, 11, 1.6], [985, 760, 13, 0.5], [920, 880, 12, 2.1],
        [240, 185, 9, 0.8], [840, 190, 9, 1.9], [210, 790, 11, 1.2], [860, 800, 10, 0.6],
        [180, 390, 8, 2.0], [900, 410, 8, 0.4], [250, 640, 9, 1.5], [830, 650, 9, 2.3],
      ];
      confettiPositions.forEach(([x, y, sz, rot], idx) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = theme.confettiColors[idx % theme.confettiColors.length];
        ctx.globalAlpha = 0.85;
        if (idx % 3 === 0) {
          ctx.beginPath();
          ctx.arc(0, 0, sz * 0.55, 0, Math.PI * 2);
          ctx.fill();
        } else {
          drawRoundedRect(ctx, -sz, -sz * 0.35, sz * 2, sz * 0.7, 4);
          ctx.fill();
        }
        ctx.restore();
      });

      // 3. Banderines festivos en las esquinas superiores
      const drawBuntingSide = (isRight) => {
        ctx.save();
        if (isRight) {
          ctx.translate(W, 0);
          ctx.scale(-1, 1);
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(32, 42);
        ctx.quadraticCurveTo(175, 155, 360, 42);
        ctx.stroke();

        const flags = [
          { t: 0.14, x: 76, y: 72, ang: 0.42 },
          { t: 0.34, x: 136, y: 95, ang: 0.2 },
          { t: 0.56, x: 204, y: 98, ang: -0.04 },
          { t: 0.78, x: 274, y: 82, ang: -0.26 },
        ];
        flags.forEach((f, i) => {
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.rotate(f.ang);
          ctx.fillStyle = theme.buntingColors[(i + (isRight ? 2 : 0)) % theme.buntingColors.length];
          ctx.beginPath();
          ctx.moveTo(-24, 0);
          ctx.lineTo(24, 0);
          ctx.lineTo(0, 48);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        });
        ctx.restore();
      };
      drawBuntingSide(false);
      drawBuntingSide(true);

      // 4. Marco doble dorado de cumpleaños
      ctx.save();
      ctx.strokeStyle = theme.frameColor;
      ctx.lineWidth = 8;
      drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 46);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, 54, 54, W - 108, H - 108, 36);
      ctx.stroke();
      ctx.restore();

      // Estrellas decorativas en las esquinas y junto a la foto
      drawFourPointStar(ctx, 96, 96, 20, 7, theme.accentColor);
      drawFourPointStar(ctx, W - 96, 96, 20, 7, theme.accentColor);
      drawFourPointStar(ctx, 96, H - 96, 18, 6, theme.accentColor);
      drawFourPointStar(ctx, W - 96, H - 96, 18, 6, theme.accentColor);
      drawFourPointStar(ctx, 275, 360, 22, 8, '#FFFFFF');
      drawFourPointStar(ctx, 815, 390, 18, 6, theme.frameColor);
      drawFourPointStar(ctx, 250, 560, 16, 5, theme.frameColor);

      // 5. Píldora superior con logos institucionales (ESFER · Pastoral · MJS)
      const logos = [esferLogo, pastoralLogo, mjsLogo].filter(Boolean);
      if (logos.length > 0) {
        const pillW = 340;
        const pillH = 74;
        const pillX = (W - pillW) / 2;
        const pillY = 74;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.25)';
        ctx.shadowBlur = 18;
        ctx.fillStyle = 'rgba(255,255,255,0.96)';
        drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 37);
        ctx.fill();
        ctx.restore();

        const slotW = pillW / logos.length;
        logos.forEach((lg, idx) => {
          const maxH = 48;
          const maxW = slotW - 28;
          const ratio = Math.min(maxW / lg.naturalWidth, maxH / lg.naturalHeight);
          const dw = lg.naturalWidth * ratio;
          const dh = lg.naturalHeight * ratio;
          const dx = pillX + idx * slotW + (slotW - dw) / 2;
          const dy = pillY + (pillH - dh) / 2;
          ctx.drawImage(lg, dx, dy, dw, dh);

          if (idx < logos.length - 1) {
            ctx.strokeStyle = '#E2E8F0';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(pillX + (idx + 1) * slotW, pillY + 18);
            ctx.lineTo(pillX + (idx + 1) * slotW, pillY + pillH - 18);
            ctx.stroke();
          }
        });
      }

      // 6. Título "¡Feliz Cumpleaños!"
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 5;
      const titleGrad = ctx.createLinearGradient(0, 175, 0, 265);
      titleGrad.addColorStop(0, '#FFFFFF');
      titleGrad.addColorStop(0.55, theme.accentColor);
      titleGrad.addColorStop(1, theme.frameColor);
      ctx.fillStyle = titleGrad;
      ctx.font = '900 78px "Segoe UI", system-ui, -apple-system, sans-serif';
      ctx.fillText('¡Feliz Cumpleaños!', W / 2, 224);
      ctx.restore();

      // 7. Fotografía circular con marco dorado
      const cx = W / 2;
      const cy = 468;
      const photoR = 168;

      // Halo exterior dorado
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 28;
      ctx.beginPath();
      ctx.arc(cx, cy, photoR + 18, 0, Math.PI * 2);
      ctx.fillStyle = theme.frameColor;
      ctx.fill();
      ctx.restore();

      // Aro blanco interior
      ctx.beginPath();
      ctx.arc(cx, cy, photoR + 8, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      // Foto recortada en círculo
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, photoR, 0, Math.PI * 2);
      ctx.clip();
      if (memberImg) {
        const minSide = Math.min(memberImg.naturalWidth, memberImg.naturalHeight);
        const sx = (memberImg.naturalWidth - minSide) / 2;
        const sy = (memberImg.naturalHeight - minSide) / 2;
        ctx.drawImage(
          memberImg,
          sx,
          sy,
          minSide,
          minSide,
          cx - photoR,
          cy - photoR,
          photoR * 2,
          photoR * 2
        );
      } else {
        ctx.fillStyle = '#1E2A70';
        ctx.fillRect(cx - photoR, cy - photoR, photoR * 2, photoR * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 112px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(getInitials(member.fullName) || 'MJS', cx, cy + 4);
      }
      ctx.restore();

      // Insignia con logo de la asociación del festejado (si tiene logo)
      if (assocLogo) {
        const bx = cx + 132;
        const by = cy + 126;
        const br = 48;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.3)';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(bx, by, br + 4, 0, Math.PI * 2);
        ctx.fillStyle = theme.frameColor;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.restore();

        const maxDim = br * 1.48;
        const ratio = Math.min(maxDim / assocLogo.naturalWidth, maxDim / assocLogo.naturalHeight);
        const lw = assocLogo.naturalWidth * ratio;
        const lh = assocLogo.naturalHeight * ratio;
        ctx.drawImage(assocLogo, bx - lw / 2, by - lh / 2, lw, lh);
      }

      // 8. Nombre completo del festejado(a)
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(0,0,0,0.32)';
      ctx.shadowBlur = 12;
      const fullName = member.fullName || `${member.firstName || ''} ${member.paternalLastName || ''}`.trim();
      let nameFontSize = 54;
      ctx.font = `900 ${nameFontSize}px "Segoe UI", system-ui, sans-serif`;
      while (ctx.measureText(fullName).width > W - 160 && nameFontSize > 32) {
        nameFontSize -= 2;
        ctx.font = `900 ${nameFontSize}px "Segoe UI", system-ui, sans-serif`;
      }
      ctx.fillText(fullName, W / 2, 700);
      ctx.restore();

      // 9. Píldora con Fecha y Asociación(es)
      const assocText = (member.associations || []).slice(0, 2).join(' · ');
      const metaText = [birthDateLabel ? `🎂 ${birthDateLabel}` : '', assocText]
        .filter(Boolean)
        .join('   |   ');
      if (metaText) {
        ctx.save();
        ctx.font = '800 24px "Segoe UI", system-ui, sans-serif';
        const tw = Math.min(ctx.measureText(metaText).width + 54, W - 150);
        const ph = 48;
        const px = (W - tw) / 2;
        const py = 744;
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 2;
        drawRoundedRect(ctx, px, py, tw, ph, 24);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.accentColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(metaText, W / 2, py + ph / 2 + 1, tw - 32);
        ctx.restore();
      }

      // 10. Mensaje pastoral
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      ctx.font = '600 27px "Segoe UI", system-ui, sans-serif';
      const msgLines = wrapTextLines(ctx, customMessage, W - 210, 3);
      const startY = 838;
      msgLines.forEach((line, idx) => {
        ctx.fillText(line, W / 2, startY + idx * 38);
      });
      ctx.restore();

      // 11. Pie institucional
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = theme.frameColor;
      ctx.font = '800 21px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('MOVIMIENTO JUVENIL SALESIANO · ESFER SALESIANOS CHIHUAHUA', W / 2, 988);
      ctx.restore();

      setPreviewUrl(canvas.toDataURL('image/png'));
      setRendering(false);
    };

    renderCard();
    return () => {
      cancelled = true;
    };
  }, [open, member, theme, customMessage, birthDateLabel]);

  const getCanvasBlob = () =>
    new Promise((resolve) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        resolve(null);
        return;
      }
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    });

  const fileSlug = useMemo(() => {
    const raw = (member?.fullName || 'cumpleanos')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return `feliz-cumpleanos-${raw || 'mjs'}.png`;
  }, [member]);

  const handleDownload = () => {
    if (!previewUrl) return;
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = fileSlug;
    a.click();
    onToast?.('Tarjeta de cumpleaños descargada en PNG');
  };

  const handleCopyImage = async () => {
    try {
      const blob = await getCanvasBlob();
      if (!blob || !navigator.clipboard?.write || typeof window.ClipboardItem === 'undefined') {
        handleDownload();
        onToast?.('Tu navegador no soporta copiar imagen directo; se descargó el PNG.', 'info');
        return;
      }
      await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
      setCopied(true);
      onToast?.('Imagen copiada. Ya puedes pegarla (Ctrl+V) en WhatsApp Web.');
      setTimeout(() => setCopied(false), 2600);
    } catch {
      handleDownload();
      onToast?.('Se descargó la tarjeta PNG para que puedas enviarla.', 'info');
    }
  };

  const handleShareNative = async () => {
    try {
      const blob = await getCanvasBlob();
      if (!blob) return;
      const file = new File([blob], fileSlug, { type: 'image/png' });
      const shareText = `¡Feliz Cumpleaños, ${member?.firstName || ''}! 🎂🎉 Que Don Bosco y María Auxiliadora te bendigan hoy y siempre.`;
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `¡Feliz Cumpleaños ${member?.firstName || ''}!`,
          text: shareText,
          files: [file],
        });
        return;
      }
      // Respaldo en escritorio: copiar imagen o descargar
      await handleCopyImage();
    } catch (err) {
      if (err?.name !== 'AbortError') {
        handleDownload();
      }
    }
  };

  const waDigits = cleanPhoneDigits(member?.phone);
  const waUrl = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
        `¡Muchas felicidades en tu cumpleaños, ${member?.firstName || ''}! 🎂🎉 Que Dios, María Auxiliadora y Don Bosco te bendigan siempre.`
      )}`
    : '';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          <Cake className="h-5 w-5 text-amber-500" />
          <span>Tarjeta de Cumpleaños · {member?.firstName || ''}</span>
        </span>
      }
      maxWidth="max-w-3xl"
    >
      <canvas ref={canvasRef} className="hidden" />

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        {/* Vista previa de la imagen generada */}
        <div className="md:col-span-7">
          <div className="rounded-3xl bg-slate-100 border border-slate-200 p-2.5 shadow-inner">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={`Tarjeta de cumpleaños de ${member?.fullName || ''}`}
                className="w-full aspect-square rounded-2xl object-contain shadow-md"
              />
            ) : (
              <div className="w-full aspect-square rounded-2xl bg-slate-200/70 flex items-center justify-center text-xs font-bold text-slate-500">
                Generando tarjeta...
              </div>
            )}
          </div>
          {rendering && (
            <p className="text-[11px] text-slate-400 text-center mt-1.5 font-semibold">
              Actualizando vista previa HD...
            </p>
          )}
        </div>

        {/* Controles y botones para compartir / enviar */}
        <div className="md:col-span-5 space-y-4">
          {/* Selector de marco / estilo */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700 uppercase">
              <Palette className="h-3.5 w-3.5 text-pastoral" />
              <span>Estilo del marco</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {THEMES.map((t) => {
                const active = t.id === themeId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setThemeId(t.id)}
                    className={`rounded-xl border p-2 text-center transition-all ${
                      active
                        ? 'border-pastoral ring-2 ring-pastoral/25 bg-pastoral/5'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div
                      className={`h-6 w-full rounded-lg bg-gradient-to-r ${t.swatch} mb-1.5`}
                    />
                    <span className="text-[10px] font-extrabold text-slate-700 block leading-tight">
                      {t.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mensaje editable */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700 uppercase">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              <span>Mensaje de felicitación</span>
            </label>
            <textarea
              rows={3}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              maxLength={170}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white p-2.5 text-xs text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-pastoral/25 focus:border-pastoral resize-none"
            />
          </div>

          {/* Acciones de envío */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={handleShareNative}
              disabled={!previewUrl}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-40 text-white font-extrabold text-xs py-3 shadow-sm transition-colors"
            >
              <Share2 className="h-4 w-4" />
              <span>Compartir / Enviar imagen</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyImage}
                disabled={!previewUrl}
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 font-extrabold text-xs py-2.5 transition-colors"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? '¡Copiada!' : 'Copiar imagen'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownload}
                disabled={!previewUrl}
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs py-2.5 transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Descargar PNG</span>
              </button>
            </div>

            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#25D366] hover:bg-[#1ebe5d] text-white font-extrabold text-xs py-2.5 transition-colors"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Abrir chat de WhatsApp</span>
              </a>
            )}

            <p className="text-[11px] text-slate-500 leading-snug">
              <strong>Tip:</strong> En celular, <em>Compartir / Enviar imagen</em> adjunta la
              tarjeta directo a WhatsApp. En computadora, usa <em>Copiar imagen</em> y pega con{' '}
              <strong>Ctrl+V</strong> en WhatsApp Web.
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
