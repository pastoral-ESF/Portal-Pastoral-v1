import React, { useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  Send,
  Lock,
  Star,
  AlertCircle,
  MapPin,
  GraduationCap,
  Calendar,
  Users,
} from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import { MJS_DIRECTORY_ASSOCIATIONS } from '../../services/mjsDirectoryService';
import { mjsStudyService } from '../../services/mjsStudyService';
import { MJS_MAIN_LOGO } from '../../constants/mjsLogos';
import {
  MJS_STUDY_PLANTELES,
  MJS_STUDY_LEVELS,
  MJS_STUDY_EXTERNAL_ACTIVITIES,
  MJS_STUDY_ROUTES,
  MJS_TENURE_OPTIONS,
  MJS_STAY_REASONS,
  MJS_LEAVE_REASONS,
  MJS_AWARENESS_OPTIONS,
  MJS_BARRIER_REASONS,
  MJS_ATTRACTIVE_ACTIVITIES,
} from '../../constants/mjsStudyCatalog';

function StarScale({ value, onChange, lowLabel, highLabel }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        {[1, 2, 3, 4, 5].map((n) => {
          const active = value >= n;
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(n)}
              className={`h-11 w-11 rounded-2xl border flex items-center justify-center transition-all ${
                active
                  ? 'bg-amber-50 border-amber-400 text-amber-500 shadow-xs'
                  : 'bg-slate-50 border-slate-200 text-slate-300 hover:border-amber-300'
              }`}
              aria-label={`${n} de 5`}
            >
              <Star className={`h-5 w-5 ${active ? 'fill-amber-400 text-amber-500' : ''}`} />
            </button>
          );
        })}
      </div>
      <div className="flex justify-between text-[11px] font-semibold text-slate-400 max-w-[260px]">
        <span>1 · {lowLabel}</span>
        <span>5 · {highLabel}</span>
      </div>
    </div>
  );
}

