import React, { useState } from 'react';
import {
  Lock,
  ShieldCheck,
  Users,
  Eye,
  Mail,
  KeyRound,
  AlertCircle,
  Flame,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { LogoImage } from '../common/LogoImage';
import { InstallPwaButton } from '../common/InstallPwaButton';
import { ROLES } from '../../constants/config';
import { authService, DEMO_USERS } from '../../services/authService';

export function BackstageGate({ onAuthenticated, onCancel }) {
  const [selectedRole, setSelectedRole] = useState('pastoral'); // 'pastoral' | ROLES.ANIMADOR
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'activate'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState('');
  const [error, setError] = useState('');

  const isFirebase = authService.isFirebaseMode();
  const isActivatingAnimator = selectedRole === ROLES.ANIMADOR && authMode === 'activate';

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
    setEmail(demoUser.email);
    setPassword(demoUser.password);
    setError('');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1A235A] via-[#2B3890] to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5">
        {/* Tarjeta principal de Login */}
        <div className="rounded-3xl bg-white/10 backdrop-blur-xl border border-white/20 p-6 sm:p-8 text-white shadow-2xl space-y-5">
          {/* Logos en píldora blanca */}
          <div className="flex flex-col items-center text-center space-y-3.5">
            <div className="inline-flex items-center gap-3 bg-white rounded-full px-5 py-2.5 shadow-lg">
              <LogoImage type="esfer" className="h-8 w-auto" />
              <span className="h-5 w-px bg-slate-200" />
              <LogoImage type="pastoral" className="h-8 w-auto" />
            </div>

            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-pastoral-gold/20 border border-pastoral-gold/30 px-3 py-0.5 text-[11px] font-extrabold text-pastoral-gold uppercase tracking-wider">
                <Lock className="h-3 w-3" />
                <span>Departamento de Pastoral</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black mt-2 tracking-tight">
                Administración Pastoral
              </h1>
              <p className="text-xs text-blue-200 mt-1">
                ESFER Salesianos Chihuahua · Acceso individual por usuario
              </p>
            </div>
          </div>

          {/* Indicador de estado Firebase */}
          <div
            className={`rounded-2xl border px-3.5 py-2 text-[11px] font-semibold flex items-center justify-center gap-2 ${
              isFirebase
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
                : 'bg-white/10 border-white/15 text-blue-100'
            }`}
          >
            {isFirebase ? (
              <>
                <Flame className="h-3.5 w-3.5 text-pastoral-gold shrink-0" />
                <span>Conectado a Firebase Auth y Firestore en tiempo real</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5 text-pastoral-cyan shrink-0" />
                <span>Listo para Firebase (.env pendiente) · Modo prueba local activo</span>
              </>
            )}
          </div>

          {/* Selector de perfil */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSelectedRole('pastoral');
                setError('');
              }}
              className={`rounded-2xl p-3.5 text-left border transition-all ${
                selectedRole === 'pastoral'
                  ? 'bg-white text-pastoral-deep border-white shadow-md'
                  : 'bg-white/5 text-blue-100 border-white/15 hover:bg-white/10'
              }`}
            >
              <ShieldCheck
                className={`h-5 w-5 mb-1.5 ${
                  selectedRole === 'pastoral' ? 'text-pastoral' : 'text-pastoral-gold'
                }`}
              />
              <div className="text-xs font-extrabold leading-tight">Equipo de Pastoral</div>
              <div
                className={`text-[10px] mt-0.5 ${
                  selectedRole === 'pastoral' ? 'text-slate-500' : 'text-blue-200/80'
                }`}
              >
                SDB · Coordinador · Auxiliares
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedRole(ROLES.ANIMADOR);
                setError('');
              }}
              className={`rounded-2xl p-3.5 text-left border transition-all ${
                selectedRole === ROLES.ANIMADOR
                  ? 'bg-white text-pastoral-deep border-white shadow-md'
                  : 'bg-white/5 text-blue-100 border-white/15 hover:bg-white/10'
              }`}
            >
              <Users
                className={`h-5 w-5 mb-1.5 ${
                  selectedRole === ROLES.ANIMADOR ? 'text-pastoral' : 'text-pastoral-cyan'
                }`}
              />
              <div className="text-xs font-extrabold leading-tight">Animador MJS</div>
              <div
                className={`text-[10px] mt-0.5 ${
                  selectedRole === ROLES.ANIMADOR ? 'text-slate-500' : 'text-blue-200/80'
                }`}
              >
                Repositorio MJS
              </div>
            </button>
          </div>

          {/* Formulario Correo y Contraseña */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {selectedRole === ROLES.ANIMADOR && (
              <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-black/20 p-1 border border-white/15">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setError('');
                  }}
                  className={`rounded-xl py-2 text-[11px] font-extrabold transition-all ${
                    authMode === 'login'
                      ? 'bg-white text-pastoral-deep shadow-xs'
                      : 'text-blue-100 hover:text-white'
                  }`}
                >
                  Ya tengo cuenta
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('activate');
                    setError('');
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-extrabold transition-all ${
                    authMode === 'activate'
                      ? 'bg-pastoral-gold text-pastoral-deep shadow-xs'
                      : 'text-blue-100 hover:text-white'
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Activar mi cuenta</span>
                </button>
              </div>
            )}

            {isActivatingAnimator && (
              <div className="rounded-xl bg-white/10 border border-white/20 px-3.5 py-2.5 text-[11px] text-blue-100 leading-relaxed">
                Escribe el <strong>mismo correo (Gmail o personal)</strong> con el que te
                registraste en el Directorio MJS y crea tu contraseña para entrar.
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-blue-100 mb-1">
                {selectedRole === ROLES.ANIMADOR
                  ? 'Correo electrónico (Gmail o personal)'
                  : 'Correo institucional'}
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-blue-200 absolute left-3.5 top-1/2 -translate-y-1/2" />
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
                  className="w-full rounded-2xl bg-white/10 border border-white/25 pl-10 pr-4 py-2.5 text-sm font-semibold text-white placeholder:text-blue-200/50 focus:outline-none focus:ring-2 focus:ring-pastoral-gold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-blue-100 mb-1">
                {isActivatingAnimator ? 'Crea una contraseña nueva para esta app' : 'Contraseña'}
              </label>
              <div className="relative">
                <KeyRound className="h-4 w-4 text-blue-200 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={isActivatingAnimator ? 6 : undefined}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                  placeholder="••••••••"
                  className="w-full rounded-2xl bg-white/10 border border-white/25 pl-10 pr-4 py-2.5 text-sm font-semibold text-white placeholder:text-blue-200/50 focus:outline-none focus:ring-2 focus:ring-pastoral-gold"
                />
              </div>
              {isActivatingAnimator && (
                <p className="text-[11px] text-amber-200/90 mt-1">
                  Inventa una contraseña nueva (mín. 6 caracteres) solo para el Portal; no uses la
                  contraseña real de tu Gmail.
                </p>
              )}
            </div>

            {isActivatingAnimator && (
              <div>
                <label className="block text-xs font-bold text-blue-100 mb-1">
                  Confirmar contraseña
                </label>
                <div className="relative">
                  <KeyRound className="h-4 w-4 text-blue-200 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setError('');
                    }}
                    placeholder="Repite tu contraseña"
                    className="w-full rounded-2xl bg-white/10 border border-white/25 pl-10 pr-4 py-2.5 text-sm font-semibold text-white placeholder:text-blue-200/50 focus:outline-none focus:ring-2 focus:ring-pastoral-gold"
                  />
                </div>
              </div>
            )}

            {verificationNotice && (
              <div className="rounded-xl bg-emerald-500/20 border border-emerald-300/45 px-3.5 py-3 text-xs text-emerald-50 space-y-2">
                <div className="font-bold leading-relaxed">{verificationNotice}</div>
                {email && password && (
                  <button
                    type="button"
                    disabled={resendingVerification}
                    onClick={handleResendVerification}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1 text-[11px] font-extrabold text-white transition-colors disabled:opacity-60"
                  >
                    {resendingVerification ? 'Reenviando...' : 'Reenviar correo de verificación'}
                  </button>
                )}
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-500/20 border border-rose-400/40 px-3.5 py-2.5 text-xs text-rose-100">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-2xl bg-pastoral-gold hover:bg-amber-400 disabled:opacity-60 text-pastoral-deep font-black text-sm py-3.5 shadow-lg transition-all"
            >
              {loading
                ? isActivatingAnimator
                  ? 'Activando cuenta...'
                  : 'Verificando acceso...'
                : isActivatingAnimator
                  ? 'Activar mi cuenta y entrar'
                  : 'Iniciar Sesión'}
            </button>
          </form>

          {/* Accesos rápidos de prueba (solo visibles en modo desarrollo cuando .env de Firebase no está configurado) */}
          {import.meta.env.DEV && !isFirebase && DEMO_USERS.length > 0 && (
            <div className="rounded-2xl bg-black/25 border border-white/10 p-3 space-y-2">
              <div className="text-[11px] font-bold text-white/90 text-center">
                Accesos de prueba locales (clic para rellenar)
              </div>
              <div className="flex flex-wrap justify-center gap-1.5">
                {DEMO_USERS.map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => quickFillDemo(u)}
                    className="rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 px-2.5 py-1 text-[10px] font-bold text-blue-100 transition-colors"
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

        {/* Acceso secundario al Visor Público e Instalación PWA */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 px-5 py-2.5 text-xs font-bold text-blue-100 hover:text-white transition-all"
          >
            <Eye className="h-4 w-4 text-pastoral-cyan" />
            <span>Abrir Visor Público (Comunidad y Familias)</span>
          </button>
          <InstallPwaButton variant="dark" />
        </div>
      </div>
    </div>
  );
}
