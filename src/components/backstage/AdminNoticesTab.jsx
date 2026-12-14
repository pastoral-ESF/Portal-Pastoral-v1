import React from 'react';
import { Plus, Pin, Trash2 } from 'lucide-react';
import { PLANTELES, PLANTEL_BADGE_STYLES } from '../../constants/config';

export function AdminNoticesTab({
  noticeForm,
  setNoticeForm,
  restrictedPlantel,
  notices,
  onSubmit,
  onTogglePin,
  onDeleteNotice,
}) {
  return (
    <div className="grid lg:grid-cols-12 gap-6">
      <form
        onSubmit={onSubmit}
        className="lg:col-span-5 rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-card space-y-4 h-fit"
      >
        <div className="flex items-center gap-2">
          <Plus className="h-5 w-5 text-pastoral" />
          <h2 className="text-base font-extrabold text-slate-900">Publicar Aviso Oficial</h2>
        </div>

        <div>
          <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
            Título del aviso *
          </label>
          <input
            type="text"
            required
            value={noticeForm.title}
            onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
            placeholder="Ej. Horario especial de Misa del 24 de mayo"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
              Plantel
            </label>
            <select
              value={restrictedPlantel || noticeForm.plantel}
              disabled={Boolean(restrictedPlantel)}
              onChange={(e) => setNoticeForm({ ...noticeForm, plantel: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white disabled:bg-slate-100"
            >
              {PLANTELES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
              Etiqueta
            </label>
            <input
              type="text"
              value={noticeForm.tag}
              onChange={(e) => setNoticeForm({ ...noticeForm, tag: e.target.value })}
              placeholder="MJS, Familias, Sacramentos"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
            Mensaje *
          </label>
          <textarea
            rows={4}
            required
            value={noticeForm.body}
            onChange={(e) => setNoticeForm({ ...noticeForm, body: e.target.value })}
            placeholder="Redacta el comunicado que aparecerá en el Home público..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>

        <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={noticeForm.pinned}
            onChange={(e) => setNoticeForm({ ...noticeForm, pinned: e.target.checked })}
            className="rounded border-slate-300 text-pastoral focus:ring-pastoral"
          />
          <span>Fijar como aviso destacado en la parte superior</span>
        </label>

        <button
          type="submit"
          className="w-full rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-extrabold text-sm py-3 shadow-sm transition-colors"
        >
          Publicar en el Portal Público
        </button>
      </form>

      <div className="lg:col-span-7 space-y-3">
        {notices.map((n) => (
          <div
            key={n.id}
            className="rounded-3xl bg-white border border-slate-200 p-5 shadow-card flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                {n.pinned && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-pastoral text-white px-2.5 py-0.5 text-[10px] font-bold">
                    <Pin className="h-3 w-3" /> Destacado
                  </span>
                )}
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                    PLANTEL_BADGE_STYLES[n.plantel] || PLANTEL_BADGE_STYLES.General
                  }`}
                >
                  {n.plantel}
                </span>
                <span className="text-xs text-slate-400">{n.date}</span>
              </div>
              <h3 className="font-extrabold text-slate-900">{n.title}</h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{n.body}</p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onTogglePin(n.id)}
                className={`p-2 rounded-xl border transition-colors ${
                  n.pinned
                    ? 'bg-pastoral text-white border-pastoral'
                    : 'bg-slate-50 text-slate-500 border-slate-200 hover:text-pastoral'
                }`}
                title={n.pinned ? 'Quitar destacado' : 'Fijar como destacado'}
              >
                <Pin className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteNotice(n.id)}
                className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                title="Eliminar aviso"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
