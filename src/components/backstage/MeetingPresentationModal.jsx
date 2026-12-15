import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ChevronLeft,
  ChevronRight,
  MonitorPlay,
  Printer,
  Sparkles,
} from 'lucide-react';
import { buildFallbackSlidesFromMinute } from '../../services/meetingAiHelpers';
import { LogoImage } from '../common/LogoImage';

export function MeetingPresentationModal({
  open,
  onClose,
  minute = null,
  onPrintMinute,
}) {
  const [index, setIndex] = useState(0);

  const slides =
    Array.isArray(minute?.slides) && minute.slides.length > 0
      ? minute.slides
      : buildFallbackSlidesFromMinute(minute || {});

  useEffect(() => {
    if (open) setIndex(0);
  }, [open, minute?.id]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setIndex((i) => Math.min(slides.length - 1, i + 1));
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, slides.length, onClose]);

  if (!open || !minute) return null;

  const current = slides[Math.min(index, slides.length - 1)] || slides[0];

  return createPortal(
    <div className="fixed inset-0 z-[130] bg-gradient-to-br from-[#0F173E] via-[#172259] to-[#1E2E7A] text-white flex flex-col justify-between p-4 sm:p-8 select-none overflow-y-auto">
      {/* Barra superior */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <LogoImage variant="esfer" className="h-9 sm:h-11 bg-white/95 rounded-xl px-2 py-1" />
          <div>
            <div className="text-[11px] font-black uppercase tracking-widest text-amber-300 flex items-center gap-1.5">
              <MonitorPlay className="h-3.5 w-3.5" />
              <span>Presentación · Pastoral ESFER</span>
            </div>
            <div className="text-xs sm:text-sm font-bold text-indigo-100 truncate max-w-md">
              {minute.title} · {minute.date}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onPrintMinute && (
            <button
              type="button"
              onClick={() => onPrintMinute(minute)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-3.5 py-2 text-xs font-extrabold transition-colors"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Minuta PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/80 hover:bg-rose-500 px-3.5 py-2 text-xs font-extrabold transition-colors"
          >
            <X className="h-4 w-4" />
            <span>Salir</span>
          </button>
        </div>
      </div>

      {/* Diapositiva central */}
      <div className="flex-1 flex items-center justify-center py-6">
        <div className="w-full max-w-4xl rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 p-6 sm:p-10 shadow-2xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 text-slate-950 px-3.5 py-1 text-[11px] font-black uppercase tracking-wider">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{current.badge || 'PASTORAL ESFER'}</span>
            </span>
            <span className="text-xs font-bold text-indigo-200 tabular-nums">
              Diapositiva {index + 1} de {slides.length}
            </span>
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl sm:text-4xl font-black tracking-tight leading-tight text-white">
              {current.title}
            </h2>
            {current.subtitle && (
              <p className="text-sm sm:text-lg text-indigo-200 font-semibold">
                {current.subtitle}
              </p>
            )}
          </div>

          {Array.isArray(current.bullets) && current.bullets.length > 0 && (
            <ul className="space-y-3 sm:space-y-4">
              {current.bullets.map((b, i) => (
                <li
                  key={i}
                  className="flex items-start gap-3 rounded-2xl bg-white/10 border border-white/10 px-4 py-3 text-base sm:text-xl font-semibold text-white leading-snug"
                >
                  <span className="h-6 w-6 rounded-full bg-amber-400 text-slate-950 text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          )}

          {current.highlight && (
            <div className="rounded-2xl bg-emerald-400/20 border border-emerald-300/40 px-4 py-3 text-sm sm:text-base font-extrabold text-emerald-100">
              {current.highlight}
            </div>
          )}
        </div>
      </div>

      {/* Navegación inferior */}
      <div className="flex flex-wrap items-center justify-between gap-3 max-w-4xl w-full mx-auto">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-white/10 hover:bg-white/20 disabled:opacity-30 px-4 py-2.5 text-sm font-extrabold"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Anterior</span>
        </button>

        <div className="flex items-center gap-1.5">
          {slides.map((s, i) => (
            <button
              key={s.id || i}
              type="button"
              onClick={() => setIndex(i)}
              className={`h-2.5 rounded-full transition-all ${
                i === index ? 'w-8 bg-amber-400' : 'w-2.5 bg-white/30 hover:bg-white/60'
              }`}
              aria-label={`Ir a diapositiva ${i + 1}`}
            />
          ))}
        </div>

        <button
          type="button"
          disabled={index >= slides.length - 1}
          onClick={() => setIndex((i) => Math.min(slides.length - 1, i + 1))}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-30 text-slate-950 px-5 py-2.5 text-sm font-black"
        >
          <span>Siguiente</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>,
    document.body
  );
}
