import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Send,
  Server,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';

export interface EmailRecipient {
  id: number;
  name: string;
  email: string;
  recipient_type: 'traveler' | 'guide' | 'admin' | 'partner' | 'general';
  notes?: string | null;
  is_active: number;
  last_sent_at?: string | null;
  created_at?: string;
}

export interface SmtpSettingsData {
  smtp_host: string;
  smtp_port: number;
  smtp_secure: boolean;
  smtp_user: string;
  smtp_from: string;
  is_enabled: boolean;
  has_password: boolean;
  password_source: 'database' | 'env' | 'none';
  updated_at?: string | null;
}

interface AdminEmailSmtpManagerProps {
  adminEmail: string;
  adminToken: string | null;
  onTokenRefreshed: (token: string) => void;
  onEmailDispatched?: () => void;
}

const RECIPIENT_TYPE_LABELS: Record<EmailRecipient['recipient_type'], string> = {
  traveler: 'Viajante',
  guide: 'Guia',
  partner: 'Parceiro',
  admin: 'Administrador',
  general: 'Geral',
};

export const AdminEmailSmtpManager: React.FC<AdminEmailSmtpManagerProps> = ({
  adminEmail,
  adminToken,
  onTokenRefreshed,
  onEmailDispatched,
}) => {
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Admin re-verification state (when page was refreshed and token is not in memory)
  const [unlockEmail, setUnlockEmail] = useState(adminEmail || 'admin@travelsguide.com');
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  // SMTP form state
  const [loadingSmtp, setLoadingSmtp] = useState(false);
  const [savingSmtp, setSavingSmtp] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [showSmtpPass, setShowSmtpPass] = useState(false);
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUser, setSmtpUser] = useState('lucasdias20032002@gmail.com');
  const [smtpPassInput, setSmtpPassInput] = useState('');
  const [smtpFrom, setSmtpFrom] = useState('travelSguide <lucasdias20032002@gmail.com>');
  const [smtpEnabled, setSmtpEnabled] = useState(true);
  const [hasPassword, setHasPassword] = useState(false);
  const [passwordSource, setPasswordSource] = useState<'database' | 'env' | 'none'>('none');
  const [smtpUpdatedAt, setSmtpUpdatedAt] = useState<string | null>(null);
  const [testEmailTarget, setTestEmailTarget] = useState('');

  // Recipients state
  const [loadingRecipients, setLoadingRecipients] = useState(false);
  const [recipients, setRecipients] = useState<EmailRecipient[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all');

  // Add / Edit Recipient form state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [recName, setRecName] = useState('');
  const [recEmail, setRecEmail] = useState('');
  const [recType, setRecType] = useState<EmailRecipient['recipient_type']>('general');
  const [recNotes, setRecNotes] = useState('');
  const [recActive, setRecActive] = useState(true);
  const [sendWelcomeOnCreate, setSendWelcomeOnCreate] = useState(false);
  const [savingRecipient, setSavingRecipient] = useState(false);

  // Delete & Send state
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [sendingRecipientId, setSendingRecipientId] = useState<number | null>(null);
  const [composerRecipient, setComposerRecipient] = useState<EmailRecipient | null>(null);
  const [composeMode, setComposeMode] = useState<'welcome' | 'custom'>('welcome');
  const [composeSubject, setComposeSubject] = useState('Novidades da travelSguide');
  const [composeMessage, setComposeMessage] = useState('');

  const showNotice = useCallback((type: 'success' | 'error', message: string) => {
    setBanner({ type, message });
  }, []);

  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), 6500);
    return () => clearTimeout(timer);
  }, [banner]);

  useEffect(() => {
    if (adminEmail) {
      setUnlockEmail(adminEmail);
    }
  }, [adminEmail]);

  const authHeaders = useCallback(
    (extra?: Record<string, string>) => ({
      ...(extra || {}),
      ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
    }),
    [adminToken]
  );

  const loadSmtpSettings = useCallback(async () => {
    if (!adminToken) return;
    setLoadingSmtp(true);
    try {
      const res = await fetch('/api/admin/smtp-settings', {
        headers: authHeaders(),
      });
      if (!res.ok) return;
      const data: SmtpSettingsData = await res.json();
      setSmtpHost(data.smtp_host || 'smtp.gmail.com');
      setSmtpPort(String(data.smtp_port || 587));
      setSmtpSecure(Boolean(data.smtp_secure));
      setSmtpUser(data.smtp_user || 'lucasdias20032002@gmail.com');
      setSmtpFrom(data.smtp_from || 'travelSguide <lucasdias20032002@gmail.com>');
      setSmtpEnabled(Boolean(data.is_enabled));
      setHasPassword(Boolean(data.has_password));
      setPasswordSource(data.password_source || 'none');
      setSmtpUpdatedAt(data.updated_at || null);
    } catch {
      // Ignore transient network errors
    } finally {
      setLoadingSmtp(false);
    }
  }, [adminToken, authHeaders]);

  const loadRecipients = useCallback(async () => {
    if (!adminToken) return;
    setLoadingRecipients(true);
    try {
      const res = await fetch('/api/admin/email-recipients', {
        headers: authHeaders(),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) {
        setRecipients(data);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoadingRecipients(false);
    }
  }, [adminToken, authHeaders]);

  useEffect(() => {
    if (adminToken) {
      loadSmtpSettings();
      loadRecipients();
    }
  }, [adminToken, loadSmtpSettings, loadRecipients]);

  const handleUnlockSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlocking(true);
    setBanner(null);
    try {
      const res = await fetch('/api/admin/verify-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: unlockEmail.trim(), password: unlockPassword }),
      });
      const data = await res.json();
      if (res.ok && data.auth_token) {
        onTokenRefreshed(data.auth_token);
        setUnlockPassword('');
        showNotice('success', 'Sessão administrativa confirmada.');
      } else {
        showNotice('error', data.error || data.detail || 'Credenciais inválidas.');
      }
    } catch {
      showNotice('error', 'Erro de conexão ao verificar sessão administrativa.');
    } finally {
      setUnlocking(false);
    }
  };

  const applySmtpPreset = (preset: 'gmail' | 'outlook' | 'custom') => {
    if (preset === 'gmail') {
      setSmtpHost('smtp.gmail.com');
      setSmtpPort('587');
      setSmtpSecure(false);
    } else if (preset === 'outlook') {
      setSmtpHost('smtp.office365.com');
      setSmtpPort('587');
      setSmtpSecure(false);
    } else {
      setSmtpHost('');
      setSmtpPort('587');
      setSmtpSecure(false);
    }
  };

  const handleSaveSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSmtp(true);
    setBanner(null);
    try {
      const res = await fetch('/api/admin/smtp-settings', {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          smtp_host: smtpHost.trim(),
          smtp_port: Number(smtpPort),
          smtp_secure: smtpSecure,
          smtp_user: smtpUser.trim(),
          smtp_pass: smtpPassInput.trim() ? smtpPassInput : undefined,
          smtp_from: smtpFrom.trim(),
          is_enabled: smtpEnabled,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        const s: SmtpSettingsData | undefined = data.settings;
        if (s) {
          setHasPassword(Boolean(s.has_password));
          setPasswordSource(s.password_source);
          setSmtpUpdatedAt(s.updated_at || null);
        }
        setSmtpPassInput('');
        showNotice('success', data.message || 'Configurações SMTP atualizadas com sucesso no sistema.');
      } else {
        showNotice('error', data.error || data.detail || 'Não foi possível salvar as configurações SMTP.');
      }
    } catch {
      showNotice('error', 'Erro de conexão ao salvar configurações SMTP.');
    } finally {
      setSavingSmtp(false);
    }
  };

  const handleClearSavedPassword = async () => {
    setSavingSmtp(true);
    try {
      const res = await fetch('/api/admin/smtp-settings', {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          smtp_host: smtpHost.trim(),
          smtp_port: Number(smtpPort),
          smtp_secure: smtpSecure,
          smtp_user: smtpUser.trim(),
          smtp_from: smtpFrom.trim(),
          is_enabled: smtpEnabled,
          clear_password: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data.settings) {
        setHasPassword(Boolean(data.settings.has_password));
        setPasswordSource(data.settings.password_source);
        setSmtpPassInput('');
        showNotice('success', 'Senha SMTP salva no banco removida.');
      } else {
        showNotice('error', data.error || data.detail || 'Erro ao limpar senha salva.');
      }
    } catch {
      showNotice('error', 'Erro de conexão ao limpar senha salva.');
    } finally {
      setSavingSmtp(false);
    }
  };

  const handleTestSmtp = async () => {
    setTestingSmtp(true);
    setBanner(null);
    try {
      const target = testEmailTarget.trim() || recipients.find((r) => r.is_active === 1)?.email || '';
      const res = await fetch('/api/admin/smtp-settings/test', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          test_email: target || undefined,
          test_name: 'Administrador',
        }),
      });
      const data = await res.json();
      if (res.ok) {
        showNotice('success', data.message || 'Conexão SMTP validada com sucesso!');
        if (onEmailDispatched) onEmailDispatched();
      } else {
        showNotice('error', data.error || data.detail || 'Falha ao testar conexão SMTP.');
      }
    } catch {
      showNotice('error', 'Erro de conexão ao testar servidor SMTP.');
    } finally {
      setTestingSmtp(false);
    }
  };

  const resetRecipientForm = () => {
    setEditingId(null);
    setRecName('');
    setRecEmail('');
    setRecType('general');
    setRecNotes('');
    setRecActive(true);
    setSendWelcomeOnCreate(false);
  };

  const handleStartEdit = (rec: EmailRecipient) => {
    setEditingId(rec.id);
    setRecName(rec.name);
    setRecEmail(rec.email);
    setRecType(rec.recipient_type);
    setRecNotes(rec.notes || '');
    setRecActive(Boolean(rec.is_active));
    setSendWelcomeOnCreate(false);
  };

  const handleSaveRecipient = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRecipient(true);
    setBanner(null);
    try {
      if (editingId !== null) {
        const res = await fetch(`/api/admin/email-recipients/${editingId}`, {
          method: 'PUT',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            name: recName.trim(),
            email: recEmail.trim().toLowerCase(),
            recipient_type: recType,
            notes: recNotes.trim(),
            is_active: recActive,
          }),
        });
        const data = await res.json();
        if (res.ok && data.recipient) {
          setRecipients((prev) => prev.map((r) => (r.id === editingId ? data.recipient : r)));
          resetRecipientForm();
          showNotice('success', 'Destinatário atualizado com sucesso!');
        } else {
          showNotice('error', data.error || data.detail || 'Erro ao atualizar destinatário.');
        }
      } else {
        const res = await fetch('/api/admin/email-recipients', {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            name: recName.trim(),
            email: recEmail.trim().toLowerCase(),
            recipient_type: recType,
            notes: recNotes.trim(),
            is_active: recActive,
            send_welcome_email: sendWelcomeOnCreate,
          }),
        });
        const data = await res.json();
        if (res.ok && data.recipient) {
          setRecipients((prev) => [data.recipient, ...prev]);
          const notif = data.email_notification;
          resetRecipientForm();
          if (notif) {
            if (onEmailDispatched) onEmailDispatched();
            showNotice(
              notif.sent ? 'success' : 'error',
              notif.sent
                ? `Destinatário cadastrado e e-mail enviado para ${data.recipient.email}!`
                : `Destinatário salvo, mas o envio SMTP retornou: ${notif.message}`
            );
          } else {
            showNotice('success', `Destinatário ${data.recipient.email} cadastrado com sucesso!`);
          }
        } else {
          showNotice('error', data.error || data.detail || 'Erro ao cadastrar destinatário.');
        }
      }
    } catch {
      showNotice('error', 'Erro de conexão ao salvar destinatário.');
    } finally {
      setSavingRecipient(false);
    }
  };

  const handleToggleRecipientActive = async (rec: EmailRecipient) => {
    try {
      const res = await fetch(`/api/admin/email-recipients/${rec.id}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ is_active: rec.is_active === 0 }),
      });
      const data = await res.json();
      if (res.ok && data.recipient) {
        setRecipients((prev) => prev.map((item) => (item.id === rec.id ? data.recipient : item)));
        showNotice('success', data.recipient.is_active ? 'Destinatário reativado.' : 'Destinatário pausado.');
      }
    } catch {
      showNotice('error', 'Erro ao alterar status do destinatário.');
    }
  };

  const handleDeleteRecipient = async (id: number) => {
    try {
      const res = await fetch(`/api/admin/email-recipients/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (res.ok) {
        setRecipients((prev) => prev.filter((r) => r.id !== id));
        setConfirmDeleteId(null);
        if (editingId === id) resetRecipientForm();
        if (composerRecipient?.id === id) setComposerRecipient(null);
        showNotice('success', 'Destinatário removido da lista.');
      } else {
        const data = await res.json();
        showNotice('error', data.error || data.detail || 'Erro ao remover destinatário.');
      }
    } catch {
      showNotice('error', 'Erro de conexão ao remover destinatário.');
    }
  };

  const handleSendToRecipient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composerRecipient) return;
    setSendingRecipientId(composerRecipient.id);
    setBanner(null);
    try {
      const res = await fetch(`/api/admin/email-recipients/${composerRecipient.id}/send`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          mode: composeMode,
          subject: composeMode === 'custom' ? composeSubject : undefined,
          message: composeMode === 'custom' ? composeMessage : undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        const notif = data.email_notification;
        loadRecipients();
        if (onEmailDispatched) onEmailDispatched();
        if (notif?.sent) {
          setComposerRecipient(null);
          setComposeMessage('');
          showNotice('success', `E-mail enviado com sucesso para ${composerRecipient.email}!`);
        } else {
          showNotice('error', notif?.message || 'Envio não concluído. Verifique as configurações SMTP.');
        }
      } else {
        showNotice('error', data.error || data.detail || 'Erro ao enviar e-mail para destinatário.');
      }
    } catch {
      showNotice('error', 'Erro de conexão ao enviar e-mail.');
    } finally {
      setSendingRecipientId(null);
    }
  };

  const filteredRecipients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recipients.filter((rec) => {
      if (statusFilter === 'active' && rec.is_active !== 1) return false;
      if (statusFilter === 'paused' && rec.is_active !== 0) return false;
      if (!q) return true;
      return (
        rec.name.toLowerCase().includes(q) ||
        rec.email.toLowerCase().includes(q) ||
        (rec.notes || '').toLowerCase().includes(q) ||
        RECIPIENT_TYPE_LABELS[rec.recipient_type].toLowerCase().includes(q)
      );
    });
  }, [recipients, searchQuery, statusFilter]);

  if (!adminToken) {
    return (
      <div className="bg-white rounded-2xl border border-zinc-200 p-8 max-w-lg mx-auto space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5 text-blue-700" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-zinc-900">Confirmar Sessão Administrativa</h3>
            <p className="text-sm text-zinc-600 mt-0.5">
              Para proteger as credenciais SMTP e a base de destinatários, confirme sua senha de administrador.
            </p>
          </div>
        </div>

        {banner && (
          <div
            className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-2 ${
              banner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{banner.message}</span>
          </div>
        )}

        <form onSubmit={handleUnlockSession} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-zinc-700">E-mail do Administrador</label>
            <input
              type="email"
              required
              value={unlockEmail}
              onChange={(e) => setUnlockEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none"
              placeholder="admin@travelsguide.com"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-zinc-700">Senha do Administrador</label>
            <input
              type="password"
              required
              value={unlockPassword}
              onChange={(e) => setUnlockPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none"
              placeholder="••••••••"
            />
          </div>
          <button
            type="submit"
            disabled={unlocking}
            className="w-full py-2.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {unlocking ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            <span>{unlocking ? 'Verificando...' : 'Desbloquear Destinatários e SMTP'}</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {banner && (
        <div
          className={`p-4 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: SMTP SERVER CONFIGURATION */}
        <section className="lg:col-span-5 bg-white rounded-2xl border border-zinc-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Server className="w-5 h-5 text-blue-600 shrink-0" />
              <div className="min-w-0">
                <h3 className="text-base font-bold text-zinc-900 truncate">Configuração do Sistema SMTP</h3>
                <p className="text-xs text-zinc-500 truncate">Atualize o servidor e as credenciais de envio</p>
              </div>
            </div>
            <button
              type="button"
              onClick={loadSmtpSettings}
              disabled={loadingSmtp}
              className="p-2 rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-50 cursor-pointer shrink-0"
              title="Recarregar configurações"
            >
              <RefreshCw className={`w-4 h-4 ${loadingSmtp ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <form onSubmit={handleSaveSmtp} className="p-6 space-y-5">
            {/* Provider Presets */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-zinc-600">Modelo Rápido de Provedor</span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => applySmtpPreset('gmail')}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    smtpHost === 'smtp.gmail.com'
                      ? 'bg-blue-50 border-blue-300 text-blue-700'
                      : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  Gmail SMTP
                </button>
                <button
                  type="button"
                  onClick={() => applySmtpPreset('outlook')}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    smtpHost === 'smtp.office365.com'
                      ? 'bg-blue-50 border-blue-300 text-blue-700'
                      : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  Outlook / 365
                </button>
                <button
                  type="button"
                  onClick={() => applySmtpPreset('custom')}
                  className="px-3 py-1.5 rounded-lg border bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Outro Servidor
                </button>
              </div>
            </div>

            {/* Active Switch */}
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 cursor-pointer">
              <div>
                <span className="block text-sm font-semibold text-zinc-900">Ativar disparos SMTP</span>
                <span className="block text-xs text-zinc-500">
                  Controla envios automáticos de cadastro e mensagens manuais.
                </span>
              </div>
              <input
                type="checkbox"
                checked={smtpEnabled}
                onChange={(e) => setSmtpEnabled(e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label className="block text-xs font-semibold text-zinc-700">Servidor SMTP (Host)</label>
                <input
                  type="text"
                  required
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  placeholder="smtp.gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-zinc-700">Porta</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={65535}
                  value={smtpPort}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSmtpPort(val);
                    if (val === '465') setSmtpSecure(true);
                    else if (val === '587') setSmtpSecure(false);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm tabular-nums focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs text-zinc-700">
              <label className="flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="radio"
                  name="smtp_secure_mode"
                  checked={smtpSecure}
                  onChange={() => setSmtpSecure(true)}
                  className="text-blue-600 focus:ring-blue-500"
                />
                SSL/TLS direto (Porta 465)
              </label>
              <label className="flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="radio"
                  name="smtp_secure_mode"
                  checked={!smtpSecure}
                  onChange={() => setSmtpSecure(false)}
                  className="text-blue-600 focus:ring-blue-500"
                />
                STARTTLS (Porta 587)
              </label>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-zinc-700">Usuário / E-mail SMTP</label>
              <input
                type="text"
                required
                value={smtpUser}
                onChange={(e) => setSmtpUser(e.target.value)}
                placeholder="lucasdias20032002@gmail.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-zinc-700">Senha ou Senha de App SMTP</label>
                <span
                  className={`text-xs font-semibold ${
                    passwordSource === 'database'
                      ? 'text-emerald-700'
                      : passwordSource === 'env'
                        ? 'text-blue-700'
                        : 'text-amber-700'
                  }`}
                >
                  {passwordSource === 'database'
                    ? 'Salva no Painel'
                    : passwordSource === 'env'
                      ? 'Definida no .env / Servidor'
                      : 'Não configurada'}
                </span>
              </div>
              <div className="relative">
                <input
                  type={showSmtpPass ? 'text' : 'password'}
                  value={smtpPassInput}
                  onChange={(e) => setSmtpPassInput(e.target.value)}
                  placeholder={hasPassword ? '•••••••••••• (deixe em branco para manter a atual)' : 'Digite a senha de aplicativo SMTP'}
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-zinc-200 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowSmtpPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  aria-label="Mostrar ou ocultar senha SMTP"
                >
                  {showSmtpPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {passwordSource === 'database' && (
                <button
                  type="button"
                  onClick={handleClearSavedPassword}
                  disabled={savingSmtp}
                  className="text-xs font-semibold text-zinc-500 hover:text-red-600 cursor-pointer"
                >
                  Remover senha salva no banco
                </button>
              )}
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-zinc-700">Remetente Padrão (From)</label>
              <input
                type="text"
                required
                value={smtpFrom}
                onChange={(e) => setSmtpFrom(e.target.value)}
                placeholder="travelSguide <lucasdias20032002@gmail.com>"
                className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingSmtp}
              className="w-full py-2.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {savingSmtp ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{savingSmtp ? 'Salvando...' : 'Atualizar Sistema SMTP'}</span>
            </button>

            {smtpUpdatedAt && (
              <p className="text-xs text-zinc-500 tabular-nums">
                Última atualização: {new Date(smtpUpdatedAt).toLocaleString('pt-BR')}
              </p>
            )}

            {/* Quick SMTP Connection & Test Dispatch */}
            <div className="pt-4 border-t border-zinc-100 space-y-2.5">
              <label className="block text-xs font-semibold text-zinc-700">
                Testar Conexão & Enviar E-mail de Teste
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  value={testEmailTarget}
                  onChange={(e) => setTestEmailTarget(e.target.value)}
                  placeholder="E-mail destino (opcional)"
                  className="flex-1 px-3.5 py-2 rounded-xl border border-zinc-200 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none"
                />
                <button
                  type="button"
                  onClick={handleTestSmtp}
                  disabled={testingSmtp}
                  className="px-4 py-2 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-800 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {testingSmtp ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 text-blue-600" />}
                  <span>{testingSmtp ? 'Testando...' : 'Testar SMTP'}</span>
                </button>
              </div>
            </div>
          </form>
        </section>

        {/* RIGHT COLUMN: EASY RECIPIENT REGISTRATION & LIST */}
        <section className="lg:col-span-7 space-y-6">
          {/* Quick Recipient Registration / Edit Card */}
          <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <UserPlus className="w-5 h-5 text-blue-600 shrink-0" />
                <div>
                  <h3 className="text-base font-bold text-zinc-900">
                    {editingId !== null ? 'Editar Destinatário' : 'Cadastrar Novo Destinatário'}
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Adicione contatos rapidamente para notificações, testes e envios pelo sistema SMTP.
                  </p>
                </div>
              </div>
              {editingId !== null && (
                <button
                  type="button"
                  onClick={resetRecipientForm}
                  className="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Cancelar Edição
                </button>
              )}
            </div>

            <form onSubmit={handleSaveRecipient} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-zinc-700">Nome do Destinatário</label>
                  <input
                    type="text"
                    required
                    value={recName}
                    onChange={(e) => setRecName(e.target.value)}
                    placeholder="Ex.: Lucas Dias"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-zinc-700">E-mail do Destinatário</label>
                  <input
                    type="email"
                    required
                    value={recEmail}
                    onChange={(e) => setRecEmail(e.target.value)}
                    placeholder="destinatario@email.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-zinc-700">Categoria / Perfil</label>
                  <select
                    value={recType}
                    onChange={(e) => setRecType(e.target.value as EmailRecipient['recipient_type'])}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none"
                  >
                    <option value="general">Geral</option>
                    <option value="traveler">Viajante</option>
                    <option value="guide">Guia Parceiro</option>
                    <option value="partner">Parceiro / Fornecedor</option>
                    <option value="admin">Administrador</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-zinc-700">Observação (Opcional)</label>
                  <input
                    type="text"
                    value={recNotes}
                    onChange={(e) => setRecNotes(e.target.value)}
                    placeholder="Ex.: Recebe alertas de reservas"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div className="flex flex-wrap items-center gap-5 text-xs text-zinc-700">
                  <label className="flex items-center gap-2 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recActive}
                      onChange={(e) => setRecActive(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500"
                    />
                    Destinatário ativo
                  </label>
                  {editingId === null && (
                    <label className="flex items-center gap-2 font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sendWelcomeOnCreate}
                        onChange={(e) => setSendWelcomeOnCreate(e.target.checked)}
                        className="rounded text-blue-600 focus:ring-blue-500"
                      />
                      Enviar e-mail de boas-vindas ao cadastrar
                    </label>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={savingRecipient}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {savingRecipient ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : editingId !== null ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>
                    {savingRecipient
                      ? 'Salvando...'
                      : editingId !== null
                        ? 'Salvar Alterações'
                        : 'Cadastrar Destinatário'}
                  </span>
                </button>
              </div>
            </form>
          </div>

          {/* Inline Custom Email Composer for a Selected Recipient */}
          {composerRecipient && (
            <form
              onSubmit={handleSendToRecipient}
              className="bg-white rounded-2xl border border-blue-300 p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-3 border-b border-zinc-100 pb-3">
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-zinc-900 truncate">
                    Enviar E-mail para {composerRecipient.name}
                  </h4>
                  <p className="text-xs text-zinc-500 truncate">{composerRecipient.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setComposerRecipient(null)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setComposeMode('welcome')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                    composeMode === 'welcome'
                      ? 'bg-blue-50 border-blue-300 text-blue-700'
                      : 'bg-zinc-50 border-zinc-200 text-zinc-600'
                  }`}
                >
                  Boas-vindas Padrão
                </button>
                <button
                  type="button"
                  onClick={() => setComposeMode('custom')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                    composeMode === 'custom'
                      ? 'bg-blue-50 border-blue-300 text-blue-700'
                      : 'bg-zinc-50 border-zinc-200 text-zinc-600'
                  }`}
                >
                  Mensagem Personalizada
                </button>
              </div>

              {composeMode === 'custom' && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-zinc-700">Assunto</label>
                    <input
                      type="text"
                      required
                      value={composeSubject}
                      onChange={(e) => setComposeSubject(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-zinc-700">Mensagem</label>
                    <textarea
                      rows={3}
                      required
                      value={composeMessage}
                      onChange={(e) => setComposeMessage(e.target.value)}
                      placeholder="Escreva o conteúdo do e-mail para este destinatário..."
                      className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setComposerRecipient(null)}
                  className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer whitespace-nowrap"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={sendingRecipientId === composerRecipient.id}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {sendingRecipientId === composerRecipient.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Enviar Agora</span>
                </button>
              </div>
            </form>
          )}

          {/* Recipients Table */}
          <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-zinc-900 tabular-nums">
                  Destinatários Cadastrados ({recipients.length})
                </h3>
                <p className="text-xs text-zinc-500">Gerencie contatos, status de envio e dispare e-mails diretos.</p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg self-start sm:self-auto">
                {(['all', 'active', 'paused'] as const).map((filterKey) => (
                  <button
                    key={filterKey}
                    type="button"
                    onClick={() => setStatusFilter(filterKey)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      statusFilter === filterKey ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {filterKey === 'all' ? 'Todos' : filterKey === 'active' ? 'Ativos' : 'Pausados'}
                  </button>
                ))}
              </div>
            </div>

            <div className="px-6 py-3 border-b border-zinc-100 bg-zinc-50/50">
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar destinatário por nome, e-mail, categoria ou observação..."
                  className="w-full pl-9 pr-4 py-2 rounded-xl border border-zinc-200 bg-white text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none"
                />
              </div>
            </div>

            {loadingRecipients ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3].map((row) => (
                  <div key={row} className="h-14 rounded-xl bg-zinc-100 animate-pulse" />
                ))}
              </div>
            ) : filteredRecipients.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <Mail className="w-8 h-8 text-zinc-300 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-zinc-900">
                    {recipients.length === 0
                      ? 'Nenhum destinatário cadastrado ainda'
                      : 'Nenhum destinatário encontrado para o filtro atual'}
                  </p>
                  <p className="text-xs text-zinc-500">
                    {recipients.length === 0
                      ? 'Use o formulário acima para cadastrar o primeiro destinatário com facilidade.'
                      : 'Limpe a busca ou troque o filtro para visualizar os demais contatos.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {filteredRecipients.map((rec) => (
                  <div
                    key={rec.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-zinc-50/70 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-zinc-900 truncate">{rec.name}</span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border ${
                            rec.is_active
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                          }`}
                        >
                          {rec.is_active ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <PauseCircle className="w-3 h-3" />
                          )}
                          {rec.is_active ? 'Ativo' : 'Pausado'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                        <span className="font-medium text-zinc-700">{rec.email}</span>
                        <span aria-hidden="true">·</span>
                        <span>{RECIPIENT_TYPE_LABELS[rec.recipient_type] || 'Geral'}</span>
                        {rec.notes && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-xs" title={rec.notes}>
                              {rec.notes}
                            </span>
                          </>
                        )}
                        {rec.last_sent_at && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              Último envio: {new Date(rec.last_sent_at).toLocaleString('pt-BR')}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {confirmDeleteId === rec.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleDeleteRecipient(rec.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Confirmar Exclusão
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-zinc-100 text-zinc-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Voltar
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={!rec.is_active}
                            onClick={() => {
                              setComposerRecipient(rec);
                              setComposeMode('welcome');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                            title="Enviar e-mail para este destinatário"
                          >
                            <Mail className="w-3.5 h-3.5" /> Enviar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleRecipientActive(rec)}
                            className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                            title={rec.is_active ? 'Pausar destinatário' : 'Ativar destinatário'}
                          >
                            {rec.is_active ? <PauseCircle className="w-4 h-4" /> : <PlayCircle className="w-4 h-4 text-emerald-600" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartEdit(rec)}
                            className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-blue-600 hover:border-blue-300 cursor-pointer"
                            title="Editar destinatário"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(rec.id)}
                            className="p-1.5 rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-600 hover:border-red-300 cursor-pointer"
                            title="Remover destinatário"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
