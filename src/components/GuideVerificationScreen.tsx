import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';

export interface GuideVerificationUser {
  id: number;
  name: string;
  email: string;
  role: 'traveler' | 'guide' | 'admin';
  is_verified?: number;
  verification_status?: 'none' | 'pending' | 'verified' | 'rejected';
  avatar?: string;
  pix_key?: string;
  bio?: string;
  city?: string;
  phone?: string;
  cadastur?: string;
  languages?: string;
  specialties?: string;
}

interface AdminGuideRow {
  id: number;
  name: string;
  email: string;
  role: string;
  pix_key?: string;
  is_verified?: number;
  verification_status?: string;
  verification_docs?: string;
  provider?: string;
  avatar?: string;
  bio?: string;
  city?: string;
  phone?: string;
  cadastur?: string;
  languages?: string;
  specialties?: string;
  created_at?: string;
  tours_count?: number;
  reviews_count?: number;
}

interface GuideApplicationRow {
  id: number;
  name: string;
  email: string;
  phone?: string;
  city?: string;
  pix_key?: string;
  languages?: string;
  specialties?: string;
  experience?: string;
  status: string;
  created_at?: string;
}

interface GuideVerificationScreenProps {
  currentUser: GuideVerificationUser | null;
  authToken?: string | null;
  onUserUpdated?: (updatedUser: any, token?: string) => void;
}

type StatusFilter = 'all' | 'pending' | 'approved' | 'rejected';
type QueueDataset = 'guides' | 'applications';

const normalizeGuideStatus = (guide: AdminGuideRow): 'pending' | 'approved' | 'rejected' => {
  if (Number(guide.is_verified) === 1 || guide.verification_status === 'verified') {
    return 'approved';
  }
  if (guide.verification_status === 'rejected') {
    return 'rejected';
  }
  return 'pending';
};

const normalizeAppStatus = (app: GuideApplicationRow): 'pending' | 'approved' | 'rejected' => {
  if (app.status === 'approved') return 'approved';
  if (app.status === 'rejected') return 'rejected';
  return 'pending';
};