export function PublicMjsStudyView({ isOpen = true, syncing = false }) {
  const [plantel, setPlantel] = useState('');
  const [level, setLevel] = useState('');
  const [externalActivities, setExternalActivities] = useState([]);
  const [routeType, setRouteType] = useState(''); // 'active' | 'former' | 'never'

  // Ruta A (Activos)
  const [associations, setAssociations] = useState([]);
  const [tenure, setTenure] = useState('');
  const [belongingScore, setBelongingScore] = useState(0);
  const [stayReasons, setStayReasons] = useState([]);
  const [recommendScore, setRecommendScore] = useState(0);
  const [foundInMjs, setFoundInMjs] = useState('');
  const [improveSuggestion, setImproveSuggestion] = useState('');

  // Ruta B (Ex-integrantes)
  const [pastAssociations, setPastAssociations] = useState([]);
  const [leaveReasons, setLeaveReasons] = useState([]);
  const [returnProposal, setReturnProposal] = useState('');

  // Ruta C (Nunca han participado)
  const [awareness, setAwareness] = useState('');
  const [barrierReasons, setBarrierReasons] = useState([]);
  const [attractiveActivities, setAttractiveActivities] = useState([]);
  const [convinceProposal, setConvinceProposal] = useState('');

  // Interés opcional en unirse (Rutas B y C)
  const [interestedInJoining, setInterestedInJoining] = useState('');
  const [interestedGroups, setInterestedGroups] = useState([]);
  const [contactName, setContactName] = useState('');
  const [contactInfo, setContactInfo] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [closeHint, setCloseHint] = useState(false);
  const [error, setError] = useState('');

  const toggleMulti = (list, setList, value, max = 99) => {
    if (value === 'Ninguna actividad externa') {
      setList(list.includes(value) ? [] : [value]);
      return;
    }
    const cleaned = list.filter((x) => x !== 'Ninguna actividad externa');
    if (cleaned.includes(value)) {
      setList(cleaned.filter((x) => x !== value));
    } else if (cleaned.length < max) {
      setList([...cleaned, value]);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!plantel) {
      setError('Por favor selecciona tu plantel o sede.');
      return;
    }
    if (!level) {
      setError('Por favor selecciona tu nivel o etapa.');
      return;
    }
    if (!routeType) {
      setError('Por favor indica si participas actualmente en el MJS.');
      return;
    }

    if (routeType === 'active') {
      if (associations.length === 0) {
        setError('Selecciona al menos una asociación del MJS en la que participas.');
        return;
      }
      if (!tenure) {
        setError('Indica cuánto tiempo llevas participando en el MJS.');
        return;
      }
      if (!belongingScore) {
        setError('Califica del 1 al 5 qué tan a gusto te sientes en tu asociación.');
        return;
      }
      if (stayReasons.length === 0) {
        setError('Selecciona al menos un motivo por el que te quedas en el MJS.');
        return;
      }
      if (!recommendScore) {
        setError('Califica del 1 al 5 si recomendarías a un amigo entrar al MJS.');
        return;
      }
      if (!foundInMjs.trim()) {
        setError('Cuéntanos brevemente qué has encontrado en el MJS.');
        return;
      }
    } else if (routeType === 'former') {
      if (pastAssociations.length === 0) {
        setError('Selecciona en qué asociación(es) estuviste.');
        return;
      }
      if (leaveReasons.length === 0) {
        setError('Selecciona al menos un motivo por el que dejaste de asistir.');
        return;
      }
      if (!returnProposal.trim()) {
        setError('Cuéntanos qué tendría que cambiar o qué ofrecer para animarte a volver.');
        return;
      }
    } else if (routeType === 'never') {
      if (!awareness) {
        setError('Indica si conoces o has escuchado hablar del MJS.');
        return;
      }
      if (barrierReasons.length === 0) {
        setError('Selecciona al menos un motivo por el que no formas parte del MJS.');
        return;
      }
      if (attractiveActivities.length === 0) {
        setError('Selecciona al menos una actividad que te llamaría la atención.');
        return;
      }
      if (!convinceProposal.trim()) {
        setError('Cuéntanos con sinceridad qué necesitaríamos ofrecer para convencerte.');
        return;
      }
    }

    setSubmitting(true);
    try {
      await mjsStudyService.submitResponse({
        plantel,
        level,
        externalActivities,
        routeType,
        ...(routeType === 'active'
          ? {
              associations,
              tenure,
              belongingScore,
              stayReasons,
              recommendScore,
              foundInMjs: foundInMjs.trim(),
              improveSuggestion: improveSuggestion.trim(),
            }
          : {}),
        ...(routeType === 'former'
          ? {
              associations: pastAssociations,
              leaveReasons,
              returnProposal: returnProposal.trim(),
            }
          : {}),
        ...(routeType === 'never'
          ? {
              awareness,
              barrierReasons,
              attractiveActivities,
              convinceProposal: convinceProposal.trim(),
            }
          : {}),
        ...(routeType === 'former' || routeType === 'never'
          ? {
              interestedInJoining,
              interestedGroups:
                interestedInJoining === 'Sí, me interesa' ||
                interestedInJoining === 'Tal vez más adelante'
                  ? interestedGroups
                  : [],
              contactName:
                interestedInJoining === 'Sí, me interesa' ||
                interestedInJoining === 'Tal vez más adelante'
                  ? contactName.trim()
                  : '',
              contactInfo:
                interestedInJoining === 'Sí, me interesa' ||
                interestedInJoining === 'Tal vez más adelante'
                  ? contactInfo.trim()
                  : '',
            }
          : {}),
      });
      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Error al enviar Estudio MJS:', err);
      setError('No se pudo enviar tu respuesta. Revisa tu conexión e intenta nuevamente.');
    } finally {
      setSubmitting(false);
    }
  };

  if (syncing && !isOpen) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-2">
            <LogoImage type="esfer" className="h-7 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-7 w-auto" />
          </div>
          <div className="h-10 w-10 rounded-full border-4 border-pastoral/20 border-t-pastoral animate-spin mx-auto" />
          <h1 className="text-lg font-black text-slate-900">Cargando encuesta MJS...</h1>
        </div>
      </div>
    );
  }

  if (!isOpen) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 shadow-soft text-center space-y-4">
          <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-full px-4 py-2">
            <LogoImage type="esfer" className="h-7 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-7 w-auto" />
          </div>
          <div className="h-12 w-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-black text-slate-900">Encuesta cerrada</h1>
          <p className="text-sm text-slate-600">
            El <strong>Estudio sobre el MJS</strong> se encuentra cerrado en este momento.
          </p>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3F4DAE] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white p-8 shadow-2xl text-center space-y-5">
          <div className="h-16 w-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-black text-slate-900">¡Muchas gracias por participar!</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Tu respuesta anónima nos ayuda muchísimo a fortalecer y renovar las asociaciones del{' '}
              <strong>Movimiento Juvenil Salesiano (MJS)</strong> pensadas para ti.
            </p>
          </div>
          <div className="rounded-2xl bg-pastoral/5 border border-pastoral/15 px-4 py-3 text-xs font-semibold text-pastoral-deep italic">
            «Me basta que sean jóvenes para amarlos con toda el alma» — San Juan Bosco
          </div>
          <button
            type="button"
            onClick={() => {
              window.close();
              setCloseHint(true);
            }}
            className="w-full rounded-2xl bg-pastoral hover:bg-pastoral-deep text-white font-extrabold text-sm py-3"
          >
            Cerrar ventana
          </button>
          {closeHint && (
            <p className="text-xs font-semibold text-slate-500">
              Tu respuesta quedó guardada. Ya puedes cerrar esta pestaña.
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      <header className="bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-[#3F4DAE] text-white px-4 pt-6 pb-10">
        <div className="max-w-2xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2.5 bg-white/95 rounded-full px-4 py-1.5 shadow-sm">
            <LogoImage type="esfer" className="h-6 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <LogoImage type="pastoral" className="h-6 w-auto" />
            <span className="h-4 w-px bg-slate-200" />
            <img src={MJS_MAIN_LOGO} alt="MJS" className="h-6 w-auto object-contain" />
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-pastoral-gold">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Encuesta 100% Anónima · 2 minutos</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black leading-tight">
            Estudio sobre el Movimiento Juvenil Salesiano (MJS)
          </h1>
          <p className="text-xs sm:text-sm text-indigo-100 leading-relaxed">
            Queremos escuchar tu voz con total sinceridad — ya sea que participes en alguna
            asociación del MJS, hayas participado antes o nunca hayas asistido.
          </p>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 -mt-5">
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Bloque Inicial Común */}
          <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-card space-y-5">
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 uppercase">
                <MapPin className="h-3.5 w-3.5 text-pastoral" />
                <span>Plantel / Sede *</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {MJS_STUDY_PLANTELES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPlantel(p)}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-all ${
                      plantel === p
                        ? 'bg-pastoral border-pastoral text-white shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-pastoral/40'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 uppercase">
                <GraduationCap className="h-3.5 w-3.5 text-pastoral" />
                <span>Nivel / Etapa *</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {MJS_STUDY_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevel(lvl)}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-all ${
                      level === lvl
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-indigo-300'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 uppercase">
                <Calendar className="h-3.5 w-3.5 text-pastoral" />
                <span>¿Participas actualmente en actividades fuera de clase? (puedes elegir varias)</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {MJS_STUDY_EXTERNAL_ACTIVITIES.map((act) => {
                  const active = externalActivities.includes(act);
                  return (
                    <button
                      key={act}
                      type="button"
                      onClick={() =>
                        toggleMulti(externalActivities, setExternalActivities, act)
                      }
                      className={`rounded-xl border px-3 py-2 text-xs font-bold transition-all ${
                        active
                          ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-emerald-300'
                      }`}
                    >
                      {active ? '✓ ' : ''}
                      {act}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pregunta llave: 3 rutas */}
            <div className="space-y-2 pt-3 border-t border-slate-100">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 uppercase">
                <Users className="h-3.5 w-3.5 text-pastoral" />
                <span>¿Actualmente formas parte de alguna asociación del MJS? *</span>
              </label>
              <div className="grid grid-cols-1 gap-2.5">
                {MJS_STUDY_ROUTES.map((rt) => {
                  const active = routeType === rt.id;
                  return (
                    <button
                      key={rt.id}
                      type="button"
                      onClick={() => setRouteType(rt.id)}
                      className={`rounded-2xl border p-3.5 text-left transition-all ${
                        active
                          ? 'bg-pastoral/10 border-pastoral ring-2 ring-pastoral/20'
                          : 'bg-slate-50 border-slate-200 hover:border-pastoral/40'
                      }`}
                    >
                      <div className="text-sm font-black text-slate-900">{rt.label}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{rt.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* RUTA A: ACTIVOS */}
          {routeType === 'active' && (
            <section className="rounded-3xl bg-white border border-emerald-200 p-5 sm:p-6 shadow-card space-y-5">
              <div className="text-xs font-black uppercase tracking-wider text-emerald-700">
                Tu experiencia en el MJS
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-slate-700">
                  1. ¿En qué asociación(es) participas? * (puedes elegir varias)
                </label>
                <div className="flex flex-wrap gap-2">
                  {MJS_DIRECTORY_ASSOCIATIONS.map((a) => {
                    const active = associations.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => toggleMulti(associations, setAssociations, a)}
                        className={`rounded-xl border px-3 py-2 text-xs font-extrabold ${
                          active
                            ? 'bg-pastoral border-pastoral text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        {active ? '✓ ' : ''}
                        {a}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-slate-700">
                  2. ¿Cuánto tiempo llevas participando? *
                </label>
                <div className="flex flex-wrap gap-2">
                  {MJS_TENURE_OPTIONS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTenure(t)}
                      className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                        tenure === t
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-slate-700">
                  3. ¿Qué tan a gusto y parte del grupo te sientes? *
                </label>
                <StarScale
                  value={belongingScore}
                  onChange={setBelongingScore}
                  lowLabel="Poco a gusto"
                  highLabel="Me siento en casa"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-slate-700">
                  4. ¿Qué es lo que más te gusta y hace que te quedes? * (elige hasta 3)
                </label>
                <div className="flex flex-wrap gap-2">
                  {MJS_STAY_REASONS.map((r) => {
                    const active = stayReasons.includes(r);
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => toggleMulti(stayReasons, setStayReasons, r, 3)}
                        className={`rounded-xl border px-3 py-2 text-xs font-bold text-left ${
                          active
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        {active ? '✓ ' : ''}
                        {r}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-slate-700">
                  5. ¿Recomendarías a un amigo entrar al MJS? *
                </label>
                <StarScale
                  value={recommendScore}
                  onChange={setRecommendScore}
                  lowLabel="No lo recomendaría"
                  highLabel="Totalmente sí"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-slate-700">
                  6. ¿Qué has encontrado en el MJS que no encuentras en otros espacios? *
                </label>
                <textarea
                  rows={3}
                  value={foundInMjs}
                  onChange={(e) => setFoundInMjs(e.target.value)}
                  placeholder="Cuéntanos con tus palabras..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:outline-none focus:border-pastoral focus:bg-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-slate-700">
                  7. Si pudieras mejorar o cambiar algo de tu asociación o del MJS, ¿qué sería?{' '}
                  <span className="text-slate-400 font-normal">(opcional)</span>
                </label>
                <textarea
                  rows={2}
                  value={improveSuggestion}
                  onChange={(e) => setImproveSuggestion(e.target.value)}
                  placeholder="Tu idea nos ayuda a crecer..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:outline-none focus:border-pastoral focus:bg-white"
                />
              </div>
            </section>
          )}

          {/* RUTA B: EX-INTEGRANTES */}
          {routeType === 'former' && (
            <section className="rounded-3xl bg-white border border-amber-200 p-5 sm:p-6 shadow-card space-y-5">
              <div className="text-xs font-black uppercase tracking-wider text-amber-800">
                Tu experiencia anterior en el MJS
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-slate-700">
                  1. ¿En qué asociación(es) estuviste? *
                </label>
                <div className="flex flex-wrap gap-2">
                  {MJS_DIRECTORY_ASSOCIATIONS.map((a) => {
                    const active = pastAssociations.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => toggleMulti(pastAssociations, setPastAssociations, a)}
                        className={`rounded-xl border px-3 py-2 text-xs font-extrabold ${
                          active
                            ? 'bg-pastoral border-pastoral text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        {active ? '✓ ' : ''}
                        {a}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-slate-700">
                  2. ¿Por qué dejaste de asistir? * (puedes elegir varios motivos)
                </label>
                <div className="flex flex-wrap gap-2">
                  {MJS_LEAVE_REASONS.map((r) => {
                    const active = leaveReasons.includes(r);
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => toggleMulti(leaveReasons, setLeaveReasons, r)}
                        className={`rounded-xl border px-3 py-2 text-xs font-bold text-left ${
                          active
                            ? 'bg-amber-600 border-amber-600 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        {active ? '✓ ' : ''}
                        {r}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-slate-700">
                  3. ¿Qué tendría que cambiar o qué necesitaríamos ofrecerte para animarte a regresar? *
                </label>
                <textarea
                  rows={3}
                  value={returnProposal}
                  onChange={(e) => setReturnProposal(e.target.value)}
                  placeholder="Sé totalmente sincero(a), nos sirve muchísimo escucharte..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:outline-none focus:border-pastoral focus:bg-white"
                />
              </div>
            </section>
          )}

          {/* RUTA C: NUNCA HAN PARTICIPADO */}
          {routeType === 'never' && (
            <section className="rounded-3xl bg-white border border-indigo-200 p-5 sm:p-6 shadow-card space-y-5">
              <div className="text-xs font-black uppercase tracking-wider text-indigo-800">
                Queremos conocer tu punto de vista
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-slate-700">
                  1. ¿Conoces el MJS o has escuchado de alguna de sus asociaciones (ads, PDB, Grumis, Realsa, Forofos, Acólitos, Coros, ECOS, CJDB)? *
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {MJS_AWARENESS_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setAwareness(opt)}
                      className={`rounded-xl border px-3.5 py-2.5 text-xs font-extrabold text-left ${
                        awareness === opt
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-slate-700">
                  2. ¿Cuál es el motivo principal por el que no formas parte? * (elige hasta 3)
                </label>
                <div className="flex flex-wrap gap-2">
                  {MJS_BARRIER_REASONS.map((r) => {
                    const active = barrierReasons.includes(r);
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => toggleMulti(barrierReasons, setBarrierReasons, r, 3)}
                        className={`rounded-xl border px-3 py-2 text-xs font-bold text-left ${
                          active
                            ? 'bg-rose-600 border-rose-600 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        {active ? '✓ ' : ''}
                        {r}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-slate-700">
                  3. ¿Qué tipo de actividades te llamarían más la atención para animarte a probar? * (elige hasta 3)
                </label>
                <div className="flex flex-wrap gap-2">
                  {MJS_ATTRACTIVE_ACTIVITIES.map((a) => {
                    const active = attractiveActivities.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() =>
                          toggleMulti(attractiveActivities, setAttractiveActivities, a, 3)
                        }
                        className={`rounded-xl border px-3 py-2 text-xs font-bold text-left ${
                          active
                            ? 'bg-pastoral border-pastoral text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        {active ? '✓ ' : ''}
                        {a}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-slate-700">
                  4. Con toda sinceridad, ¿qué necesitaríamos ofrecer o cambiar para convencerte de darle una oportunidad al MJS? *
                </label>
                <textarea
                  rows={3}
                  value={convinceProposal}
                  onChange={(e) => setConvinceProposal(e.target.value)}
                  placeholder="Horarios, actividades, ambiente, temas..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:outline-none focus:border-pastoral focus:bg-white"
                />
              </div>
            </section>
          )}

          {/* BLOQUE OPCIONAL DE INTERÉS EN UNIRSE (RUTAS B Y C) */}
          {(routeType === 'former' || routeType === 'never') && (
            <section className="rounded-3xl bg-gradient-to-br from-emerald-50/80 via-white to-sky-50/70 border border-emerald-200 p-5 sm:p-6 shadow-card space-y-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-emerald-800">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                  <span>¿Te gustaría participar en algún grupo del MJS?</span>
                </div>
                <p className="text-xs text-slate-600">
                  Pregunta opcional. Si te interesa que te invitemos o te pasemos horarios, puedes
                  dejarnos tus datos; si prefieres mantener tu encuesta 100% anónima, déjalos en
                  blanco.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {['Sí, me interesa', 'Tal vez más adelante', 'Por ahora no'].map((opt) => {
                  const active = interestedInJoining === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setInterestedInJoining(opt)}
                      className={`rounded-xl border px-3.5 py-2.5 text-xs font-extrabold transition-all ${
                        active
                          ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {(interestedInJoining === 'Sí, me interesa' ||
                interestedInJoining === 'Tal vez más adelante') && (
                <div className="space-y-4 pt-2 border-t border-emerald-200/70">
                  <div className="space-y-2">
                    <label className="block text-xs font-extrabold text-slate-700">
                      ¿Qué asociación o grupo te llama la atención?{' '}
                      <span className="text-slate-400 font-normal">(opcional)</span>
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {[...MJS_DIRECTORY_ASSOCIATIONS, 'Todavía no sé / recomiéndenme uno'].map(
                        (grp) => {
                          const active = interestedGroups.includes(grp);
                          return (
                            <button
                              key={grp}
                              type="button"
                              onClick={() =>
                                toggleMulti(interestedGroups, setInterestedGroups, grp, 5)
                              }
                              className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                                active
                                  ? 'bg-pastoral border-pastoral text-white'
                                  : 'bg-white border-slate-200 text-slate-700 hover:border-pastoral/40'
                              }`}
                            >
                              {active ? '✓ ' : ''}
                              {grp}
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-extrabold text-slate-700">
                        Tu nombre <span className="text-slate-400 font-normal">(opcional)</span>
                      </label>
                      <input
                        type="text"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Ej. Sofía Ramírez"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-extrabold text-slate-700">
                        WhatsApp o correo{' '}
                        <span className="text-slate-400 font-normal">(opcional)</span>
                      </label>
                      <input
                        type="text"
                        value={contactInfo}
                        onChange={(e) => setContactInfo(e.target.value)}
                        placeholder="Ej. 614 123 4567 o correo@gmail.com"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {error && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2 text-xs font-bold text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {routeType && (
            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-pastoral hover:bg-pastoral-deep disabled:opacity-50 text-white font-black text-sm py-3.5 shadow-md transition-colors"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? 'Enviando respuesta...' : 'Enviar mi respuesta anónima'}</span>
            </button>
          )}
        </form>
      </main>
    </div>
  );
}
