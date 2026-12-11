import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Server,
  ShieldCheck,
  User,
} from 'lucide-react';

export interface AdminSessionUser {
  id: number;
  name: string;
  email: string;
  role: 'traveler' | 'guide' | 'admin';
  avatar?: string;
  verification_status?: 'none' | 'pending' | 'verified' | 'rejected';
  provider?: 'google' | 'apple' | 'facebook' | 'local';
}

interface AdminLoginPageProps {
  currentUser: AdminSessionUser | null;
  hasActiveToken?: boolean;
  gateToken?: string | null;
  onLogin: (user: AdminSessionUser, token?: string) => void;
  onLogout?: () => void;
  onLockGate?: () => void;
  targetLabel?: string;
  defaultRedirect?: '/admin' | '/admin/smtp';
  redirectOnSuccess?: boolean;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({
  currentUser,
  hasActiveToken = false,
  gateToken = null,
  onLogin,
  onLogout,
  onLockGate,
  targetLabel = 'Acesso do Administrador',
  defaultRedirect = '/admin',
  redirectOnSuccess = true,
}) => {
  const navigate = useNavigate();
  const isAdminUser = currentUser?.role === 'admin';

  const [mode, setMode] = useState<'login' | 'configure'>('login');

  // Login form state
  const [email, setEmail] = useState(isAdminUser && currentUser?.email ? currentUser.email : '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Configure / Reset admin account state (requires active gateToken)
  const [claimName, setClaimName] = useState('Administrador');
  const [claimEmail, setClaimEmail] = useState('');
  const [claimPassword, setClaimPassword] = useState('');
  const [claimConfirmPassword, setClaimConfirmPassword] = useState('');
  const [showClaimPassword, setShowClaimPassword] = useState(false);

  const [destination, setDestination] = useState<'/admin' | '/admin/smtp'>(defaultRedirect);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setDestination(defaultRedirect);
  }, [defaultRedirect]);