const formatDateShort = (value?: string) => {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

const isSafeDocUrl = (value?: string) => {
  if (!value || typeof value !== 'string') return false;
  const trimmed = value.trim();
  return /^(\/uploads\/[a-zA-Z0-9._-]+|https?:\/\/)/i.test(trimmed);
};

export const GuideVerificationScreen: React.FC<GuideVerificationScreenProps> = ({
  currentUser,
  authToken,
  onUserUpdated,
}) => {
  const [dataset, setDataset] = useState<QueueDataset>('guides');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [guides, setGuides] = useState<AdminGuideRow[]>([]);
  const [applications, setApplications] = useState<GuideApplicationRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [processingKey, setProcessingKey] = useState<string | null>(null);

  // Guide personal verification refresh state
  const [checkingOwnStatus, setCheckingOwnStatus] = useState(false);
  const [ownStatusNotice, setOwnStatusNotice] = useState<string | null>(null);

  const buildHeaders = useCallback(
    (includeJson = false): Record<string, string> => {
      const headers: Record<string, string> = {
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (includeJson) {
        headers['Content-Type'] = 'application/json';
      }
      if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
      }
      return headers;
    },
    [authToken]
  );

  const fetchAdminQueue = useCallback(async () => {
    if (currentUser?.role !== 'admin') return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [guidesRes, appsRes] = await Promise.all([
        fetch('/api/admin/guides', {
          credentials: 'include',
          headers: buildHeaders(false),
        }),
        fetch('/api/admin/guide-applications', {
          credentials: 'include',
          headers: buildHeaders(false),
        }),
      ]);

      if (!guidesRes.ok || !appsRes.ok) {
        const errPayload = await (guidesRes.ok ? appsRes : guidesRes).json().catch(() => ({}));
        setErrorMsg(
          errPayload.error ||
            'Não foi possível carregar os dados de verificação de guias. Confirme sua sessão administrativa.'
        );
        return;
      }

      const [guidesData, appsData] = await Promise.all([guidesRes.json(), appsRes.json()]);
      const safeGuides = Array.isArray(guidesData) ? (guidesData as AdminGuideRow[]) : [];
      const safeApps = Array.isArray(appsData) ? (appsData as GuideApplicationRow[]) : [];
      setGuides(safeGuides);
      setApplications(safeApps);
    } catch {
      setErrorMsg('Erro de conexão ao consultar a fila de aprovação de guias.');
    } finally {
      setLoading(false);
    }
  }, [currentUser?.role, buildHeaders]);

  useEffect(() => {
    if (currentUser?.role === 'admin') {
      fetchAdminQueue();
    }
  }, [currentUser?.role, fetchAdminQueue]);

  const metrics = useMemo(() => {
    let pendingGuides = 0;
    let approvedGuides = 0;
    let rejectedGuides = 0;
    for (const g of guides) {
      const st = normalizeGuideStatus(g);
      if (st === 'approved') approvedGuides += 1;
      else if (st === 'rejected') rejectedGuides += 1;
      else pendingGuides += 1;
    }
    const pendingApps = applications.filter((a) => normalizeAppStatus(a) === 'pending').length;
    return {
      pendingGuides,
      approvedGuides,
      rejectedGuides,
      pendingApps,
      totalGuides: guides.length,
      totalApplications: applications.length,
    };
  }, [guides, applications]);

  const filteredGuides = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return guides.filter((g) => {
      const st = normalizeGuideStatus(g);
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return [g.name, g.email, g.city, g.cadastur, g.specialties]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q));
    });
  }, [guides, statusFilter, searchTerm]);

  const filteredApplications = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return applications.filter((a) => {
      const st = normalizeAppStatus(a);
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return [a.name, a.email, a.city, a.specialties, a.experience]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q));
    });
  }, [applications, statusFilter, searchTerm]);

  const activeItems = dataset === 'guides' ? filteredGuides : filteredApplications;

  useEffect(() => {
    if (activeItems.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !activeItems.some((item) => item.id === selectedId)) {
      setSelectedId(activeItems[0].id);
    }
  }, [activeItems, selectedId]);

  const selectedGuide = useMemo(
    () => (dataset === 'guides' ? filteredGuides.find((g) => g.id === selectedId) || null : null),
    [dataset, filteredGuides, selectedId]
  );

  const selectedApp = useMemo(
    () =>
      dataset === 'applications'
        ? filteredApplications.find((a) => a.id === selectedId) || null
        : null,
    [dataset, filteredApplications, selectedId]
  );

  const handleGuideDecision = async (
    guide: AdminGuideRow,
    decision: 'approve' | 'reject' | 'pending'
  ) => {
    const key = `guide-${guide.id}-${decision}`;
    setProcessingKey(key);
    setActionFeedback(null);
    try {
      let res: Response;
      if (decision === 'pending') {
        res = await fetch(`/api/admin/guides/${guide.id}`, {
          method: 'PUT',
          credentials: 'include',
          headers: buildHeaders(true),
          body: JSON.stringify({
            is_verified: 0,
            verification_status: 'pending',
          }),
        });
      } else {
        res = await fetch(`/api/admin/verify/${decision}`, {
          method: 'POST',
          credentials: 'include',
          headers: buildHeaders(true),
          body: JSON.stringify({ user_id: guide.id }),
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionFeedback({
          type: 'error',
          message: data.error || 'Não foi possível atualizar o status do guia.',
        });
        return;
      }

      const emailNotice =
        decision === 'approve' && data.email_notification?.sent
          ? ' E-mail de liberação enviado ao guia.'
          : '';

      setActionFeedback({
        type: 'success',
        message:
          decision === 'approve'
            ? `${guide.name} foi aprovado(a) e já pode cadastrar passeios.${emailNotice}`
            : decision === 'reject'
              ? `Cadastro de ${guide.name} marcado como recusado.`
              : `Cadastro de ${guide.name} retornou para revisão pendente.`,
      });
      await fetchAdminQueue();
    } catch {
      setActionFeedback({
        type: 'error',
        message: 'Erro de conexão ao registrar decisão de aprovação.',
      });
    } finally {
      setProcessingKey(null);
    }
  };

  const handleApplicationDecision = async (
    app: GuideApplicationRow,
    decision: 'approve' | 'reject' | 'pending'
  ) => {
    const key = `app-${app.id}-${decision}`;
    setProcessingKey(key);
    setActionFeedback(null);
    try {
      let res: Response;
      if (decision === 'pending') {
        res = await fetch(`/api/admin/guide-applications/${app.id}`, {
          method: 'PUT',
          credentials: 'include',
          headers: buildHeaders(true),
          body: JSON.stringify({ status: 'pending' }),
        });
      } else {
        res = await fetch(`/api/admin/guide-applications/${app.id}/${decision}`, {
          method: 'POST',
          credentials: 'include',
          headers: buildHeaders(true),
          body: JSON.stringify({}),
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionFeedback({
          type: 'error',
          message: data.error || 'Não foi possível atualizar a solicitação.',
        });
        return;
      }

      const emailNotice =
        decision === 'approve' && data.email_notification?.sent
          ? ' E-mail de confirmação enviado.'
          : '';

      setActionFeedback({
        type: 'success',
        message:
          decision === 'approve'
            ? `Solicitação de ${app.name} aprovada.${emailNotice}`
            : decision === 'reject'
              ? `Solicitação de ${app.name} recusada.`
              : `Solicitação de ${app.name} retornou para pendente.`,
      });
      await fetchAdminQueue();
    } catch {
      setActionFeedback({
        type: 'error',
        message: 'Erro de conexão ao atualizar solicitação do guia.',
      });
    } finally {
      setProcessingKey(null);
    }
  };

  const handleRefreshOwnStatus = async () => {
    setCheckingOwnStatus(true);
    setOwnStatusNotice(null);
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
      const res = await fetch('/api/auth/me', {
        credentials: 'include',
        headers,
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.user) {
          onUserUpdated?.(data.user, data.auth_token);
          const approved =
            Number(data.user.is_verified) === 1 || data.user.verification_status === 'verified';
          setOwnStatusNotice(
            approved
              ? 'Cadastro aprovado. A criação de passeios está liberada na sua conta.'
              : data.user.verification_status === 'rejected'
                ? 'Seu cadastro foi marcado como não aprovado pelo administrador.'
                : 'Seu cadastro continua aguardando aprovação do administrador.'
          );
          return;
        }
      }
      setOwnStatusNotice('Não foi possível consultar o status atualizado agora.');
    } catch {
      setOwnStatusNotice('Erro de conexão ao consultar o status.');
    } finally {
      setCheckingOwnStatus(false);
    }
  };

  // Non-admin Guide personal verification status screen
  if (currentUser?.role === 'guide') {
    const isApproved =
      Number(currentUser.is_verified) === 1 || currentUser.verification_status === 'verified';
    const isRejected = currentUser.verification_status === 'rejected';

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-zinc-200 pb-6">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-zinc-500">
              Conta de Guia <span aria-hidden="true">/</span> Verificação de Aprovação
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-zinc-900 tracking-tight">
              Status da Sua Aprovação como Guia
            </h1>
          </div>
          <button
            type="button"
            onClick={handleRefreshOwnStatus}
            disabled={checkingOwnStatus}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-zinc-200 hover:border-zinc-300 bg-white text-zinc-800 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {checkingOwnStatus ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>Verificar Status Novamente</span>
          </button>
        </div>

        <div className="border border-zinc-200 rounded-xl bg-white divide-y divide-zinc-200">
          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 border ${
                  isApproved
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : isRejected
                      ? 'bg-red-50 text-red-700 border-red-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
              >
                {isApproved ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : isRejected ? (
                  <AlertCircle className="w-5 h-5" />
                ) : (
                  <Clock className="w-5 h-5" />
                )}
              </div>
              <div className="space-y-1">
                <p
                  className={`text-sm font-semibold ${
                    isApproved
                      ? 'text-emerald-700'
                      : isRejected
                        ? 'text-red-700'
                        : 'text-amber-700'
                  }`}
                >
                  {isApproved
                    ? 'Aprovado · Cadastro de Passeios Liberado'
                    : isRejected
                      ? 'Não Aprovado · Revisão Necessária'
                      : 'Aguardando Aprovação do Administrador'}
                </p>
                <p className="text-sm text-zinc-600 leading-relaxed max-w-2xl">
                  {isApproved
                    ? 'Sua conta de guia está verificada. Você já pode cadastrar, editar e publicar roteiros na plataforma.'
                    : isRejected
                      ? 'Sua solicitação não foi aprovada no momento. Atualize os dados do seu perfil e entre em contato com a administração.'
                      : 'Seus dados foram enviados para análise do administrador. Assim que forem aprovados, o botão de cadastro de passeios será liberado automaticamente.'}
                </p>
              </div>
            </div>

            {isApproved ? (
              <Link
                to="/cadastrar-passeio"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Cadastrar Passeio</span>
              </Link>
            ) : (
              <Link
                to="/my-tours"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 border border-zinc-200 hover:bg-zinc-50 text-zinc-800 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <span>Ir para Área do Guia</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            )}
          </div>

          {ownStatusNotice && (
            <div className="px-6 py-3.5 bg-zinc-50 text-sm text-zinc-700">
              {ownStatusNotice}
            </div>
          )}

          <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 text-sm">
            <div>
              <p className="text-xs font-medium text-zinc-500">Nome</p>
              <p className="font-semibold text-zinc-900 mt-1">{currentUser.name}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-zinc-500">E-mail</p>
              <p className="text-zinc-800 mt-1 break-all">{currentUser.email}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-zinc-500">Cidade de Atuação</p>
              <p className="text-zinc-800 mt-1">{currentUser.city || 'Não informada'}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-zinc-500">Telefone / WhatsApp</p>
              <p className="text-zinc-800 tabular-nums mt-1">{currentUser.phone || 'Não informado'}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-zinc-500">Chave Pix</p>
              <p className="font-mono text-xs text-zinc-800 mt-1 break-all">
                {currentUser.pix_key || 'Não informada'}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-zinc-500">CADASTUR</p>
              <p className="text-zinc-800 tabular-nums mt-1">
                {currentUser.cadastur || 'Não informado'}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Unauthenticated or Traveler view
  if (!currentUser || currentUser.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto px-4 py-20">
        <div className="border border-zinc-200 rounded-xl bg-white p-8 space-y-6 text-center">
          <div className="w-12 h-12 rounded-lg bg-zinc-900 text-amber-400 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-zinc-900 tracking-tight">
              Verificação de Aprovação de Guias
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Entre como administrador para revisar cadastros pendentes, conferir documentos e liberar guias para publicar passeios, ou entre como guia para consultar sua própria aprovação.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              to="/login?role=admin&redirect=/verificacao-guias"
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <span>Entrar como Administrador</span>
            </Link>
            <Link
              to="/login?role=guide&redirect=/verificacao-guias"
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 border border-zinc-200 hover:bg-zinc-50 text-zinc-800 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <Compass className="w-4 h-4 text-emerald-600" />
              <span>Consultar como Guia</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Admin Guide Approval Verification Console
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Top Contextual Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-zinc-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-zinc-500">
            Administração <span aria-hidden="true">/</span> Verificação de Guias
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-zinc-900 tracking-tight">
            Central de Verificação e Aprovação de Guias
          </h1>
          <p className="text-sm text-zinc-600 max-w-2xl">
            Confira os dados enviados pelos guias parceiros, aprove cadastros pendentes e libere a publicação de novos passeios.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchAdminQueue}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-zinc-200 hover:border-zinc-300 bg-white text-zinc-800 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          <span>Atualizar Lista</span>
        </button>
      </div>

      {/* Flat KPI Strip (single surface, tabular-nums, hairline dividers) */}
      <div className="border border-zinc-200 rounded-xl bg-white grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200">
        <div className="p-5">
          <p className="text-xs font-medium text-zinc-500">Aguardando Aprovação</p>
          <p className="text-2xl font-bold text-amber-700 tabular-nums mt-1">
            {metrics.pendingGuides}
          </p>
          <p className="text-xs text-zinc-500 mt-1 tabular-nums">
            {metrics.pendingApps} solicitações abertas
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-zinc-500">Guias Aprovados</p>
          <p className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">
            {metrics.approvedGuides}
          </p>
          <p className="text-xs text-zinc-500 mt-1">Liberados para publicar</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-zinc-500">Cadastros Recusados</p>
          <p className="text-2xl font-bold text-red-700 tabular-nums mt-1">
            {metrics.rejectedGuides}
          </p>
          <p className="text-xs text-zinc-500 mt-1">Bloqueados para passeios</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-zinc-500">Total Registrado</p>
          <p className="text-2xl font-bold text-zinc-900 tabular-nums mt-1">
            {metrics.totalGuides}
          </p>
          <p className="text-xs text-zinc-500 mt-1 tabular-nums">
            {metrics.totalApplications} formulários enviados
          </p>
        </div>
      </div>

      {/* Feedback & Error Banners */}
      {actionFeedback && (
        <div
          role="status"
          className={`px-4 py-3 rounded-lg border text-sm flex items-center justify-between gap-3 ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {actionFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{actionFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            aria-label="Fechar aviso"
            className="p-1 hover:bg-black/5 rounded cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="px-4 py-3.5 rounded-lg border border-red-200 bg-red-50 text-red-900 text-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={fetchAdminQueue}
            className="px-3 py-1.5 bg-white border border-red-200 text-red-800 rounded-md text-xs font-semibold hover:bg-red-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* Filter & Dataset Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Dataset Segmented Control */}
          <div className="inline-flex items-center p-1 bg-zinc-100 rounded-lg border border-zinc-200/70">
            <button
              type="button"
              onClick={() => setDataset('guides')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                dataset === 'guides'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Contas de Guia ({guides.length})
            </button>
            <button
              type="button"
              onClick={() => setDataset('applications')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                dataset === 'applications'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Solicitações ({applications.length})
            </button>
          </div>

          {/* Status Segmented Control */}
          <div className="inline-flex items-center p-1 bg-zinc-100 rounded-lg border border-zinc-200/70">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'pending', label: 'Aguardando' },
                { id: 'approved', label: 'Aprovados' },
                { id: 'rejected', label: 'Recusados' },
              ] as Array<{ id: StatusFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search */}
        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por nome, e-mail, cidade..."
            aria-label="Buscar guias ou solicitações"
            className="w-full pl-10 pr-4 py-2.5 text-sm border border-zinc-200 rounded-lg bg-white text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
      </div>

      {/* Master-Detail Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Table */}
        <div className="lg:col-span-7 border border-zinc-200 rounded-xl bg-white overflow-hidden">
          {loading ? (
            <div className="divide-y divide-zinc-200">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="p-4 flex items-center justify-between gap-4 animate-pulse">
                  <div className="space-y-2 flex-1">
                    <div className="h-4 w-44 bg-zinc-200 rounded" />
                    <div className="h-3 w-56 bg-zinc-100 rounded" />
                  </div>
                  <div className="h-6 w-24 bg-zinc-100 rounded" />
                </div>
              ))}
            </div>
          ) : activeItems.length === 0 ? (
            <div className="p-12 text-center space-y-4">
              <div className="w-11 h-11 rounded-lg bg-zinc-100 text-zinc-500 flex items-center justify-center mx-auto">
                <UserCheck className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-base font-semibold text-zinc-900">
                  {dataset === 'guides'
                    ? 'Nenhum guia encontrado nesta seleção'
                    : 'Nenhuma solicitação encontrada nesta seleção'}
                </p>
                <p className="text-sm text-zinc-500">
                  {statusFilter !== 'all' || searchTerm.trim()
                    ? 'Ajuste os filtros ou limpe a busca para visualizar todos os cadastros.'
                    : 'Quando novos guias se cadastrarem na plataforma, eles aparecerão aqui para sua aprovação.'}
                </p>
              </div>
              {(statusFilter !== 'all' || searchTerm.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setSearchTerm('');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 border border-zinc-200 hover:bg-zinc-50 text-zinc-800 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Limpar Filtros
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50/80 text-xs font-semibold text-zinc-600">
                    <th className="py-3 px-4">Guia</th>
                    <th className="py-3 px-3 hidden sm:table-cell">Cidade</th>
                    <th className="py-3 px-3">Situação</th>
                    <th className="py-3 px-3 text-right tabular-nums hidden md:table-cell">
                      {dataset === 'guides' ? 'Passeios' : 'Enviado em'}
                    </th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 text-sm">
                  {dataset === 'guides'
                    ? filteredGuides.map((guide) => {
                        const status = normalizeGuideStatus(guide);
                        const isSelected = selectedId === guide.id;
                        return (
                          <tr
                            key={guide.id}
                            onClick={() => setSelectedId(guide.id)}
                            className={`transition-colors cursor-pointer ${
                              isSelected ? 'bg-blue-50/60' : 'hover:bg-zinc-50'
                            }`}
                          >
                            <td className="py-3.5 px-4 max-w-[220px]">
                              <p className="font-semibold text-zinc-900 truncate">{guide.name}</p>
                              <p className="text-xs text-zinc-500 truncate">{guide.email}</p>
                            </td>
                            <td className="py-3.5 px-3 text-zinc-600 hidden sm:table-cell truncate max-w-[140px]">
                              {guide.city || '—'}
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                                  status === 'approved'
                                    ? 'text-emerald-700'
                                    : status === 'rejected'
                                      ? 'text-red-700'
                                      : 'text-amber-700'
                                }`}
                              >
                                {status === 'approved' ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                ) : status === 'rejected' ? (
                                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <Clock className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span>
                                  {status === 'approved'
                                    ? 'Aprovado'
                                    : status === 'rejected'
                                      ? 'Recusado'
                                      : 'Aguardando'}
                                </span>
                              </span>
                            </td>
                            <td className="py-3.5 px-3 text-right tabular-nums text-zinc-600 hidden md:table-cell">
                              {guide.tours_count ?? 0}
                            </td>
                            <td
                              className="py-3.5 px-4 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {status !== 'approved' ? (
                                <button
                                  type="button"
                                  disabled={processingKey !== null}
                                  onClick={() => handleGuideDecision(guide, 'approve')}
                                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  {processingKey === `guide-${guide.id}-approve`
                                    ? 'Aprovando...'
                                    : 'Aprovar'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setSelectedId(guide.id)}
                                  className="px-3 py-1.5 border border-zinc-200 hover:bg-zinc-100 text-zinc-700 rounded-md text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  Detalhes
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    : filteredApplications.map((app) => {
                        const status = normalizeAppStatus(app);
                        const isSelected = selectedId === app.id;
                        return (
                          <tr
                            key={app.id}
                            onClick={() => setSelectedId(app.id)}
                            className={`transition-colors cursor-pointer ${
                              isSelected ? 'bg-blue-50/60' : 'hover:bg-zinc-50'
                            }`}
                          >
                            <td className="py-3.5 px-4 max-w-[220px]">
                              <p className="font-semibold text-zinc-900 truncate">{app.name}</p>
                              <p className="text-xs text-zinc-500 truncate">{app.email}</p>
                            </td>
                            <td className="py-3.5 px-3 text-zinc-600 hidden sm:table-cell truncate max-w-[140px]">
                              {app.city || '—'}
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                                  status === 'approved'
                                    ? 'text-emerald-700'
                                    : status === 'rejected'
                                      ? 'text-red-700'
                                      : 'text-amber-700'
                                }`}
                              >
                                {status === 'approved' ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                ) : status === 'rejected' ? (
                                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <Clock className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span>
                                  {status === 'approved'
                                    ? 'Aprovado'
                                    : status === 'rejected'
                                      ? 'Recusado'
                                      : 'Aguardando'}
                                </span>
                              </span>
                            </td>
                            <td className="py-3.5 px-3 text-right tabular-nums text-zinc-600 hidden md:table-cell">
                              {formatDateShort(app.created_at)}
                            </td>
                            <td
                              className="py-3.5 px-4 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {status !== 'approved' ? (
                                <button
                                  type="button"
                                  disabled={processingKey !== null}
                                  onClick={() => handleApplicationDecision(app, 'approve')}
                                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  {processingKey === `app-${app.id}-approve`
                                    ? 'Aprovando...'
                                    : 'Aprovar'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setSelectedId(app.id)}
                                  className="px-3 py-1.5 border border-zinc-200 hover:bg-zinc-100 text-zinc-700 rounded-md text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  Detalhes
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Inspection Panel */}
        <div className="lg:col-span-5 border border-zinc-200 rounded-xl bg-white p-6 space-y-6">
          {selectedGuide ? (
            (() => {
              const status = normalizeGuideStatus(selectedGuide);
              return (
                <>
                  <div className="space-y-2 border-b border-zinc-200 pb-5">
                    <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                      <span className="tabular-nums">Guia #{selectedGuide.id}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold ${
                          status === 'approved'
                            ? 'text-emerald-700'
                            : status === 'rejected'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {status === 'approved'
                          ? 'Aprovado e Liberado'
                          : status === 'rejected'
                            ? 'Cadastro Recusado'
                            : 'Aguardando Aprovação'}
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-zinc-900">{selectedGuide.name}</h2>
                    <p className="text-sm text-zinc-600 break-all">{selectedGuide.email}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-xs font-medium text-zinc-500">Cidade</p>
                      <p className="font-semibold text-zinc-900 mt-0.5">
                        {selectedGuide.city || 'Não informada'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-zinc-500">Telefone / WhatsApp</p>
                      <p className="text-zinc-800 tabular-nums mt-0.5">
                        {selectedGuide.phone || 'Não informado'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-zinc-500">CADASTUR</p>
                      <p className="text-zinc-800 tabular-nums mt-0.5">
                        {selectedGuide.cadastur || 'Não informado'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-zinc-500">Chave Pix</p>
                      <p className="font-mono text-xs text-zinc-800 mt-0.5 break-all">
                        {selectedGuide.pix_key || 'Não informada'}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-xs font-medium text-zinc-500">Idiomas</p>
                      <p className="text-zinc-800 mt-0.5">
                        {selectedGuide.languages || 'Não informado'}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-xs font-medium text-zinc-500">Especialidades</p>
                      <p className="text-zinc-800 mt-0.5">
                        {selectedGuide.specialties || 'Não informado'}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-xs font-medium text-zinc-500">Apresentação</p>
                      <p className="text-zinc-700 mt-0.5 whitespace-pre-line leading-relaxed">
                        {selectedGuide.bio || 'Nenhuma descrição informada.'}
                      </p>
                    </div>
                    {isSafeDocUrl(selectedGuide.verification_docs) && (
                      <div className="sm:col-span-2">
                        <p className="text-xs font-medium text-zinc-500">Documento Enviado</p>
                        <a
                          href={selectedGuide.verification_docs}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline mt-0.5"
                        >
                          <span>Abrir anexo de verificação</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t border-zinc-200 flex flex-col gap-2.5">
                    {status !== 'approved' && (
                      <button
                        type="button"
                        disabled={processingKey !== null}
                        onClick={() => handleGuideDecision(selectedGuide, 'approve')}
                        className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {processingKey === `guide-${selectedGuide.id}-approve` ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Check className="w-4 h-4" />
                        )}
                        <span>Aprovar Guia e Liberar Passeios</span>
                      </button>
                    )}

                    {status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={processingKey !== null}
                        onClick={() => handleGuideDecision(selectedGuide, 'reject')}
                        className="w-full py-2.5 px-4 border border-red-200 hover:bg-red-50 disabled:opacity-60 text-red-700 rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {processingKey === `guide-${selectedGuide.id}-reject` ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <X className="w-4 h-4" />
                        )}
                        <span>Recusar Cadastro</span>
                      </button>
                    )}

                    {status !== 'pending' && (
                      <button
                        type="button"
                        disabled={processingKey !== null}
                        onClick={() => handleGuideDecision(selectedGuide, 'pending')}
                        className="w-full py-2.5 px-4 border border-zinc-200 hover:bg-zinc-50 disabled:opacity-60 text-zinc-700 rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                      >
                        Retornar para Aguardando Aprovação
                      </button>
                    )}
                  </div>
                </>
              );
            })()
          ) : selectedApp ? (
            (() => {
              const status = normalizeAppStatus(selectedApp);
              return (
                <>
                  <div className="space-y-2 border-b border-zinc-200 pb-5">
                    <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                      <span className="tabular-nums">Solicitação #{selectedApp.id}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold ${
                          status === 'approved'
                            ? 'text-emerald-700'
                            : status === 'rejected'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {status === 'approved'
                          ? 'Aprovada'
                          : status === 'rejected'
                            ? 'Recusada'
                            : 'Aguardando Aprovação'}
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-zinc-900">{selectedApp.name}</h2>
                    <p className="text-sm text-zinc-600 break-all">{selectedApp.email}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-xs font-medium text-zinc-500">Cidade</p>
                      <p className="font-semibold text-zinc-900 mt-0.5">
                        {selectedApp.city || 'Não informada'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-zinc-500">Telefone / WhatsApp</p>
                      <p className="text-zinc-800 tabular-nums mt-0.5">
                        {selectedApp.phone || 'Não informado'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-zinc-500">Data do Envio</p>
                      <p className="text-zinc-800 tabular-nums mt-0.5">
                        {formatDateShort(selectedApp.created_at)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-zinc-500">Chave Pix</p>
                      <p className="font-mono text-xs text-zinc-800 mt-0.5 break-all">
                        {selectedApp.pix_key || 'Não informada'}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-xs font-medium text-zinc-500">Idiomas</p>
                      <p className="text-zinc-800 mt-0.5">
                        {selectedApp.languages || 'Não informado'}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-xs font-medium text-zinc-500">Especialidades</p>
                      <p className="text-zinc-800 mt-0.5">
                        {selectedApp.specialties || 'Não informado'}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-xs font-medium text-zinc-500">Experiência Informada</p>
                      <p className="text-zinc-700 mt-0.5 whitespace-pre-line leading-relaxed">
                        {selectedApp.experience || 'Nenhuma descrição informada.'}
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-zinc-200 flex flex-col gap-2.5">
                    {status !== 'approved' && (
                      <button
                        type="button"
                        disabled={processingKey !== null}
                        onClick={() => handleApplicationDecision(selectedApp, 'approve')}
                        className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {processingKey === `app-${selectedApp.id}-approve` ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Check className="w-4 h-4" />
                        )}
                        <span>Aprovar Solicitação e Liberar Guia</span>
                      </button>
                    )}

                    {status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={processingKey !== null}
                        onClick={() => handleApplicationDecision(selectedApp, 'reject')}
                        className="w-full py-2.5 px-4 border border-red-200 hover:bg-red-50 disabled:opacity-60 text-red-700 rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {processingKey === `app-${selectedApp.id}-reject` ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <X className="w-4 h-4" />
                        )}
                        <span>Recusar Solicitação</span>
                      </button>
                    )}

                    {status !== 'pending' && (
                      <button
                        type="button"
                        disabled={processingKey !== null}
                        onClick={() => handleApplicationDecision(selectedApp, 'pending')}
                        className="w-full py-2.5 px-4 border border-zinc-200 hover:bg-zinc-50 disabled:opacity-60 text-zinc-700 rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                      >
                        Retornar para Aguardando Aprovação
                      </button>
                    )}
                  </div>
                </>
              );
            })()
          ) : (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-semibold text-zinc-900">Selecione um registro</p>
              <p className="text-xs text-zinc-500">
                Clique em qualquer guia ou solicitação na tabela ao lado para conferir todos os dados e aprovar ou recusar.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
