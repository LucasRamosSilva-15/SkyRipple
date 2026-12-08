import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Eye, EyeOff, ArrowRight, Mail, AlertCircle } from 'lucide-react';
import { apiRequest } from '../services/api';
import { getSessionValue, setSessionValue, removeSessionValue } from '../services/sessionStorage';

const getPasswordStrength = (pwd) => {
  if (!pwd) return { percent: '0%', label: 'Insira sua senha', color: 'bg-transparent', textColor: 'text-slate-400 dark:text-slate-500' };
  let score = 0;
  if (pwd.length >= 6) score += 1;
  if (pwd.length >= 10) score += 1;
  if (/[A-Z]/.test(pwd)) score += 1;
  if (/[0-9]/.test(pwd)) score += 1;
  if (/[^A-Za-z0-9]/.test(pwd)) score += 1;

  if (score <= 1) return { percent: '25%', label: 'Fraca', color: 'bg-rose-500', textColor: 'text-rose-500 dark:text-rose-400' };
  if (score === 2) return { percent: '50%', label: 'Razoável', color: 'bg-amber-500', textColor: 'text-amber-500 dark:text-amber-400' };
  if (score === 3 || score === 4) return { percent: '75%', label: 'Boa', color: 'bg-sky-500', textColor: 'text-sky-600 dark:text-sky-400' };
  return { percent: '100%', label: 'Forte', color: 'bg-emerald-500', textColor: 'text-emerald-600 dark:text-emerald-400' };
};

export default function MobileSetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [accountEmail, setAccountEmail] = useState(() => getSessionValue('chat_email') || '');
  const displayName = getSessionValue('chat_displayName') || '';

  useEffect(() => {
    if (getSessionValue('chat_needsPassword') !== 'true') {
      navigate('/rooms', { replace: true });
      return;
    }
    if (!accountEmail) {
      apiRequest('/auth/me')
        .then((me) => {
          if (me?.hasPassword === true) {
            removeSessionValue('chat_needsPassword');
            navigate('/rooms', { replace: true });
            return;
          }
          if (me?.email) {
            setAccountEmail(me.email);
            setSessionValue('chat_email', me.email);
          }
        })
        .catch(() => {});
    }
  }, [accountEmail, navigate]);

  const passwordStrength = getPasswordStrength(password);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError('A senha deve conter no mínimo 6 caracteres.');
      return;
    }

    setLoading(true);
    try {
      await apiRequest('/auth/set-password', {
        method: 'POST',
        body: JSON.stringify({ password })
      });

      removeSessionValue('chat_needsPassword');
      try {
        const rawUser = getSessionValue('user');
        if (rawUser) {
          const parsedUser = JSON.parse(rawUser);
          setSessionValue('user', JSON.stringify({ ...parsedUser, hasPassword: true }));
        }
      } catch {}

      window.dispatchEvent(new Event('profileUpdated'));
      navigate('/rooms', { replace: true });
    } catch (err) {
      setError(err.message || 'Erro ao definir senha.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="anim-page-enter min-h-[100dvh] overflow-y-auto overscroll-y-contain skeuo-scrollbar bg-slate-100 dark:bg-slate-950 flex flex-col justify-center px-4 pt-8 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      <div className="anim-fade-rise skeuo-card max-w-md mx-auto w-full p-6 sm:p-8 rounded-3xl shadow-2xl relative overflow-hidden">
        <div className="text-center mb-6">
          <img
            src="/logo_512x512_transparente.svg"
            alt="SkyRipple Logo"
            className="w-14 h-14 mx-auto mb-3 object-contain drop-shadow-[0_8px_20px_rgba(0,102,204,0.25)] select-none"
          />
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
            Defina sua senha
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Crie uma senha para complementar seu acesso com o Google
          </p>
        </div>

        <form className="space-y-4" onSubmit={handleSubmit}>
          {error && (
            <div className="p-3 text-xs rounded-xl font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 flex items-center gap-2 animate-fade-in">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {(accountEmail || displayName) && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
              <Mail className="w-4 h-4 text-sky-500 shrink-0" />
              <div className="min-w-0 flex-1">
                {displayName && (
                  <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {displayName}
                  </div>
                )}
                {accountEmail && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {accountEmail}
                  </div>
                )}
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 block mb-1.5 ml-1" htmlFor="set-password">
              Senha
            </label>
            <div className="relative flex items-center">
              <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                id="set-password"
                placeholder="Mínimo 6 caracteres"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                enterKeyHint="done"
                className="skeuo-input w-full h-12 min-h-[48px] pl-11 pr-12 text-sm rounded-2xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
                tabIndex={-1}
                aria-label={showPassword ? 'Ocultar senha' : 'Ver senha'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="mt-2 px-0.5">
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-slate-500 dark:text-slate-400 font-medium">Segurança da chave</span>
                <span className={`font-bold ${passwordStrength.textColor}`}>{passwordStrength.label}</span>
              </div>
              <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 rounded-full ${passwordStrength.color}`}
                  style={{ width: passwordStrength.percent }}
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !password}
            className="skeuo-btn-primary min-h-[48px] w-full rounded-2xl font-bold text-sm text-white shadow-md active:scale-[0.97] transition-all flex items-center justify-center gap-2 mt-2 disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <span>Salvando...</span>
            ) : (
              <>
                <span>Salvar Senha e Continuar</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