  useEffect(() => {
    if (isAdminUser && currentUser?.email && !email) {
      setEmail(currentUser.email);
    }
  }, [isAdminUser, currentUser?.email, email]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setErrorMsg('Informe o e-mail e a senha do administrador.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/admin/verify-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || data.detail || 'Credenciais de administrador inválidas.');
        return;
      }

      const { auth_token, ...cleanUser } = data;
      const adminUser = cleanUser as AdminSessionUser;
      if (adminUser.role !== 'admin') {
        setErrorMsg('Esta conta não possui permissão de administrador.');
        return;
      }

      setPassword('');
      onLogin(adminUser, auth_token);
      if (redirectOnSuccess) {
        navigate(destination);
      }
    } catch {
      setErrorMsg('Erro de conexão ao autenticar administrador.');
    } finally {
      setLoading(false);
    }
  };

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedEmail = claimEmail.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Informe um e-mail válido para configurar o administrador.');
      return;
    }
    if (claimPassword.length < 4 || claimPassword.length > 128) {
      setErrorMsg('A senha do administrador deve ter entre 4 e 128 caracteres.');
      return;
    }
    if (claimPassword !== claimConfirmPassword) {
      setErrorMsg('A confirmação de senha não coincide.');
      return;
    }
    if (!gateToken) {
      setErrorMsg('Desbloqueie o acesso restrito antes de configurar a conta de administrador.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/admin/claim-account', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Gate-Token': gateToken,
        },
        body: JSON.stringify({
          name: claimName.trim() || 'Administrador',
          email: trimmedEmail,
          password: claimPassword,
          confirm_password: claimConfirmPassword,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || data.detail || 'Não foi possível configurar as credenciais do administrador.');
        return;
      }

      const adminUser = data.user as AdminSessionUser;
      const authToken = data.auth_token as string;
      if (!adminUser || !authToken) {
        setErrorMsg('Conta salva, mas a sessão não foi iniciada. Tente entrar com seu e-mail e nova senha.');
        setMode('login');
        setEmail(trimmedEmail);
        return;
      }

      setClaimPassword('');
      setClaimConfirmPassword('');
      onLogin(adminUser, authToken);
      if (redirectOnSuccess) {
        navigate(destination);
      }
    } catch {
      setErrorMsg('Erro de conexão ao configurar conta administrativa.');
    } finally {
      setLoading(false);
    }
  };

  if (isAdminUser && hasActiveToken) {
    return (
      <div className="bg-zinc-50/70 min-h-[calc(100vh-4rem)] py-14 px-4 sm:px-6 lg:px-8">
        <div className="max-w-xl mx-auto bg-white rounded-2xl border border-zinc-200 p-8 space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Sessão Administrativa Ativa
              </p>
              <h1 className="text-2xl font-extrabold text-zinc-900 tracking-tight truncate">
                Olá, {currentUser.name}
              </h1>
              <p className="text-sm text-zinc-500 truncate">{currentUser.email}</p>
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Link
              to="/admin"
              className="py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Painel Geral</span>
            </Link>
            <Link
              to="/admin/smtp"
              className="py-3 px-4 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Server className="w-4 h-4 text-blue-600" />
              <span>Destinatários & SMTP</span>
            </Link>
          </div>

          {(onLogout || onLockGate) && (
            <div className="pt-4 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500">
              {onLockGate && (
                <button
                  type="button"
                  onClick={onLockGate}
                  className="inline-flex items-center gap-1.5 font-semibold text-zinc-700 hover:text-zinc-900 cursor-pointer whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Travar bloqueio</span>
                </button>
              )}
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 font-semibold text-red-600 hover:text-red-700 cursor-pointer whitespace-nowrap ml-auto"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Encerrar sessão</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-zinc-50/70 min-h-[calc(100vh-4rem)] py-12 lg:py-20 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left Column: Administrative Scope Overview */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-700">
              <span>Passo 2 de 2</span>
              <span aria-hidden="true">·</span>
              <span>Portal Administrativo</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-zinc-900 tracking-tight text-balance">
              Central de Controle da Plataforma
            </h1>
            <p className="text-sm sm:text-base text-zinc-600 leading-relaxed max-w-xl">
              Entre com sua conta administrativa ou utilize a aba de configuração para definir seu e-mail e senha de administrador após o desbloqueio.
            </p>
          </div>

          <div className="border-t border-zinc-200 divide-y divide-zinc-200 text-sm">
            <div className="py-3.5 flex items-center justify-between gap-4">
              <span className="font-semibold text-zinc-900">Reservas & Pagamentos Pix</span>
              <span className="text-xs text-zinc-500">Autorização e conciliação</span>
            </div>
            <div className="py-3.5 flex items-center justify-between gap-4">
              <span className="font-semibold text-zinc-900">Guias, Verificações & Passeios</span>
              <span className="text-xs text-zinc-500">Moderação e edição completa</span>
            </div>
            <div className="py-3.5 flex items-center justify-between gap-4">
              <span className="font-semibold text-zinc-900">Destinatários & Servidor SMTP</span>
              <span className="text-xs text-zinc-500">Configuração e testes ao vivo</span>
            </div>
          </div>

          {currentUser && currentUser.role !== 'admin' && (
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs sm:text-sm space-y-1">
              <p className="font-semibold">
                Sessão atual conectada como {currentUser.role === 'guide' ? 'Guia' : 'Viajante'} ({currentUser.name})
              </p>
              <p className="text-amber-800">
                Ao autenticar ao lado com uma conta administrativa, a sessão atual será substituída pelo acesso de administrador.
              </p>
            </div>
          )}
        </div>

        {/* Right Column: Flat Single-Elevation Admin Login / Configure Card */}
        <div className="lg:col-span-6">
          <div className="bg-white rounded-2xl border border-zinc-200 p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
                  {mode === 'login' ? <ShieldCheck className="w-6 h-6" /> : <KeyRound className="w-6 h-6" />}
                </div>
                <div className="space-y-1">
                  <h2 className="text-xl font-extrabold text-zinc-900 tracking-tight">{targetLabel}</h2>
                  <p className="text-xs sm:text-sm text-zinc-500">
                    {mode === 'login'
                      ? isAdminUser
                        ? 'Confirme a senha da sua conta de administrador para iniciar a sessão nesta aba.'
                        : 'Autentique-se com seu e-mail e senha de administrador.'
                      : 'Defina ou redefina o e-mail e a senha da sua conta administrativa.'}
                  </p>
                </div>
              </div>
              {onLockGate && (
                <button
                  type="button"
                  onClick={onLockGate}
                  title="Travar bloqueio de acesso restrito"
                  className="p-2 rounded-lg border border-zinc-200 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50 cursor-pointer shrink-0"
                  aria-label="Travar bloqueio"
                >
                  <Lock className="w-4 h-4" />
                </button>
              )}
            </div>

            {gateToken && (
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setMode('login');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white text-zinc-900 shadow-2xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Entrar como Admin
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setMode('configure');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'configure'
                      ? 'bg-white text-zinc-900 shadow-2xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Configurar / Redefinir Admin
                </button>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm font-medium space-y-2"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
                {mode === 'login' && gateToken && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setClaimEmail(email);
                      setMode('configure');
                    }}
                    className="text-xs font-bold text-red-900 underline hover:text-red-700 cursor-pointer ml-6 block"
                  >
                    Configurar ou redefinir e-mail e senha de administrador
                  </button>
                )}
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="admin-login-email" className="block text-xs font-bold text-zinc-700">
                    E-mail do Administrador
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="admin-login-email"
                      name="admin_login_email"
                      type="email"
                      required
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="seu@email.com"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20 focus:border-blue-600 transition-colors"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-login-password" className="block text-xs font-bold text-zinc-700">
                    Senha de Acesso
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="admin-login-password"
                      name="admin_login_password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Digite sua senha de administrador"
                      className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20 focus:border-blue-600 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 focus-visible:ring-2 focus-visible:ring-blue-600/30 outline-none cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {redirectOnSuccess && (
                  <div className="space-y-1.5">
                    <span className="block text-xs font-bold text-zinc-700">Abrir após entrar</span>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-100 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setDestination('/admin')}
                        className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          destination === '/admin'
                            ? 'bg-white text-zinc-900 shadow-2xs'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        Painel Geral
                      </button>
                      <button
                        type="button"
                        onClick={() => setDestination('/admin/smtp')}
                        className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          destination === '/admin/smtp'
                            ? 'bg-white text-zinc-900 shadow-2xs'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        Destinatários & SMTP
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verificando credenciais...</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Entrar como Administrador</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleClaimSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="admin-claim-name" className="block text-xs font-bold text-zinc-700">
                    Nome do Administrador
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="admin-claim-name"
                      name="admin_claim_name"
                      type="text"
                      required
                      value={claimName}
                      onChange={(e) => setClaimName(e.target.value)}
                      placeholder="Seu nome"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20 focus:border-blue-600 transition-colors"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-claim-email" className="block text-xs font-bold text-zinc-700">
                    E-mail de Acesso do Administrador
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="admin-claim-email"
                      name="admin_claim_email"
                      type="email"
                      required
                      autoComplete="email"
                      value={claimEmail}
                      onChange={(e) => setClaimEmail(e.target.value)}
                      placeholder="seu@email.com"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20 focus:border-blue-600 transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label htmlFor="admin-claim-password" className="block text-xs font-bold text-zinc-700">
                      Nova Senha
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="admin-claim-password"
                        name="admin_claim_password"
                        type={showClaimPassword ? 'text' : 'password'}
                        required
                        minLength={4}
                        maxLength={128}
                        autoComplete="new-password"
                        value={claimPassword}
                        onChange={(e) => setClaimPassword(e.target.value)}
                        placeholder="Mínimo 4 caracteres"
                        className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20 focus:border-blue-600 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowClaimPassword((prev) => !prev)}
                        aria-label={showClaimPassword ? 'Ocultar nova senha' : 'Mostrar nova senha'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                      >
                        {showClaimPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="admin-claim-confirm" className="block text-xs font-bold text-zinc-700">
                      Confirmar Senha
                    </label>
                    <input
                      id="admin-claim-confirm"
                      name="admin_claim_confirm"
                      type={showClaimPassword ? 'text' : 'password'}
                      required
                      minLength={4}
                      maxLength={128}
                      autoComplete="new-password"
                      value={claimConfirmPassword}
                      onChange={(e) => setClaimConfirmPassword(e.target.value)}
                      placeholder="Repita a senha"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20 focus:border-blue-600 transition-colors"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-5 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Salvando e entrando...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Salvar Administrador e Entrar</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}

            <div className="pt-4 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 font-semibold text-zinc-600 hover:text-blue-600 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Login de Viajante / Guia</span>
              </Link>
              <Link
                to="/"
                className="font-semibold text-zinc-500 hover:text-zinc-800 transition-colors whitespace-nowrap"
              >
                Voltar ao início
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
