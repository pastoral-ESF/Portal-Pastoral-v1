import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  Users,
  Mail,
  KeyRound,
  AlertCircle,
  UserPlus,
  Eye,
  EyeOff,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import { InstallPwaButton } from '../common/InstallPwaButton';
import { ROLES } from '../../constants/config';
import { authService, DEMO_USERS } from '../../services/authService';

const WAVE_STEPS = 28;
const SVG_W = 1000;
const SVG_H = 620;

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

const SALESIAN_S_CONTROL = [
  [0.0, 54],
  [0.2, -8],
  [0.35, -42],
  [0.46, 12],
  [0.57, 46],
  [0.78, -6],
  [1.0, -54],
];

/**
 * Interpolación suave (Catmull-Rom 1D) para trazar la silueta de la "S" Salesiana
 * en la frontera blanca del divisor.
 */
function sampleSalesianSCurve(ratio) {
  const pts = SALESIAN_S_CONTROL;
  const r = Math.max(0, Math.min(1, ratio));
  let idx = 0;
  while (idx < pts.length - 2 && r > pts[idx + 1][0]) {
    idx += 1;
  }
  const p0 = pts[Math.max(0, idx - 1)][1];
  const p1 = pts[idx][1];
  const p2 = pts[idx + 1][1];
  const p3 = pts[Math.min(pts.length - 1, idx + 2)][1];
  const span = pts[idx + 1][0] - pts[idx][0] || 1;
  const t = Math.max(0, Math.min(1, (r - pts[idx][0]) / span));
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/**
 * Genera el contorno orgánico tipo líquido usando la silueta de la S Salesiana
 * en reposo y dos ondas sinusoidales durante la transición.
 */
function buildLiquidPanelPath(progress, phases) {
  const ease = easeInOutCubic(progress);
  const sweepSurge = Math.sin(progress * Math.PI);
  const leftPoints = [];
  const rightPoints = [];

  for (let i = 0; i <= WAVE_STEPS; i += 1) {
    const ratio = i / WAVE_STEPS;
    const y = ratio * SVG_H;

    // Silueta de la S Salesiana en reposo
    const restWave = sampleSalesianSCurve(ratio);

    const dynamicWaveA =
      sweepSurge *
      (58 * Math.sin(ratio * Math.PI * 2.6 + phases.p1) +
        28 * Math.cos(ratio * Math.PI * 4.7 + phases.p2));

    const dynamicWaveB =
      sweepSurge *
      (64 * Math.sin(ratio * Math.PI * 2.4 + phases.p3) +
        30 * Math.cos(ratio * Math.PI * 4.3 + phases.p4));

    const leftX =
      ease <= 0.001
        ? 0
        : Math.max(0, Math.min(SVG_W, ease * 505 + restWave * ease + dynamicWaveA));

    const rightX =
      ease >= 0.999
        ? SVG_W
        : Math.max(
            leftX + 4,
            Math.min(SVG_W, 492 + ease * 508 + restWave * (1 - ease) + dynamicWaveB)
          );

    leftPoints.push([leftX, y]);
    rightPoints.push([rightX, y]);
  }

  // Construye una curva suave con puntos medios cuadráticos por cada borde
  const buildSmoothSegment = (pts, reverse = false) => {
    const list = reverse ? [...pts].reverse() : pts;
    let d = '';
    for (let i = 0; i < list.length - 1; i += 1) {
      const [x0, y0] = list[i];
      const [x1, y1] = list[i + 1];
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      d += ` Q ${x0.toFixed(1)} ${y0.toFixed(1)}, ${mx.toFixed(1)} ${my.toFixed(1)}`;
    }
    const last = list[list.length - 1];
    d += ` L ${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
    return d;
  };

  const firstRight = rightPoints[0];
  const lastLeft = leftPoints[leftPoints.length - 1];
  const firstLeft = leftPoints[0];

  return (
    `M ${firstLeft[0].toFixed(1)} ${firstLeft[1].toFixed(1)}` +
    ` L ${firstRight[0].toFixed(1)} ${firstRight[1].toFixed(1)}` +
    buildSmoothSegment(rightPoints, false) +
    ` L ${lastLeft[0].toFixed(1)} ${lastLeft[1].toFixed(1)}` +
    buildSmoothSegment(leftPoints, true) +
    ' Z'
  );
}

function PastoralVisualIllustration({ isActivating }) {
  return (
    <div className="relative flex items-center justify-center w-44 h-44 mx-auto">
      {/* Halo suave */}
      <div
        className={`absolute inset-0 rounded-full transition-all duration-700 ${
          isActivating
            ? 'bg-gradient-to-br from-amber-100/90 via-sky-50 to-indigo-100/70 scale-105'
            : 'bg-gradient-to-br from-blue-50 via-indigo-50/90 to-amber-50/70'
        }`}
      />
      <div className="absolute inset-4 rounded-full border border-indigo-200/50 bg-white/85 backdrop-blur-xs shadow-inner" />

      {/* Logo oficial del Departamento de Pastoral */}
      <LogoImage
        type="pastoral"
        className="relative h-24 w-auto object-contain drop-shadow-sm"
      />
    </div>
  );
}

export function BackstageGate({ onAuthenticated }) {
  const [selectedRole, setSelectedRole] = useState('pastoral'); // 'pastoral' | ROLES.ANIMADOR
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'activate'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState('');
  const [error, setError] = useState('');

  const isFirebase = authService.isFirebaseMode();
  const isActivatingAnimator = selectedRole === ROLES.ANIMADOR && authMode === 'activate';

  // Estado animado de la transición líquida: 0 = panel blanco a la izquierda, 1 = panel blanco a la derecha
  const [liquidProgress, setLiquidProgress] = useState(0);
  const [contentVisible, setContentVisible] = useState(true);
  const progressRef = useRef(0);
  const rafRef = useRef(null);
  const phasesRef = useRef({ p1: 0.4, p2: 1.9, p3: 2.8, p4: 0.9 });

  useEffect(() => {
    const target = isActivatingAnimator ? 1 : 0;
    if (Math.abs(progressRef.current - target) < 0.001) return undefined;

    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    // Nuevas fases aleatorias por transición para que cada ola se sienta orgánica
    phasesRef.current = {
      p1: Math.random() * Math.PI * 2,
      p2: Math.random() * Math.PI * 2,
      p3: Math.random() * Math.PI * 2,
      p4: Math.random() * Math.PI * 2,
    };

    setContentVisible(false);
    const startVal = progressRef.current;
    const duration = 680;
    const startTime = performance.now();

    const tick = (now) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const next = startVal + (target - startVal) * t;
      progressRef.current = next;
      setLiquidProgress(next);

      if (t >= 0.62) {
        setContentVisible(true);
      }

      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        progressRef.current = target;
        setLiquidProgress(target);
        setContentVisible(true);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isActivatingAnimator]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setVerificationNotice('');
    if (isActivatingAnimator && password !== confirmPassword) {
      setError('Las contraseñas no coinciden. Verifica ambos campos.');
      return;
    }
    setLoading(true);
    try {
      if (isActivatingAnimator) {
        const res = await authService.activateAnimatorAccount({ email, password });
        if (res?.pendingEmailVerification) {
          setAuthMode('login');
          setConfirmPassword('');
          setVerificationNotice(
            `¡Cuenta creada! Enviamos un correo de verificación a ${res.email} (revisa también Spam / No deseado). Haz clic en el enlace que recibiste y luego presiona "Iniciar Sesión".`
          );
          return;
        }
        onAuthenticated(res);
      } else {
        const user = await authService.login({
          email,
          password,
          expectedRole: selectedRole,
        });
        onAuthenticated(user);
      }
    } catch (err) {
      if (err?.code === 'auth/email-not-verified') {
        setVerificationNotice(err.message);
      } else {
        setError(err?.message || 'No se pudo iniciar sesión. Verifica tus credenciales.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    setError('');
    setResendingVerification(true);
    try {
      const res = await authService.resendAnimatorVerificationEmail({ email, password });
      if (res?.alreadyVerified && res?.user) {
        onAuthenticated(res.user);
        return;
      }
      setVerificationNotice(
        `Correo de verificación reenviado a ${res?.email || email}. Revisa tu bandeja de entrada o Spam, abre el enlace y luego presiona "Iniciar Sesión".`
      );
    } catch (err) {
      setError(err?.message || 'No se pudo reenviar el correo de verificación.');
    } finally {
      setResendingVerification(false);
    }
  };

  const quickFillDemo = (demoUser) => {
    setSelectedRole(demoUser.role === ROLES.ANIMADOR ? ROLES.ANIMADOR : 'pastoral');
    setAuthMode('login');
    setEmail(demoUser.email);
    setPassword(demoUser.password);
    setError('');
  };

  const liquidPath = buildLiquidPanelPath(liquidProgress, phasesRef.current);
  const swapped = liquidProgress > 0.5;

  return (
    <div className="min-h-screen relative overflow-hidden bg-gradient-to-br from-[#0F173D] via-[#1A235A] to-[#28358A] flex items-center justify-center p-4 sm:p-6">
      {/* Acentos ambientales sutiles en el fondo */}
      <div
        className="pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full bg-pastoral-cyan/15 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-pastoral-gold/15 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative w-full max-w-4xl space-y-4">
        {/* Tarjeta Split-Panel con transición líquida */}
        <div className="relative rounded-[2rem] bg-[#161F52] shadow-[0_28px_70px_-15px_rgba(7,11,34,0.65)] border border-white/10 overflow-hidden md:min-h-[600px]">
          {/* Fondo SVG líquido (Escritorio / Tablet) */}
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            preserveAspectRatio="none"
            className="hidden md:block absolute inset-0 w-full h-full pointer-events-none z-10"
            aria-hidden="true"
          >
            <path d={liquidPath} fill="#FFFFFF" />
          </svg>

          {/* Contenido en rejilla de 2 columnas (invierte lados en modo Activación) */}
          <div className="relative z-20 grid grid-cols-1 md:grid-cols-2 md:min-h-[600px]">
            {/* PANEL CLARO (Identidad Visual ESFER Pastoral) */}
            <div
              className={`bg-white md:bg-transparent px-6 py-8 sm:px-10 md:py-10 flex flex-col justify-between relative ${
                swapped ? 'md:order-2' : 'md:order-1'
              }`}
            >
              {/* Encabezado: logo ESFER Salesianos centrado y de mayor tamaño */}
              <div
                className={`flex items-center justify-center transition-opacity duration-300 ${
                  contentVisible ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <LogoImage type="esfer" className="h-12 sm:h-14 w-auto object-contain" />
              </div>

              {/* Centro visual */}
              <div
                className={`my-6 md:my-0 text-center space-y-4 transition-all duration-300 ${
                  contentVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
                }`}
              >
                <PastoralVisualIllustration isActivating={isActivatingAnimator} />

                <div className="space-y-2 max-w-xs mx-auto">
                  {isActivatingAnimator && (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-100 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-pastoral">
                      <Sparkles className="h-3 w-3 text-pastoral-gold" />
                      <span>Movimiento Juvenil Salesiano</span>
                    </div>
                  )}
                  <h2 className="text-xl sm:text-2xl font-black text-pastoral-deep tracking-tight leading-snug">
                    {isActivatingAnimator
                      ? 'Activa tu acceso MJS'
                      : 'Sistema de Administración Pastoral'}
                  </h2>
                  {isActivatingAnimator && (
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Crea tu contraseña personal usando el correo registrado en el Directorio MJS.
                    </p>
                  )}
                </div>
              </div>

              {/* Pie sutil del panel claro centrado */}
              <div
                className={`hidden md:block text-center text-[11px] font-semibold text-slate-400 transition-opacity duration-300 ${
                  contentVisible ? 'opacity-100' : 'opacity-0'
                }`}
              >
                «Buenos cristianos y honrados ciudadanos»
              </div>

              {/* Curva orgánica separadora en móvil */}
              <svg
                viewBox="0 0 400 28"
                preserveAspectRatio="none"
                className="md:hidden absolute -bottom-px left-0 w-full h-6 text-[#161F52]"
                aria-hidden="true"
              >
                <path
                  d="M0,14 C110,32 270,-4 400,16 L400,28 L0,28 Z"
                  fill="currentColor"
                />
              </svg>
            </div>

            {/* PANEL OSCURO (Formulario de acceso) */}
            <div
              className={`px-6 py-8 sm:px-10 md:py-10 flex flex-col justify-center text-white ${
                swapped ? 'md:order-1' : 'md:order-2'
              }`}
            >
              <div
                className={`w-full max-w-sm mx-auto space-y-5 transition-all duration-300 ${
                  contentVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
                }`}
              >
                <div className="space-y-1">
                  <h1 className="text-2xl sm:text-[26px] font-black tracking-tight">
                    {isActivatingAnimator ? 'Crear cuenta' : 'Iniciar Sesión'}
                  </h1>
                  <p className="text-xs text-blue-200/80">
                    {isActivatingAnimator
                      ? 'Completa los datos para activar tu acceso.'
                      : 'Ingresa con tu cuenta institucional o de animador.'}
                  </p>
                </div>

                {/* Selector de perfil (Equipo Pastoral / Animador MJS) */}
                <div className="grid grid-cols-2 gap-2 rounded-2xl bg-black/20 p-1.5 border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('pastoral');
                      setAuthMode('login');
                      setError('');
                      setVerificationNotice('');
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-2 text-xs font-extrabold transition-all ${
                      selectedRole === 'pastoral'
                        ? 'bg-white text-pastoral-deep shadow-md'
                        : 'text-blue-100/85 hover:text-white'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>Equipo Pastoral</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole(ROLES.ANIMADOR);
                      setError('');
                      setVerificationNotice('');
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-2 text-xs font-extrabold transition-all ${
                      selectedRole === ROLES.ANIMADOR
                        ? 'bg-white text-pastoral-deep shadow-md'
                        : 'text-blue-100/85 hover:text-white'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5 shrink-0" />
                    <span>Animador MJS</span>
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-blue-200/80 mb-1.5">
                      {selectedRole === ROLES.ANIMADOR
                        ? 'Correo electrónico'
                        : 'Correo institucional'}
                    </label>
                    <div className="relative">
                      <Mail className="h-4 w-4 text-blue-200/70 absolute left-4 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          setError('');
                        }}
                        placeholder={
                          selectedRole === ROLES.ANIMADOR
                            ? 'tucorreo@gmail.com'
                            : 'usuario@esfersalesianos.edu.mx'
                        }
                        className="w-full rounded-2xl bg-white/[0.09] border border-white/15 pl-11 pr-4 py-3 text-sm font-medium text-white placeholder:text-blue-200/40 focus:outline-none focus:bg-white/[0.13] focus:border-pastoral-gold focus:ring-2 focus:ring-pastoral-gold/30 transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-blue-200/80 mb-1.5">
                      {isActivatingAnimator ? 'Nueva contraseña (mín. 6)' : 'Contraseña'}
                    </label>
                    <div className="relative">
                      <KeyRound className="h-4 w-4 text-blue-200/70 absolute left-4 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={isActivatingAnimator ? 6 : undefined}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setError('');
                        }}
                        placeholder="••••••••"
                        className="w-full rounded-2xl bg-white/[0.09] border border-white/15 pl-11 pr-11 py-3 text-sm font-medium text-white placeholder:text-blue-200/40 focus:outline-none focus:bg-white/[0.13] focus:border-pastoral-gold focus:ring-2 focus:ring-pastoral-gold/30 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-blue-200/60 hover:text-white transition-colors"
                        title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isActivatingAnimator && (
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-blue-200/80 mb-1.5">
                        Confirmar contraseña
                      </label>
                      <div className="relative">
                        <KeyRound className="h-4 w-4 text-blue-200/70 absolute left-4 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            setError('');
                          }}
                          placeholder="Repite tu contraseña"
                          className="w-full rounded-2xl bg-white/[0.09] border border-white/15 pl-11 pr-4 py-3 text-sm font-medium text-white placeholder:text-blue-200/40 focus:outline-none focus:bg-white/[0.13] focus:border-pastoral-gold focus:ring-2 focus:ring-pastoral-gold/30 transition-all"
                        />
                      </div>
                    </div>
                  )}

                  {verificationNotice && (
                    <div className="rounded-2xl bg-emerald-500/20 border border-emerald-300/40 px-3.5 py-3 text-xs text-emerald-50 space-y-2">
                      <div className="font-semibold leading-relaxed">{verificationNotice}</div>
                      {email && password && (
                        <button
                          type="button"
                          disabled={resendingVerification}
                          onClick={handleResendVerification}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 px-3 py-1 text-[11px] font-extrabold text-white transition-colors disabled:opacity-60"
                        >
                          {resendingVerification
                            ? 'Reenviando...'
                            : 'Reenviar correo de verificación'}
                        </button>
                      )}
                    </div>
                  )}

                  {error && (
                    <div className="flex items-start gap-2 rounded-2xl bg-rose-500/20 border border-rose-400/40 px-3.5 py-2.5 text-xs text-rose-100">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-pastoral-gold hover:bg-amber-400 active:scale-[0.99] disabled:opacity-60 text-pastoral-deep font-black text-sm py-3.5 shadow-lg shadow-black/20 transition-all mt-1"
                  >
                    <span>
                      {loading
                        ? isActivatingAnimator
                          ? 'Creando acceso...'
                          : 'Ingresando...'
                        : isActivatingAnimator
                        ? 'Activar mi cuenta'
                        : 'Iniciar Sesión'}
                    </span>
                    {!loading && <ArrowRight className="h-4 w-4" />}
                  </button>
                </form>

                {/* Enlace inferior estilo liquid swap para Animadores MJS */}
                {selectedRole === ROLES.ANIMADOR && (
                  <div className="pt-1 text-center text-xs text-blue-200/80">
                    {authMode === 'login' ? (
                      <>
                        ¿Aún no activas tu cuenta MJS?{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('activate');
                            setError('');
                            setVerificationNotice('');
                          }}
                          className="inline-flex items-center gap-1 font-extrabold text-pastoral-gold hover:text-amber-300 underline underline-offset-4 transition-colors"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          <span>Activar ahora</span>
                        </button>
                      </>
                    ) : (
                      <>
                        ¿Ya tienes tu cuenta activa?{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('login');
                            setError('');
                          }}
                          className="font-extrabold text-pastoral-gold hover:text-amber-300 underline underline-offset-4 transition-colors"
                        >
                          Iniciar sesión
                        </button>
                      </>
                    )}
                  </div>
                )}

                {/* Accesos rápidos de prueba (solo desarrollo local sin Firebase) */}
                {import.meta.env.DEV && !isFirebase && DEMO_USERS.length > 0 && (
                  <div className="rounded-2xl bg-black/25 border border-white/10 p-3 space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-blue-200/70 text-center">
                      Accesos de desarrollo
                    </div>
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {DEMO_USERS.map((u) => (
                        <button
                          key={u.uid}
                          type="button"
                          onClick={() => quickFillDemo(u)}
                          className="rounded-full bg-white/10 hover:bg-white/20 border border-white/15 px-2.5 py-1 text-[10px] font-bold text-blue-100 transition-colors"
                        >
                          {u.plantel === 'General'
                            ? 'Coord. General'
                            : u.role === ROLES.ANIMADOR
                            ? 'Animador MJS'
                            : `Agente ${u.plantel}`}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Instalación PWA discreta (sin enlace al portal público) */}
        <div className="flex justify-center">
          <InstallPwaButton variant="dark" />
        </div>
      </div>
    </div>
  );
}
