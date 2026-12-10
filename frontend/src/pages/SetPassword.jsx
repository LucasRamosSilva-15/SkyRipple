import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiLock, FiEye, FiEyeOff, FiArrowRight, FiMail } from 'react-icons/fi';
import { AlertCircle } from 'lucide-react';
import { apiRequest } from '../services/api';

export const getPasswordStrength = (pwd) => {
    if (!pwd) return { percent: '0%', label: 'Insira sua senha', color: 'bg-transparent', textColor: 'text-slate-400 dark:text-slate-500' };
    let score = 0;
    if (pwd.length >= 6) score += 1;
    if (pwd.length >= 10) score += 1;
    if (/[A-Z]/.test(pwd)) score += 1;
    if (/[0-9]/.test(pwd)) score += 1;
    if (/[^A-Za-z0-9]/.test(pwd)) score += 1;

    if (score <= 1) return { percent: '25%', label: 'Fraca', color: 'bg-red-500', textColor: 'text-red-500 dark:text-red-400' };
    if (score === 2) return { percent: '50%', label: 'Razoável', color: 'bg-amber-500', textColor: 'text-amber-500 dark:text-amber-400' };
    if (score === 3 || score === 4) return { percent: '75%', label: 'Boa', color: 'bg-sky-500', textColor: 'text-sky-600 dark:text-sky-400' };
    return { percent: '100%', label: 'Forte', color: 'bg-emerald-500', textColor: 'text-emerald-600 dark:text-emerald-400' };
};

const SetPassword = () => {
    const navigate = useNavigate();
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(false);
    const [accountEmail, setAccountEmail] = useState(() => localStorage.getItem('chat_email') || '');
    const displayName = localStorage.getItem('chat_displayName') || '';

    useEffect(() => {
        if (localStorage.getItem('chat_needsPassword') !== 'true') {
            navigate('/rooms', { replace: true });
            return;
        }
        let cancelled = false;
        apiRequest('/auth/me')
            .then((me) => {
                if (cancelled) return;
                if (me?.hasPassword === true) {
                    localStorage.removeItem('chat_needsPassword');
                    navigate('/rooms', { replace: true });
                    return;
                }
                if (me?.email) {
                    setAccountEmail(me.email);
                    localStorage.setItem('chat_email', me.email);
                }
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [navigate]);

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

            localStorage.removeItem('chat_needsPassword');
            try {
                const rawUser = localStorage.getItem('user');
                if (rawUser) {
                    const parsedUser = JSON.parse(rawUser);
                    localStorage.setItem('user', JSON.stringify({ ...parsedUser, hasPassword: true }));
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
        <main className="reveal flex-1 flex flex-col items-center justify-center px-4 py-6">
            <div className="skeuo-card px-7 py-6 sm:px-9 sm:py-7 w-full text-center max-w-[480px] rounded-[28px] shadow-[0_20px_50px_-15px_rgba(0,0,0,0.18)]">
                <h1 className="hero-title font-bold text-2xl sm:text-[28px] mb-1 tracking-tight">
                    Defina sua senha
                </h1>
                <p className="text-slate-500 dark:text-slate-400 font-normal text-xs sm:text-[13px] mb-5 tracking-tight">
                    Crie uma senha para complementar seu acesso com o Google
                </p>

                <form className="text-left space-y-3.5" onSubmit={handleSubmit}>
                    {error && (
                        <div role="alert" aria-live="polite" className="p-3 text-xs rounded-xl font-medium bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-300 dark:border-rose-900 flex items-center gap-2 animate-fade-in">
                            <AlertCircle className="w-4 h-4 shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    {(accountEmail || displayName) && (
                        <div className="px-3.5 py-2.5 rounded-xl bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                            <FiMail className="w-4 h-4 text-sky-500 shrink-0" />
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
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1" htmlFor="set-password">
                            Senha
                        </label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                                <FiLock className="w-4 h-4" />
                            </div>
                            <input
                                type={showPassword ? 'text' : 'password'}
                                id="set-password"
                                placeholder="Senha"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                autoComplete="new-password"
                                className="skeuo-input w-full pl-9 pr-10 py-2.5 text-sm rounded-xl"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                tabIndex={-1}
                                aria-label={showPassword ? 'Ocultar senha' : 'Ver senha'}
                            >
                                {showPassword ? <FiEyeOff className="w-4 h-4" /> : <FiEye className="w-4 h-4" />}
                            </button>
                        </div>
                        <div className="mt-1.5 px-0.5">
                            <div className="flex items-center justify-between text-[11px] mb-1">
                                <span className="text-slate-500 dark:text-slate-400 font-medium">Segurança da chave</span>
                                <span className={`font-semibold ${passwordStrength.textColor}`}>{passwordStrength.label}</span>
                            </div>
                            <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-700/60 rounded-full overflow-hidden">
                                <div
                                    className={`h-full transition-all duration-300 rounded-full ${passwordStrength.color}`}
                                    style={{ width: passwordStrength.percent }}
                                />
                            </div>
                        </div>
                    </div>

                    <button
                        type="submit"
                        aria-label="Salvar Senha e Continuar"
                        className="skeuo-btn-primary w-full py-2.5 text-sm sm:text-[15px] font-semibold text-white flex items-center justify-center gap-2 rounded-xl shadow-md transition-all active:scale-[0.99] mt-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={loading || !password}
                    >
                        {loading ? 'Salvando...' : (
                            <>
                                <span>Salvar Senha e Continuar</span>
                                <FiArrowRight className="w-4 h-4" />
                            </>
                        )}
                    </button>
                </form>
            </div>

            <div className="mt-4 flex items-center justify-center">
                <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/70 dark:bg-slate-800/70 border border-white/80 dark:border-white/10 shadow-sm text-[11px] text-slate-500 dark:text-slate-400 backdrop-blur-[4px]">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
                    <span className="font-medium text-slate-700 dark:text-slate-300">SkyRipple ID v2.4</span>
                    <span className="text-slate-300 dark:text-slate-600">•</span>
                    <span>Autenticação biométrica e nuvem resiliente</span>
                </div>
            </div>
        </main>
    );
};

export default SetPassword;
