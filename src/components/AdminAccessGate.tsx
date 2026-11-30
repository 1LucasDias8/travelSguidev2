import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { AdminSessionUser } from './AdminLoginPage';

export type GateSource = 'env' | 'database' | 'unclaimed';

interface GateStatusResponse {
  has_passcode: boolean;
  source: GateSource;
  unlocked: boolean;
}

export interface GateAdminSessionPayload {
  user: AdminSessionUser;
  authToken: string;
}

interface AdminAccessGateProps {
  targetLabel?: string;
  onUnlocked: (
    gateToken: string,
    source: 'env' | 'database',
    adminSession?: GateAdminSessionPayload
  ) => void;
}

export const AdminAccessGate: React.FC<AdminAccessGateProps> = ({
  targetLabel = 'Acesso Restrito · Portal Administrativo',
  onUnlocked,
}) => {
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [gateStatus, setGateStatus] = useState<GateStatusResponse | null>(null);

  // Unlock form state (configured gate)
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);

  // Unified first-run setup state (unclaimed gate + admin credentials)
  const [adminName, setAdminName] = useState('Administrador');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [useSameForGate, setUseSameForGate] = useState(true);
  const [gatePasscodeInput, setGatePasscodeInput] = useState('');
  const [confirmGatePasscodeInput, setConfirmGatePasscodeInput] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [showGateSetupPass, setShowGateSetupPass] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchGateStatus = async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const res = await fetch('/api/admin/access-gate/status');
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        throw new Error(data?.error || 'Não foi possível verificar o estado do bloqueio administrativo.');
      }
      setGateStatus(data as GateStatusResponse);
    } catch (err: any) {
      setStatusError(err?.message || 'Erro de conexão ao consultar o bloqueio administrativo.');
    } finally {
      setStatusLoading(false);
    }
  };

  useEffect(() => {
    fetchGateStatus();
  }, []);

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!passcode) {
      setFormError('Digite a senha para desbloquear o acesso restrito.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/access-gate/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setFormError(data.error || data.detail || 'Senha de acesso restrito incorreta.');
        return;
      }

      if (!data.gate_token) {
        setFormError('Resposta inesperada do servidor ao validar o bloqueio.');
        return;
      }

      setPasscode('');
      onUnlocked(data.gate_token, data.source === 'env' ? 'env' : 'database');
    } catch {
      setFormError('Erro de conexão ao validar a senha do acesso restrito.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanEmail = adminEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Informe um endereço de e-mail válido para o administrador.');
      return;
    }
    if (adminPassword.length < 4 || adminPassword.length > 128) {
      setFormError('A senha do administrador deve ter entre 4 e 128 caracteres.');
      return;
    }
    if (adminPassword !== confirmAdminPassword) {
      setFormError('A confirmação da senha do administrador não coincide.');
      return;
    }

    const effectiveGatePass = useSameForGate ? adminPassword : gatePasscodeInput;
    const effectiveGateConfirm = useSameForGate ? confirmAdminPassword : confirmGatePasscodeInput;

    if (effectiveGatePass.length < 4 || effectiveGatePass.length > 128) {
      setFormError('A senha do bloqueio de acesso restrito deve ter entre 4 e 128 caracteres.');
      return;
    }
    if (effectiveGatePass !== effectiveGateConfirm) {
      setFormError('A confirmação da senha do bloqueio não coincide.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/access-gate/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passcode: effectiveGatePass,
          confirm_passcode: effectiveGateConfirm,
          admin_name: adminName.trim() || 'Administrador',
          admin_email: cleanEmail,
          admin_password: adminPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 403) {
          await fetchGateStatus();
        }
        setFormError(data.error || data.detail || 'Não foi possível salvar a configuração administrativa.');
        return;
      }

      if (!data.gate_token) {
        setFormError('Configuração salva, mas não foi possível desbloquear automaticamente.');
        return;
      }

      setAdminPassword('');
      setConfirmAdminPassword('');
      setGatePasscodeInput('');
      setConfirmGatePasscodeInput('');

      const adminSession =
        data.admin_user && data.auth_token
          ? { user: data.admin_user as AdminSessionUser, authToken: String(data.auth_token) }
          : undefined;

      onUnlocked(data.gate_token, 'database', adminSession);
    } catch {
      setFormError('Erro de conexão ao salvar a configuração administrativa.');
    } finally {
      setSubmitting(false);
    }
  };

  if (statusLoading) {
    return (
      <div className="bg-zinc-50/70 min-h-[calc(100vh-4rem)] py-14 px-4 sm:px-6 lg:px-8 flex items-center justify-center">
        <div className="w-full max-w-lg bg-white rounded-2xl border border-zinc-200 p-8 space-y-5">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-zinc-100 animate-pulse shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-4 w-40 bg-zinc-100 rounded animate-pulse" />
              <div className="h-3 w-64 bg-zinc-100 rounded animate-pulse" />
            </div>
          </div>
          <div className="h-11 bg-zinc-100 rounded-xl animate-pulse" />
          <div className="h-11 bg-zinc-100 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (statusError) {
    return (
      <div className="bg-zinc-50/70 min-h-[calc(100vh-4rem)] py-14 px-4 sm:px-6 lg:px-8 flex items-center justify-center">
        <div className="w-full max-w-lg bg-white rounded-2xl border border-zinc-200 p-8 space-y-5">
          <div
            role="alert"
            className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{statusError}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-zinc-900 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar ao início</span>
            </Link>
            <button
              type="button"
              onClick={fetchGateStatus}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Tentar novamente
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isUnclaimed = gateStatus?.source === 'unclaimed' || !gateStatus?.has_passcode;

  return (
    <div className="bg-zinc-50/70 min-h-[calc(100vh-4rem)] py-12 lg:py-16 px-4 sm:px-6 lg:px-8 flex items-center">
      <div className="max-w-lg w-full mx-auto bg-white rounded-2xl border border-zinc-200 p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-white shrink-0">
            {isUnclaimed ? <KeyRound className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              <span>{targetLabel}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-zinc-900 tracking-tight text-balance">
              {isUnclaimed ? 'Configurar Acesso do Administrador' : 'Bloqueio por Senha · Acesso Restrito'}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 leading-relaxed">
              {isUnclaimed
                ? 'Defina abaixo seu e-mail e senha de administrador para proteger e acessar imediatamente o painel de controle, reservas e SMTP.'
                : 'Passo 1 de 2 · Digite a senha do bloqueio de acesso restrito para liberar a autenticação administrativa.'}
            </p>
          </div>
        </div>

        {formError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm font-medium flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        {isUnclaimed ? (
          <form onSubmit={handleSetupSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="admin-setup-name" className="block text-xs font-bold text-zinc-700">
                  Nome do Administrador
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-setup-name"
                    name="admin_setup_name"
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="Seu nome"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20 focus:border-blue-600 transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="admin-setup-email" className="block text-xs font-bold text-zinc-700">
                  E-mail do Administrador
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-setup-email"
                    name="admin_setup_email"
                    type="email"
                    required
                    autoComplete="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="seu@email.com"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20 focus:border-blue-600 transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-setup-password" className="block text-xs font-bold text-zinc-700">
                  Senha do Administrador
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-setup-password"
                    name="admin_setup_password"
                    type={showAdminPass ? 'text' : 'password'}
                    required
                    minLength={4}
                    maxLength={128}
                    autoComplete="new-password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Mínimo 4 caracteres"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20 focus:border-blue-600 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPass((prev) => !prev)}
                    aria-label={showAdminPass ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  >
                    {showAdminPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-setup-confirm" className="block text-xs font-bold text-zinc-700">
                  Confirmar Senha
                </label>
                <input
                  id="admin-setup-confirm"
                  name="admin_setup_confirm"
                  type={showAdminPass ? 'text' : 'password'}
                  required
                  minLength={4}
                  maxLength={128}
                  autoComplete="new-password"
                  value={confirmAdminPassword}
                  onChange={(e) => setConfirmAdminPassword(e.target.value)}
                  placeholder="Repita a senha"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20 focus:border-blue-600 transition-colors"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-zinc-200 bg-zinc-50 text-xs text-zinc-700 cursor-pointer">
              <input
                type="checkbox"
                checked={useSameForGate}
                onChange={(e) => setUseSameForGate(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded border-zinc-300 text-blue-600 shrink-0"
              />
              <span>
                <strong className="block text-zinc-900">Usar esta mesma senha para o bloqueio do acesso restrito</strong>
                <span className="text-zinc-500">
                  Desmarque caso queira definir uma senha separada apenas para destravar a tela administrativa.
                </span>
              </span>
            </label>

            {!useSameForGate && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                <div className="space-y-1.5">
                  <label htmlFor="gate-setup-passcode" className="block text-xs font-bold text-zinc-700">
                    Senha do Bloqueio
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="gate-setup-passcode"
                      name="gate_setup_passcode"
                      type={showGateSetupPass ? 'text' : 'password'}
                      required
                      minLength={4}
                      maxLength={128}
                      autoComplete="new-password"
                      value={gatePasscodeInput}
                      onChange={(e) => setGatePasscodeInput(e.target.value)}
                      placeholder="Senha do bloqueio"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20 focus:border-blue-600 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGateSetupPass((prev) => !prev)}
                      aria-label={showGateSetupPass ? 'Ocultar senha do bloqueio' : 'Mostrar senha do bloqueio'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                    >
                      {showGateSetupPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="gate-setup-confirm" className="block text-xs font-bold text-zinc-700">
                    Confirmar Bloqueio
                  </label>
                  <input
                    id="gate-setup-confirm"
                    name="gate_setup_confirm"
                    type={showGateSetupPass ? 'text' : 'password'}
                    required
                    minLength={4}
                    maxLength={128}
                    autoComplete="new-password"
                    value={confirmGatePasscodeInput}
                    onChange={(e) => setConfirmGatePasscodeInput(e.target.value)}
                    placeholder="Repita o bloqueio"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20 focus:border-blue-600 transition-colors"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-5 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Configurando administrador...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Salvar e Entrar no Painel</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifySubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="gate-unlock-passcode" className="block text-xs font-bold text-zinc-700">
                Senha do Acesso Restrito
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="gate-unlock-passcode"
                  name="admin_gate_passcode"
                  type={showPasscode ? 'text' : 'password'}
                  required
                  autoComplete="off"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Digite a senha do bloqueio"
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20 focus:border-blue-600 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((prev) => !prev)}
                  aria-label={showPasscode ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 focus-visible:ring-2 focus-visible:ring-blue-600/30 outline-none cursor-pointer"
                >
                  {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-5 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verificando senha...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Desbloquear Acesso Restrito</span>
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
            <span>Login Viajante / Guia</span>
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
  );
};
