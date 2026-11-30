import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Users,
  Plus,
  Search,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  MessageSquare,
  Send,
  Image as ImageIcon,
  Upload,
  Copy,
  FileText,
  Globe,
  Eye,
  EyeOff,
  Check,
  RefreshCw,
} from 'lucide-react';

interface CrudPanelProps {
  adminToken: string | null;
  currentUserId: number;
  onShowBanner: (type: 'success' | 'error', message: string) => void;
  onDataMutated?: () => void;
}

const buildAuthHeaders = (adminToken: string | null, withJson = false): Record<string, string> => {
  const headers: Record<string, string> = {};
  if (withJson) headers['Content-Type'] = 'application/json';
  if (adminToken) headers['Authorization'] = `Bearer ${adminToken}`;
  return headers;
};

/* ============================================================================
 * 1. ADMIN USERS MANAGER (Viajantes, Guias & Administradores)
 * ==========================================================================*/
interface AdminUserRecord {
  id: number;
  name: string;
  email: string;
  role: 'traveler' | 'guide' | 'admin';
  pix_key?: string;
  is_verified?: number;
  verification_status?: string;
  provider?: string;
  avatar?: string;
  bio?: string;
  city?: string;
  phone?: string;
  cadastur?: string;
  languages?: string;
  specialties?: string;
  tours_count?: number;
  bookings_count?: number;
  created_at?: string;
}

