import React from 'react';
import { Lock, CheckCircle2, Clock, Trash2 } from 'lucide-react';
import { PLANTEL_BADGE_STYLES } from '../../constants/config';

export function AdminInboxTab({ messages, onToggleMessageStatus, onDeleteMessage }) {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-pastoral/5 border border-pastoral/15 p-4 flex items-center gap-3 text-xs sm:text-sm text-slate-700">
        <Lock className="h-5 w-5 text-pastoral shrink-0" />
        <span>
          <strong>Área confidencial:</strong> Las solicitudes enviadas desde el Buzón de
          Acompañamiento son visibles únicamente para la Coordinación de Pastoral.
        </span>
      </div>

      {messages.length === 0 ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
          No hay solicitudes en el buzón por el momento.
        </div>
      ) : (
        <div className="space-y-3">
          {messages.map((msg) => {
            const isAttended = msg.status === 'Atendida';
            return (
              <article
                key={msg.id}
                className={`rounded-3xl bg-white border p-5 shadow-card space-y-3 ${
                  isAttended
                    ? 'border-slate-200 opacity-85'
                    : 'border-pastoral/35 ring-1 ring-pastoral/10'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                        isAttended ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {isAttended ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" /> Atendida
                        </>
                      ) : (
                        <>
                          <Clock className="h-3 w-3" /> Nueva solicitud
                        </>
                      )}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        PLANTEL_BADGE_STYLES[msg.plantel] || PLANTEL_BADGE_STYLES.General
                      }`}
                    >
                      {msg.plantel}
                    </span>
                    <span className="rounded-full bg-slate-100 text-slate-600 px-2.5 py-0.5 text-[11px] font-semibold">
                      {msg.level}
                    </span>
                  </div>
                  <span className="text-xs text-slate-400">
                    {msg.createdAt ? new Date(msg.createdAt).toLocaleDateString('es-MX') : ''}
                  </span>
                </div>

                <div>
                  <div className="text-sm font-extrabold text-slate-900">{msg.senderName}</div>
                  <div className="text-xs font-semibold text-pastoral mt-0.5">
                    Contacto: {msg.contactMethod}
                  </div>
                </div>

                <p className="rounded-2xl bg-slate-50 border border-slate-200/70 p-3.5 text-sm text-slate-700 leading-relaxed">
                  {msg.message}
                </p>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onToggleMessageStatus(msg.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition-colors ${
                      isAttended
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{isAttended ? 'Marcar como Nueva' : 'Marcar como Atendida'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteMessage(msg.id)}
                    className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    title="Eliminar solicitud"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
