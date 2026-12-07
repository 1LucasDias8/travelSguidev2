import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  X,
  Camera,
  Loader2,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Eye,
  EyeOff,
  ExternalLink,
  Trash2,
} from 'lucide-react';

export interface ProfileEditableUser {
  id: number;
  name: string;
  email: string;
  role: 'traveler' | 'guide' | 'admin';
  is_verified?: number;
  verification_status?: 'none' | 'pending' | 'verified' | 'rejected';
  provider?: 'google' | 'apple' | 'facebook' | 'local';
  avatar?: string;
  pix_key?: string;
  bio?: string;
  city?: string;
  phone?: string;
  cadastur?: string;
  languages?: string;
  specialties?: string;
}

interface UserProfileModalProps {
  isOpen: boolean;
  user: ProfileEditableUser | null;
  authToken?: string | null;
  onClose: () => void;
  onUserUpdated: (updated: ProfileEditableUser) => void;
}

const ROLE_LABELS: Record<'traveler' | 'guide' | 'admin', string> = {
  traveler: 'Viajante',
  guide: 'Guia Parceiro',
  admin: 'Administrador',
};

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  user,
  authToken,
  onClose,
  onUserUpdated,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [pixKey, setPixKey] = useState('');
  const [cadastur, setCadastur] = useState('');
  const [languages, setLanguages] = useState('');
  const [specialties, setSpecialties] = useState('');

  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);

  useEffect(() => {
    if (!isOpen || !user) return;
    setFeedback(null);
    setShowPasswordSection(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowPasswords(false);

    setName(user.name || '');
    setAvatar(user.avatar || '');
    setCity(user.city || '');
    setPhone(user.phone || '');
    setBio(user.bio || '');
    setPixKey(user.pix_key || '');
    setCadastur(user.cadastur || '');
    setLanguages(user.languages || '');
    setSpecialties(user.specialties || '');

    let active = true;
    setLoadingDetails(true);
    fetch(`/api/users/${user.id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((fresh) => {
        if (!active || !fresh) return;
        setName(fresh.name || '');
        setAvatar(fresh.avatar || '');
        setCity(fresh.city || '');
        setPhone(fresh.phone || '');
        setBio(fresh.bio || '');
        setPixKey(fresh.pix_key || '');
        setCadastur(fresh.cadastur || '');
        setLanguages(fresh.languages || '');
        setSpecialties(fresh.specialties || '');
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingDetails(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, user]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !user) return null;

  const isLocalAccount = !user.provider || user.provider === 'local';

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFeedback({ type: 'error', message: 'Selecione um arquivo de imagem válido (PNG, JPG ou WebP).' });
      return;
    }
    setUploadingAvatar(true);
    setFeedback(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ base64, filename: file.name, mimeType: file.type }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        setFeedback({ type: 'error', message: data.error || data.detail || 'Erro ao enviar foto de perfil.' });
        return;
      }
      setAvatar(data.url);
    } catch {
      setFeedback({ type: 'error', message: 'Erro de conexão ao enviar a foto de perfil.' });
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!name.trim()) {
      setFeedback({ type: 'error', message: 'O nome completo é obrigatório.' });
      return;
    }

    if (showPasswordSection && (currentPassword || newPassword || confirmPassword)) {
      if (newPassword.length < 6) {
        setFeedback({ type: 'error', message: 'A nova senha deve ter pelo menos 6 caracteres.' });
        return;
      }
      if (newPassword !== confirmPassword) {
        setFeedback({ type: 'error', message: 'A confirmação da nova senha não coincide.' });
        return;
      }
      if (!currentPassword) {
        setFeedback({ type: 'error', message: 'Informe sua senha atual para confirmar a alteração.' });
        return;
      }
    }

    setSaving(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }

      const payload: Record<string, any> = {
        name: name.trim(),
        avatar: avatar.trim(),
        city: city.trim(),
        phone: phone.trim(),
        bio: bio.trim(),
      };

      if (user.role === 'guide' || user.role === 'admin') {
        payload.pix_key = pixKey.trim();
      }
      if (user.role === 'guide') {
        payload.cadastur = cadastur.trim();
        payload.languages = languages.trim();
        payload.specialties = specialties.trim();
      }
      if (showPasswordSection && newPassword) {
        payload.current_password = currentPassword;
        payload.new_password = newPassword;
      }

      const res = await fetch(`/api/users/${user.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || data.detail || 'Erro ao atualizar perfil.' });
        return;
      }

      onUserUpdated(data as ProfileEditableUser);
      window.dispatchEvent(new CustomEvent('tours-updated'));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswordSection(false);
      setFeedback({ type: 'success', message: 'Seu perfil foi atualizado com sucesso!' });
    } catch {
      setFeedback({ type: 'error', message: 'Erro de conexão ao salvar alterações.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[120] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-profile-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-2xl rounded-2xl border border-zinc-200 max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="user-profile-modal-title" className="text-lg font-bold text-zinc-900">
              Meu Perfil
            </h2>
            <p className="text-xs text-zinc-500">
              {user.email} <span aria-hidden="true">·</span> {ROLE_LABELS[user.role]}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {user.role === 'guide' && (
              <Link
                to={`/guide/${user.id}`}
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Perfil Público
              </Link>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar edição de perfil"
              className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-6">
          {feedback && (
            <div
              role="alert"
              className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {/* Avatar Row */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-5 border-b border-zinc-100">
            <div className="w-20 h-20 rounded-full overflow-hidden bg-blue-600 text-white font-bold text-2xl flex items-center justify-center border border-zinc-200 shrink-0">
              {avatar ? (
                <img
                  src={avatar}
                  alt={name || user.name}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span>{(name || user.name || 'U').charAt(0).toUpperCase()}</span>
              )}
            </div>

            <div className="flex-1 space-y-2.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {uploadingAvatar ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5 text-blue-600" />
                  )}
                  <span>{uploadingAvatar ? 'Enviando...' : 'Alterar Foto'}</span>
                </button>
                {avatar && (
                  <button
                    type="button"
                    onClick={() => setAvatar('')}
                    className="px-3 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-600 hover:text-red-600 hover:border-red-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remover Foto
                  </button>
                )}
              </div>
              <input
                type="text"
                value={avatar}
                onChange={(e) => setAvatar(e.target.value)}
                placeholder="Ou cole a URL pública da sua foto (https://...)"
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs text-zinc-700 outline-none focus:border-blue-600"
              />
            </div>
          </div>

          {loadingDetails ? (
            <div className="py-6 text-center text-xs text-zinc-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              <span>Carregando dados atualizados do perfil...</span>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label htmlFor="profile-name" className="block text-xs font-bold text-zinc-700">
                    Nome Completo <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="profile-email" className="block text-xs font-bold text-zinc-700">
                    E-mail da Conta
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    value={user.email}
                    disabled
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-500 text-sm cursor-not-allowed"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="profile-city" className="block text-xs font-bold text-zinc-700">
                    Cidade / Estado
                  </label>
                  <input
                    id="profile-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Ex: Florianópolis, SC"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="profile-phone" className="block text-xs font-bold text-zinc-700">
                    Telefone / WhatsApp
                  </label>
                  <input
                    id="profile-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(48) 99999-9999"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm tabular-nums outline-none focus:border-blue-600"
                  />
                </div>

                {(user.role === 'guide' || user.role === 'admin') && (
                  <div className="space-y-1">
                    <label htmlFor="profile-pix" className="block text-xs font-bold text-zinc-700">
                      Chave Pix
                    </label>
                    <input
                      id="profile-pix"
                      type="text"
                      value={pixKey}
                      onChange={(e) => setPixKey(e.target.value)}
                      placeholder="CPF, e-mail, celular ou chave aleatória"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm font-mono outline-none focus:border-blue-600"
                    />
                  </div>
                )}

                {user.role === 'guide' && (
                  <>
                    <div className="space-y-1">
                      <label htmlFor="profile-cadastur" className="block text-xs font-bold text-zinc-700">
                        Cadastur
                      </label>
                      <input
                        id="profile-cadastur"
                        type="text"
                        value={cadastur}
                        onChange={(e) => setCadastur(e.target.value)}
                        placeholder="Ex: 24.098765.10-1"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm tabular-nums outline-none focus:border-blue-600"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="profile-languages" className="block text-xs font-bold text-zinc-700">
                        Idiomas Falados
                      </label>
                      <input
                        id="profile-languages"
                        type="text"
                        value={languages}
                        onChange={(e) => setLanguages(e.target.value)}
                        placeholder="Português, Inglês, Espanhol"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label htmlFor="profile-specialties" className="block text-xs font-bold text-zinc-700">
                        Especialidades
                      </label>
                      <input
                        id="profile-specialties"
                        type="text"
                        value={specialties}
                        onChange={(e) => setSpecialties(e.target.value)}
                        placeholder="Trilhas, Turismo Histórico, Gastronomia"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="profile-bio" className="block text-xs font-bold text-zinc-700">
                  Biografia / Sobre mim
                </label>
                <textarea
                  id="profile-bio"
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Conte um pouco sobre você ou seu estilo de viagem..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600 resize-y"
                />
              </div>

              {isLocalAccount && (
                <div className="pt-3 border-t border-zinc-100 space-y-3">
                  <button
                    type="button"
                    onClick={() => setShowPasswordSection((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:text-blue-600 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{showPasswordSection ? 'Ocultar alteração de senha' : 'Alterar senha da conta'}</span>
                  </button>

                  {showPasswordSection && (
                    <div className="p-4 rounded-xl border border-zinc-200 bg-zinc-50/70 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-zinc-700">Segurança da Senha</span>
                        <button
                          type="button"
                          onClick={() => setShowPasswords((prev) => !prev)}
                          className="text-xs text-zinc-500 hover:text-zinc-800 inline-flex items-center gap-1 cursor-pointer"
                        >
                          {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          <span>{showPasswords ? 'Ocultar' : 'Mostrar'}</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-zinc-600">Senha Atual</label>
                          <input
                            type={showPasswords ? 'text' : 'password'}
                            autoComplete="current-password"
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white text-xs outline-none focus:border-blue-600"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-zinc-600">Nova Senha (mín. 6)</label>
                          <input
                            type={showPasswords ? 'text' : 'password'}
                            autoComplete="new-password"
                            minLength={6}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white text-xs outline-none focus:border-blue-600"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-zinc-600">Confirmar Nova Senha</label>
                          <input
                            type={showPasswords ? 'text' : 'password'}
                            autoComplete="new-password"
                            minLength={6}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white text-xs outline-none focus:border-blue-600"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex justify-end gap-2 pt-4 border-t border-zinc-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Fechar
            </button>
            <button
              type="submit"
              disabled={saving || uploadingAvatar}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>Salvar Alterações</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