export const AdminUsersManager: React.FC<CrudPanelProps> = ({
  adminToken,
  currentUserId,
  onShowBanner,
  onDataMutated,
}) => {
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'traveler' | 'guide' | 'admin'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formRole, setFormRole] = useState<'traveler' | 'guide' | 'admin'>('traveler');
  const [formCity, setFormCity] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formPixKey, setFormPixKey] = useState('');
  const [formCadastur, setFormCadastur] = useState('');
  const [formLanguages, setFormLanguages] = useState('');
  const [formSpecialties, setFormSpecialties] = useState('');
  const [formAvatar, setFormAvatar] = useState('');
  const [formBio, setFormBio] = useState('');
  const [formVerified, setFormVerified] = useState(false);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (roleFilter !== 'all') params.set('role', roleFilter);
      if (search.trim()) params.set('q', search.trim());
      const res = await fetch(`/api/admin/users?${params.toString()}`, {
        headers: buildAuthHeaders(adminToken),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setUsers(data);
      }
    } catch {
      onShowBanner('error', 'Erro ao carregar usuários da plataforma.');
    } finally {
      setLoading(false);
    }
  }, [adminToken, roleFilter, search, onShowBanner]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const openCreateModal = () => {
    setEditingId(null);
    setFormName('');
    setFormEmail('');
    setFormPassword('');
    setFormRole('traveler');
    setFormCity('');
    setFormPhone('');
    setFormPixKey('');
    setFormCadastur('');
    setFormLanguages('');
    setFormSpecialties('');
    setFormAvatar('');
    setFormBio('');
    setFormVerified(false);
    setModalOpen(true);
  };

  const openEditModal = (u: AdminUserRecord) => {
    setEditingId(u.id);
    setFormName(u.name || '');
    setFormEmail(u.email || '');
    setFormPassword('');
    setFormRole(u.role || 'traveler');
    setFormCity(u.city || '');
    setFormPhone(u.phone || '');
    setFormPixKey(u.pix_key || '');
    setFormCadastur(u.cadastur || '');
    setFormLanguages(u.languages || '');
    setFormSpecialties(u.specialties || '');
    setFormAvatar(u.avatar || '');
    setFormBio(u.bio || '');
    setFormVerified(u.is_verified === 1);
    setModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, any> = {
        name: formName.trim(),
        email: formEmail.trim().toLowerCase(),
        role: formRole,
        city: formCity.trim(),
        phone: formPhone.trim(),
        pix_key: formPixKey.trim(),
        cadastur: formCadastur.trim(),
        languages: formLanguages.trim(),
        specialties: formSpecialties.trim(),
        avatar: formAvatar.trim(),
        bio: formBio.trim(),
        is_verified: formVerified ? 1 : 0,
      };
      if (formPassword.trim()) {
        payload.password = formPassword;
      }

      const url = editingId ? `/api/admin/users/${editingId}` : '/api/admin/users';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: buildAuthHeaders(adminToken, true),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onShowBanner('error', data.error || data.detail || 'Não foi possível salvar o usuário.');
        return;
      }
      setModalOpen(false);
      await fetchUsers();
      onDataMutated?.();
      onShowBanner('success', editingId ? 'Usuário atualizado com sucesso.' : 'Novo usuário cadastrado com sucesso.');
    } catch {
      onShowBanner('error', 'Erro de conexão ao salvar usuário.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async (userId: number) => {
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'DELETE',
        headers: buildAuthHeaders(adminToken),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onShowBanner('error', data.error || data.detail || 'Não foi possível excluir o usuário.');
        return;
      }
      setConfirmDeleteId(null);
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      onDataMutated?.();
      onShowBanner('success', 'Usuário excluído da plataforma.');
    } catch {
      onShowBanner('error', 'Erro de conexão ao excluir usuário.');
    }
  };

  const roleLabels: Record<string, string> = {
    traveler: 'Viajante',
    guide: 'Guia',
    admin: 'Admin',
  };

  return (
    <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
      <div className="px-6 py-4 border-b border-zinc-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-zinc-900">Todos os Usuários da Plataforma</h3>
          <p className="text-xs text-zinc-500">
            Crie, edite, redefina senhas ou remova contas de viajantes, guias parceiros e administradores.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nome, e-mail ou cidade..."
              className="pl-8 pr-3 py-1.5 rounded-xl border border-zinc-200 text-xs outline-none focus:border-blue-600 w-56"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as any)}
            className="px-3 py-1.5 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 bg-white outline-none focus:border-blue-600"
          >
            <option value="all">Todos os Perfis</option>
            <option value="traveler">Viajantes</option>
            <option value="guide">Guias</option>
            <option value="admin">Administradores</option>
          </select>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Novo Usuário
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-16 text-center text-sm text-zinc-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" /> Carregando usuários...
        </div>
      ) : users.length === 0 ? (
        <div className="p-16 text-center space-y-2">
          <Users className="w-10 h-10 text-zinc-300 mx-auto" />
          <p className="text-sm font-semibold text-zinc-700">Nenhum usuário encontrado para este filtro.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-zinc-50 border-b border-zinc-200 text-xs uppercase tracking-wider text-zinc-500">
                <th className="px-5 py-3.5 font-semibold">Usuário</th>
                <th className="px-5 py-3.5 font-semibold">Perfil</th>
                <th className="px-5 py-3.5 font-semibold">Cidade · Contato</th>
                <th className="px-5 py-3.5 font-semibold">Atividade</th>
                <th className="px-5 py-3.5 font-semibold">Status</th>
                <th className="px-5 py-3.5 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-zinc-50/70">
                  <td className="px-5 py-4">
                    <div className="font-semibold text-zinc-900">{u.name}</div>
                    <div className="text-xs text-zinc-500">{u.email}</div>
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-lg border text-xs font-semibold ${
                        u.role === 'admin'
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : u.role === 'guide'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-zinc-50 text-zinc-700 border-zinc-200'
                      }`}
                    >
                      {roleLabels[u.role] || u.role}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <div className="text-xs text-zinc-800">{u.city || 'Não informada'}</div>
                    <div className="text-xs text-zinc-500 tabular-nums">{u.phone || '—'}</div>
                  </td>
                  <td className="px-5 py-4 text-xs text-zinc-600 tabular-nums">
                    {u.bookings_count || 0} reserva(s) · {u.tours_count || 0} passeio(s)
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-lg border text-xs font-semibold ${
                        u.is_verified === 1
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-zinc-50 text-zinc-600 border-zinc-200'
                      }`}
                    >
                      {u.is_verified === 1 ? 'Verificado' : u.provider || 'local'}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    {confirmDeleteId === u.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u.id)}
                          className="px-2.5 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Confirmar Exclusão
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 bg-zinc-100 text-zinc-700 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Voltar
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Editar
                        </button>
                        {u.id !== currentUserId && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(u.id)}
                            className="p-1.5 rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-600 hover:border-red-300 cursor-pointer"
                            title="Excluir usuário"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <div
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[110] flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveUser}
            className="bg-white w-full max-w-2xl rounded-2xl border border-zinc-200 p-6 space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-zinc-900">
                  {editingId ? 'Editar Usuário' : 'Cadastrar Novo Usuário'}
                </h3>
                <p className="text-xs text-zinc-500">
                  Defina perfil de acesso, dados cadastrais e credenciais.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-zinc-100 text-zinc-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Nome Completo *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">E-mail *</label>
                <input
                  type="email"
                  required
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">
                  {editingId ? 'Nova Senha (opcional)' : 'Senha Inicial *'}
                </label>
                <input
                  type="password"
                  required={!editingId}
                  minLength={editingId && !formPassword ? undefined : 4}
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  placeholder={editingId ? 'Deixe em branco para manter' : 'Mínimo 4 caracteres'}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Perfil *</label>
                <select
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white outline-none focus:border-blue-600"
                >
                  <option value="traveler">Viajante</option>
                  <option value="guide">Guia Parceiro</option>
                  <option value="admin">Administrador</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Cidade / Estado</label>
                <input
                  type="text"
                  value={formCity}
                  onChange={(e) => setFormCity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Telefone / WhatsApp</label>
                <input
                  type="text"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Chave Pix</label>
                <input
                  type="text"
                  value={formPixKey}
                  onChange={(e) => setFormPixKey(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm font-mono outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Cadastur</label>
                <input
                  type="text"
                  value={formCadastur}
                  onChange={(e) => setFormCadastur(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Idiomas</label>
                <input
                  type="text"
                  value={formLanguages}
                  onChange={(e) => setFormLanguages(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Especialidades</label>
                <input
                  type="text"
                  value={formSpecialties}
                  onChange={(e) => setFormSpecialties(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-zinc-700">URL do Avatar</label>
              <input
                type="url"
                value={formAvatar}
                onChange={(e) => setFormAvatar(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-zinc-700">Biografia / Observações</label>
              <textarea
                rows={3}
                value={formBio}
                onChange={(e) => setFormBio(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600 resize-y"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm font-semibold text-zinc-800 cursor-pointer">
              <input
                type="checkbox"
                checked={formVerified}
                onChange={(e) => setFormVerified(e.target.checked)}
                className="w-4 h-4 rounded border-zinc-300 text-blue-600"
              />
              <span>Conta verificada</span>
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-100">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>{editingId ? 'Salvar Alterações' : 'Criar Usuário'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 2. ADMIN MESSAGES & CHAT MODERATION MANAGER
 * ==========================================================================*/
interface AdminMessageRecord {
  id: number;
  tour_id?: number | null;
  tour_title?: string | null;
  sender_id: number;
  receiver_id: number;
  sender_name?: string;
  sender_current_name?: string;
  sender_email?: string;
  receiver_name?: string;
  receiver_email?: string;
  content: string;
  is_read: number;
  created_at: string;
}

export const AdminMessagesManager: React.FC<
  CrudPanelProps & { tours: Array<{ id: number; title: string }> }
> = ({ adminToken, currentUserId, tours, onShowBanner }) => {
  const [messages, setMessages] = useState<AdminMessageRecord[]>([]);
  const [users, setUsers] = useState<Array<{ id: number; name: string; email: string; role: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [confirmThreadKey, setConfirmThreadKey] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newSenderId, setNewSenderId] = useState<number>(currentUserId);
  const [newReceiverId, setNewReceiverId] = useState<number>(0);
  const [newTourId, setNewTourId] = useState<string>('');
  const [newContent, setNewContent] = useState('');
  const [sending, setSending] = useState(false);

  const [editingMsg, setEditingMsg] = useState<AdminMessageRecord | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editIsRead, setEditIsRead] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  const fetchMessages = useCallback(async () => {
    setLoading(true);
    try {
      const qs = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
      const [msgRes, usrRes] = await Promise.all([
        fetch(`/api/admin/messages${qs}`, { headers: buildAuthHeaders(adminToken) }),
        fetch('/api/admin/users', { headers: buildAuthHeaders(adminToken) }),
      ]);
      if (msgRes.ok) {
        const data = await msgRes.json();
        if (Array.isArray(data)) setMessages(data);
      }
      if (usrRes.ok) {
        const uData = await usrRes.json();
        if (Array.isArray(uData)) {
          setUsers(uData);
          if (!newReceiverId) {
            const firstOther = uData.find((u: any) => Number(u.id) !== Number(currentUserId));
            if (firstOther) setNewReceiverId(firstOther.id);
          }
        }
      }
    } catch {
      onShowBanner('error', 'Erro ao carregar mensagens do chat.');
    } finally {
      setLoading(false);
    }
  }, [adminToken, search, currentUserId, newReceiverId, onShowBanner]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  const handleCreateMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await fetch('/api/admin/messages', {
        method: 'POST',
        headers: buildAuthHeaders(adminToken, true),
        body: JSON.stringify({
          sender_id: Number(newSenderId),
          receiver_id: Number(newReceiverId),
          tour_id: newTourId ? Number(newTourId) : null,
          content: newContent.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onShowBanner('error', data.error || data.detail || 'Erro ao enviar mensagem.');
        return;
      }
      setCreateOpen(false);
      setNewContent('');
      await fetchMessages();
      onShowBanner('success', 'Mensagem enviada e sincronizada no chat em tempo real.');
    } catch {
      onShowBanner('error', 'Erro de conexão ao enviar mensagem.');
    } finally {
      setSending(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMsg) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/admin/messages/${editingMsg.id}`, {
        method: 'PUT',
        headers: buildAuthHeaders(adminToken, true),
        body: JSON.stringify({ content: editContent.trim(), is_read: editIsRead ? 1 : 0 }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onShowBanner('error', data.error || data.detail || 'Erro ao atualizar mensagem.');
        return;
      }
      setEditingMsg(null);
      await fetchMessages();
      onShowBanner('success', 'Mensagem atualizada.');
    } catch {
      onShowBanner('error', 'Erro de conexão ao atualizar mensagem.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteMessage = async (msgId: number) => {
    try {
      const res = await fetch(`/api/admin/messages/${msgId}`, {
        method: 'DELETE',
        headers: buildAuthHeaders(adminToken),
      });
      if (res.ok) {
        setConfirmDeleteId(null);
        setMessages((prev) => prev.filter((m) => m.id !== msgId));
        onShowBanner('success', 'Mensagem removida.');
      }
    } catch {
      onShowBanner('error', 'Erro ao excluir mensagem.');
    }
  };

  const handleDeleteThread = async (uA: number, uB: number) => {
    try {
      const res = await fetch(`/api/admin/conversations?user_a=${uA}&user_b=${uB}`, {
        method: 'DELETE',
        headers: buildAuthHeaders(adminToken),
      });
      if (res.ok) {
        setConfirmThreadKey(null);
        setMessages((prev) =>
          prev.filter(
            (m) =>
              !(
                (m.sender_id === uA && m.receiver_id === uB) ||
                (m.sender_id === uB && m.receiver_id === uA)
              )
          )
        );
        onShowBanner('success', 'Conversa completa removida.');
      }
    } catch {
      onShowBanner('error', 'Erro ao remover conversa.');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
      <div className="px-6 py-4 border-b border-zinc-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-zinc-900">Mensagens & Moderação do Chat</h3>
          <p className="text-xs text-zinc-500">
            Audite mensagens entre viajantes e guias, envie comunicados diretos ou remova conversas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar conteúdo ou usuário..."
              className="pl-8 pr-3 py-1.5 rounded-xl border border-zinc-200 text-xs outline-none focus:border-blue-600 w-56"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setNewSenderId(currentUserId);
              setCreateOpen(true);
            }}
            className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" /> Enviar Mensagem
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-16 text-center text-sm text-zinc-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" /> Carregando mensagens...
        </div>
      ) : messages.length === 0 ? (
        <div className="p-16 text-center space-y-2">
          <MessageSquare className="w-10 h-10 text-zinc-300 mx-auto" />
          <p className="text-sm font-semibold text-zinc-700">Nenhuma mensagem registrada.</p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-100">
          {messages.map((m) => {
            const pairKey = [Math.min(m.sender_id, m.receiver_id), Math.max(m.sender_id, m.receiver_id)].join(':');
            return (
              <div
                key={m.id}
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-zinc-50/70"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                    <span className="font-bold text-zinc-900">
                      {m.sender_current_name || m.sender_name || `Usuário #${m.sender_id}`}
                    </span>
                    <span aria-hidden="true">→</span>
                    <span className="font-bold text-zinc-900">
                      {m.receiver_name || `Usuário #${m.receiver_id}`}
                    </span>
                    {m.tour_title && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-blue-700 font-semibold">{m.tour_title}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {m.created_at ? new Date(m.created_at).toLocaleString('pt-BR') : '—'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                        m.is_read === 1
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {m.is_read === 1 ? 'Lida' : 'Não lida'}
                    </span>
                  </div>
                  <p className="text-sm text-zinc-800 break-words">{m.content}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {confirmDeleteId === m.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDeleteMessage(m.id)}
                        className="px-2.5 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Confirmar Exclusão
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 bg-zinc-100 text-zinc-700 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Voltar
                      </button>
                    </>
                  ) : confirmThreadKey === `${m.id}:${pairKey}` ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDeleteThread(m.sender_id, m.receiver_id)}
                        className="px-2.5 py-1.5 bg-red-700 text-white rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Apagar Toda Conversa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmThreadKey(null)}
                        className="px-2.5 py-1.5 bg-zinc-100 text-zinc-700 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Voltar
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMsg(m);
                          setEditContent(m.content);
                          setEditIsRead(m.is_read === 1);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmThreadKey(`${m.id}:${pairKey}`)}
                        className="px-2.5 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Limpar Conversa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(m.id)}
                        className="p-1.5 rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-600 hover:border-red-300 cursor-pointer"
                        title="Excluir mensagem"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {createOpen && (
        <div
          onClick={() => setCreateOpen(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[110] flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateMessage}
            className="bg-white w-full max-w-lg rounded-2xl border border-zinc-200 p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <h3 className="text-base font-bold text-zinc-900">Enviar Mensagem no Chat</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1 rounded-lg hover:bg-zinc-100 text-zinc-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Remetente</label>
                <select
                  value={newSenderId}
                  onChange={(e) => setNewSenderId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white outline-none focus:border-blue-600"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role}) — {u.email}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Destinatário *</label>
                <select
                  required
                  value={newReceiverId}
                  onChange={(e) => setNewReceiverId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white outline-none focus:border-blue-600"
                >
                  <option value={0}>Selecione o destinatário</option>
                  {users
                    .filter((u) => u.id !== newSenderId)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.role}) — {u.email}
                      </option>
                    ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Passeio Vinculado (opcional)</label>
                <select
                  value={newTourId}
                  onChange={(e) => setNewTourId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white outline-none focus:border-blue-600"
                >
                  <option value="">Sem vínculo específico</option>
                  {tours.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Mensagem *</label>
                <textarea
                  rows={4}
                  required
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="Digite o conteúdo da mensagem..."
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-100">
              <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={sending} className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Enviar</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {editingMsg && (
        <div
          onClick={() => setEditingMsg(null)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[110] flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveEdit}
            className="bg-white w-full max-w-lg rounded-2xl border border-zinc-200 p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <h3 className="text-base font-bold text-zinc-900">Editar Mensagem #{editingMsg.id}</h3>
              <button type="button" onClick={() => setEditingMsg(null)} className="p-1 rounded-lg hover:bg-zinc-100 text-zinc-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <textarea
                rows={4}
                required
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
              />
              <label className="flex items-center gap-2 text-xs font-semibold text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editIsRead}
                  onChange={(e) => setEditIsRead(e.target.checked)}
                  className="w-4 h-4 rounded border-zinc-300 text-blue-600"
                />
                <span>Marcar como lida</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-100">
              <button type="button" onClick={() => setEditingMsg(null)} className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={savingEdit} className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                {savingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>Salvar</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 3. ADMIN MEDIA LIBRARY MANAGER (/uploads/*)
 * ==========================================================================*/
interface AdminMediaRecord {
  id: number;
  filename: string;
  mime_type: string;
  size_bytes: number;
  url: string;
  created_at: string;
}

export const AdminMediaManager: React.FC<CrudPanelProps> = ({
  adminToken,
  onShowBanner,
}) => {
  const [media, setMedia] = useState<AdminMediaRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchMedia = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/media', { headers: buildAuthHeaders(adminToken) });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setMedia(data);
      }
    } catch {
      onShowBanner('error', 'Erro ao carregar arquivos de mídia.');
    } finally {
      setLoading(false);
    }
  }, [adminToken, onShowBanner]);

  useEffect(() => {
    fetchMedia();
  }, [fetchMedia]);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.type.startsWith('image/')) continue;
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        const res = await fetch('/api/admin/media', {
          method: 'POST',
          headers: buildAuthHeaders(adminToken, true),
          body: JSON.stringify({ base64, filename: file.name, mimeType: file.type }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          onShowBanner('error', err.error || err.detail || `Falha ao enviar ${file.name}.`);
        }
      }
      await fetchMedia();
      onShowBanner('success', 'Mídia salva no repositório da plataforma.');
    } catch {
      onShowBanner('error', 'Erro ao enviar arquivo de imagem.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRename = async (mediaId: number) => {
    if (!renameValue.trim()) return;
    try {
      const res = await fetch(`/api/admin/media/${mediaId}`, {
        method: 'PUT',
        headers: buildAuthHeaders(adminToken, true),
        body: JSON.stringify({ filename: renameValue.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onShowBanner('error', data.error || data.detail || 'Não foi possível renomear o arquivo.');
        return;
      }
      setRenamingId(null);
      await fetchMedia();
      onShowBanner('success', 'Arquivo renomeado com sucesso.');
    } catch {
      onShowBanner('error', 'Erro ao renomear arquivo.');
    }
  };

  const handleDelete = async (mediaId: number) => {
    try {
      const res = await fetch(`/api/admin/media/${mediaId}`, {
        method: 'DELETE',
        headers: buildAuthHeaders(adminToken),
      });
      if (res.ok) {
        setConfirmDeleteId(null);
        setMedia((prev) => prev.filter((m) => m.id !== mediaId));
        onShowBanner('success', 'Mídia removida do servidor.');
      }
    } catch {
      onShowBanner('error', 'Erro ao excluir mídia.');
    }
  };

  const formatBytes = (bytes: number) => {
    if (!bytes || bytes < 1024) return `${bytes || 0} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
      <div className="px-6 py-4 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-zinc-900">Biblioteca de Mídias & Uploads</h3>
          <p className="text-xs text-zinc-500">
            Envie imagens para páginas ou passeios, copie URLs públicas (/uploads/...) ou remova arquivos sem uso.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => handleUploadFiles(e.target.files)}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            <span>Enviar Imagem</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-16 text-center text-sm text-zinc-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" /> Carregando biblioteca...
        </div>
      ) : media.length === 0 ? (
        <div className="p-16 text-center space-y-2">
          <ImageIcon className="w-10 h-10 text-zinc-300 mx-auto" />
          <p className="text-sm font-semibold text-zinc-700">Nenhum upload registrado ainda.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 p-6">
          {media.map((item) => (
            <div key={item.id} className="rounded-2xl border border-zinc-200 overflow-hidden bg-white flex flex-col">
              <div className="h-44 bg-zinc-100 overflow-hidden relative border-b border-zinc-100">
                <img
                  src={item.url}
                  alt={item.filename}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
              </div>
              <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                <div>
                  {renamingId === item.id ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="flex-1 px-2.5 py-1 rounded-lg border border-blue-500 text-xs outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleRename(item.id)}
                        className="px-2.5 py-1 bg-blue-600 text-white rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Salvar
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingId(null)}
                        className="px-2 py-1 bg-zinc-100 text-zinc-600 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        X
                      </button>
                    </div>
                  ) : (
                    <div className="font-semibold text-xs text-zinc-900 truncate" title={item.filename}>
                      {item.filename}
                    </div>
                  )}
                  <div className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                    {item.mime_type} · {formatBytes(item.size_bytes)} ·{' '}
                    {item.created_at ? new Date(item.created_at).toLocaleDateString('pt-BR') : '—'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(item.url);
                      setCopiedId(item.id);
                      setTimeout(() => setCopiedId(null), 1800);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === item.id ? 'Copiado' : 'Copiar URL'}</span>
                  </button>

                  {confirmDeleteId === item.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="px-2.5 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 bg-zinc-100 text-zinc-700 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Voltar
                      </button>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(item.id);
                          setRenameValue(item.filename);
                        }}
                        className="p-1.5 rounded-lg border border-zinc-200 text-zinc-500 hover:text-blue-600 cursor-pointer"
                        title="Renomear arquivo"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="p-1.5 rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-600 hover:border-red-300 cursor-pointer"
                        title="Excluir mídia"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 4. ADMIN INSTITUTIONAL PAGES & CMS MANAGER
 * ==========================================================================*/
interface SitePageRecord {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  hero_image_url: string;
  content_json: string;
  content: Record<string, any>;
  is_published: number;
  updated_at?: string;
}

const CORE_SLUGS = new Set(['home', 'about', 'help', 'terms', 'privacy']);

const ROUTE_BY_SLUG: Record<string, string> = {
  home: '/',
  about: '/about',
  help: '/help',
  terms: '/terms',
  privacy: '/privacy',
};

export const AdminPagesManager: React.FC<CrudPanelProps> = ({
  adminToken,
  onShowBanner,
}) => {
  const [pages, setPages] = useState<SitePageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingPage, setEditingPage] = useState<SitePageRecord | null>(null);
  const [savingPage, setSavingPage] = useState(false);
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);

  // New Custom Page Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newSlug, setNewSlug] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newHeroUrl, setNewHeroUrl] = useState('');
  const [newSectionTitle, setNewSectionTitle] = useState('1. Introdução');
  const [newSectionBody, setNewSectionBody] = useState('');

  // Structured Editor Fields for editingPage
  const [edTitle, setEdTitle] = useState('');
  const [edSubtitle, setEdSubtitle] = useState('');
  const [edHeroUrl, setEdHeroUrl] = useState('');
  const [edPublished, setEdPublished] = useState(true);
  const [edContent, setEdContent] = useState<Record<string, any>>({});

  const fetchPages = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/pages', { headers: buildAuthHeaders(adminToken) });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setPages(data);
      }
    } catch {
      onShowBanner('error', 'Erro ao carregar páginas institucionais.');
    } finally {
      setLoading(false);
    }
  }, [adminToken, onShowBanner]);

  useEffect(() => {
    fetchPages();
  }, [fetchPages]);

  const openEditPage = (p: SitePageRecord) => {
    setEditingPage(p);
    setEdTitle(p.title || '');
    setEdSubtitle(p.subtitle || '');
    setEdHeroUrl(p.hero_image_url || '');
    setEdPublished(p.is_published === 1);
    setEdContent(JSON.parse(JSON.stringify(p.content || {})));
  };

  const handleSavePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPage) return;
    setSavingPage(true);
    try {
      const res = await fetch(`/api/admin/pages/${editingPage.slug}`, {
        method: 'PUT',
        headers: buildAuthHeaders(adminToken, true),
        body: JSON.stringify({
          title: edTitle.trim(),
          subtitle: edSubtitle.trim(),
          hero_image_url: edHeroUrl.trim(),
          is_published: edPublished ? 1 : 0,
          content: edContent,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onShowBanner('error', data.error || data.detail || 'Erro ao salvar página.');
        return;
      }
      setEditingPage(null);
      await fetchPages();
      window.dispatchEvent(new CustomEvent('site-pages-updated'));
      onShowBanner('success', `Página "${edTitle}" atualizada e publicada!`);
    } catch {
      onShowBanner('error', 'Erro de conexão ao salvar página.');
    } finally {
      setSavingPage(false);
    }
  };

  const handleCreateCustomPage = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPage(true);
    try {
      const res = await fetch('/api/admin/pages', {
        method: 'POST',
        headers: buildAuthHeaders(adminToken, true),
        body: JSON.stringify({
          slug: newSlug.trim().toLowerCase(),
          title: newTitle.trim(),
          subtitle: newSubtitle.trim(),
          hero_image_url: newHeroUrl.trim(),
          is_published: 1,
          content: {
            last_updated: new Date().toLocaleDateString('pt-BR'),
            sections: [
              {
                title: newSectionTitle.trim() || '1. Informações Gerais',
                body: newSectionBody.trim() || 'Conteúdo inicial da página.',
              },
            ],
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onShowBanner('error', data.error || data.detail || 'Erro ao criar página.');
        return;
      }
      setCreateOpen(false);
      setNewSlug('');
      setNewTitle('');
      setNewSubtitle('');
      setNewHeroUrl('');
      setNewSectionBody('');
      await fetchPages();
      window.dispatchEvent(new CustomEvent('site-pages-updated'));
      onShowBanner('success', 'Nova página institucional criada e disponível em /page/' + data.page?.slug);
    } catch {
      onShowBanner('error', 'Erro de conexão ao criar página.');
    } finally {
      setSavingPage(false);
    }
  };

  const handleTogglePublish = async (p: SitePageRecord) => {
    try {
      const res = await fetch(`/api/admin/pages/${p.slug}`, {
        method: 'PUT',
        headers: buildAuthHeaders(adminToken, true),
        body: JSON.stringify({ is_published: p.is_published === 1 ? 0 : 1 }),
      });
      if (res.ok) {
        await fetchPages();
        window.dispatchEvent(new CustomEvent('site-pages-updated'));
        onShowBanner('success', p.is_published === 1 ? 'Página ocultada do público.' : 'Página publicada novamente.');
      }
    } catch {
      onShowBanner('error', 'Erro ao alterar publicação da página.');
    }
  };

  const handleDeleteCustomPage = async (slug: string) => {
    try {
      const res = await fetch(`/api/admin/pages/${slug}`, {
        method: 'DELETE',
        headers: buildAuthHeaders(adminToken),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onShowBanner('error', data.error || data.detail || 'Não foi possível excluir a página.');
        return;
      }
      setConfirmDeleteSlug(null);
      await fetchPages();
      window.dispatchEvent(new CustomEvent('site-pages-updated'));
      onShowBanner('success', 'Página personalizada removida.');
    } catch {
      onShowBanner('error', 'Erro ao excluir página.');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
      <div className="px-6 py-4 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-zinc-900">Páginas Públicas & CMS Institucional</h3>
          <p className="text-xs text-zinc-500">
            Gerencie textos, FAQs, políticas, imagens de capa da Home, Sobre Nós, Central de Ajuda, Termos, Privacidade ou crie páginas em /page/:slug.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchPages}
            className="p-2 rounded-xl border border-zinc-200 text-zinc-600 hover:bg-zinc-50 cursor-pointer"
            title="Atualizar lista"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Nova Página
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-16 text-center text-sm text-zinc-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" /> Carregando páginas...
        </div>
      ) : (
        <div className="divide-y divide-zinc-100">
          {pages.map((p) => {
            const publicPath = ROUTE_BY_SLUG[p.slug] || `/page/${p.slug}`;
            const isCore = CORE_SLUGS.has(p.slug);
            return (
              <div
                key={p.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-zinc-50/70"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-zinc-900">{p.title}</span>
                    <span className="text-xs font-mono text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-md">
                      {publicPath}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                        p.is_published === 1
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                      }`}
                    >
                      {p.is_published === 1 ? 'Publicada' : 'Oculta'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 truncate max-w-2xl">{p.subtitle || 'Sem subtítulo'}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {confirmDeleteSlug === p.slug ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomPage(p.slug)}
                        className="px-2.5 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Confirmar Exclusão
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSlug(null)}
                        className="px-2.5 py-1.5 bg-zinc-100 text-zinc-700 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Voltar
                      </button>
                    </>
                  ) : (
                    <>
                      <a
                        href={publicPath}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <Globe className="w-3.5 h-3.5" /> Abrir
                      </a>
                      <button
                        type="button"
                        onClick={() => handleTogglePublish(p)}
                        className="px-2.5 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {p.is_published === 1 ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{p.is_published === 1 ? 'Ocultar' : 'Publicar'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditPage(p)}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Editar Conteúdo
                      </button>
                      {!isCore && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSlug(p.slug)}
                          className="p-1.5 rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-600 hover:border-red-300 cursor-pointer"
                          title="Excluir página personalizada"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create New Page Modal */}
      {createOpen && (
        <div
          onClick={() => setCreateOpen(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[110] flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateCustomPage}
            className="bg-white w-full max-w-lg rounded-2xl border border-zinc-200 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-zinc-900">Criar Página Institucional</h3>
                <p className="text-xs text-zinc-500">Ficará acessível em /page/slug-escolhido.</p>
              </div>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1 rounded-lg hover:bg-zinc-100 text-zinc-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Slug da URL *</label>
                <input
                  type="text"
                  required
                  value={newSlug}
                  onChange={(e) => setNewSlug(e.target.value)}
                  placeholder="ex: politicas-de-reembolso"
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm font-mono outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Título *</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex.: Políticas de Reembolso"
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Subtítulo</label>
                <input
                  type="text"
                  value={newSubtitle}
                  onChange={(e) => setNewSubtitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">URL da Imagem de Capa (opcional)</label>
                <input
                  type="text"
                  value={newHeroUrl}
                  onChange={(e) => setNewHeroUrl(e.target.value)}
                  placeholder="/uploads/..."
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Título da Seção Inicial</label>
                <input
                  type="text"
                  value={newSectionTitle}
                  onChange={(e) => setNewSectionTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Texto Inicial *</label>
                <textarea
                  rows={4}
                  required
                  value={newSectionBody}
                  onChange={(e) => setNewSectionBody(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-100">
              <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={savingPage} className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                {savingPage ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                <span>Criar Página</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Structured Page Modal */}
      {editingPage && (
        <div
          onClick={() => setEditingPage(null)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[110] flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSavePage}
            className="bg-white w-full max-w-3xl rounded-2xl border border-zinc-200 p-6 space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-zinc-900">Editar Página: {editingPage.title}</h3>
                <p className="text-xs font-mono text-zinc-500">
                  Slug: {editingPage.slug} ({ROUTE_BY_SLUG[editingPage.slug] || `/page/${editingPage.slug}`})
                </p>
              </div>
              <button type="button" onClick={() => setEditingPage(null)} className="p-1.5 rounded-lg hover:bg-zinc-100 text-zinc-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Título *</label>
                <input
                  type="text"
                  required
                  value={edTitle}
                  onChange={(e) => setEdTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Subtítulo</label>
                <input
                  type="text"
                  value={edSubtitle}
                  onChange={(e) => setEdSubtitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-zinc-700">Imagem de Capa (URL ou /uploads/...)</label>
              <input
                type="text"
                value={edHeroUrl}
                onChange={(e) => setEdHeroUrl(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
              />
            </div>

            {/* Specific structured editor for HOME */}
            {editingPage.slug === 'home' && (
              <div className="space-y-4 pt-2 border-t border-zinc-100">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-700">Título Hero (Parte 1)</label>
                    <input
                      type="text"
                      value={edContent.hero_title_1 || ''}
                      onChange={(e) => setEdContent({ ...edContent, hero_title_1: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-700">Destaque em Azul</label>
                    <input
                      type="text"
                      value={edContent.hero_title_highlight || ''}
                      onChange={(e) => setEdContent({ ...edContent, hero_title_highlight: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-700">Subtítulo do Hero</label>
                  <textarea
                    rows={2}
                    value={edContent.hero_subtitle || ''}
                    onChange={(e) => setEdContent({ ...edContent, hero_subtitle: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-700">Botão Principal</label>
                    <input
                      type="text"
                      value={edContent.hero_explore_btn || ''}
                      onChange={(e) => setEdContent({ ...edContent, hero_explore_btn: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-700">Botão Secundário</label>
                    <input
                      type="text"
                      value={edContent.hero_guide_btn || ''}
                      onChange={(e) => setEdContent({ ...edContent, hero_guide_btn: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-zinc-700 block">3 Pilares da Home</label>
                  {(Array.isArray(edContent.pillars) ? edContent.pillars : []).map((pillar: any, idx: number) => (
                    <div key={idx} className="p-3 rounded-xl border border-zinc-200 space-y-2 bg-zinc-50/50">
                      <input
                        type="text"
                        value={pillar.title || ''}
                        onChange={(e) => {
                          const next = [...(edContent.pillars || [])];
                          next[idx] = { ...next[idx], title: e.target.value };
                          setEdContent({ ...edContent, pillars: next });
                        }}
                        placeholder={`Título pilar ${idx + 1}`}
                        className="w-full px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold bg-white"
                      />
                      <textarea
                        rows={2}
                        value={pillar.description || ''}
                        onChange={(e) => {
                          const next = [...(edContent.pillars || [])];
                          next[idx] = { ...next[idx], description: e.target.value };
                          setEdContent({ ...edContent, pillars: next });
                        }}
                        placeholder="Descrição"
                        className="w-full px-3 py-1.5 rounded-lg border border-zinc-200 text-xs bg-white"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Specific structured editor for ABOUT */}
            {editingPage.slug === 'about' && (
              <div className="space-y-3 pt-2 border-t border-zinc-100">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-700">Parágrafo de Abertura</label>
                  <textarea
                    rows={2}
                    value={edContent.lead || ''}
                    onChange={(e) => setEdContent({ ...edContent, lead: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-700">Parágrafos Iniciais (1 por linha)</label>
                  <textarea
                    rows={3}
                    value={(edContent.paragraphs || []).join('\n\n')}
                    onChange={(e) =>
                      setEdContent({
                        ...edContent,
                        paragraphs: e.target.value.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-700">Bloco de Destaque</label>
                  <textarea
                    rows={3}
                    value={edContent.highlight || ''}
                    onChange={(e) => setEdContent({ ...edContent, highlight: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-700">Parágrafos Finais (separe por linha em branco)</label>
                  <textarea
                    rows={4}
                    value={(edContent.closing_paragraphs || []).join('\n\n')}
                    onChange={(e) =>
                      setEdContent({
                        ...edContent,
                        closing_paragraphs: e.target.value.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-700">Frase Final (CTA)</label>
                  <textarea
                    rows={2}
                    value={edContent.closing_cta || ''}
                    onChange={(e) => setEdContent({ ...edContent, closing_cta: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                  />
                </div>
              </div>
            )}

            {/* Specific structured editor for HELP */}
            {editingPage.slug === 'help' && (
              <div className="space-y-4 pt-2 border-t border-zinc-100">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-700">Telefone / WhatsApp Exibido</label>
                    <input
                      type="text"
                      value={edContent.whatsapp || ''}
                      onChange={(e) => setEdContent({ ...edContent, whatsapp: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-700">Link do WhatsApp</label>
                    <input
                      type="url"
                      value={edContent.whatsapp_url || ''}
                      onChange={(e) => setEdContent({ ...edContent, whatsapp_url: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-700">Observação WhatsApp</label>
                    <input
                      type="text"
                      value={edContent.whatsapp_note || ''}
                      onChange={(e) => setEdContent({ ...edContent, whatsapp_note: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-700">E-mail de Contato</label>
                    <input
                      type="email"
                      value={edContent.email || ''}
                      onChange={(e) => setEdContent({ ...edContent, email: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-700">Título do Banner Inferior</label>
                    <input
                      type="text"
                      value={edContent.banner_title || ''}
                      onChange={(e) => setEdContent({ ...edContent, banner_title: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-700">Texto do Banner</label>
                    <input
                      type="text"
                      value={edContent.banner_description || ''}
                      onChange={(e) => setEdContent({ ...edContent, banner_description: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-zinc-700">Perguntas Frequentes (FAQ)</label>
                    <button
                      type="button"
                      onClick={() =>
                        setEdContent({
                          ...edContent,
                          faqs: [...(edContent.faqs || []), { question: '', answer: '' }],
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-zinc-900 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Adicionar FAQ
                    </button>
                  </div>
                  {(Array.isArray(edContent.faqs) ? edContent.faqs : []).map((faq: any, idx: number) => (
                    <div key={idx} className="p-3 rounded-xl border border-zinc-200 space-y-2 bg-zinc-50/50">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={faq.question || ''}
                          onChange={(e) => {
                            const next = [...(edContent.faqs || [])];
                            next[idx] = { ...next[idx], question: e.target.value };
                            setEdContent({ ...edContent, faqs: next });
                          }}
                          placeholder="Pergunta"
                          className="flex-1 px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = (edContent.faqs || []).filter((_: any, i: number) => i !== idx);
                            setEdContent({ ...edContent, faqs: next });
                          }}
                          className="p-1.5 rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={faq.answer || ''}
                        onChange={(e) => {
                          const next = [...(edContent.faqs || [])];
                          next[idx] = { ...next[idx], answer: e.target.value };
                          setEdContent({ ...edContent, faqs: next });
                        }}
                        placeholder="Resposta"
                        className="w-full px-3 py-1.5 rounded-lg border border-zinc-200 text-xs bg-white"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Specific structured editor for TERMS, PRIVACY, or CUSTOM pages */}
            {editingPage.slug !== 'home' && editingPage.slug !== 'about' && editingPage.slug !== 'help' && (
              <div className="space-y-4 pt-2 border-t border-zinc-100">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-700">Data de Última Atualização</label>
                  <input
                    type="text"
                    value={edContent.last_updated || ''}
                    onChange={(e) => setEdContent({ ...edContent, last_updated: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-zinc-700">Seções / Cláusulas</label>
                    <button
                      type="button"
                      onClick={() =>
                        setEdContent({
                          ...edContent,
                          sections: [...(edContent.sections || []), { title: '', body: '' }],
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-zinc-900 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Adicionar Seção
                    </button>
                  </div>
                  {(Array.isArray(edContent.sections) ? edContent.sections : []).map((sec: any, idx: number) => (
                    <div key={idx} className="p-3 rounded-xl border border-zinc-200 space-y-2 bg-zinc-50/50">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={sec.title || ''}
                          onChange={(e) => {
                            const next = [...(edContent.sections || [])];
                            next[idx] = { ...next[idx], title: e.target.value };
                            setEdContent({ ...edContent, sections: next });
                          }}
                          placeholder="Título da seção"
                          className="flex-1 px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = (edContent.sections || []).filter((_: any, i: number) => i !== idx);
                            setEdContent({ ...edContent, sections: next });
                          }}
                          className="p-1.5 rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={sec.body || ''}
                        onChange={(e) => {
                          const next = [...(edContent.sections || [])];
                          next[idx] = { ...next[idx], body: e.target.value };
                          setEdContent({ ...edContent, sections: next });
                        }}
                        placeholder="Conteúdo da seção"
                        className="w-full px-3 py-1.5 rounded-lg border border-zinc-200 text-xs bg-white"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <label className="flex items-center gap-2.5 text-sm font-semibold text-zinc-800 cursor-pointer pt-2">
              <input
                type="checkbox"
                checked={edPublished}
                onChange={(e) => setEdPublished(e.target.checked)}
                className="w-4 h-4 rounded border-zinc-300 text-blue-600"
              />
              <span>Página publicada e visível ao público</span>
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-100">
              <button
                type="button"
                onClick={() => setEditingPage(null)}
                className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingPage}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {savingPage ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>Salvar Página</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
