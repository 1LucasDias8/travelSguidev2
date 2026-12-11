/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import { 
  MapPin, 
  Search, 
  User, 
  Calendar, 
  ShieldCheck, 
  CreditCard, 
  Menu, 
  X,
  ArrowRight,
  Star,
  CheckCircle2,
  Lock,
  ArrowUpDown,
  TrendingUp,
  Users,
  Award,
  BarChart3,
  Mail,
  Phone,
  MessageCircle,
  Copy,
  Compass,
  Loader2,
  Sparkles,
  Clock,
  Globe,
  Plus,
  Trash2,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Tag,
  AlertCircle,
  DollarSign,
  Check,
  Image as ImageIcon,
  Layers,
  HelpCircle,
  Share2,
  Navigation,
  MessageSquare,
  Camera,
  Upload,
  Wallet,
  ExternalLink,
  Receipt,
  Server,
  HardDrive
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { LanguageProvider, useLanguage } from './i18n/languages';
import { LanguageSelectorModal } from './components/LanguageSelectorModal';
import { TourDetailModal, TourItineraryDetails } from './components/TourDetailModal';
import {
  TourCoverCarousel,
  getTourPhotosList,
  getPrimaryTourPhoto,
  normalizeMediaUrl,
  DEFAULT_TOUR_FALLBACK_PHOTO,
} from './components/TourCoverCarousel';
import { ChatDrawer } from './components/ChatDrawer';
import { GuidePhotoManagerModal } from './components/GuidePhotoManagerModal';
import { TourRegisterPage } from './components/TourRegisterPage';
import { AdminEmailSmtpManager } from './components/AdminEmailSmtpManager';
import {
  AdminUsersManager,
  AdminMessagesManager,
  AdminMediaManager,
  AdminPagesManager,
} from './components/AdminExtraCrudPanels';
import { AdminLoginPage } from './components/AdminLoginPage';
import { AdminAccessGate, GateAdminSessionPayload } from './components/AdminAccessGate';
import { FacebookAuthButton, FacebookIcon } from './components/FacebookAuthButton';
import { UserProfileModal } from './components/UserProfileModal';
import { GoogleWorkspaceHub } from './components/GoogleWorkspaceHub';

// --- Types ---
interface User {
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

interface Tour {
  id: number;
  title: string;
  description: string;
  price: number;
  location: string;
  address?: string;
  lat?: number;
  lng?: number;
  image_url?: string;
  guide_name: string;
  guide_id: number;
  rating: number;
  review_count: number;
  available_dates?: string;
  available_times?: string;
  category?: string;
  duration?: string;
  difficulty?: string;
  max_group_size?: number;
  tour_languages?: string;
  cancellation_policy?: string;
  accessibility_info?: string;
  itinerary_details?: string | TourItineraryDetails | null;
  is_verified?: number;
  guide_pix_key?: string;
  guide_avatar?: string;
  guide_cadastur?: string;
  guide_city?: string;
}

interface Booking {
  id: number;
  tour_id: number;
  traveler_id: number;
  tour_title: string;
  tour_location: string;
  tour_image_url?: string;
  traveler_name: string;
  traveler_email?: string;
  guide_name: string;
  guide_id: number;
  guide_pix_key?: string;
  guide_avatar?: string;
  status: string;
  payment_status?: string;
  receipt_info?: string;
  amount: number;
  fee_amount: number;
  dependents: number;
  tour_date: string;
  tour_time?: string;
  created_at: string;
  payment_confirmed_at?: string;
}

// --- Icons ---
const GoogleIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
    />
  </svg>
);

const AppleIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.37c.61-.74 1.04-1.77.92-2.81-.9.04-2 .6-2.64 1.34-.56.65-.99 1.7-1.08 2.72 1.01.08 2.19-.51 2.8-1.25z"/>
  </svg>
);

interface EmailNotificationInfo {
  sent: boolean;
  status: 'sent' | 'pending_smtp' | 'failed';
  recipient_email: string;
  subject?: string;
  log_id?: number | null;
  message?: string;
}

interface SocialAuthModalProps {
  provider: 'google' | 'apple' | 'facebook';
  role: 'traveler' | 'guide';
  mode: 'login' | 'register';
  onClose: () => void;
  onSuccess: (user: User, emailNotification?: EmailNotificationInfo, authToken?: string) => void;
}

const SocialAuthModal = ({ provider, role, mode, onClose, onSuccess }: SocialAuthModalProps) => {
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [useCustomAccount, setUseCustomAccount] = useState(false);
  const [customName, setCustomName] = useState('Lucas Dias');
  const [customEmail, setCustomEmail] = useState(
    provider === 'apple' ? 'lucasdias20032002@icloud.com' : 'lucasdias20032002@gmail.com'
  );
  const [hideEmail, setHideEmail] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const defaultEmail = provider === 'apple' ? 'lucasdias20032002@icloud.com' : 'lucasdias20032002@gmail.com';
  const defaultName = 'Lucas Dias';

  const handleAuthenticate = async (selectedName: string, selectedEmail: string) => {
    setLoading(true);
    setAuthError(null);
    try {
      const emailToUse = (provider === 'apple' && hideEmail) 
        ? `${selectedEmail.split('@')[0]}_privaterelay@appleid.com` 
        : selectedEmail;

      const avatarToUse = provider === 'google'
        ? `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(selectedName)}`
        : `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(selectedName)}`;

      const res = await fetch('/api/auth/social', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: selectedName,
          email: emailToUse,
          role,
          provider,
          avatar: avatarToUse
        })
      });

      if (res.ok) {
        const data = await res.json();
        const { email_notification, auth_token, ...cleanUser } = data;
        onSuccess(cleanUser as User, email_notification, auth_token);
      } else {
        const data = await res.json();
        setAuthError(data.error || 'Erro ao autenticar com provedor social.');
      }
    } catch (err) {
      console.error(err);
      setAuthError('Erro de conexão durante a autenticação.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div 
      onClick={onClose}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[120] flex items-center justify-center p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-zinc-100"
      >
        {/* Header */}
        <div className="p-6 border-b border-zinc-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {provider === 'google' ? (
              <div className="w-10 h-10 rounded-2xl bg-zinc-50 border border-zinc-100 flex items-center justify-center shadow-sm">
                <GoogleIcon className="w-6 h-6" />
              </div>
            ) : provider === 'facebook' ? (
              <div className="w-10 h-10 rounded-2xl bg-[#1877F2] flex items-center justify-center text-white shadow-sm">
                <FacebookIcon className="w-5 h-5" />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-2xl bg-zinc-900 flex items-center justify-center text-white shadow-sm">
                <AppleIcon className="w-6 h-6" />
              </div>
            )}
            <div>
              <h3 className="font-bold text-zinc-900 text-lg">
                {provider === 'google'
                  ? 'Entrar com o Google'
                  : provider === 'facebook'
                    ? 'Entrar com o Facebook'
                    : 'Entrar com o ID Apple'}
              </h3>
              <p className="text-xs text-zinc-500">
                {mode === 'register' ? 'Criando conta como' : 'Acessando como'} <span className="font-semibold text-zinc-800">{role === 'guide' ? 'Guia Parceiro' : 'Viajante'}</span>
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 hover:bg-zinc-100 rounded-full text-zinc-400 hover:text-zinc-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {authError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}
          {!useCustomAccount ? (
            <div className="space-y-4">
              <p className="text-xs text-zinc-500">
                {provider === 'google' 
                  ? 'Escolha sua conta Google para conectar instantaneamente ao travelSguide:'
                  : provider === 'facebook'
                    ? 'Conecte seu perfil do Facebook para entrar ou criar sua conta no travelSguide:'
                    : 'Conta Apple conectada ao seu dispositivo:'}
              </p>

              {/* Main detected profile button */}
              <button
                type="button"
                onClick={() => handleAuthenticate(defaultName, defaultEmail)}
                disabled={loading}
                className="w-full flex items-center justify-between p-4 rounded-2xl border-2 border-blue-500/20 bg-blue-50/40 hover:bg-blue-50 hover:border-blue-500/40 transition-all text-left group cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-12 h-12 rounded-full ${
                    provider === 'facebook'
                      ? 'bg-[#1877F2]'
                      : 'bg-gradient-to-tr from-blue-600 to-indigo-600'
                  } text-white flex items-center justify-center font-bold text-lg shadow-sm`}>
                    {defaultName.charAt(0)}
                  </div>
                  <div>
                    <h4 className="font-bold text-zinc-900 group-hover:text-blue-600 transition-colors">
                      {defaultName}
                    </h4>
                    <p className="text-xs text-zinc-500">{defaultEmail}</p>
                  </div>
                </div>
                <div className="p-2 bg-white rounded-xl shadow-xs text-blue-600">
                  <ArrowRight className="w-4 h-4" />
                </div>
              </button>

              {/* Toggle to custom account */}
              <button
                type="button"
                onClick={() => setUseCustomAccount(true)}
                className="w-full py-3 px-4 rounded-xl border border-dashed border-zinc-300 text-xs font-semibold text-zinc-600 hover:text-zinc-900 hover:border-zinc-400 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <User className="w-4 h-4 text-zinc-400" />
                {provider === 'google'
                  ? 'Usar outra conta Google'
                  : provider === 'facebook'
                    ? 'Entrar com outro e-mail do Facebook'
                    : 'Usar outro ID Apple'}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-zinc-700">Informe os dados da sua conta:</p>
                <button
                  type="button"
                  onClick={() => setUseCustomAccount(false)}
                  className="text-xs text-blue-600 hover:underline font-semibold"
                >
                  Voltar à conta padrão
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-600 mb-1">Nome</label>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-zinc-200 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="Seu nome"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-600 mb-1">
                  {provider === 'google'
                    ? 'E-mail Google (@gmail.com)'
                    : provider === 'facebook'
                      ? 'E-mail associado ao Facebook'
                      : 'ID Apple (@icloud.com)'}
                </label>
                <input
                  type="email"
                  value={customEmail}
                  onChange={(e) => setCustomEmail(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-zinc-200 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="seu.email@exemplo.com"
                  required
                />
              </div>

              {provider === 'apple' && (
                <div className="p-3 bg-zinc-50 rounded-xl space-y-2 border border-zinc-100 text-xs text-zinc-600">
                  <label className="flex items-center gap-2 cursor-pointer font-medium">
                    <input 
                      type="checkbox"
                      checked={hideEmail}
                      onChange={(e) => setHideEmail(e.target.checked)}
                      className="rounded text-zinc-900 focus:ring-zinc-900"
                    />
                    Ocultar meu e-mail (usar retransmissão privada da Apple)
                  </label>
                </div>
              )}

              <button
                type="button"
                onClick={() => handleAuthenticate(customName, customEmail)}
                disabled={loading || !customName || !customEmail}
                className={`w-full ${
                  provider === 'facebook'
                    ? 'bg-[#1877F2] hover:bg-[#166FE5]'
                    : 'bg-blue-600 hover:bg-blue-700'
                } text-white font-bold py-3.5 rounded-xl text-sm transition-all shadow-md disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer`}
              >
                {loading
                  ? 'Conectando...'
                  : `Continuar com ${
                      provider === 'google' ? 'Google' : provider === 'facebook' ? 'Facebook' : 'Apple'
                    }`}
              </button>
            </div>
          )}

          {/* Privacy footer */}
          <div className="pt-3 border-t border-zinc-100 text-center">
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Ao continuar, {provider === 'google' ? 'o Google' : provider === 'facebook' ? 'o Facebook' : 'a Apple'} compartilhará seus dados básicos com a travelSguide de acordo com os termos de privacidade.
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

interface AuthRequiredModalProps {
  tour: Tour;
  onClose: () => void;
  onSuccess: (user: User, authToken?: string) => void;
}

const AuthRequiredModal = ({ tour, onClose, onSuccess }: AuthRequiredModalProps) => {
  const [socialModalProvider, setSocialModalProvider] = useState<'google' | 'apple' | 'facebook' | null>(null);
  const [socialAuthError, setSocialAuthError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSocialSuccess = (user: User, _emailNotif?: EmailNotificationInfo, authToken?: string) => {
    setSocialAuthError(null);
    setSocialModalProvider(null);
    onSuccess(user, authToken);
  };

  const handleGoToLogin = () => {
    onClose();
    navigate('/login');
  };

  const handleGoToRegister = () => {
    onClose();
    navigate('/register');
  };

  return (
    <div 
      onClick={onClose}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[110] flex items-center justify-center p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden border border-zinc-100 relative"
      >
        {/* Top brand indicator */}
        <div className="h-2 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-500 w-full" />
        
        <div className="p-6 md:p-8 space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-xs font-bold uppercase tracking-wider">
              <Lock className="w-3.5 h-3.5" /> Identificação Obrigatória
            </div>
            <button 
              onClick={onClose}
              title="Fechar (Esc)"
              className="p-2 hover:bg-zinc-100 rounded-full text-zinc-400 hover:text-zinc-600 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Heading */}
          <div className="text-left space-y-1.5">
            <h3 className="text-2xl font-black text-zinc-900 tracking-tight leading-tight">
              Entre para reservar seu passeio
            </h3>
            <p className="text-xs text-zinc-500 leading-relaxed">
              Para emitir seu voucher de confirmação, garantir a segurança do pagamento e liberar o contato com o guia credenciado, entre ou crie sua conta.
            </p>
          </div>

          {/* Tour Summary Card */}
          <div className="flex items-center gap-3.5 p-3.5 bg-zinc-50 rounded-2xl border border-zinc-100">
            <img 
              src={getPrimaryTourPhoto(tour.image_url, tour.id, tour.location, tour.title)} 
              alt={tour.title}
              className="w-14 h-14 rounded-xl object-cover flex-shrink-0"
              referrerPolicy="no-referrer"
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.dataset.fallbackApplied) {
                  img.dataset.fallbackApplied = '1';
                  img.src = DEFAULT_TOUR_FALLBACK_PHOTO;
                }
              }}
            />
            <div className="flex-1 min-w-0">
              <p className="text-[11px] text-blue-600 font-bold flex items-center gap-1">
                <MapPin className="w-3 h-3" /> {tour.location}
              </p>
              <h4 className="font-bold text-zinc-900 text-sm truncate">{tour.title}</h4>
              <p className="text-xs text-zinc-500 mt-0.5">Valor: <span className="text-blue-600 font-black">R$ {tour.price}</span></p>
            </div>
          </div>

          {/* Social and regular login actions */}
          <div className="space-y-3">
            {socialAuthError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{socialAuthError}</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => setSocialModalProvider('google')}
              className="w-full flex items-center justify-center gap-3 py-3.5 px-6 rounded-2xl bg-white border-2 border-zinc-200 hover:border-blue-500 hover:bg-blue-50/20 text-zinc-800 font-bold text-sm transition-all shadow-xs active:scale-[0.99] group cursor-pointer"
            >
              <GoogleIcon className="w-5 h-5 group-hover:scale-110 transition-transform" />
              <span>Continuar com Google</span>
            </button>

            <FacebookAuthButton
              role="traveler"
              label="Continuar com Facebook"
              compact={true}
              onOAuthSuccess={(u) => handleSocialSuccess(u)}
              onFallbackModal={() => setSocialModalProvider('facebook')}
              onError={(msg) => setSocialAuthError(msg)}
            />

            <button
              type="button"
              onClick={() => setSocialModalProvider('apple')}
              className="w-full flex items-center justify-center gap-3 py-3.5 px-6 rounded-2xl bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-sm transition-all shadow-xs active:scale-[0.99] group cursor-pointer"
            >
              <AppleIcon className="w-5 h-5 text-white group-hover:scale-110 transition-transform" />
              <span>Continuar com Apple</span>
            </button>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-zinc-200"></div>
              <span className="flex-shrink mx-3 text-[10px] uppercase tracking-widest text-zinc-400 font-bold">ou</span>
              <div className="flex-grow border-t border-zinc-200"></div>
            </div>

            <button
              type="button"
              onClick={handleGoToLogin}
              className="w-full py-3.5 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition-all shadow-md active:scale-[0.99] flex items-center justify-center gap-2"
            >
              <Mail className="w-4 h-4" />
              <span>Entrar com E-mail e Senha</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 px-6 rounded-2xl border border-zinc-200 hover:bg-zinc-50 text-zinc-500 hover:text-zinc-800 font-bold text-xs transition-all flex items-center justify-center"
            >
              Cancelar e continuar navegando
            </button>
          </div>

          {/* Footer register link */}
          <div className="pt-2 border-t border-zinc-100 text-center">
            <p className="text-xs text-zinc-500">
              Não tem uma conta?{' '}
              <button 
                type="button"
                onClick={handleGoToRegister}
                className="text-blue-600 font-bold hover:underline"
              >
                Cadastre-se grátis
              </button>
            </p>
          </div>
        </div>

        {socialModalProvider && (
          <SocialAuthModal
            provider={socialModalProvider}
            role="traveler"
            mode="login"
            onClose={() => setSocialModalProvider(null)}
            onSuccess={handleSocialSuccess}
          />
        )}
      </motion.div>
    </div>
  );
};

// --- Components ---


const ScrollToTop = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
};

const Navbar = ({ 
  user, 
  onLogout, 
  onSearch, 
  onOpenLanguageModal,
  onOpenChat,
  onOpenProfile,
  unreadChatCount
}: { 
  user: User | null; 
  onLogout: () => void; 
  onSearch: (q: string) => void; 
  onOpenLanguageModal: () => void;
  onOpenChat?: () => void;
  onOpenProfile?: () => void;
  unreadChatCount?: number;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { currentLanguage, t } = useLanguage();

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(query);
    navigate('/tours');
    setIsSearchOpen(false);
  };

  return (
    <nav className="bg-white border-b border-zinc-100 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">
          <Link to="/" className="flex items-center gap-2">
            <div className="bg-blue-600 p-2 rounded-lg shadow-xs">
              <MapPin className="text-white w-5 h-5" />
            </div>
            <span className="font-bold text-xl tracking-tight text-zinc-900">travelSguide</span>
          </Link>

          {/* Desktop Nav */}
          <div className="hidden md:flex items-center gap-5">
            <AnimatePresence>
              {isSearchOpen ? (
                <motion.form 
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 280, opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  onSubmit={handleSearchSubmit}
                  className="relative"
                >
                  <input 
                    autoFocus
                    type="text"
                    placeholder={t('search_placeholder')}
                    className="w-full bg-zinc-100 border-none rounded-full py-2 pl-10 pr-4 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 w-4 h-4" />
                  <button 
                    type="button" 
                    onClick={() => setIsSearchOpen(false)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </motion.form>
              ) : (
                <button 
                  onClick={() => setIsSearchOpen(true)}
                  className="p-2 text-zinc-500 hover:text-blue-600 hover:bg-blue-50 rounded-full transition-all"
                  title={t('search_placeholder')}
                >
                  <Search className="w-5 h-5" />
                </button>
              )}
            </AnimatePresence>

            <Link to="/tours" className="text-zinc-600 hover:text-blue-600 font-semibold text-sm transition-colors">
              {t('explore')}
            </Link>

            {/* Direct Link to Guide Area / My Tours */}
            <Link 
              to="/my-tours" 
              className="text-zinc-700 hover:text-blue-600 font-bold text-sm transition-colors flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-blue-50/60 whitespace-nowrap shrink-0"
              title="Área do Guia e Cadastro de Passeios"
            >
              <Compass className="w-4 h-4 text-blue-600" />
              <span>Área do Guia</span>
            </Link>

            <Link
              to="/workspace"
              className="text-zinc-600 hover:text-blue-600 font-semibold text-sm transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Conectar Google Drive e Gmail"
            >
              <HardDrive className="w-4 h-4 text-blue-600" />
              <span>Drive & Gmail</span>
            </Link>

            {/* Language Selector Desktop Pill */}
            <button
              type="button"
              onClick={onOpenLanguageModal}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-zinc-200 hover:border-blue-500 hover:bg-blue-50/50 text-zinc-700 text-xs font-bold transition-all shadow-2xs group cursor-pointer"
              title="Mudar idioma / Change language"
            >
              <Globe className="w-3.5 h-3.5 text-blue-600 group-hover:rotate-45 transition-transform" />
              <span className="text-sm leading-none">{currentLanguage.flag}</span>
              <span className="hidden xl:inline text-zinc-800">{currentLanguage.nativeName.split(' ')[0]}</span>
              <span className="xl:hidden uppercase font-bold text-zinc-600">{currentLanguage.code.split('-')[0]}</span>
            </button>

            {/* Real-Time Chat & Messages Button */}
            <button
              type="button"
              onClick={onOpenChat}
              className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-zinc-200 hover:border-blue-500 hover:bg-blue-50/60 text-zinc-700 text-xs font-bold transition-all shadow-2xs group cursor-pointer"
              title="Chat e Mensagens em Tempo Real"
            >
              <MessageSquare className="w-3.5 h-3.5 text-blue-600 group-hover:scale-110 transition-transform" />
              <span className="hidden xl:inline text-zinc-800">Chat</span>
              {(unreadChatCount ?? 0) > 0 && (
                <span className="bg-red-500 text-white text-[10px] font-black px-1.5 py-0.2 rounded-full min-w-4 text-center animate-pulse">
                  {unreadChatCount}
                </span>
              )}
            </button>

            {user ? (
              <>
                {user.role === 'guide' && (
                  <div className="flex items-center gap-2">
                    <Link to="/my-tours" className="text-zinc-600 hover:text-blue-600 font-semibold text-sm transition-colors flex items-center gap-1.5">
                      <Compass className="w-4 h-4 text-blue-600" />
                      {t('my_tours')}
                    </Link>
                    <Link 
                      to="/cadastrar-passeio" 
                      className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 rounded-full text-xs font-bold transition-all shadow-xs flex items-center gap-1 active:scale-95 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" /> Cadastrar Passeio
                    </Link>
                  </div>
                )}
                {user.role === 'traveler' && (
                  <Link to="/my-bookings" className="text-zinc-600 hover:text-blue-600 font-semibold text-sm transition-colors">
                    {t('my_bookings')}
                  </Link>
                )}
                {user.role === 'admin' && (
                  <div className="flex items-center gap-3">
                    <Link to="/admin" className="text-zinc-600 hover:text-blue-600 font-semibold text-sm transition-colors">
                      {t('admin_panel')}
                    </Link>
                    <Link
                      to="/admin/smtp"
                      className="inline-flex items-center gap-1.5 text-blue-700 hover:text-blue-800 font-semibold text-xs px-2.5 py-1.5 rounded-lg bg-blue-50 border border-blue-200 transition-colors whitespace-nowrap"
                    >
                      <Server className="w-3.5 h-3.5" /> SMTP & Destinatários
                    </Link>
                  </div>
                )}
                <div className="flex items-center gap-3 pl-2 border-l border-zinc-200">
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    title="Editar meu perfil"
                    aria-label="Editar meu perfil"
                    className="flex items-center gap-2 rounded-full pl-1 pr-2.5 py-1 hover:bg-zinc-100 transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <div className="relative">
                      {user.avatar ? (
                        <img 
                          src={user.avatar} 
                          alt={user.name} 
                          className="w-8 h-8 rounded-full border border-zinc-200 object-cover" 
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs">
                          {user.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      {user.provider === 'google' && (
                        <div className="absolute -bottom-1 -right-1 bg-white p-0.5 rounded-full shadow-xs">
                          <GoogleIcon className="w-3 h-3" />
                        </div>
                      )}
                      {user.provider === 'facebook' && (
                        <div className="absolute -bottom-1 -right-1 bg-[#1877F2] text-white p-0.5 rounded-full shadow-xs">
                          <FacebookIcon className="w-3 h-3 text-white" />
                        </div>
                      )}
                      {user.provider === 'apple' && (
                        <div className="absolute -bottom-1 -right-1 bg-zinc-900 text-white p-0.5 rounded-full shadow-xs">
                          <AppleIcon className="w-3 h-3 text-white" />
                        </div>
                      )}
                    </div>
                    <span className="text-zinc-900 font-semibold text-sm whitespace-nowrap">
                      {t('hello_user')}, {user.name.split(' ')[0]}
                    </span>
                    <Edit3 className="w-3.5 h-3.5 text-zinc-400 group-hover:text-blue-600 transition-colors" />
                  </button>
                  <button onClick={onLogout} className="text-zinc-400 hover:text-red-500 font-medium text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer">
                    {t('logout')}
                  </button>
                </div>
              </>
            ) : (
              <Link to="/login" className="bg-blue-600 text-white px-5 py-2 rounded-full font-semibold text-sm hover:bg-blue-700 transition-all shadow-md">
                {t('login')}
              </Link>
            )}
          </div>

          {/* Mobile Menu Toggle, Quick Chat & Quick Lang */}
          <div className="flex items-center gap-1.5 md:hidden">
            <button 
              type="button"
              onClick={onOpenLanguageModal}
              className="p-1.5 flex items-center gap-1 bg-zinc-100 rounded-full text-xs font-bold text-zinc-700"
              title="Idioma"
            >
              <Globe className="w-3.5 h-3.5 text-blue-600" />
              <span className="text-xs leading-none">{currentLanguage.flag}</span>
            </button>
            <button 
              type="button"
              onClick={onOpenChat}
              className="relative p-2 text-zinc-700 hover:text-blue-600 cursor-pointer"
              title="Chat & Mensagens"
            >
              <MessageSquare className="w-5 h-5 text-blue-600" />
              {(unreadChatCount ?? 0) > 0 && (
                <span className="absolute top-1 right-1 bg-red-500 text-white text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center animate-pulse">
                  {unreadChatCount}
                </span>
              )}
            </button>
            <button 
              onClick={() => {
                setIsSearchOpen(!isSearchOpen);
                if (isOpen) setIsOpen(false);
              }}
              className="p-2 text-zinc-500"
            >
              <Search className="w-5 h-5" />
            </button>
            <button className="p-2 text-zinc-700" onClick={() => {
              setIsOpen(!isOpen);
              if (isSearchOpen) setIsSearchOpen(false);
            }}>
              {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Search Bar */}
      <AnimatePresence>
        {isSearchOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="md:hidden bg-white border-t border-zinc-100 px-4 py-3"
          >
            <form onSubmit={handleSearchSubmit} className="relative">
              <input 
                autoFocus
                type="text"
                placeholder={t('search_placeholder')}
                className="w-full bg-zinc-100 border-none rounded-xl py-3 pl-12 pr-4 outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400 w-5 h-5" />
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Nav */}
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="md:hidden bg-white border-t border-zinc-100 overflow-hidden"
          >
            <div className="px-4 py-6 space-y-4">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onOpenLanguageModal();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl bg-zinc-50 border border-zinc-200 text-xs font-bold text-zinc-800"
              >
                <span className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-blue-600" />
                  {t('select_language')}: {currentLanguage.nativeName}
                </span>
                <span className="text-lg leading-none">{currentLanguage.flag}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onOpenChat?.();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl bg-blue-50/80 border border-blue-200 text-xs font-bold text-blue-900"
              >
                <span className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-blue-600" />
                  Chat com Guia & Mensagens
                </span>
                {(unreadChatCount ?? 0) > 0 && (
                  <span className="bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                    {unreadChatCount ?? 0} nova{(unreadChatCount ?? 0) > 1 ? 's' : ''}
                  </span>
                )}
              </button>

              <Link to="/tours" className="block text-zinc-700 font-bold" onClick={() => setIsOpen(false)}>
                {t('explore')}
              </Link>
              <Link to="/workspace" className="flex items-center gap-2 text-zinc-700 font-bold" onClick={() => setIsOpen(false)}>
                <HardDrive className="w-4 h-4 text-blue-600" />
                <span>Drive & Gmail</span>
              </Link>
              {user ? (
                <>
                  {user.role === 'guide' && (
                    <div className="space-y-2">
                      <Link to="/my-tours" className="block text-zinc-700 font-bold" onClick={() => setIsOpen(false)}>
                        {t('my_tours')}
                      </Link>
                      <Link 
                        to="/cadastrar-passeio" 
                        className="flex items-center justify-center gap-2 bg-blue-600 text-white font-bold py-2.5 px-4 rounded-xl text-sm shadow-xs" 
                        onClick={() => setIsOpen(false)}
                      >
                        <Plus className="w-4 h-4" /> Cadastrar Novo Passeio
                      </Link>
                    </div>
                  )}
                  {user.role === 'traveler' && (
                    <Link to="/my-bookings" className="block text-zinc-700 font-bold" onClick={() => setIsOpen(false)}>
                      {t('my_bookings')}
                    </Link>
                  )}
                  {user.role === 'admin' && (
                    <div className="space-y-2">
                      <Link to="/admin" className="block text-zinc-700 font-bold" onClick={() => setIsOpen(false)}>
                        {t('admin_panel')}
                      </Link>
                      <Link to="/admin/smtp" className="block text-blue-700 font-bold text-sm" onClick={() => setIsOpen(false)}>
                        Destinatários & SMTP
                      </Link>
                    </div>
                  )}
                  <div className="pt-2 border-t border-zinc-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onOpenProfile?.();
                        setIsOpen(false);
                      }}
                      className="flex items-center gap-2.5 text-left py-1.5 px-2 -ml-2 rounded-xl hover:bg-zinc-100 transition-colors cursor-pointer"
                    >
                      {user.avatar ? (
                        <img
                          src={user.avatar}
                          alt={user.name}
                          className="w-8 h-8 rounded-full border border-zinc-200 object-cover shrink-0"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                          {user.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <span className="text-zinc-900 font-semibold text-sm block">{t('hello_user')}, {user.name}</span>
                        <span className="text-xs text-blue-600 font-semibold inline-flex items-center gap-1">
                          <Edit3 className="w-3 h-3" /> Editar meu perfil
                        </span>
                      </div>
                    </button>
                    <button onClick={() => { onLogout(); setIsOpen(false); }} className="text-red-500 font-medium text-sm shrink-0 cursor-pointer">
                      {t('logout')}
                    </button>
                  </div>
                </>
              ) : (
                <Link to="/login" className="block bg-blue-600 text-white px-6 py-2.5 rounded-full text-center font-semibold" onClick={() => setIsOpen(false)}>
                  {t('login')}
                </Link>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
};

interface SitePageData {
  id?: number;
  slug: string;
  title: string;
  subtitle?: string;
  hero_image_url?: string;
  content?: Record<string, any>;
  is_published?: number;
}

const useSitePage = (slug: string) => {
  const [page, setPage] = useState<SitePageData | null>(null);
  const [loaded, setLoaded] = useState(false);

  const fetchPage = useCallback(async () => {
    try {
      const res = await fetch(`/api/pages/${encodeURIComponent(slug)}`);
      if (res.ok) {
        const data = await res.json();
        setPage(data);
      } else {
        setPage(null);
      }
    } catch {
      setPage(null);
    } finally {
      setLoaded(true);
    }
  }, [slug]);

  useEffect(() => {
    fetchPage();
    const handler = () => fetchPage();
    window.addEventListener('site-pages-updated', handler);
    return () => window.removeEventListener('site-pages-updated', handler);
  }, [fetchPage]);

  return { page, loaded };
};

const Hero = () => {
  const { currentLanguage, t } = useLanguage();
  const { page } = useSitePage('home');
  const cms = currentLanguage.code === 'pt-BR' ? page?.content : undefined;
  const heroTitle1 = cms?.hero_title_1 || t('hero_title_1');
  const heroHighlight = cms?.hero_title_highlight || t('hero_title_highlight');
  const heroSubtitle = cms?.hero_subtitle || t('hero_subtitle');
  const heroExploreBtn = cms?.hero_explore_btn || t('hero_explore_btn');
  const heroGuideBtn = cms?.hero_guide_btn || t('hero_guide_btn');
  const heroImageUrl =
    normalizeMediaUrl(page?.hero_image_url) ||
    '/uploads/hero_home_travel.jpg';

  return (
    <div className="relative bg-zinc-50 py-24 overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="max-w-3xl">
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-6xl font-extrabold text-zinc-900 leading-tight mb-6"
          >
            {heroTitle1} <span className="text-blue-600">{heroHighlight}</span>.
          </motion.h1>
          <p className="text-xl text-zinc-600 mb-10 leading-relaxed">
            {heroSubtitle}
          </p>

          <div className="flex flex-wrap gap-4">
            <Link to="/tours" className="bg-blue-600 text-white px-8 py-4 rounded-2xl font-bold text-lg hover:bg-blue-700 transition-all shadow-lg flex items-center gap-2">
              {heroExploreBtn} <ArrowRight className="w-5 h-5" />
            </Link>
            <Link to="/register-guide" className="bg-white text-zinc-900 border-2 border-zinc-200 px-8 py-4 rounded-2xl font-bold text-lg hover:border-blue-600 transition-all">
              {heroGuideBtn}
            </Link>
          </div>
        </div>
      </div>
      <div className="absolute right-0 top-0 w-1/2 h-full hidden lg:block">
        <img 
          src={heroImageUrl}
          alt="Travel" 
          className="object-cover h-full w-full opacity-20"
          referrerPolicy="no-referrer"
          onError={(e) => {
            const img = e.currentTarget;
            if (!img.dataset.fallbackApplied) {
              img.dataset.fallbackApplied = '1';
              img.src = '/uploads/hero_home_travel.jpg';
            }
          }}
        />
      </div>
    </div>
  );
};

const HomePillarsSection = () => {
  const { currentLanguage, t } = useLanguage();
  const { page } = useSitePage('home');
  const cmsPillars =
    currentLanguage.code === 'pt-BR' && Array.isArray(page?.content?.pillars)
      ? page.content.pillars
      : null;

  const pillars = [
    {
      icon: <ShieldCheck className="text-blue-600 w-8 h-8" />,
      title: cmsPillars?.[0]?.title || t('safe_payments_title'),
      description: cmsPillars?.[0]?.description || t('safe_payments_desc'),
    },
    {
      icon: <CheckCircle2 className="text-blue-600 w-8 h-8" />,
      title: cmsPillars?.[1]?.title || t('verified_guides_title'),
      description: cmsPillars?.[1]?.description || t('verified_guides_desc'),
    },
    {
      icon: <Calendar className="text-blue-600 w-8 h-8" />,
      title: cmsPillars?.[2]?.title || t('easy_booking_title'),
      description: cmsPillars?.[2]?.description || t('easy_booking_desc'),
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-24 border-b border-zinc-100">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-12 text-center">
        {pillars.map((pillar, idx) => (
          <div key={idx} className="space-y-4">
            <div className="bg-blue-50 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto shadow-xs">
              {pillar.icon}
            </div>
            <h3 className="text-xl font-bold">{pillar.title}</h3>
            <p className="text-zinc-500">{pillar.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

const Login = ({ onLogin }: { onLogin: (user: User, token?: string) => void }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'traveler' | 'guide'>('traveler');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [socialModalProvider, setSocialModalProvider] = useState<'google' | 'apple' | 'facebook' | null>(null);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    if (res.ok) {
      const data = await res.json();
      const { auth_token, ...cleanUser } = data;
      const userObj = cleanUser as User;
      if (userObj.role !== role && userObj.role !== 'admin') {
        setLoginError(`Esta conta não está registrada como ${role === 'traveler' ? 'Viajante' : 'Guia'}.`);
        return;
      }
      onLogin(userObj, auth_token);
      navigate(userObj.role === 'admin' ? '/admin' : '/');
    } else {
      const errData = await res.json().catch(() => ({}));
      setLoginError(errData.error || errData.detail || 'E-mail ou senha incorretos.');
    }
  };

  const handleSocialSuccess = (user: User, _emailNotif?: EmailNotificationInfo, authToken?: string) => {
    setSocialModalProvider(null);
    onLogin(user, authToken);
    navigate('/');
  };

  return (
    <div className="max-w-md mx-auto mt-20 p-8 bg-white rounded-[2.5rem] shadow-2xl border border-zinc-100 relative overflow-hidden">
      <div className={`absolute top-0 left-0 w-full h-2 transition-all duration-500 ${role === 'traveler' ? 'bg-blue-600' : 'bg-emerald-600'}`} />
      {loginError && (
        <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{loginError}</span>
        </div>
      )}
      
      <div className="flex p-1 bg-zinc-100 rounded-2xl mb-8">
        <button 
          onClick={() => setRole('traveler')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm transition-all ${role === 'traveler' ? 'bg-white text-blue-600 shadow-sm' : 'text-zinc-500 hover:text-zinc-700'}`}
        >
          <Users className="w-4 h-4" /> Viajante
        </button>
        <button 
          onClick={() => setRole('guide')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm transition-all ${role === 'guide' ? 'bg-white text-emerald-600 shadow-sm' : 'text-zinc-500 hover:text-zinc-700'}`}
        >
          <Award className="w-4 h-4" /> Guia
        </button>
      </div>

      <div className="text-center mb-8">
        <h2 className="text-3xl font-black text-zinc-900 tracking-tight">
          {role === 'traveler' ? 'Bem-vindo, Viajante!' : 'Área do Guia'}
        </h2>
        <p className="text-zinc-500 text-sm mt-2">
          {role === 'traveler' ? 'Acesse sua conta para reservar passeios.' : 'Gerencie seus roteiros e reservas.'}
        </p>
      </div>

      {/* Social Login Buttons */}
      <div className="space-y-3 mb-6">
        <button
          type="button"
          onClick={() => setSocialModalProvider('google')}
          className="w-full flex items-center justify-center gap-3 py-4 px-6 rounded-2xl bg-white border-2 border-zinc-200 hover:border-blue-500 hover:bg-blue-50/20 text-zinc-800 font-bold text-sm transition-all shadow-sm active:scale-[0.99] group cursor-pointer"
        >
          <GoogleIcon className="w-5 h-5 group-hover:scale-110 transition-transform" />
          <span>Entrar com Google</span>
        </button>

        <FacebookAuthButton
          role={role}
          label="Entrar com Facebook"
          onOAuthSuccess={(u, emailNotif) => handleSocialSuccess(u, emailNotif)}
          onFallbackModal={() => setSocialModalProvider('facebook')}
          onError={(msg) => setLoginError(msg)}
        />

        <button
          type="button"
          onClick={() => setSocialModalProvider('apple')}
          className="w-full flex items-center justify-center gap-3 py-4 px-6 rounded-2xl bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-sm transition-all shadow-sm active:scale-[0.99] group cursor-pointer"
        >
          <AppleIcon className="w-5 h-5 text-white group-hover:scale-110 transition-transform" />
          <span>Entrar com Apple</span>
        </button>
      </div>

      <div className="relative flex py-2 items-center mb-6">
        <div className="flex-grow border-t border-zinc-200"></div>
        <span className="flex-shrink mx-4 text-xs uppercase tracking-widest text-zinc-400 font-bold">ou entre com e-mail</span>
        <div className="flex-grow border-t border-zinc-200"></div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label className="block text-xs font-bold uppercase tracking-widest text-zinc-400 mb-2 ml-1">E-mail</label>
          <input 
            type="email" 
            className="w-full px-5 py-4 rounded-2xl border-2 border-zinc-100 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all bg-zinc-50/50"
            placeholder="seu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-widest text-zinc-400 mb-2 ml-1">Senha</label>
          <input 
            type="password" 
            className="w-full px-5 py-4 rounded-2xl border-2 border-zinc-100 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all bg-zinc-50/50"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        <button 
          type="submit" 
          className={`w-full py-5 rounded-2xl font-black text-lg text-white transition-all shadow-xl flex items-center justify-center gap-3 ${
            role === 'traveler' 
              ? 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/20' 
              : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
          }`}
        >
          {role === 'traveler' ? <Users className="w-6 h-6" /> : <Award className="w-6 h-6" />}
          Entrar como {role === 'traveler' ? 'Viajante' : 'Guia'}
        </button>
      </form>

      <div className="mt-8 text-center space-y-6">
        <p className="text-zinc-500 text-sm">
          Não tem conta? <Link to="/register" className="text-blue-600 font-bold hover:underline">Criar conta agora</Link>
        </p>
        
        {/* Quick Demo Access Buttons for instant testing */}
        <div className="pt-4 border-t border-zinc-100 space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            Acesso Rápido de Teste (1 Clique)
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                const demoGuide: User = {
                  id: 1,
                  name: 'Carlos Oliveira',
                  email: 'carlos@guia.com',
                  role: 'guide',
                  verification_status: 'verified',
                  avatar: '/uploads/avatar_mariana.jpg'
                };
                onLogin(demoGuide);
                navigate('/my-tours');
              }}
              className="py-2.5 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs rounded-xl transition-all border border-emerald-200 flex items-center justify-center gap-1.5 active:scale-95"
            >
              <Award className="w-3.5 h-3.5" /> Entrar como Guia
            </button>
            <button
              type="button"
              onClick={() => {
                const demoTraveler: User = {
                  id: 2,
                  name: 'Lucas Dias',
                  email: 'lucas@viajante.com',
                  role: 'traveler',
                  avatar: '/uploads/avatar_carlos.jpg'
                };
                onLogin(demoTraveler);
                navigate('/tours');
              }}
              className="py-2.5 px-3 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs rounded-xl transition-all border border-blue-200 flex items-center justify-center gap-1.5 active:scale-95"
            >
              <Users className="w-3.5 h-3.5" /> Entrar como Viajante
            </button>
          </div>
        </div>

        {role === 'traveler' && (
          <div className="pt-4 border-t border-zinc-100">
            <p className="text-xs text-zinc-400 mb-3 font-bold uppercase tracking-widest">Quer trabalhar conosco?</p>
            <Link 
              to="/register-guide" 
              className="flex items-center justify-center gap-2 w-full bg-white text-zinc-900 border-2 border-zinc-100 py-3.5 rounded-2xl font-bold hover:border-emerald-600 hover:text-emerald-600 transition-all group text-sm"
            >
              <Award className="w-5 h-5 text-zinc-400 group-hover:text-emerald-600" />
              Torne-se um Guia Parceiro
            </Link>
          </div>
        )}

        <div className="pt-4 border-t border-zinc-100">
          <Link
            to="/admin/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-blue-600 transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Acesso restrito · Entrar como Administrador</span>
          </Link>
        </div>
      </div>

      {socialModalProvider && (
        <SocialAuthModal
          provider={socialModalProvider}
          role={role}
          mode="login"
          onClose={() => setSocialModalProvider(null)}
          onSuccess={handleSocialSuccess}
        />
      )}
    </div>
  );
};


const RegisterGuide = () => {
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    city: '',
    experience: ''
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/guide-application', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      if (res.ok) {
        setSubmitted(true);
      } else {
        alert('Erro ao enviar candidatura. Tente novamente mais tarde.');
      }
    } catch (error) {
      console.error(error);
      alert('Erro de conexão. Verifique sua internet.');
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white p-12 rounded-3xl shadow-xl border border-zinc-100 space-y-6"
        >
          <div className="bg-green-100 w-20 h-20 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle2 className="text-green-600 w-10 h-10" />
          </div>
          <h2 className="text-3xl font-bold text-zinc-900">Candidatura Enviada!</h2>
          <p className="text-zinc-600 text-lg">
            Obrigado pelo seu interesse, {formData.name.split(' ')[0]}! Recebemos seus dados e nossa equipe entrará em contato em breve através do e-mail {formData.email}.
          </p>
          <div className="pt-6">
            <Link to="/" className="inline-block bg-blue-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-blue-700 transition-all">
              Voltar para o Início
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-20">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white p-10 rounded-3xl shadow-xl border border-zinc-100 space-y-8"
      >
        <div className="text-center space-y-4">
          <div className="bg-blue-50 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto">
            <Award className="text-blue-600 w-8 h-8" />
          </div>
          <h2 className="text-3xl font-bold text-zinc-900">Torne-se um Guia Parceiro</h2>
          <p className="text-zinc-600">Compartilhe sua paixão por Santa Catarina e aumente sua renda.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-semibold text-zinc-700 mb-2">Nome Completo</label>
              <input 
                type="text" 
                className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-blue-500 outline-none" 
                value={formData.name}
                onChange={(e) => setFormData({...formData, name: e.target.value})}
                required 
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-zinc-700 mb-2">E-mail Profissional</label>
              <input 
                type="email" 
                className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-blue-500 outline-none" 
                value={formData.email}
                onChange={(e) => setFormData({...formData, email: e.target.value})}
                required 
              />
            </div>
          </div>
          
          <div>
            <label className="block text-sm font-semibold text-zinc-700 mb-2">Cidade de Atuação</label>
            <input 
              type="text" 
              placeholder="Ex: Florianópolis, Bombinhas..." 
              className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-blue-500 outline-none" 
              value={formData.city}
              onChange={(e) => setFormData({...formData, city: e.target.value})}
              required 
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-zinc-700 mb-2">Sua Experiência (Resumo)</label>
            <textarea 
              rows={4} 
              className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-blue-500 outline-none" 
              placeholder="Conte-nos um pouco sobre sua trajetória como guia..."
              value={formData.experience}
              onChange={(e) => setFormData({...formData, experience: e.target.value})}
              required
            ></textarea>
          </div>

          <button 
            type="submit" 
            disabled={loading}
            className="w-full bg-blue-600 text-white py-4 rounded-xl font-bold hover:bg-blue-700 transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Enviando...' : 'Enviar Candidatura'}
          </button>
        </form>

        <div className="text-center pt-4 border-t border-zinc-100">
          <p className="text-zinc-600">
            Já é um Guia? <Link to="/login" className="text-blue-600 font-bold hover:underline">Entrar</Link>
          </p>
        </div>

        <p className="text-center text-sm text-zinc-500">
          Nossa equipe analisará seu perfil e entrará em contato em até 48 horas úteis.
        </p>
      </motion.div>
    </div>
  );
};

const Register = ({ onLogin }: { onLogin: (user: User, token?: string) => void }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'traveler' | 'guide'>('traveler');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [registeredResult, setRegisteredResult] = useState<{
    user: User;
    emailNotification?: EmailNotificationInfo;
  } | null>(null);
  const [socialModalProvider, setSocialModalProvider] = useState<'google' | 'apple' | 'facebook' | null>(null);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, role })
      });
      const data = await res.json();
      if (res.ok) {
        const { email_notification, auth_token, ...cleanUser } = data;
        const userObj = cleanUser as User;
        onLogin(userObj, auth_token);
        setRegisteredResult({
          user: userObj,
          emailNotification: email_notification,
        });
      } else {
        setErrorMsg(data.error || 'Erro ao cadastrar. Verifique os dados informados.');
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Erro de conexão ao realizar cadastro.');
    } finally {
      setLoading(false);
    }
  };

  const handleSocialSuccess = (user: User, emailNotification?: EmailNotificationInfo, authToken?: string) => {
    setSocialModalProvider(null);
    onLogin(user, authToken);
    if (emailNotification) {
      setRegisteredResult({ user, emailNotification });
    } else {
      navigate(user.role === 'guide' ? '/my-tours' : '/');
    }
  };

  if (registeredResult) {
    const notif = registeredResult.emailNotification;
    const isGuide = registeredResult.user.role === 'guide';
    const nextRoute = isGuide ? '/my-tours' : '/tours';

    return (
      <div className="max-w-lg mx-auto mt-16 px-4">
        <div className="p-8 bg-white rounded-[2.5rem] shadow-2xl border border-zinc-100 relative overflow-hidden space-y-6 text-center">
          <div className={`absolute top-0 left-0 w-full h-2 ${isGuide ? 'bg-emerald-600' : 'bg-blue-600'}`} />
          <div className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center ${
            notif?.sent ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'
          }`}>
            <Mail className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-black text-zinc-900 tracking-tight">
              Bem-vindo(a), {registeredResult.user.name.split(' ')[0]}!
            </h2>
            <p className="text-sm text-zinc-600">
              Sua conta de <span className="font-semibold text-zinc-900">{isGuide ? 'Guia' : 'Viajante'}</span> foi criada e salva com sucesso.
            </p>
          </div>

          <div className={`p-4 rounded-2xl border text-left text-sm space-y-1.5 ${
            notif?.sent
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
              : notif?.status === 'failed'
                ? 'bg-red-50/80 border-red-200 text-red-900'
                : notif?.status === 'pending_smtp'
                  ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                  : 'bg-zinc-50 border-zinc-200 text-zinc-800'
          }`}>
            <div className="flex items-center gap-2 font-bold">
              {notif?.sent ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Mail className={`w-4 h-4 shrink-0 ${notif?.status === 'failed' ? 'text-red-600' : 'text-blue-600'}`} />
              )}
              <span>
                {notif?.sent
                  ? 'E-mail de confirmação enviado!'
                  : notif?.status === 'failed'
                    ? 'Falha no envio do e-mail de confirmação'
                    : 'Registro de boas-vindas gravado'}
              </span>
            </div>
            <p className="text-xs leading-relaxed opacity-90">
              {notif?.message || `Preparamos seu e-mail de boas-vindas para ${registeredResult.user.email}.`}
            </p>
            <p className="text-xs font-semibold">
              Destinatário: <span className="underline">{notif?.recipient_email || registeredResult.user.email}</span>
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate(nextRoute)}
              className={`flex-1 py-3.5 px-5 rounded-2xl font-bold text-white transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer ${
                isGuide ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              <span>{isGuide ? 'Acessar Painel do Guia' : 'Explorar Passeios'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="py-3.5 px-5 rounded-2xl font-bold text-zinc-700 bg-zinc-100 hover:bg-zinc-200 transition-all cursor-pointer"
            >
              Início
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto mt-20 p-8 bg-white rounded-[2.5rem] shadow-2xl border border-zinc-100 relative overflow-hidden">
      <div className={`absolute top-0 left-0 w-full h-2 transition-all duration-500 ${role === 'traveler' ? 'bg-blue-600' : 'bg-emerald-600'}`} />

      <div className="flex p-1 bg-zinc-100 rounded-2xl mb-8">
        <button 
          type="button"
          onClick={() => setRole('traveler')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm transition-all cursor-pointer ${role === 'traveler' ? 'bg-white text-blue-600 shadow-sm' : 'text-zinc-500 hover:text-zinc-700'}`}
        >
          <Users className="w-4 h-4" /> Viajante
        </button>
        <button 
          type="button"
          onClick={() => setRole('guide')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm transition-all cursor-pointer ${role === 'guide' ? 'bg-white text-emerald-600 shadow-sm' : 'text-zinc-500 hover:text-zinc-700'}`}
        >
          <Award className="w-4 h-4" /> Guia
        </button>
      </div>

      <div className="text-center mb-8">
        <h2 className="text-3xl font-black text-zinc-900 tracking-tight">Crie sua conta</h2>
        <p className="text-zinc-500 text-sm mt-2">
          {role === 'traveler' ? 'Junte-se a milhares de viajantes.' : 'Comece a oferecer seus passeios hoje.'}
        </p>
      </div>

      {/* Social Register Buttons */}
      <div className="space-y-3 mb-6">
        <button
          type="button"
          onClick={() => setSocialModalProvider('google')}
          className="w-full flex items-center justify-center gap-3 py-4 px-6 rounded-2xl bg-white border-2 border-zinc-200 hover:border-blue-500 hover:bg-blue-50/20 text-zinc-800 font-bold text-sm transition-all shadow-sm active:scale-[0.99] group cursor-pointer"
        >
          <GoogleIcon className="w-5 h-5 group-hover:scale-110 transition-transform" />
          <span>Cadastrar com Google</span>
        </button>

        <FacebookAuthButton
          role={role}
          label="Cadastrar com Facebook"
          onOAuthSuccess={(u, emailNotif) => handleSocialSuccess(u, emailNotif)}
          onFallbackModal={() => setSocialModalProvider('facebook')}
          onError={(msg) => setErrorMsg(msg)}
        />

        <button
          type="button"
          onClick={() => setSocialModalProvider('apple')}
          className="w-full flex items-center justify-center gap-3 py-4 px-6 rounded-2xl bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-sm transition-all shadow-sm active:scale-[0.99] group cursor-pointer"
        >
          <AppleIcon className="w-5 h-5 text-white group-hover:scale-110 transition-transform" />
          <span>Cadastrar com Apple</span>
        </button>
      </div>

      <div className="relative flex py-2 items-center mb-6">
        <div className="flex-grow border-t border-zinc-200"></div>
        <span className="flex-shrink mx-4 text-xs uppercase tracking-widest text-zinc-400 font-bold">ou cadastre-se com e-mail</span>
        <div className="flex-grow border-t border-zinc-200"></div>
      </div>

      {errorMsg && (
        <div className="mb-5 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label className="block text-xs font-bold uppercase tracking-widest text-zinc-400 mb-2 ml-1">Nome Completo</label>
          <input 
            type="text" 
            className="w-full px-5 py-4 rounded-2xl border-2 border-zinc-100 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all bg-zinc-50/50"
            placeholder="Seu nome"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-widest text-zinc-400 mb-2 ml-1">E-mail</label>
          <input 
            type="email" 
            className="w-full px-5 py-4 rounded-2xl border-2 border-zinc-100 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all bg-zinc-50/50"
            placeholder="seu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-widest text-zinc-400 mb-2 ml-1">Senha</label>
          <input 
            type="password" 
            minLength={4}
            className="w-full px-5 py-4 rounded-2xl border-2 border-zinc-100 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all bg-zinc-50/50"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        <button 
          type="submit" 
          disabled={loading}
          className={`w-full py-5 rounded-2xl font-black text-lg text-white transition-all shadow-xl flex items-center justify-center gap-3 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer ${
            role === 'traveler' 
              ? 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/20' 
              : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
          }`}
        >
          {loading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Cadastrando e enviando e-mail...</span>
            </>
          ) : (
            <span>Cadastrar como {role === 'traveler' ? 'Viajante' : 'Guia'}</span>
          )}
        </button>
      </form>
      <div className="mt-8 text-center">
        <p className="text-zinc-500 text-sm">
          Já tem uma conta? <Link to="/login" className="text-blue-600 font-bold hover:underline">Entrar</Link>
        </p>
      </div>

      {socialModalProvider && (
        <SocialAuthModal
          provider={socialModalProvider}
          role={role}
          mode="register"
          onClose={() => setSocialModalProvider(null)}
          onSuccess={handleSocialSuccess}
        />
      )}
    </div>
  );
};

const ALLOWED_TIME_SLOTS = [
  "07:00", "08:00", "09:00", "10:00", "11:30", "13:30", "14:30", "15:30", "16:30", "17:00", "17:30"
];

const isTimeWithinAllowedRange = (time: string) => {
  if (!time) return false;
  const [hStr, mStr] = time.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr || '0', 10);
  const total = h * 60 + m;
  return total >= 7 * 60 && total <= 17 * 60 + 30;
};

const CheckoutModal = ({ tour, user, onClose }: { tour: Tour, user: User | null, onClose: () => void }) => {
  const configuredTimeSlots = tour.available_times
    ? tour.available_times.split(',').map(t => t.trim()).filter(Boolean)
    : [];
  const timeSlotsToDisplay = configuredTimeSlots.length > 0 ? configuredTimeSlots : ALLOWED_TIME_SLOTS;

  const [loading, setLoading] = useState(false);
  const [tourDate, setTourDate] = useState('');
  const [tourTime, setTourTime] = useState(timeSlotsToDisplay[0] || '09:00');
  const [dependents, setDependents] = useState(0);
  const [pixCopied, setPixCopied] = useState(false);
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [receiptInfo, setReceiptInfo] = useState('');
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [emailNotice, setEmailNotice] = useState<{ sent: boolean; message: string } | null>(null);
  const [validationStep, setValidationStep] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const totalPeople = 1 + dependents;
  const totalAmount = Number(tour.price) * totalPeople;
  const pixKey = tour.guide_pix_key?.trim() || "(48) 99659-7742";
  const pixPayload = `00020101021226850014br.gov.bcb.pix0136${pixKey.replace(/\D/g, '') || pixKey}520400005303986540${totalAmount.toFixed(2)}5802BR5912travelSguide6009SAO PAULO62070503***6304`;

  const copyPixKey = () => {
    navigator.clipboard.writeText(pixKey);
    setPixCopied(true);
    setTimeout(() => setPixCopied(false), 2000);
  };

  const handleCreateBooking = async () => {
    if (!user) {
      navigate('/login');
      onClose();
      return;
    }

    if (!tourDate) {
      alert('Por favor, selecione a data em que deseja realizar o passeio.');
      return;
    }

    if (!tourTime || !isTimeWithinAllowedRange(tourTime)) {
      alert('A plataforma permite reservas de passeios exclusivamente das 07:00 às 17:30. Por favor, escolha um horário dentro dessa faixa.');
      return;
    }

    if (!paymentConfirmed) {
      alert('A confirmação do passeio só é permitida após a realização do pagamento via Pix. Por favor, efetue a transferência e marque a confirmação.');
      return;
    }

    setLoading(true);
    setValidationStep('Registrando dados de pagamento e comprovante...');
    
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          tour_id: tour.id, 
          traveler_id: user.id, 
          amount: totalAmount,
          dependents,
          tour_title: tour.title,
          tour_date: tourDate,
          tour_time: tourTime,
          receipt_info: receiptInfo.trim() || `Pix informado por ${user.name}`
        })
      });
      
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data?.email_notification?.message) {
          setEmailNotice({
            sent: Boolean(data.email_notification.sent),
            message: String(data.email_notification.message),
          });
        }
        setBookingSuccess(true);
      } else {
        const error = await res.json();
        alert(error.error || 'Erro ao processar reserva.');
      }
    } catch (error) {
      console.error(error);
      alert('Erro de conexão ao processar reserva.');
    } finally {
      setLoading(false);
      setValidationStep(null);
    }
  };

  if (bookingSuccess) {
    return (
      <div 
        onClick={onClose}
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
      >
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-white w-full max-w-md rounded-3xl overflow-hidden shadow-2xl p-8 text-center space-y-6 relative"
        >
          <button 
            onClick={onClose} 
            title="Fechar (Esc)"
            className="absolute top-4 right-4 p-2 hover:bg-zinc-100 rounded-full text-zinc-400 hover:text-zinc-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          
          <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mt-2 shadow-inner">
            <CheckCircle2 className="w-10 h-10" />
          </div>

          <div className="space-y-2">
            <span className="inline-block px-3 py-1 bg-amber-100 text-amber-800 text-xs font-bold rounded-full uppercase tracking-wider">
              Pagamento em Validação
            </span>
            <h3 className="text-2xl font-bold text-zinc-900">Solicitação Enviada!</h3>
            <p className="text-zinc-600 text-sm leading-relaxed">
              O pagamento do passeio <strong>{tour.title}</strong> foi registrado. 
              A confirmação definitiva e a liberação do voucher oficial acontecem assim que o Pix for conciliado.
            </p>
          </div>

          <div className="bg-zinc-50 p-4 rounded-2xl border border-zinc-100 text-left text-xs text-zinc-600 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-zinc-400">Data e Horário:</span>
              <strong className="text-zinc-800 tabular-nums">
                {new Date(tourDate + 'T00:00:00').toLocaleDateString('pt-BR')} às {tourTime}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Participantes:</span>
              <strong className="text-zinc-800 tabular-nums">
                {totalPeople} {totalPeople === 1 ? 'pessoa' : 'pessoas'} ({dependents} {dependents === 1 ? 'acompanhante' : 'acompanhantes'})
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Valor Pago:</span>
              <strong className="text-emerald-700 tabular-nums">R$ {totalAmount.toFixed(2)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Status:</span>
              <strong className="text-amber-600">Aguardando Validação Pix</strong>
            </div>
            {emailNotice && (
              <div className="pt-2 mt-2 border-t border-zinc-200/80 text-[11px] text-zinc-600">
                {emailNotice.message}
              </div>
            )}
          </div>

          <div className="space-y-3 pt-2">
            <button 
              onClick={() => { onClose(); navigate('/my-bookings'); }}
              className="w-full bg-blue-600 text-white py-4 rounded-2xl font-bold hover:bg-blue-700 transition-all shadow-md active:scale-[0.99] flex items-center justify-center gap-2"
            >
              <Calendar className="w-4 h-4" /> Ver Minhas Reservas
            </button>
            <button 
              onClick={onClose}
              className="w-full py-3.5 rounded-2xl border border-zinc-200 hover:bg-zinc-50 text-zinc-600 font-bold text-sm transition-all"
            >
              Continuar Navegando
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div 
      onClick={onClose}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
    >
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-md rounded-3xl border border-zinc-100 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="p-6 border-b border-zinc-100 flex items-center justify-between flex-shrink-0 bg-zinc-50/50">
          <div>
            <h3 className="text-xl font-bold text-zinc-900">Reservar & Pagar</h3>
            <p className="text-xs text-zinc-500">Confirmação mediante pagamento Pix</p>
          </div>
          <button 
            onClick={onClose} 
            title="Fechar (Esc)"
            className="p-2 hover:bg-zinc-200/60 rounded-full text-zinc-400 hover:text-zinc-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-center overflow-y-auto">
          {/* Tour info */}
          <div className="bg-gradient-to-br from-zinc-50 to-blue-50/30 p-4 rounded-2xl border border-zinc-100 text-left space-y-1">
            <p className="text-zinc-400 text-[10px] uppercase font-bold tracking-widest">Passeio Selecionado</p>
            <p className="text-lg font-bold text-zinc-900 leading-snug">{tour.title}</p>
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-zinc-500 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-blue-600" /> {tour.location}
              </span>
              <span className="text-2xl font-black text-blue-600">R$ {tour.price.toFixed(2)}</span>
            </div>
          </div>

          {/* Date & Time Picker */}
          <div className="space-y-3.5 text-left">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-700">
                1. Data do Passeio <span className="text-red-500">*</span>
              </label>
              <input 
                type="date" 
                className="w-full px-4 py-3 rounded-2xl border-2 border-zinc-200 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all text-sm font-medium bg-zinc-50/50"
                value={tourDate}
                onChange={(e) => setTourDate(e.target.value)}
                min={new Date().toISOString().split('T')[0]}
                required
              />
            </div>

            <div className="space-y-2 bg-blue-50/40 p-3.5 rounded-2xl border border-blue-100">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-800">
                  <Clock className="w-3.5 h-3.5 text-blue-600" />
                  Horário do Passeio <span className="text-red-500">*</span>
                </label>
                <span className="text-[11px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-md">
                  07:00 às 17:30
                </span>
              </div>

              {/* Quick Select Chips */}
              <div className="flex flex-wrap gap-1.5">
                {timeSlotsToDisplay.map(slot => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setTourTime(slot)}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all tabular-nums ${
                      tourTime === slot 
                        ? 'bg-blue-600 text-white shadow-xs scale-105' 
                        : 'bg-white text-zinc-600 hover:bg-zinc-100 border border-zinc-200/80'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <span className="text-[11px] text-zinc-500 font-medium">Ou digite o horário:</span>
                <input 
                  type="time" 
                  min="07:00"
                  max="17:30"
                  step="900"
                  value={tourTime}
                  onChange={(e) => setTourTime(e.target.value)}
                  className="px-3 py-1.5 text-xs font-bold border border-zinc-300 rounded-xl bg-white focus:outline-none focus:border-blue-600 tabular-nums"
                  required
                />
              </div>

              {!isTimeWithinAllowedRange(tourTime) && (
                <p className="text-[11px] font-bold text-red-600 pt-0.5">
                  Horário fora do limite permitido (apenas das 07:00 às 17:30).
                </p>
              )}
            </div>

            {/* Companions / Dependents Picker */}
            <div className="flex items-center justify-between bg-zinc-50 p-3.5 rounded-2xl border border-zinc-200/80">
              <div>
                <span className="block text-xs font-bold text-zinc-800">Acompanhantes</span>
                <span className="text-[11px] text-zinc-500 tabular-nums">
                  Total: {totalPeople} {totalPeople === 1 ? 'viajante' : 'viajantes'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDependents(d => Math.max(0, d - 1))}
                  className="w-8 h-8 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-800 font-bold text-sm cursor-pointer"
                >
                  -
                </button>
                <span className="w-6 text-center text-sm font-bold text-zinc-900 tabular-nums">
                  {dependents}
                </span>
                <button
                  type="button"
                  onClick={() => setDependents(d => Math.min(tour.max_group_size ? Math.max(0, tour.max_group_size - 1) : 15, d + 1))}
                  className="w-8 h-8 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-800 font-bold text-sm cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* Pix Payment Section */}
          <div className="bg-zinc-50 p-4 rounded-2xl border border-zinc-100 space-y-3">
            <div className="flex items-center justify-between text-zinc-900 font-bold text-xs">
              <div className="flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-emerald-600" />
                <span>2. Pagamento Pix Instantâneo</span>
              </div>
              <span className="text-emerald-700 font-black tabular-nums">R$ {totalAmount.toFixed(2)}</span>
            </div>
            
            <div className="bg-white p-3 rounded-xl shadow-xs inline-block mx-auto border border-zinc-100">
              <QRCodeSVG value={pixPayload} size={135} />
            </div>

            <div className="space-y-1 text-left">
              <p className="text-[11px] text-zinc-500 font-medium">
                {tour.guide_pix_key ? `Chave Pix do Guia (${tour.guide_name}):` : 'Chave Pix (Celular):'}
              </p>
              <div className="flex items-center gap-2 bg-white p-2.5 rounded-xl border border-zinc-100">
                <code className="text-xs font-bold text-zinc-900 flex-1 truncate">{pixKey}</code>
                <button 
                  type="button"
                  onClick={copyPixKey}
                  className="px-2.5 py-1 text-xs font-bold rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors flex items-center gap-1 flex-shrink-0"
                  title="Copiar chave"
                >
                  {pixCopied ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Copiado!
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copiar
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Strict Payment Gate / Confirmation */}
          <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 text-left space-y-3">
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-amber-900 font-medium leading-relaxed">
                <strong>Atenção:</strong> O passeio só é confirmado após a efetivação do pagamento Pix de <span className="tabular-nums">R$ {totalAmount.toFixed(2)}</span>.
              </p>
            </div>

            <label className="flex items-start gap-3 cursor-pointer pt-1 border-t border-amber-200/60">
              <input 
                type="checkbox"
                checked={paymentConfirmed}
                onChange={(e) => setPaymentConfirmed(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-zinc-300 cursor-pointer"
              />
              <span className="text-xs text-zinc-800 font-semibold leading-tight">
                Confirmo que já realizei a transferência Pix de <strong className="tabular-nums">R$ {totalAmount.toFixed(2)}</strong>.
              </span>
            </label>

            {paymentConfirmed && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="space-y-1 pt-1"
              >
                <label className="block text-[11px] font-bold text-zinc-700 uppercase tracking-wider">
                  Nome no comprovante / ID da transação (opcional):
                </label>
                <input 
                  type="text"
                  placeholder="Ex: Lucas Dias ou E23904..."
                  value={receiptInfo}
                  onChange={(e) => setReceiptInfo(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-blue-600"
                />
              </motion.div>
            )}
          </div>

          {!user ? (
            <div className="space-y-3">
              <p className="text-xs text-zinc-600">Você precisa estar conectado na sua conta para finalizar.</p>
              <button 
                type="button"
                onClick={() => { navigate('/login'); onClose(); }}
                className="w-full bg-blue-600 text-white py-3.5 rounded-2xl font-bold hover:bg-blue-700 transition-all text-sm shadow-md"
              >
                Entrar ou Cadastrar
              </button>
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              <button 
                type="button"
                onClick={handleCreateBooking}
                disabled={loading || !tourDate || !paymentConfirmed || !isTimeWithinAllowedRange(tourTime)}
                className="w-full bg-blue-600 text-white py-4 rounded-2xl font-bold hover:bg-blue-700 transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed text-sm active:scale-[0.99]"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>{validationStep || 'Validando Pagamento...'}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Confirmar Pagamento e Finalizar Reserva
                  </>
                )}
              </button>
              
              <button 
                type="button"
                onClick={onClose}
                className="w-full py-3 rounded-2xl border border-zinc-200 hover:bg-zinc-50 text-zinc-500 hover:text-zinc-800 font-bold text-xs transition-all"
              >
                Cancelar e Fechar
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};

const TourLoadingBuffer = ({ message = "Carregando passeios em Santa Catarina..." }: { message?: string }) => {
  return (
    <div className="max-w-7xl mx-auto px-4 py-12">
      {/* Top Buffer / Progress Header */}
      <div className="mb-10 p-6 md:p-8 bg-gradient-to-r from-blue-50/80 via-indigo-50/60 to-blue-50/80 rounded-3xl border border-blue-100/80 shadow-xs relative overflow-hidden">
        {/* Animated Background Shimmer */}
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full animate-[shimmer_2s_infinite]" />

        <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4 text-left">
            <div className="relative flex-shrink-0">
              <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/20">
                <Compass className="w-7 h-7 animate-[spin_6s_linear_infinite]" />
              </div>
              <div className="absolute -bottom-1 -right-1 bg-white p-1 rounded-full shadow-xs">
                <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-blue-100 text-blue-700">
                  <Sparkles className="w-3 h-3" /> Atualizando
                </span>
                <span className="text-xs text-zinc-400 font-medium">Santa Catarina</span>
              </div>
              <h3 className="text-lg md:text-xl font-bold text-zinc-900">
                {message}
              </h3>
              <p className="text-xs md:text-sm text-zinc-500">
                Buscando passeios com guias certificados, disponibilidades e melhores tarifas...
              </p>
            </div>
          </div>

          {/* Buffer Progress Bar */}
          <div className="w-full md:w-72 bg-white p-3 rounded-2xl border border-blue-100/60 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-zinc-600 mb-2">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-600 animate-ping inline-block" />
                Buffer de Carregamento
              </span>
              <span className="text-blue-600 font-bold">Processando</span>
            </div>
            <div className="w-full h-2.5 bg-zinc-100 rounded-full overflow-hidden relative">
              <motion.div 
                className="h-full bg-gradient-to-r from-blue-600 via-indigo-500 to-blue-500 rounded-full"
                initial={{ width: "15%" }}
                animate={{ 
                  width: ["15%", "65%", "90%", "75%", "95%"],
                  x: ["0%", "5%", "0%"]
                }}
                transition={{ 
                  duration: 2.5, 
                  repeat: Infinity,
                  ease: "easeInOut" 
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Skeleton Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
        <div className="space-y-2">
          <div className="h-9 w-64 bg-zinc-200/70 rounded-2xl animate-pulse" />
          <div className="h-4 w-80 bg-zinc-100 rounded-xl animate-pulse" />
        </div>
        <div className="h-12 w-60 bg-zinc-100 rounded-2xl animate-pulse" />
      </div>

      {/* Skeleton Tour Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {[1, 2, 3, 4, 5, 6].map((item) => (
          <div 
            key={item}
            className="bg-white rounded-3xl overflow-hidden shadow-sm border border-zinc-100 relative"
          >
            {/* Image Placeholder */}
            <div className="h-56 bg-gradient-to-br from-zinc-100 to-zinc-200 animate-pulse relative p-4 flex flex-col justify-between">
              <div className="self-end bg-white/80 backdrop-blur w-20 h-7 rounded-full animate-pulse" />
              <div className="self-start bg-black/10 backdrop-blur w-28 h-6 rounded-lg animate-pulse" />
            </div>

            {/* Content Placeholders */}
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="h-4 w-28 bg-blue-100/70 rounded-md animate-pulse" />
                <div className="h-4 w-24 bg-zinc-100 rounded-md animate-pulse" />
              </div>

              <div className="space-y-2">
                <div className="h-6 w-5/6 bg-zinc-200/80 rounded-lg animate-pulse" />
                <div className="h-4 w-full bg-zinc-100 rounded-md animate-pulse" />
                <div className="h-4 w-4/6 bg-zinc-100 rounded-md animate-pulse" />
              </div>

              {/* Price & Button */}
              <div className="flex items-center justify-between pt-4 border-t border-zinc-100">
                <div className="space-y-1">
                  <div className="h-3 w-16 bg-zinc-100 rounded-xs animate-pulse" />
                  <div className="h-7 w-24 bg-blue-100/80 rounded-md animate-pulse" />
                </div>
                <div className="h-11 w-28 bg-zinc-900/10 rounded-xl animate-pulse" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const TOUR_CATEGORY_FILTERS = [
  'Todas',
  'Cultural & Histórico',
  'Trilhas & Natureza',
  'Gastronomia',
  'Praias & Ilhas',
  'Náutico',
  'Aventura',
];

const TourList = ({ 
  searchQuery = '', 
  onReserve,
  onSelectTour,
  onOpenChat,
  onManagePhotos,
  user
}: { 
  searchQuery?: string; 
  onReserve?: (tour: Tour) => void;
  onSelectTour?: (tour: Tour) => void;
  onOpenChat?: (contact: any, tour: any) => void;
  onManagePhotos?: (tour: Tour) => void;
  user?: User | null;
}) => {
  const navigate = useNavigate();
  const [tours, setTours] = useState<Tour[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todas');

  const fetchTours = useCallback(() => {
    fetch('/api/tours')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) setTours(data);
        setLoading(false);
      })
      .catch(err => {
        console.error("Erro ao carregar passeios:", err);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchTours();
    const handleRefresh = () => fetchTours();
    window.addEventListener('tours-updated', handleRefresh);
    return () => window.removeEventListener('tours-updated', handleRefresh);
  }, [fetchTours]);

  if (loading) return <TourLoadingBuffer />;

  const filteredTours = tours.filter(tour => {
    const matchesSearch = tour.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         tour.location.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesDate = !selectedDate || (tour.available_dates && tour.available_dates.includes(selectedDate));
    const matchesCategory = selectedCategory === 'Todas' || (tour.category || '').toLowerCase() === selectedCategory.toLowerCase();
    return matchesSearch && matchesDate && matchesCategory;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 py-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
        <div>
          <h2 className="text-4xl font-bold mb-2">
            {searchQuery ? `Resultados para "${searchQuery}"` : 'Passeios em Destaque'}
          </h2>
          <p className="text-zinc-500">Explore as melhores experiências do Brasil com mapa, rotas e avaliações.</p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex flex-col gap-1.5 min-w-[200px]">
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Tag className="w-3 h-3" /> Categoria
            </label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full bg-zinc-100 border-none rounded-xl py-3 px-4 text-sm font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
            >
              {TOUR_CATEGORY_FILTERS.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5 min-w-[220px]">
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Calendar className="w-3 h-3" /> Data do Passeio
            </label>
            <div className="relative">
              <input 
                type="date" 
                className="w-full bg-zinc-100 border-none rounded-xl py-3 px-4 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all tabular-nums"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
              />
              {selectedDate && (
                <button 
                  onClick={() => setSelectedDate('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {filteredTours.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {filteredTours.map(tour => (
            <motion.div 
              key={tour.id}
              whileHover={{ y: -6 }}
              onClick={() => (onSelectTour ? onSelectTour(tour) : navigate(`/tour/${tour.id}`))}
              className="bg-white rounded-3xl overflow-hidden shadow-lg border border-zinc-100 group cursor-pointer flex flex-col justify-between transition-all hover:shadow-xl"
            >
              <div className="h-60 relative overflow-hidden bg-zinc-100">
                <TourCoverCarousel
                  photos={getTourPhotosList(tour.image_url, tour.id, tour.location, tour.title)}
                  title={tour.title}
                  className="w-full h-full"
                />
                
                {/* Rating Badge */}
                <div className="absolute top-4 right-4 bg-white/95 backdrop-blur-md px-3 py-1 rounded-full text-sm font-bold flex items-center gap-1 shadow-sm z-10 pointer-events-none tabular-nums">
                  <Star className={`w-4 h-4 ${tour.rating > 0 ? 'text-yellow-500 fill-yellow-500' : 'text-zinc-300'}`} /> 
                  <span>{tour.rating > 0 ? tour.rating.toFixed(1) : 'Novo'}</span>
                  {tour.review_count > 0 && <span className="text-zinc-400 font-normal text-xs">({tour.review_count})</span>}
                </div>

                {/* Clickable chip helper */}
                <div className="absolute bottom-3 left-3 bg-black/60 backdrop-blur-md text-white text-[11px] font-bold px-3 py-1 rounded-full flex items-center gap-1.5 shadow-sm group-hover:bg-blue-600 transition-colors z-10 pointer-events-none">
                  <MessageSquare className="w-3.5 h-3.5 text-blue-300" />
                  <span>Ver comentários & rotas</span>
                </div>
              </div>

              <div className="p-6 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2 gap-2">
                    <div className="flex items-center gap-1.5 text-blue-600 text-xs sm:text-sm font-bold truncate">
                      <MapPin className="w-4 h-4 flex-shrink-0" /> 
                      <span className="truncate">{tour.location}</span>
                      {tour.category && (
                        <span className="text-zinc-400 font-medium truncate">· {tour.category}</span>
                      )}
                    </div>
                    <div 
                      onClick={(e) => e.stopPropagation()}
                      className="flex-shrink-0"
                    >
                      <Link 
                        to={`/guide/${tour.guide_id}`} 
                        className="text-xs font-bold text-zinc-400 hover:text-blue-600 flex items-center gap-1 transition-colors"
                      >
                        <User className="w-3 h-3" /> {tour.guide_name}
                        {tour.is_verified === 1 && <ShieldCheck className="w-3 h-3 text-blue-500" />}
                      </Link>
                    </div>
                  </div>

                  <h3 className="text-xl font-bold mb-2 text-zinc-900 group-hover:text-blue-600 transition-colors leading-snug">
                    {tour.title}
                  </h3>
                  
                  <p className="text-zinc-500 text-sm mb-4 line-clamp-2 leading-relaxed">
                    {tour.description}
                  </p>

                  {/* Tourist spot address preview */}
                  <div className="text-[11px] text-zinc-600 bg-zinc-50 p-2.5 rounded-2xl border border-zinc-100 mb-4 flex items-center justify-between gap-2 group-hover:border-blue-100 transition-colors">
                    <div className="flex items-center gap-2 min-w-0">
                      <Navigation className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
                      <span className="truncate">{tour.address || tour.location}</span>
                    </div>
                    {tour.duration && (
                      <span className="text-zinc-500 font-semibold whitespace-nowrap shrink-0 tabular-nums">
                        {tour.duration}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-zinc-50">
                  <div>
                    <span className="text-xs text-zinc-400 block">A partir de</span>
                    <span className="text-2xl font-black text-blue-600">R$ {Number(tour.price).toFixed(2)}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button 
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (user && Number(user.id) === Number(tour.guide_id)) {
                          onOpenChat?.(null, {
                            id: tour.id,
                            title: tour.title
                          });
                        } else {
                          onOpenChat?.({
                            id: tour.guide_id,
                            name: tour.guide_name,
                            role: 'guide',
                            avatar: tour.guide_avatar,
                            is_verified: tour.is_verified
                          }, {
                            id: tour.id,
                            title: tour.title
                          });
                        }
                      }}
                      className="px-2.5 sm:px-3 py-2.5 rounded-xl border border-blue-200 hover:bg-blue-50 text-blue-700 text-xs font-bold transition-all flex items-center gap-1 active:scale-95 cursor-pointer"
                      title={user && Number(user.id) === Number(tour.guide_id) ? 'Ver mensagens de viajantes' : 'Conversar diretamente com o guia'}
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                      <span className="hidden sm:inline">
                        {user && Number(user.id) === Number(tour.guide_id) ? 'Mensagens' : 'Chat'}
                      </span>
                    </button>

                    {user?.role === 'guide' && (
                      <button 
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onManagePhotos?.(tour);
                        }}
                        className="px-2.5 sm:px-3 py-2.5 rounded-xl border border-indigo-200 hover:bg-indigo-50 text-indigo-700 text-xs font-bold transition-all flex items-center gap-1 active:scale-95 cursor-pointer"
                        title="Adicionar ou gerenciar fotos deste local turístico como guia"
                      >
                        <Camera className="w-3.5 h-3.5 text-indigo-600" />
                        <span className="hidden sm:inline">Fotos</span>
                      </button>
                    )}

                    <button 
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onSelectTour) onSelectTour(tour);
                        else navigate(`/tour/${tour.id}`);
                      }}
                      className="px-2.5 sm:px-3.5 py-2.5 rounded-xl border border-zinc-200 hover:bg-zinc-100 text-zinc-700 text-xs font-bold transition-all flex items-center gap-1 active:scale-95 cursor-pointer"
                      title="Ver detalhes e avaliações"
                    >
                      <span className="hidden sm:inline">Detalhes</span>
                      <span className="sm:hidden">Info</span>
                    </button>

                    <button 
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onReserve?.(tour);
                      }}
                      className="bg-zinc-900 text-white px-4 sm:px-5 py-2.5 rounded-xl font-bold hover:bg-blue-600 transition-all text-xs sm:text-sm shadow-md active:scale-95 cursor-pointer"
                    >
                      Reservar
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="text-center py-20 bg-zinc-50 rounded-3xl border-2 border-dashed border-zinc-200">
          <Search className="w-12 h-12 text-zinc-300 mx-auto mb-4" />
          <p className="text-zinc-500 text-lg">Nenhum passeio encontrado para sua busca.</p>
        </div>
      )}
    </div>
  );
};

const GuideProfile = ({ 
  user, 
  onReserve,
  onSelectTour,
  onOpenChat,
  onManagePhotos
}: { 
  user?: User | null; 
  onReserve?: (tour: Tour) => void;
  onSelectTour?: (tour: Tour) => void;
  onOpenChat?: (contact: any, tour: any) => void;
  onManagePhotos?: (tour: Tour) => void;
}) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [guide, setGuide] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchGuide = useCallback(() => {
    fetch(`/api/guides/${id}`).then(res => res.json()).then(data => {
      setGuide(data);
      setLoading(false);
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });
  }, [id]);

  useEffect(() => {
    fetchGuide();
  }, [fetchGuide]);

  const isOwnerGuide = user && guide && (user.id === Number(guide.id) || user.role === 'admin');

  if (loading) return <div className="text-center py-20">Carregando perfil do guia...</div>;
  if (!guide || guide.error) return <div className="text-center py-20">Guia não encontrado</div>;

  return (
    <div className="max-w-7xl mx-auto px-4 py-12">
      <div className="bg-white rounded-3xl p-8 border border-zinc-200 mb-12 flex flex-col md:flex-row gap-8 items-center md:items-start justify-between">
        <div className="flex flex-col md:flex-row gap-8 items-center md:items-start flex-1">
          <div className="w-28 h-28 rounded-full overflow-hidden bg-blue-600 text-white flex items-center justify-center flex-shrink-0 border-2 border-zinc-100">
            {guide.avatar ? (
              <img 
                src={guide.avatar} 
                alt={guide.name} 
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="text-3xl font-extrabold">
                {(guide.name || 'G').charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <div className="flex-1 text-center md:text-left space-y-3">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
              <h2 className="text-3xl sm:text-4xl font-black text-zinc-900 tracking-tight">{guide.name}</h2>
              {guide.is_verified === 1 && (
                <div className="flex items-center gap-1.5 bg-emerald-50 text-emerald-700 px-3 py-1 rounded-full text-xs font-bold border border-emerald-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" /> Guia Oficial Verificado
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-4 gap-y-1 text-xs text-zinc-600">
              {guide.city && (
                <span className="inline-flex items-center gap-1 font-semibold text-zinc-800">
                  <MapPin className="w-3.5 h-3.5 text-blue-600" /> {guide.city}
                </span>
              )}
              {guide.cadastur && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Award className="w-3.5 h-3.5 text-emerald-600" /> Cadastur: {guide.cadastur}
                </span>
              )}
              {guide.languages && (
                <span className="inline-flex items-center gap-1">
                  <Globe className="w-3.5 h-3.5 text-blue-600" /> {guide.languages}
                </span>
              )}
              {guide.specialties && (
                <span className="inline-flex items-center gap-1">
                  <Compass className="w-3.5 h-3.5 text-indigo-600" /> {guide.specialties}
                </span>
              )}
            </div>

            <p className="text-zinc-600 leading-relaxed max-w-2xl text-sm">
              {guide.bio || `Apaixonado por compartilhar as belezas e histórias da sua região. Com experiência comprovada, ${guide.name} garante passeios seguros, informativos e inesquecíveis para todos os viajantes.`}
            </p>
          </div>
        </div>

        {/* Quick action for guide or tourist */}
        {isOwnerGuide ? (
          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto self-stretch md:self-center">
            <button
              onClick={() => navigate('/cadastrar-passeio')}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm px-6 py-3.5 rounded-2xl flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" /> Cadastrar Novo Passeio
            </button>
            <Link
              to="/my-tours"
              className="bg-zinc-100 hover:bg-zinc-200 text-zinc-800 font-bold text-sm px-5 py-3.5 rounded-2xl flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Compass className="w-4 h-4 text-blue-600" /> Painel do Guia
            </Link>
          </div>
        ) : (
          <div className="flex gap-3 w-full md:w-auto self-stretch md:self-center">
            <button
              type="button"
              onClick={() => onOpenChat?.({
                id: guide.id,
                name: guide.name,
                role: 'guide',
                avatar: guide.avatar,
                is_verified: guide.is_verified
              }, guide.tours?.[0] ? { id: guide.tours[0].id, title: guide.tours[0].title } : null)}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm px-6 py-3.5 rounded-2xl flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" /> Conversar com o Guia
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8 pb-4 border-b border-zinc-100">
        <div>
          <h3 className="text-3xl font-black text-zinc-900 tracking-tight">
            Passeios oferecidos por {guide.name}
          </h3>
          <p className="text-zinc-500 text-sm mt-1 tabular-nums">
            {guide.tours?.length || 0} {guide.tours?.length === 1 ? 'roteiro cadastrado' : 'roteiros cadastrados'}
          </p>
        </div>

        {isOwnerGuide && (
          <button
            onClick={() => navigate('/cadastrar-passeio')}
            className="bg-blue-50 text-blue-700 hover:bg-blue-100 px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Adicionar Outro Passeio
          </button>
        )}
      </div>

      {guide.tours && guide.tours.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {guide.tours.map((tour: any) => (
            <motion.div 
              key={tour.id}
              whileHover={{ y: -6 }}
              onClick={() =>
                onSelectTour
                  ? onSelectTour({ ...tour, guide_name: guide.name, is_verified: guide.is_verified, guide_pix_key: guide.pix_key })
                  : navigate(`/tour/${tour.id}`)
              }
              className="bg-white rounded-3xl overflow-hidden shadow-lg border border-zinc-100 group flex flex-col justify-between cursor-pointer hover:shadow-xl transition-all"
            >
              <div className="h-56 relative overflow-hidden bg-zinc-100">
                <TourCoverCarousel
                  photos={getTourPhotosList(tour.image_url, tour.id, tour.location, tour.title)}
                  title={tour.title}
                  className="w-full h-full"
                />
                <div className="absolute top-4 right-4 bg-white/95 backdrop-blur-md px-3 py-1 rounded-full text-sm font-bold flex items-center gap-1 shadow-sm pointer-events-none z-10 tabular-nums">
                  <Star className={`w-4 h-4 ${tour.rating > 0 ? 'text-yellow-500 fill-yellow-500' : 'text-zinc-300'}`} /> 
                  <span>{tour.rating > 0 ? tour.rating.toFixed(1) : 'Novo'}</span>
                  {tour.review_count > 0 && <span className="text-zinc-400 font-normal text-xs">({tour.review_count})</span>}
                </div>

                <div className="absolute bottom-3 left-3 bg-black/60 backdrop-blur-md text-white text-[11px] font-bold px-3 py-1 rounded-full flex items-center gap-1.5 shadow-sm group-hover:bg-blue-600 transition-colors pointer-events-none z-10">
                  <MessageSquare className="w-3.5 h-3.5 text-blue-300" />
                  <span>Ver comentários & rotas</span>
                </div>
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center gap-1.5 text-blue-600 text-xs sm:text-sm font-bold mb-2">
                    <MapPin className="w-4 h-4" />
                    <span>{tour.location}</span>
                    {tour.category && <span className="text-zinc-400 font-medium">· {tour.category}</span>}
                  </div>
                  <h3 className="text-xl font-bold mb-2 text-zinc-900 leading-tight group-hover:text-blue-600 transition-colors">{tour.title}</h3>
                  <p className="text-zinc-500 text-sm mb-4 line-clamp-2">{tour.description}</p>
                  
                  {/* Address preview */}
                  <div className="text-[11px] text-zinc-600 bg-zinc-50 p-2.5 rounded-2xl border border-zinc-100 mb-2 flex items-center gap-2">
                    <Navigation className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
                    <span className="truncate">{tour.address || tour.location}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-zinc-50">
                  <div>
                    <span className="text-xs text-zinc-400 block">Por pessoa</span>
                    <span className="text-2xl font-black text-blue-600 tabular-nums">R$ {Number(tour.price).toFixed(2)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {user?.id === Number(guide.id) && (
                      <>
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            onManagePhotos?.(tour);
                          }}
                          className="px-2.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl transition-colors text-xs font-bold flex items-center gap-1 cursor-pointer"
                          title="Adicionar ou gerenciar fotos do local"
                        >
                          <Camera className="w-3.5 h-3.5 text-indigo-600" />
                          <span className="hidden sm:inline">Fotos</span>
                        </button>
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/editar-passeio/${tour.id}`);
                          }}
                          className="p-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-xl transition-colors text-xs font-bold flex items-center gap-1 cursor-pointer"
                          title="Editar Passeio"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    {user?.id !== Number(guide.id) && (
                      <button 
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenChat?.({
                            id: guide.id,
                            name: guide.name,
                            role: 'guide',
                            avatar: guide.avatar,
                            is_verified: guide.is_verified
                          }, {
                            id: tour.id,
                            title: tour.title
                          });
                        }}
                        className="px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1 active:scale-95 cursor-pointer"
                        title="Tirar dúvidas com o guia pelo chat"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                        <span className="hidden sm:inline">Chat</span>
                      </button>
                    )}
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        onReserve?.({ ...tour, guide_name: guide.name, guide_pix_key: guide.pix_key });
                      }}
                      className="bg-zinc-900 text-white px-5 py-2.5 rounded-xl font-bold hover:bg-blue-600 transition-all text-xs sm:text-sm shadow-md active:scale-95 cursor-pointer"
                    >
                      Reservar
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="text-center py-16 bg-zinc-50 rounded-3xl border-2 border-dashed border-zinc-200 space-y-4">
          <MapPin className="w-12 h-12 text-zinc-300 mx-auto" />
          <p className="text-zinc-500 font-medium">Nenhum passeio cadastrado por este guia no momento.</p>
          {isOwnerGuide && (
            <button
              onClick={() => navigate('/cadastrar-passeio')}
              className="bg-blue-600 text-white px-6 py-3 rounded-2xl font-bold text-sm hover:bg-blue-700 transition-all cursor-pointer"
            >
              + Cadastrar Primeiro Passeio
            </button>
          )}
        </div>
      )}

      <TourReviews tours={guide.tours || []} />
    </div>
  );
};

const TourReviews = ({ tours }: { tours: any[] }) => {
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAllReviews = async () => {
      const allReviews: any[] = [];
      for (const tour of tours) {
        const res = await fetch(`/api/tours/${tour.id}/reviews`);
        const data = await res.json();
        allReviews.push(...data.map((r: any) => ({ ...r, tour_title: tour.title })));
      }
      setReviews(allReviews.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
      setLoading(false);
    };
    if (tours.length > 0) fetchAllReviews();
    else setLoading(false);
  }, [tours]);

  if (loading) return null;
  if (reviews.length === 0) return null;

  return (
    <div className="mt-20">
      <h3 className="text-3xl font-bold mb-10">Avaliações dos Viajantes</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {reviews.map((review) => (
          <motion.div 
            key={review.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-zinc-50 p-8 rounded-3xl border border-zinc-100"
          >
            <div className="flex justify-between items-start mb-4">
              <div>
                <p className="font-bold text-zinc-900">{review.traveler_name}</p>
                <p className="text-xs text-zinc-400">Avaliou: <span className="text-blue-600">{review.tour_title}</span></p>
              </div>
              <div className="flex gap-0.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star 
                    key={star} 
                    className={`w-4 h-4 ${star <= review.rating ? 'text-yellow-500 fill-yellow-500' : 'text-zinc-200'}`} 
                  />
                ))}
              </div>
            </div>
            <p className="text-zinc-600 italic">"{review.comment || 'Sem comentário.'}"</p>
            <p className="text-[10px] text-zinc-400 mt-4 uppercase tracking-widest">
              {new Date(review.created_at).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </motion.div>
        ))}
      </div>
    </div>
  );
};

const ReviewModal = ({ tourId, travelerId, onClose, onSuccess }: { tourId: number, travelerId: number, onClose: () => void, onSuccess: () => void }) => {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tour_id: tourId, traveler_id: travelerId, rating, comment })
      });
      if (res.ok) {
        onSuccess();
        onClose();
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white w-full max-w-md rounded-3xl overflow-hidden shadow-2xl p-8"
      >
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-2xl font-bold">Avaliar Passeio</h3>
          <button onClick={onClose} className="p-2 hover:bg-zinc-100 rounded-full transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="flex flex-col items-center gap-4">
            <p className="text-zinc-500 font-medium">Sua nota para este passeio:</p>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1 transition-transform hover:scale-110"
                >
                  <Star 
                    className={`w-8 h-8 ${star <= rating ? 'text-yellow-500 fill-yellow-500' : 'text-zinc-200'}`} 
                  />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-zinc-700 mb-2">Comentário (opcional)</label>
            <textarea
              className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-blue-500 outline-none"
              rows={4}
              placeholder="Conte como foi sua experiência..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            ></textarea>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 text-white py-4 rounded-xl font-bold hover:bg-blue-700 transition-all shadow-md disabled:opacity-50"
          >
            {loading ? 'Enviando...' : 'Publicar Avaliação'}
          </button>
        </form>
      </motion.div>
    </div>
  );
};

const VoucherModal = ({ booking, onClose }: { booking: any, onClose: () => void }) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const voucherCode = `TG-BR-${booking.id.toString().padStart(6, '0')}`;

  return (
    <div 
      onClick={onClose}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
    >
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-md rounded-3xl border border-zinc-100 shadow-2xl overflow-hidden relative"
      >
        <button 
          onClick={onClose} 
          title="Fechar (Esc)"
          className="absolute top-4 right-4 p-2 hover:bg-zinc-100 rounded-full text-zinc-400 hover:text-zinc-600 transition-colors z-10"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Voucher Header */}
        <div className="bg-gradient-to-br from-blue-600 to-indigo-700 p-6 text-white text-center relative overflow-hidden">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Compass className="w-6 h-6 text-blue-200" />
            <span className="font-black text-lg tracking-wider">travelSguide</span>
          </div>
          <div className="inline-block px-3 py-1 bg-emerald-500/30 border border-emerald-300/40 rounded-full text-[11px] font-bold uppercase tracking-widest text-emerald-200 mb-1">
            ✓ Voucher Confirmado & Quitado
          </div>
          <h3 className="text-xl font-bold">{booking.tour_title}</h3>
          <p className="text-blue-100 text-xs mt-1 flex items-center justify-center gap-1">
            <MapPin className="w-3.5 h-3.5" /> {booking.tour_location}
          </p>
        </div>

        {/* Voucher Body */}
        <div className="p-6 space-y-5 text-center">
          <div className="bg-zinc-50 p-4 rounded-2xl border border-zinc-100 space-y-3">
            <div className="bg-white p-3 rounded-xl shadow-xs inline-block mx-auto border border-zinc-100">
              <QRCodeSVG value={`https://travelsguide.com/voucher/${booking.id}?code=${voucherCode}`} size={130} />
            </div>
            <div>
              <p className="text-[11px] text-zinc-400 font-bold uppercase tracking-widest">Código do Voucher</p>
              <code className="text-base font-black text-zinc-900 tracking-wider">{voucherCode}</code>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-left text-xs bg-zinc-50/70 p-4 rounded-2xl border border-zinc-100">
            <div>
              <span className="text-zinc-400 block font-medium">Data e Horário</span>
              <strong className="text-zinc-800 font-bold">
                {booking.tour_date ? new Date(booking.tour_date + 'T00:00:00').toLocaleDateString('pt-BR') : 'Data a confirmar'}
                {booking.tour_time ? ` às ${booking.tour_time}` : ''}
              </strong>
            </div>
            <div>
              <span className="text-zinc-400 block font-medium">Valor Pago (Pix)</span>
              <strong className="text-emerald-600 font-bold">
                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(booking.amount)}
              </strong>
            </div>
            <div>
              <span className="text-zinc-400 block font-medium">Viajante</span>
              <strong className="text-zinc-800 font-bold truncate block">{booking.traveler_name}</strong>
            </div>
            <div>
              <span className="text-zinc-400 block font-medium">Guia Credenciado</span>
              <strong className="text-zinc-800 font-bold truncate block">{booking.guide_name}</strong>
            </div>
          </div>

          <div className="text-[11px] text-zinc-500 bg-blue-50/60 p-3 rounded-xl border border-blue-100/80 leading-relaxed text-left">
            💡 <strong>Apresentação no dia:</strong> Apresente este QR Code ou código do voucher diretamente ao guia {booking.guide_name} no ponto de encontro.
          </div>

          <button 
            onClick={onClose}
            className="w-full bg-zinc-900 text-white py-3.5 rounded-2xl font-bold text-sm hover:bg-zinc-800 transition-all shadow-md"
          >
            Fechar Voucher
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const PendingPixModal = ({ booking, onClose, onPaymentUpdated }: { booking: any, onClose: () => void, onPaymentUpdated: () => void }) => {
  const [pixCopied, setPixCopied] = useState(false);
  const [receipt, setReceipt] = useState(booking.receipt_info || '');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const pixKey = booking.guide_pix_key?.trim() || "(48) 99659-7742";
  const pixPayload = `00020101021226850014br.gov.bcb.pix0136${pixKey.replace(/\D/g, '') || pixKey}520400005303986540${booking.amount.toFixed(2)}5802BR5912travelSguide6009SAO PAULO62070503***6304`;

  const copyPixKey = () => {
    navigator.clipboard.writeText(pixKey);
    setPixCopied(true);
    setTimeout(() => setPixCopied(false), 2000);
  };

  const handleUpdatePayment = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/bookings/${booking.id}/confirm-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receipt_info: receipt })
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const emailMsg = data?.email_notification?.message ? `\n${data.email_notification.message}` : '';
        alert(`Informações de pagamento atualizadas com sucesso! O status será atualizado após validação.${emailMsg}`);
        onPaymentUpdated();
        onClose();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div 
      onClick={onClose}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
    >
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-md rounded-3xl border border-zinc-100 shadow-2xl p-6 space-y-4 text-center relative max-h-[90vh] overflow-y-auto"
      >
        <button 
          onClick={onClose} 
          title="Fechar (Esc)"
          className="absolute top-4 right-4 p-2 hover:bg-zinc-100 rounded-full text-zinc-400 hover:text-zinc-600 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-2xl flex items-center justify-center mx-auto">
          <CreditCard className="w-6 h-6" />
        </div>

        <div>
          <h3 className="text-lg font-bold text-zinc-900">Aguardando Pagamento Pix</h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            O passeio só é confirmado após a identificação da transferência.
          </p>
          {booking.tour_date && (
            <p className="text-xs text-blue-600 font-semibold mt-1">
              Agendado para: {new Date(booking.tour_date + 'T00:00:00').toLocaleDateString('pt-BR')}
              {booking.tour_time ? ` às ${booking.tour_time}` : ''}
            </p>
          )}
        </div>

        <div className="bg-zinc-50 p-4 rounded-2xl border border-zinc-100 space-y-3">
          <div className="text-sm font-bold text-zinc-900">
            Valor a Pagar: <span className="text-emerald-600 font-black">R$ {booking.amount.toFixed(2)}</span>
          </div>
          <div className="bg-white p-3 rounded-xl shadow-xs inline-block mx-auto border border-zinc-100">
            <QRCodeSVG value={pixPayload} size={130} />
          </div>
          <div className="space-y-1 text-left">
            <p className="text-[11px] text-zinc-500 font-medium">
              {booking.guide_pix_key ? `Chave Pix do Guia (${booking.guide_name}):` : 'Chave Pix (Celular):'}
            </p>
            <div className="flex items-center gap-2 bg-white p-2.5 rounded-xl border border-zinc-100">
              <code className="text-xs font-bold text-zinc-900 flex-1 truncate">{pixKey}</code>
              <button 
                type="button"
                onClick={copyPixKey}
                className="px-2.5 py-1 text-xs font-bold rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors flex items-center gap-1 flex-shrink-0"
              >
                {pixCopied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {pixCopied ? 'Copiado!' : 'Copiar'}
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-2 text-left">
          <label className="block text-xs font-bold text-zinc-700">
            Identificação / Titular do Pix:
          </label>
          <input 
            type="text"
            placeholder="Nome no comprovante ou ID Pix"
            value={receipt}
            onChange={(e) => setReceipt(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-zinc-200 rounded-xl focus:outline-none focus:border-blue-600"
          />
        </div>

        <div className="space-y-2 pt-2">
          <button 
            onClick={handleUpdatePayment}
            disabled={loading}
            className="w-full bg-blue-600 text-white py-3.5 rounded-2xl font-bold text-sm hover:bg-blue-700 transition-all shadow-md disabled:opacity-50"
          >
            {loading ? 'Atualizando...' : 'Confirmar Envio do Pix'}
          </button>
          <button 
            onClick={onClose}
            className="w-full py-2.5 text-xs text-zinc-500 font-bold hover:text-zinc-800"
          >
            Fechar
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const MyBookings = ({ user, onOpenChat }: { user: User; onOpenChat?: (contact: any, tour: any) => void; }) => {
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewingTourId, setReviewingTourId] = useState<number | null>(null);
  const [selectedVoucherBooking, setSelectedVoucherBooking] = useState<any | null>(null);
  const [selectedPendingBooking, setSelectedPendingBooking] = useState<any | null>(null);
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const status = queryParams.get('status');

  const fetchBookings = useCallback(() => {
    fetch(`/api/bookings?traveler_id=${user.id}`)
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          setBookings(data);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [user.id]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  const getStatusLabel = (booking: any) => {
    if (booking.status === 'canceled') return 'Cancelada';
    if (booking.status === 'authorized') return 'Confirmada';
    const tourDate = new Date(booking.tour_date || booking.created_at);
    const now = new Date();
    if (tourDate > now) return 'Pendente';
    return 'Ocorrida';
  };

  if (loading) return <div className="text-center py-20 font-medium text-zinc-500">Carregando suas reservas...</div>;

  return (
    <div className="max-w-7xl mx-auto px-4 py-12">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-10">
        <div>
          <h2 className="text-4xl font-bold text-zinc-900">Minhas Reservas</h2>
          <p className="text-zinc-500 text-sm mt-1">Acompanhe suas solicitações, confirmações e vouchers de passeio.</p>
        </div>
        <Link 
          to="/tours" 
          className="px-5 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition-all shadow-sm flex items-center gap-2"
        >
          <Compass className="w-4 h-4" /> Explorar Novos Passeios
        </Link>
      </div>
      
      {status === 'success' && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 p-4 bg-green-50 border border-green-200 text-green-700 rounded-2xl flex items-center gap-3"
        >
          <CheckCircle2 className="w-5 h-5" />
          <p className="font-bold">Pagamento identificado! Sua reserva está confirmada.</p>
        </motion.div>
      )}

      {status === 'failure' && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 p-4 bg-red-50 border border-red-200 text-red-700 rounded-2xl flex items-center gap-3"
        >
          <X className="w-5 h-5" />
          <p className="font-bold">Houve um erro no pagamento. Por favor, tente novamente.</p>
        </motion.div>
      )}

      {bookings.length === 0 ? (
        <div className="text-center py-20 bg-zinc-50 rounded-3xl border-2 border-dashed border-zinc-200 space-y-4">
          <Calendar className="w-12 h-12 text-zinc-300 mx-auto" />
          <div>
            <p className="text-zinc-700 text-lg font-bold">Você ainda não tem nenhuma reserva.</p>
            <p className="text-zinc-400 text-sm mt-1">Escolha um passeio em Santa Catarina e faça sua reserva via Pix.</p>
          </div>
          <Link to="/tours" className="inline-block px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl transition-all shadow-md text-sm">
            Ver Passeios Disponíveis
          </Link>
        </div>
      ) : (
        <div className="grid gap-6">
          {bookings.map((booking) => {
            const currentStatus = getStatusLabel(booking);

            return (
              <motion.div 
                key={booking.id}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white p-6 rounded-3xl shadow-lg border border-zinc-100 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6"
              >
                <div className="flex items-start sm:items-center gap-5 w-full lg:w-auto">
                  <div className="w-20 h-20 rounded-2xl overflow-hidden bg-zinc-100 flex-shrink-0 shadow-xs">
                    <img 
                      src={getPrimaryTourPhoto(booking.tour_image_url, booking.tour_id, booking.tour_location, booking.tour_title)} 
                      alt={booking.tour_title} 
                      className="w-full h-full object-cover" 
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (!img.dataset.fallbackApplied) {
                          img.dataset.fallbackApplied = '1';
                          img.src = DEFAULT_TOUR_FALLBACK_PHOTO;
                        }
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-xl font-bold text-zinc-900 leading-tight">{booking.tour_title}</h3>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-zinc-500 text-xs mt-1">
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-blue-600" /> {booking.tour_location}
                      </span>
                      <span className="flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-zinc-400" /> Guia: {booking.guide_name}
                      </span>
                      {booking.tour_date && (
                        <span className="flex items-center gap-1 text-zinc-700 font-semibold">
                          <Calendar className="w-3.5 h-3.5 text-indigo-600" /> {new Date(booking.tour_date + 'T00:00:00').toLocaleDateString('pt-BR')}
                        </span>
                      )}
                      {booking.tour_time && (
                        <span className="flex items-center gap-1 text-zinc-700 font-semibold">
                          <Clock className="w-3.5 h-3.5 text-blue-600" /> {booking.tour_time}
                        </span>
                      )}
                    </div>

                    {currentStatus === 'Pendente' && (
                      <div className="text-[11px] text-amber-700 bg-amber-50 px-3 py-1 rounded-xl border border-amber-200/60 inline-flex items-center gap-1.5 mt-2">
                        <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                        <span>O passeio só é confirmado após a conferência do Pix.</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap lg:flex-col items-start lg:items-end justify-between w-full lg:w-auto gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-zinc-100">
                  <div className="flex items-center gap-2">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                      currentStatus === 'Ocorrida' ? 'bg-blue-100 text-blue-700' : 
                      currentStatus === 'Confirmada' ? 'bg-emerald-100 text-emerald-700' :
                      currentStatus === 'Cancelada' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {currentStatus === 'Pendente' ? 'Aguardando Validação Pix' : currentStatus}
                    </span>
                    <span className="text-xl font-black text-zinc-900">
                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(booking.amount)}
                    </span>
                  </div>

                  {/* Actions based on payment status */}
                  <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
                    <button 
                      type="button"
                      onClick={() => onOpenChat?.({
                        id: booking.guide_id,
                        name: booking.guide_name,
                        role: 'guide'
                      }, {
                        id: booking.tour_id,
                        title: booking.tour_title
                      })}
                      className="px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                      title="Conversar com o guia sobre esta reserva"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                      <span>Chat Guia</span>
                    </button>

                    {currentStatus === 'Confirmada' && (
                      <button 
                        onClick={() => setSelectedVoucherBooking(booking)}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-sm flex items-center gap-1.5 transition-all active:scale-95"
                      >
                        <CheckCircle2 className="w-4 h-4" /> Ver Voucher Oficial
                      </button>
                    )}

                    {currentStatus === 'Pendente' && (
                      <button 
                        onClick={() => setSelectedPendingBooking(booking)}
                        className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl font-bold text-xs shadow-sm flex items-center gap-1.5 transition-all active:scale-95"
                      >
                        <CreditCard className="w-4 h-4 text-emerald-400" /> Ver Dados do Pix
                      </button>
                    )}
                    
                    {currentStatus === 'Ocorrida' && (
                      <button 
                        onClick={() => setReviewingTourId(booking.tour_id)}
                        className="px-4 py-2 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-xl font-bold text-xs flex items-center gap-1 transition-all"
                      >
                        <Star className="w-4 h-4" /> Avaliar Passeio
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {selectedVoucherBooking && (
        <VoucherModal 
          booking={selectedVoucherBooking} 
          onClose={() => setSelectedVoucherBooking(null)} 
        />
      )}

      {selectedPendingBooking && (
        <PendingPixModal 
          booking={selectedPendingBooking} 
          onClose={() => setSelectedPendingBooking(null)}
          onPaymentUpdated={fetchBookings}
        />
      )}

      {reviewingTourId && (
        <ReviewModal 
          tourId={reviewingTourId} 
          travelerId={user.id} 
          onClose={() => setReviewingTourId(null)} 
          onSuccess={() => {
            alert('Obrigado pela sua avaliação!');
            fetchBookings();
          }}
        />
      )}
    </div>
  );
};

const VerificationModal = ({ userId, onClose, onSuccess }: { userId: number, onClose: () => void, onSuccess: () => void }) => {
  const [docs, setDocs] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docs.trim()) return alert('Por favor, descreva os documentos ou anexe links.');
    
    setLoading(true);
    try {
      const res = await fetch('/api/verify/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, docs })
      });
      if (res.ok) {
        onSuccess();
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden"
      >
        <div className="p-8 md:p-12">
          <div className="flex justify-between items-center mb-8">
            <h2 className="text-3xl font-black text-zinc-900 tracking-tight">Solicitar Verificação</h2>
            <button onClick={onClose} className="p-2 hover:bg-zinc-100 rounded-full transition-colors">
              <X className="w-6 h-6" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-widest text-zinc-400">Documentação</label>
              <textarea 
                className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-3xl py-4 px-6 text-zinc-900 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all min-h-[150px]"
                placeholder="Descreva seus documentos (RG, CPF, Certificados) ou cole links para arquivos (Google Drive, Dropbox, etc.)"
                value={docs}
                onChange={(e) => setDocs(e.target.value)}
              />
              <p className="text-[10px] text-zinc-400 leading-relaxed">
                Para obter o selo de verificação, precisamos validar sua identidade e experiência. 
                Seus dados serão tratados com total confidencialidade por nossa equipe de moderação.
              </p>
            </div>

            <button 
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 text-white py-5 rounded-3xl font-black text-lg hover:bg-blue-700 transition-all shadow-xl shadow-blue-600/20 flex items-center justify-center gap-3 disabled:opacity-50"
            >
              {loading ? 'Enviando...' : (
                <>
                  <ShieldCheck className="w-6 h-6" /> Enviar para Análise
                </>
              )}
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
};

const PRESET_LOCATIONS = [
  "Florianópolis, SC",
  "Balneário Camboriú, SC",
  "Bombinhas, SC",
  "Blumenau, SC",
  "Urubici, SC",
  "Guarda do Embaú, SC",
  "Praia do Rosa / Imbituba, SC",
  "Porto Belo, SC",
  "Penha (Beto Carrero), SC"
];

const PRESET_PHOTOS = [
  {
    category: "Florianópolis, SC",
    title: "Ponte Hercílio Luz Iluminada",
    url: "/uploads/florianopolis_ponte_hercilio.jpg"
  },
  {
    category: "Florianópolis, SC",
    title: "Centro Histórico & Praça XV",
    url: "/uploads/florianopolis_centro_historico.jpg"
  },
  {
    category: "Florianópolis, SC",
    title: "Mercado Público de Florianópolis",
    url: "/uploads/mercado_publico_arquitetura.jpg"
  },
  {
    category: "Florianópolis, SC",
    title: "Ilha do Campeche / Praia Paradisíaca",
    url: "/uploads/praia_aguas_cristalinas.jpg"
  },
  {
    category: "Litoral Catarinense",
    title: "Morro do Macaco / Mirante & Trilha",
    url: "/uploads/trilha_montanha.jpg"
  },
  {
    category: "Litoral Catarinense",
    title: "Balneário Camboriú / Orla Central",
    url: "/uploads/balneario_camboriu_orla.jpg"
  },
  {
    category: "Litoral Catarinense",
    title: "Passeio de Escuna & Náutica",
    url: "/uploads/lagoa_barco_passeio.jpg"
  },
  {
    category: "Serra & Ecoturismo",
    title: "Cachoeiras & Ecoturismo",
    url: "/uploads/cachoeira_natureza.jpg"
  },
  {
    category: "Serra & Ecoturismo",
    title: "Serra Catarinense & Mirantes",
    url: "/uploads/serra_por_do_sol.jpg"
  },
  {
    category: "Serra & Ecoturismo",
    title: "Pedra do Baú / Montanhismo",
    url: "/uploads/pedra_bau_pico.jpg"
  },
  {
    category: "Destinos Históricos",
    title: "Centro Histórico & Arquitetura Colonial",
    url: "/uploads/rio_cristo_vista.jpg"
  },
  {
    category: "Destinos Históricos",
    title: "Pelourinho & Patrimônio Cultural",
    url: "/uploads/salvador_pelourinho.jpg"
  }
];

const TourFormModal = ({ 
  guideId, 
  tourToEdit, 
  onClose, 
  onSuccess 
}: { 
  guideId: number; 
  tourToEdit?: Tour | null; 
  onClose: () => void; 
  onSuccess: () => void; 
}) => {
  const isEditing = !!tourToEdit;
  const initialPhotos = tourToEdit?.image_url || `${PRESET_PHOTOS[0].url},${PRESET_PHOTOS[1].url},${PRESET_PHOTOS[2].url}`;
  
  const [formData, setFormData] = useState({
    title: tourToEdit?.title || '',
    description: tourToEdit?.description || '',
    price: tourToEdit?.price ? String(tourToEdit.price) : '',
    location: tourToEdit?.location || '',
    address: (tourToEdit as any)?.address || '',
    available_dates: tourToEdit?.available_dates || '',
    image_url: initialPhotos
  });
  
  const [singleDateInput, setSingleDateInput] = useState('');
  const [customPhotoInput, setCustomPhotoInput] = useState('');
  const [uploadingFormPhoto, setUploadingFormPhoto] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'info' | 'photos' | 'dates'>('info');

  const formFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Parse photos of the place for cover
  const photosArray = formData.image_url
    ? formData.image_url.split(',').map(u => u.trim()).filter(Boolean)
    : [];

  const handleFormFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingFormPhoto(true);
    try {
      const uploadedUrls: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.type.startsWith('image/')) continue;
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });

        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            base64,
            filename: file.name,
            mimeType: file.type
          })
        });
        if (res.ok) {
          const data = await res.json();
          uploadedUrls.push(data.url);
        }
      }

      if (uploadedUrls.length > 0) {
        const updated = [...photosArray, ...uploadedUrls].join(',');
        setFormData(prev => ({ ...prev, image_url: updated }));
      }
    } catch (err) {
      console.error(err);
      alert('Erro ao enviar imagem.');
    } finally {
      setUploadingFormPhoto(false);
      if (formFileInputRef.current) formFileInputRef.current.value = '';
    }
  };

  const handleAddCustomPhoto = () => {
    if (!customPhotoInput.trim()) return;
    const url = customPhotoInput.trim();
    if (!photosArray.includes(url)) {
      const updated = [...photosArray, url].join(',');
      setFormData(prev => ({ ...prev, image_url: updated }));
    }
    setCustomPhotoInput('');
  };

  const handleTogglePresetPhoto = (url: string) => {
    if (photosArray.includes(url)) {
      if (photosArray.length <= 1) {
        alert('O passeio deve ter pelo menos uma foto do lugar na capa.');
        return;
      }
      const updated = photosArray.filter(u => u !== url).join(',');
      setFormData(prev => ({ ...prev, image_url: updated }));
    } else {
      const updated = [...photosArray, url].join(',');
      setFormData(prev => ({ ...prev, image_url: updated }));
    }
  };

  const handleRemovePhoto = (index: number) => {
    if (photosArray.length <= 1) {
      alert('O passeio deve ter pelo menos uma foto do lugar na capa.');
      return;
    }
    const updated = photosArray.filter((_, idx) => idx !== index).join(',');
    setFormData(prev => ({ ...prev, image_url: updated }));
  };

  const handleSetPrimaryPhoto = (index: number) => {
    if (index === 0) return;
    const target = photosArray[index];
    const rest = photosArray.filter((_, idx) => idx !== index);
    const updated = [target, ...rest].join(',');
    setFormData(prev => ({ ...prev, image_url: updated }));
  };

  // Parse available dates array
  const datesArray = formData.available_dates
    ? formData.available_dates.split(',').map(d => d.trim()).filter(Boolean)
    : [];

  const handleAddDate = (dateStr: string) => {
    if (!dateStr) return;
    if (!datesArray.includes(dateStr)) {
      const updated = [...datesArray, dateStr].sort().join(',');
      setFormData(prev => ({ ...prev, available_dates: updated }));
    }
    setSingleDateInput('');
  };

  const handleRemoveDate = (dateStr: string) => {
    const updated = datesArray.filter(d => d !== dateStr).join(',');
    setFormData(prev => ({ ...prev, available_dates: updated }));
  };

  const handleApplyQuickDates = (type: 'next7' | 'weekends' | 'nextMonth') => {
    const now = new Date();
    const result: string[] = [];

    if (type === 'next7') {
      for (let i = 1; i <= 7; i++) {
        const d = new Date(now);
        d.setDate(now.getDate() + i);
        result.push(d.toISOString().split('T')[0]);
      }
    } else if (type === 'weekends') {
      let count = 0;
      let d = new Date(now);
      while (count < 8) {
        d.setDate(d.getDate() + 1);
        const day = d.getDay();
        if (day === 0 || day === 6) { // Sunday or Saturday
          result.push(d.toISOString().split('T')[0]);
          count++;
        }
      }
    } else if (type === 'nextMonth') {
      for (let i = 1; i <= 30; i += 2) {
        const d = new Date(now);
        d.setDate(now.getDate() + i);
        result.push(d.toISOString().split('T')[0]);
      }
    }

    const merged = Array.from(new Set([...datesArray, ...result])).sort().join(',');
    setFormData(prev => ({ ...prev, available_dates: merged }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      alert('Por favor, informe o título do passeio.');
      return;
    }
    if (!formData.location.trim()) {
      alert('Por favor, informe a localização do passeio.');
      return;
    }
    if (!formData.price || isNaN(Number(formData.price)) || Number(formData.price) <= 0) {
      alert('Por favor, insira um preço válido maior que zero.');
      return;
    }

    // Default dates if empty
    let finalDates = formData.available_dates;
    if (!finalDates.trim()) {
      const now = new Date();
      const defaultList: string[] = [];
      for (let i = 1; i <= 5; i++) {
        const d = new Date(now);
        d.setDate(now.getDate() + i);
        defaultList.push(d.toISOString().split('T')[0]);
      }
      finalDates = defaultList.join(',');
    }

    setLoading(true);
    try {
      const url = isEditing ? `/api/tours/${tourToEdit.id}` : '/api/tours';
      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guide_id: guideId,
          title: formData.title.trim(),
          description: formData.description.trim(),
          price: parseFloat(formData.price),
          location: formData.location.trim(),
          address: formData.address.trim() || formData.location.trim(),
          available_dates: finalDates,
          image_url: formData.image_url.trim()
        })
      });

      if (res.ok) {
        onSuccess();
      } else {
        const errData = await res.json();
        alert(errData.error || 'Erro ao processar o cadastro do passeio.');
      }
    } catch (error) {
      console.error(error);
      alert('Erro de conexão ao salvar passeio.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div 
      onClick={onClose}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
    >
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-3xl rounded-[2rem] overflow-hidden shadow-2xl border border-zinc-100 max-h-[92vh] flex flex-col"
      >
        {/* Header */}
        <div className="p-6 border-b border-zinc-100 flex items-center justify-between bg-zinc-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600/10 text-blue-600 flex items-center justify-center">
              {isEditing ? <Edit3 className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-xl font-black text-zinc-900">
                {isEditing ? 'Editar Passeio' : 'Cadastrar Novo Passeio'}
              </h3>
              <p className="text-xs text-zinc-500">
                {isEditing ? 'Atualize as informações do seu roteiro.' : 'Adicione um novo roteiro para viajantes de todo o mundo.'}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            title="Fechar (Esc)"
            className="p-2 hover:bg-zinc-200/60 rounded-full transition-colors text-zinc-400 hover:text-zinc-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-zinc-100 bg-zinc-50/30 px-6 gap-2 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab('info')}
            className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 flex items-center gap-2 ${
              activeTab === 'info'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-zinc-400 hover:text-zinc-700'
            }`}
          >
            <Tag className="w-4 h-4" /> Informações Principais
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('photos')}
            className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 flex items-center gap-2 ${
              activeTab === 'photos'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-zinc-400 hover:text-zinc-700'
            }`}
          >
            <Camera className="w-4 h-4" /> Fotos do Lugar na Capa ({photosArray.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('dates')}
            className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 flex items-center gap-2 ${
              activeTab === 'dates'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-zinc-400 hover:text-zinc-700'
            }`}
          >
            <Calendar className="w-4 h-4" /> Datas Disponíveis ({datesArray.length})
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 md:p-8 space-y-6 overflow-y-auto flex-1">
          {activeTab === 'info' && (
            <div className="space-y-6">
              {/* Title */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-700 flex items-center justify-between">
                  <span>Título do Passeio <span className="text-red-500">*</span></span>
                  <span className="text-[11px] text-zinc-400 font-normal">Ex: Trilha + Pôr do Sol no Morro do Macaco</span>
                </label>
                <input 
                  required
                  type="text"
                  placeholder="Nome marcante e atrativo para seu passeio"
                  className="w-full px-4 py-3.5 rounded-2xl border-2 border-zinc-200 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all text-sm font-medium"
                  value={formData.title}
                  onChange={e => setFormData({ ...formData, title: e.target.value })}
                />
              </div>

              {/* Location & Quick Presets */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-700 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-blue-600" />
                  Localização / Cidade <span className="text-red-500">*</span>
                </label>
                <input 
                  required
                  type="text"
                  placeholder="Ex: Florianópolis, SC ou Balneário Camboriú, SC"
                  className="w-full px-4 py-3.5 rounded-2xl border-2 border-zinc-200 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all text-sm font-medium"
                  value={formData.location}
                  onChange={e => setFormData({ ...formData, location: e.target.value })}
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="text-[11px] text-zinc-400 font-bold uppercase tracking-wider self-center mr-1">Sugestões:</span>
                  {PRESET_LOCATIONS.map(loc => (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => setFormData({ ...formData, location: loc })}
                      className={`text-xs px-2.5 py-1 rounded-xl font-medium transition-all ${
                        formData.location === loc
                          ? 'bg-blue-600 text-white font-bold'
                          : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {loc.replace(', SC', '')}
                    </button>
                  ))}
                </div>
              </div>

              {/* Exact Address / Meeting Point for Google Maps */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-700 flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5 text-blue-600" />
                  Endereço / Ponto de Encontro no Google Maps (Opcional)
                </label>
                <input 
                  type="text"
                  placeholder="Ex: Praça XV de Novembro, Centro Histórico, Florianópolis - SC"
                  className="w-full px-4 py-3.5 rounded-2xl border-2 border-zinc-200 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all text-sm font-medium"
                  value={formData.address}
                  onChange={e => setFormData({ ...formData, address: e.target.value })}
                />
                <p className="text-[11px] text-zinc-400">
                  Informe o endereço completo para que os visitantes possam visualizar o local turístico no mapa e traçar rotas de origem e destino até lá.
                </p>
              </div>

              {/* Price & Duration */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-700 flex items-center gap-1">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                    Preço por Viajante (R$) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-zinc-400">R$</span>
                    <input 
                      required
                      type="number"
                      step="0.01"
                      min="1"
                      placeholder="150.00"
                      className="w-full pl-12 pr-4 py-3.5 rounded-2xl border-2 border-zinc-200 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all text-sm font-bold text-zinc-900"
                      value={formData.price}
                      onChange={e => setFormData({ ...formData, price: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-2 bg-zinc-50 p-3 rounded-2xl border border-zinc-100 flex flex-col justify-center">
                  <span className="text-xs font-bold text-zinc-600">💡 Dica de Precificação</span>
                  <p className="text-[11px] text-zinc-500 leading-snug">
                    Passeios de meio período variam entre R$ 120 a R$ 250. Roteiros de dia inteiro com barco costumam variar de R$ 250 a R$ 450.
                  </p>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                  Descrição Completa do Passeio & O que está incluso
                </label>
                <textarea 
                  required
                  rows={4}
                  placeholder="Descreva os principais atrativos, o ponto de encontro, o que levar (água, protetor) e o que está incluso (ex: Guia Cadastur, seguro, fotos, colete)..."
                  className="w-full px-4 py-3 rounded-2xl border-2 border-zinc-200 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all resize-none text-sm"
                  value={formData.description}
                  onChange={e => setFormData({ ...formData, description: e.target.value })}
                />
              </div>
            </div>
          )}

          {activeTab === 'photos' && (
            <div className="space-y-6">
              {/* Cover Live Preview with Place Photos Carousel */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-700 flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-blue-600" />
                    Pré-visualização da Capa do Passeio
                  </label>
                  <span className="text-[11px] text-blue-600 font-bold bg-blue-50 px-2.5 py-0.5 rounded-full">
                    {photosArray.length} {photosArray.length === 1 ? 'foto do lugar' : 'fotos do lugar'}
                  </span>
                </div>

                <div className="rounded-2xl border border-zinc-200 overflow-hidden bg-zinc-900 shadow-md">
                  <div className="h-56 relative overflow-hidden">
                    <TourCoverCarousel
                      photos={photosArray}
                      title={formData.title || "Passeio Turístico"}
                      className="w-full h-full"
                      showThumbnails={true}
                    />

                    {formData.price && (
                      <div className="absolute top-4 right-4 bg-white/95 backdrop-blur-md font-black text-sm px-3.5 py-1.5 rounded-full shadow-md text-blue-600 z-10 pointer-events-none">
                        R$ {parseFloat(formData.price || '0').toFixed(2)}
                      </div>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  💡 Os visitantes poderão navegar pelas fotos do lugar diretamente na capa do card (pelas setas ou bolinhas), além de visualizá-las na página detalhada do passeio.
                </p>
              </div>

              {/* Selected Place Photos Strip */}
              <div className="space-y-2 bg-zinc-50 p-4 rounded-2xl border border-zinc-200">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-700 flex items-center justify-between">
                  <span>Fotos Atuais da Capa ({photosArray.length})</span>
                  <span className="text-[10px] text-zinc-400 font-normal">A primeira foto é a capa principal do card</span>
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                  {photosArray.map((photoUrl, idx) => (
                    <div 
                      key={idx}
                      className="relative rounded-xl overflow-hidden border-2 border-zinc-200 group bg-zinc-100 aspect-video flex flex-col justify-between"
                    >
                      <img 
                        src={photoUrl} 
                        alt={`Foto ${idx + 1}`} 
                        className="w-full h-full object-cover" 
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-90 group-hover:opacity-100 transition-opacity" />
                      
                      {/* Primary badge or make primary */}
                      <div className="absolute top-1.5 left-1.5 z-10">
                        {idx === 0 ? (
                          <span className="bg-blue-600 text-white text-[9px] font-black px-2 py-0.5 rounded-md shadow-xs">
                            ⭐ Capa
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSetPrimaryPhoto(idx)}
                            className="bg-black/60 hover:bg-blue-600 text-white text-[9px] font-bold px-2 py-0.5 rounded-md transition-colors shadow-xs"
                            title="Tornar capa principal"
                          >
                            Tornar Capa
                          </button>
                        )}
                      </div>

                      {/* Remove Button */}
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(idx)}
                        className="absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-full bg-red-600/80 hover:bg-red-600 text-white flex items-center justify-center transition-colors shadow-xs"
                        title="Remover foto da capa"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>

                      <div className="absolute bottom-1 left-2 text-[10px] text-white/90 font-medium truncate pointer-events-none">
                        Foto {idx + 1}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Upload directly from device (PC / Phone / Camera) */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                  Enviar Fotos do Computador ou Celular (Guia):
                </label>
                <div 
                  onClick={() => formFileInputRef.current?.click()}
                  className="border-2 border-dashed border-zinc-200 hover:border-blue-500 bg-zinc-50 hover:bg-blue-50/40 rounded-2xl p-4 text-center cursor-pointer transition-all flex items-center justify-center gap-3"
                >
                  <input
                    ref={formFileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => handleFormFileUpload(e.target.files)}
                  />
                  <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shadow-xs flex-shrink-0">
                    {uploadingFormPhoto ? <Loader2 className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
                  </div>
                  <div className="text-left">
                    <span className="text-xs font-bold text-zinc-800 block">
                      {uploadingFormPhoto ? 'Enviando foto do local...' : 'Clique para selecionar fotos do seu dispositivo ou câmera'}
                    </span>
                    <span className="text-[10px] text-zinc-400">Suporta JPG, PNG, WEBP. As fotos são salvas e exibidas na capa do passeio.</span>
                  </div>
                </div>
              </div>

              {/* Add Custom Photo URL */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-700 flex items-center justify-between">
                  <span>Ou Adicionar Foto por Link URL</span>
                  <span className="text-[11px] text-zinc-400 font-normal">Cole o link de uma imagem do local turístico</span>
                </label>
                <div className="flex gap-2">
                  <input 
                    type="url"
                    placeholder="https://exemplo.com/foto-do-lugar.jpg"
                    className="flex-1 px-4 py-3 rounded-2xl border-2 border-zinc-200 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all text-sm font-medium"
                    value={customPhotoInput}
                    onChange={e => setCustomPhotoInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomPhoto();
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomPhoto}
                    disabled={!customPhotoInput.trim()}
                    className="bg-blue-600 disabled:opacity-40 text-white px-5 py-3 rounded-2xl font-bold text-xs hover:bg-blue-700 transition-all flex items-center gap-1.5 shadow-sm"
                  >
                    <Plus className="w-4 h-4" /> Adicionar à Capa
                  </button>
                </div>
              </div>

              {/* Presets Gallery with Multi-select */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                    Galeria de Fotos dos Pontos Turísticos de Santa Catarina e Brasil:
                  </label>
                  <span className="text-[10px] text-zinc-400">Clique para adicionar ou remover da capa</span>
                </div>
                
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {PRESET_PHOTOS.map((photo, idx) => {
                    const isSelected = photosArray.includes(photo.url);
                    const selectedIndex = photosArray.indexOf(photo.url);

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleTogglePresetPhoto(photo.url)}
                        className={`relative rounded-xl overflow-hidden group text-left border-2 transition-all aspect-video cursor-pointer ${
                          isSelected 
                            ? 'border-blue-600 ring-2 ring-blue-500/30 shadow-sm' 
                            : 'border-transparent hover:border-zinc-300 opacity-80 hover:opacity-100'
                        }`}
                      >
                        <img 
                          src={photo.url} 
                          alt={photo.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent flex flex-col justify-between p-2">
                          <div className="flex items-center justify-between w-full">
                            <span className="text-[9px] font-bold bg-black/60 backdrop-blur-xs text-zinc-200 px-1.5 py-0.5 rounded">
                              {photo.category}
                            </span>
                            {isSelected && (
                              <span className="bg-blue-600 text-white rounded-full p-1 shadow-sm flex items-center justify-center">
                                <Check className="w-3 h-3 stroke-[3]" />
                              </span>
                            )}
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-white leading-tight line-clamp-1 block">
                              {photo.title}
                            </span>
                            {isSelected && (
                              <span className="text-[9px] text-blue-200 font-bold block mt-0.5">
                                {selectedIndex === 0 ? '⭐ Foto de Capa' : `Foto #${selectedIndex + 1}`}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'dates' && (
            <div className="space-y-6">
              {/* Quick apply buttons */}
              <div className="space-y-2 bg-blue-50/50 p-4 rounded-2xl border border-blue-100">
                <span className="text-xs font-bold text-blue-900 block">⚡ Adicionar Datas em Lote:</span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleApplyQuickDates('next7')}
                    className="bg-white hover:bg-blue-600 hover:text-white text-blue-700 text-xs font-bold px-3 py-2 rounded-xl border border-blue-200 transition-all shadow-xs"
                  >
                    + Próximos 7 Dias Consecutivos
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyQuickDates('weekends')}
                    className="bg-white hover:bg-blue-600 hover:text-white text-blue-700 text-xs font-bold px-3 py-2 rounded-xl border border-blue-200 transition-all shadow-xs"
                  >
                    + Próximos 4 Fins de Semana (Sáb/Dom)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyQuickDates('nextMonth')}
                    className="bg-white hover:bg-blue-600 hover:text-white text-blue-700 text-xs font-bold px-3 py-2 rounded-xl border border-blue-200 transition-all shadow-xs"
                  >
                    + Dias Alternados no Próximo Mês
                  </button>
                </div>
              </div>

              {/* Single Date Adder */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                  Adicionar Data Específica
                </label>
                <div className="flex gap-2">
                  <input 
                    type="date"
                    min={new Date().toISOString().split('T')[0]}
                    value={singleDateInput}
                    onChange={e => setSingleDateInput(e.target.value)}
                    className="flex-1 px-4 py-3 rounded-2xl border-2 border-zinc-200 focus:border-blue-600 outline-none text-sm font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddDate(singleDateInput)}
                    disabled={!singleDateInput}
                    className="bg-blue-600 disabled:opacity-40 text-white px-5 py-3 rounded-2xl font-bold text-sm hover:bg-blue-700 transition-all flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Adicionar
                  </button>
                </div>
              </div>

              {/* Selected Dates Grid */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                    Datas Cadastradas ({datesArray.length})
                  </label>
                  {datesArray.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, available_dates: '' })}
                      className="text-xs text-red-500 font-bold hover:underline"
                    >
                      Limpar Todas
                    </button>
                  )}
                </div>

                {datesArray.length === 0 ? (
                  <div className="text-center py-8 bg-zinc-50 rounded-2xl border border-dashed border-zinc-200 text-xs text-zinc-400">
                    Nenhuma data selecionada ainda. Clique nos botões acima ou use o campo de data.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto p-2 bg-zinc-50 rounded-2xl border border-zinc-100">
                    {datesArray.map(dateStr => {
                      const dateObj = new Date(dateStr + 'T00:00:00');
                      const formatted = !isNaN(dateObj.getTime())
                        ? dateObj.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
                        : dateStr;

                      return (
                        <div 
                          key={dateStr}
                          className="bg-white border border-zinc-200 px-3 py-1.5 rounded-xl text-xs font-bold text-zinc-800 flex items-center gap-2 shadow-xs"
                        >
                          <Calendar className="w-3.5 h-3.5 text-blue-600" />
                          <span>{formatted}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveDate(dateStr)}
                            className="text-zinc-400 hover:text-red-500 transition-colors p-0.5"
                            title="Remover data"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex flex-col sm:flex-row justify-between items-center gap-3 pt-4 border-t border-zinc-100">
            <div className="flex gap-2">
              <button 
                type="button"
                onClick={onClose}
                className="px-6 py-3 rounded-2xl font-bold text-sm text-zinc-500 hover:bg-zinc-100 transition-all"
              >
                Cancelar
              </button>
            </div>
            
            <div className="flex items-center gap-2 w-full sm:w-auto">
              {activeTab !== 'info' && (
                <button
                  type="button"
                  onClick={() => setActiveTab(activeTab === 'dates' ? 'photos' : 'info')}
                  className="flex-1 sm:flex-none px-4 py-3 rounded-2xl border border-zinc-200 text-xs font-bold hover:bg-zinc-50"
                >
                  Voltar
                </button>
              )}
              {activeTab !== 'dates' ? (
                <button
                  type="button"
                  onClick={() => setActiveTab(activeTab === 'info' ? 'photos' : 'dates')}
                  className="flex-1 sm:flex-none bg-zinc-900 text-white px-6 py-3 rounded-2xl font-bold text-sm hover:bg-zinc-800 transition-all flex items-center justify-center gap-1.5"
                >
                  Avançar <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button 
                  type="submit"
                  disabled={loading}
                  className="flex-1 sm:flex-none bg-blue-600 text-white px-8 py-3.5 rounded-2xl font-black text-sm hover:bg-blue-700 transition-all shadow-lg shadow-blue-600/20 flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Salvando...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" /> {isEditing ? 'Atualizar Passeio' : 'Publicar Passeio'}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

const DeleteConfirmModal = ({ 
  tour, 
  onClose, 
  onConfirm, 
  loading 
}: { 
  tour: Tour; 
  onClose: () => void; 
  onConfirm: () => void; 
  loading: boolean; 
}) => {
  return (
    <div 
      onClick={onClose}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
    >
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-md rounded-3xl p-6 md:p-8 text-center space-y-5 border border-zinc-100 shadow-2xl"
      >
        <div className="w-16 h-16 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
          <Trash2 className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h3 className="text-xl font-bold text-zinc-900">Excluir este passeio?</h3>
          <p className="text-sm text-zinc-500 leading-relaxed">
            Tem certeza que deseja remover <strong>"{tour.title}"</strong>? Esta ação não poderá ser desfeita.
          </p>
        </div>
        <div className="flex gap-3 pt-2">
          <button 
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-xl font-bold text-sm text-zinc-600 hover:bg-zinc-100 transition-all border border-zinc-200"
          >
            Cancelar
          </button>
          <button 
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="flex-1 bg-red-600 text-white py-3 rounded-xl font-bold text-sm hover:bg-red-700 transition-all shadow-md disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Sim, Excluir'}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const MyTours = ({ 
  user,
  onManagePhotos,
  onUserUpdated,
  onOpenChat
}: { 
  user: User;
  onManagePhotos?: (tour: Tour) => void;
  onUserUpdated?: (updatedUser: User) => void;
  onOpenChat?: (contact: any, tour: any) => void;
}) => {
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState<'tours' | 'bookings' | 'reviews' | 'profile'>('tours');
  const [tours, setTours] = useState<Tour[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [guideReviews, setGuideReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingBookings, setLoadingBookings] = useState(true);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [verificationStatus, setVerificationStatus] = useState(user.verification_status);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [deletingTour, setDeletingTour] = useState<Tour | null>(null);
  const [managingPhotosTour, setManagingPhotosTour] = useState<Tour | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');

  // Guide Profile & Pix form state
  const [profileName, setProfileName] = useState(user.name || '');
  const [profileAvatar, setProfileAvatar] = useState(user.avatar || '');
  const [profileCity, setProfileCity] = useState(user.city || '');
  const [profilePhone, setProfilePhone] = useState(user.phone || '');
  const [profileCadastur, setProfileCadastur] = useState(user.cadastur || '');
  const [profilePixKey, setProfilePixKey] = useState(user.pix_key || '');
  const [profileLanguages, setProfileLanguages] = useState(user.languages || 'Português');
  const [profileSpecialties, setProfileSpecialties] = useState(user.specialties || '');
  const [profileBio, setProfileBio] = useState(user.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchTours = useCallback(() => {
    fetch('/api/tours')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          const myTours = data.filter((t: Tour) => Number(t.guide_id) === Number(user.id));
          setTours(myTours);
        }
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, [user.id]);

  const fetchBookings = useCallback(() => {
    setLoadingBookings(true);
    fetch(`/api/bookings?guide_id=${user.id}`)
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          setBookings(data);
        }
        setLoadingBookings(false);
      })
      .catch(err => {
        console.error(err);
        setLoadingBookings(false);
      });
  }, [user.id]);

  const fetchGuideReviews = useCallback(() => {
    setLoadingReviews(true);
    fetch(`/api/guides/${user.id}/reviews`)
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          setGuideReviews(data);
        }
        setLoadingReviews(false);
      })
      .catch(err => {
        console.error(err);
        setLoadingReviews(false);
      });
  }, [user.id]);

  const fetchGuideUserData = useCallback(() => {
    fetch(`/api/users/${user.id}`)
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data && data.id) {
          setProfileName(data.name || '');
          setProfileAvatar(data.avatar || '');
          setProfileCity(data.city || '');
          setProfilePhone(data.phone || '');
          setProfileCadastur(data.cadastur || '');
          setProfilePixKey(data.pix_key || '');
          setProfileLanguages(data.languages || 'Português');
          setProfileSpecialties(data.specialties || '');
          setProfileBio(data.bio || '');
          setVerificationStatus(data.verification_status);
        }
      })
      .catch(() => {});
  }, [user.id]);

  useEffect(() => {
    fetchTours();
    fetchBookings();
    fetchGuideReviews();
    fetchGuideUserData();
  }, [fetchTours, fetchBookings, fetchGuideReviews, fetchGuideUserData]);

  const handleDeleteTour = async () => {
    if (!deletingTour) return;
    setDeleteLoading(true);
    try {
      const res = await fetch(`/api/tours/${deletingTour.id}?guide_id=${user.id}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setTours(prev => prev.filter(t => t.id !== deletingTour.id));
        setDeletingTour(null);
      } else {
        const errData = await res.json();
        alert(errData.error || 'Erro ao excluir passeio.');
      }
    } catch (e) {
      console.error(e);
      alert('Erro de conexão ao excluir passeio.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleAvatarUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) return;
    setUploadingAvatar(true);
    setProfileFeedback(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64,
          filename: file.name,
          mimeType: file.type
        })
      });
      if (res.ok) {
        const data = await res.json();
        setProfileAvatar(data.url);
      }
    } catch (err) {
      console.error(err);
      setProfileFeedback({ type: 'error', message: 'Erro ao enviar imagem de perfil.' });
    } finally {
      setUploadingAvatar(false);
      if (avatarFileInputRef.current) avatarFileInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileName.trim()) {
      setProfileFeedback({ type: 'error', message: 'Informe seu nome profissional.' });
      return;
    }
    setSavingProfile(true);
    setProfileFeedback(null);
    try {
      const res = await fetch(`/api/users/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profileName.trim(),
          avatar: profileAvatar.trim(),
          city: profileCity.trim(),
          phone: profilePhone.trim(),
          cadastur: profileCadastur.trim(),
          pix_key: profilePixKey.trim(),
          languages: profileLanguages.trim(),
          specialties: profileSpecialties.trim(),
          bio: profileBio.trim(),
        })
      });
      if (res.ok) {
        const updatedUser = await res.json();
        onUserUpdated?.(updatedUser);
        window.dispatchEvent(new CustomEvent('tours-updated'));
        setProfileFeedback({ type: 'success', message: 'Dados do guia e chave Pix salvos com sucesso no Neon PostgreSQL!' });
      } else {
        const err = await res.json();
        setProfileFeedback({ type: 'error', message: err.error || 'Erro ao salvar perfil do guia.' });
      }
    } catch (err) {
      console.error(err);
      setProfileFeedback({ type: 'error', message: 'Erro de conexão ao salvar alterações.' });
    } finally {
      setSavingProfile(false);
    }
  };

  if (loading) return <TourLoadingBuffer message="Carregando painel administrativo do guia..." />;

  const filteredTours = tours.filter(t => 
    t.title.toLowerCase().includes(searchFilter.toLowerCase()) ||
    t.location.toLowerCase().includes(searchFilter.toLowerCase()) ||
    (t.category || '').toLowerCase().includes(searchFilter.toLowerCase())
  );

  const totalGrossRevenue = bookings
    .filter(b => b.status !== 'canceled')
    .reduce((acc, b) => acc + Number(b.amount || 0), 0);

  const ratedTours = tours.filter(t => Number(t.rating) > 0);
  const avgRating = ratedTours.length > 0
    ? ratedTours.reduce((acc, t) => acc + Number(t.rating), 0) / ratedTours.length
    : 0;

  const missingProfileFields = [
    !profilePixKey.trim() && 'Chave Pix',
    !profileCadastur.trim() && 'Cadastur',
    !profileCity.trim() && 'Cidade',
    !profileBio.trim() && 'Biografia',
  ].filter(Boolean) as string[];

  const getBookingStatusLabel = (b: Booking) => {
    if (b.status === 'canceled') return { label: 'Cancelada', tone: 'text-red-700 bg-red-50 border-red-200' };
    if (b.status === 'authorized') return { label: 'Confirmada', tone: 'text-emerald-700 bg-emerald-50 border-emerald-200' };
    return { label: 'Aguardando Validação Pix', tone: 'text-amber-800 bg-amber-50 border-amber-200' };
  };

  return (
    <div className="bg-zinc-50/70 min-h-screen pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-8">
        {/* Top Console Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 pb-6 border-b border-zinc-200">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 mb-1">
              Área Administrativa do Guia
            </p>
            <h2 className="text-3xl font-extrabold text-zinc-900 tracking-tight">
              Painel do Guia · {profileName || user.name}
            </h2>
            <p className="text-zinc-500 text-sm mt-1">
              Gerencie passeios, reservas recebidas, dados públicos, Cadastur e chave Pix para repasses.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to={`/guide/${user.id}`}
              className="px-4 py-2.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 text-zinc-500" /> Perfil Público
            </Link>

            {verificationStatus === 'verified' ? (
              <span className="px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
                <ShieldCheck className="w-4 h-4 text-emerald-600" /> Guia Verificado
              </span>
            ) : verificationStatus === 'pending' ? (
              <span className="px-3.5 py-2.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
                <Clock className="w-4 h-4 text-amber-600" /> Verificação em Análise
              </span>
            ) : (
              <button 
                onClick={() => setShowVerifyModal(true)}
                className="px-4 py-2.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                title="Envie seus documentos para receber mais reservas"
              >
                <Award className="w-4 h-4 text-blue-600" /> Solicitar Selo Verificado
              </button>
            )}

            <button 
              onClick={() => navigate('/cadastrar-passeio')}
              className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Cadastrar Novo Passeio
            </button>
          </div>
        </div>

        {/* Incomplete Guide Profile Alert */}
        {missingProfileFields.length > 0 && activeSection !== 'profile' && (
          <div className="bg-white border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5 sm:mt-0" />
              <div className="text-xs sm:text-sm text-zinc-700">
                <strong className="text-zinc-900">Cadastro do guia incompleto:</strong> falta configurar{' '}
                <span className="font-semibold text-zinc-900">{missingProfileFields.join(', ')}</span>.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('profile')}
              className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-blue-600 text-white text-xs font-bold whitespace-nowrap cursor-pointer self-start sm:self-auto"
            >
              Completar Dados & Pix
            </button>
          </div>
        )}

        {/* 4-Column Flat KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-1">
            <span className="text-xs font-medium text-zinc-500 block">Passeios Ativos</span>
            <p className="text-2xl sm:text-3xl font-extrabold text-zinc-900 tabular-nums">{tours.length}</p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-1">
            <span className="text-xs font-medium text-zinc-500 block">Reservas Recebidas</span>
            <p className="text-2xl sm:text-3xl font-extrabold text-zinc-900 tabular-nums">{bookings.length}</p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-1">
            <span className="text-xs font-medium text-zinc-500 block">Volume de Reservas</span>
            <p className="text-2xl sm:text-3xl font-extrabold text-zinc-900 tabular-nums">
              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalGrossRevenue)}
            </p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-1">
            <span className="text-xs font-medium text-zinc-500 block">Avaliação Média</span>
            <p className="text-2xl sm:text-3xl font-extrabold text-zinc-900 tabular-nums flex items-center gap-1.5">
              {avgRating > 0 ? avgRating.toFixed(1) : '—'}
              <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
            </p>
          </div>
        </div>

        {/* Segmented Navigation Tabs */}
        <div className="flex overflow-x-auto gap-1.5 p-1 bg-zinc-200/70 rounded-xl w-full sm:w-fit">
          <button
            type="button"
            onClick={() => setActiveSection('tours')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeSection === 'tours'
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Compass className="w-4 h-4 text-blue-600" />
            <span>Meus Passeios ({tours.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('bookings')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeSection === 'bookings'
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Receipt className="w-4 h-4 text-blue-600" />
            <span>Reservas Recebidas ({bookings.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('reviews')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeSection === 'reviews'
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Star className="w-4 h-4 text-amber-500" />
            <span>Avaliações Recebidas ({guideReviews.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('profile')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeSection === 'profile'
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Wallet className="w-4 h-4 text-blue-600" />
            <span>Perfil & Pix do Guia</span>
          </button>
        </div>

        {/* TAB 1: MEUS PASSEIOS */}
        {activeSection === 'tours' && (
          <div className="space-y-6">
            {tours.length > 0 && (
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div className="relative max-w-sm w-full">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input 
                    type="text"
                    placeholder="Buscar por título, cidade ou categoria..."
                    value={searchFilter}
                    onChange={e => setSearchFilter(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm focus:border-blue-500 outline-none"
                  />
                </div>
                <span className="text-xs text-zinc-500 font-medium tabular-nums">
                  Exibindo {filteredTours.length} de {tours.length}
                </span>
              </div>
            )}

            {tours.length === 0 ? (
              <div className="text-center py-20 px-6 bg-white rounded-2xl border border-dashed border-zinc-300 max-w-3xl mx-auto space-y-5">
                <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto border border-blue-100">
                  <Compass className="w-8 h-8" />
                </div>
                <div className="space-y-2 max-w-md mx-auto">
                  <h3 className="text-xl font-bold text-zinc-900">Você ainda não tem passeios cadastrados</h3>
                  <p className="text-zinc-500 text-sm leading-relaxed">
                    Crie seu primeiro roteiro turístico com categoria, horários, etapas, fotos do local e rota no mapa.
                  </p>
                </div>
                <button 
                  onClick={() => navigate('/cadastrar-passeio')}
                  className="bg-blue-600 text-white px-6 py-3 rounded-xl font-bold text-sm hover:bg-blue-700 transition-colors inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Cadastrar Meu Primeiro Passeio
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredTours.map(tour => {
                  const dates = tour.available_dates ? tour.available_dates.split(',').filter(Boolean) : [];
                  const times = tour.available_times ? tour.available_times.split(',').filter(Boolean) : [];

                  return (
                    <div 
                      key={tour.id}
                      className="bg-white rounded-2xl overflow-hidden border border-zinc-200 flex flex-col justify-between transition-colors hover:border-zinc-300"
                    >
                      <div>
                        <div className="h-48 overflow-hidden relative bg-zinc-100">
                          <TourCoverCarousel
                            photos={getTourPhotosList(tour.image_url, tour.id, tour.location, tour.title)}
                            title={tour.title}
                            className="w-full h-full"
                          />
                        </div>

                        <div className="p-5 space-y-3">
                          <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                            <span className="truncate font-semibold text-blue-700">
                              {tour.location}
                              {tour.category ? ` · ${tour.category}` : ''}
                            </span>
                            <span className="font-bold text-zinc-900 tabular-nums whitespace-nowrap">
                              R$ {Number(tour.price).toFixed(2)}
                            </span>
                          </div>

                          <Link
                            to={`/tour/${tour.id}`}
                            className="text-base font-bold text-zinc-900 hover:text-blue-600 leading-snug line-clamp-1 block"
                          >
                            {tour.title}
                          </Link>

                          <p className="text-zinc-500 text-xs line-clamp-2 leading-relaxed">{tour.description}</p>

                          <div className="text-xs text-zinc-600 pt-2 border-t border-zinc-100 space-y-1 tabular-nums">
                            <div className="flex items-center justify-between">
                              <span className="text-zinc-500">Datas · Horários</span>
                              <span className="font-semibold text-zinc-800">
                                {dates.length} datas · {times.length > 0 ? `${times.length} horários` : 'Padrão'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-zinc-500">Duração · Nível</span>
                              <span className="font-semibold text-zinc-800">
                                {tour.duration || 'A definir'} · {tour.difficulty || 'Leve'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="px-5 py-3.5 bg-zinc-50/70 border-t border-zinc-100 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 text-xs font-bold text-zinc-800 tabular-nums">
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                          <span>{tour.rating ? Number(tour.rating).toFixed(1) : 'Novo'}</span>
                          <span className="text-zinc-400 font-normal">({tour.review_count || 0})</span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button 
                            onClick={() => {
                              if (onManagePhotos) onManagePhotos(tour);
                              else setManagingPhotosTour(tour);
                            }}
                            className="px-2.5 py-1.5 bg-white border border-zinc-200 hover:border-blue-400 text-zinc-700 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            title="Gerenciar fotos do local"
                          >
                            <Camera className="w-3.5 h-3.5 text-blue-600" /> Fotos
                          </button>

                          <button 
                            onClick={() => navigate(`/editar-passeio/${tour.id}`)}
                            className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            title="Editar Passeio, Roteiro, Fotos e Rotas"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Editar
                          </button>

                          <button 
                            onClick={() => setDeletingTour(tour)}
                            className="p-1.5 bg-white border border-zinc-200 hover:border-red-300 text-zinc-400 hover:text-red-600 rounded-lg transition-colors cursor-pointer"
                            title="Excluir Passeio"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: RESERVAS RECEBIDAS */}
        {activeSection === 'bookings' && (
          <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-zinc-900">Reservas dos Seus Passeios</h3>
                <p className="text-xs text-zinc-500">
                  Acompanhe viajantes agendados, quantidade de acompanhantes e status do pagamento Pix.
                </p>
              </div>
            </div>

            {loadingBookings ? (
              <div className="p-12 text-center text-sm text-zinc-500">Carregando reservas recebidas...</div>
            ) : bookings.length === 0 ? (
              <div className="p-16 text-center space-y-2">
                <Receipt className="w-10 h-10 text-zinc-300 mx-auto" />
                <p className="text-sm font-semibold text-zinc-700">Nenhuma reserva recebida até o momento.</p>
                <p className="text-xs text-zinc-500">
                  Quando um viajante reservar um dos seus passeios, os detalhes aparecerão aqui.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-zinc-50 border-b border-zinc-200 text-xs uppercase tracking-wider text-zinc-500">
                      <th className="px-5 py-3.5 font-semibold">Passeio</th>
                      <th className="px-5 py-3.5 font-semibold">Viajante</th>
                      <th className="px-5 py-3.5 font-semibold">Data & Hora</th>
                      <th className="px-5 py-3.5 font-semibold">Grupo</th>
                      <th className="px-5 py-3.5 font-semibold">Valor</th>
                      <th className="px-5 py-3.5 font-semibold">Status</th>
                      <th className="px-5 py-3.5 font-semibold text-right">Contato</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {bookings.map((b) => {
                      const statusMeta = getBookingStatusLabel(b);
                      return (
                        <tr key={b.id} className="hover:bg-zinc-50/70">
                          <td className="px-5 py-4">
                            <span className="font-semibold text-zinc-900 block">{b.tour_title}</span>
                            <span className="text-xs text-zinc-500">{b.tour_location}</span>
                          </td>
                          <td className="px-5 py-4">
                            <span className="font-semibold text-zinc-900 block">{b.traveler_name}</span>
                            {b.traveler_email && (
                              <span className="text-xs text-zinc-500 block">{b.traveler_email}</span>
                            )}
                            {b.receipt_info && (
                              <span className="text-[11px] text-zinc-500 block truncate max-w-[200px]" title={b.receipt_info}>
                                Comprovante: {b.receipt_info}
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-4 tabular-nums">
                            <span className="font-medium text-zinc-900 block">
                              {b.tour_date ? new Date(b.tour_date + 'T00:00:00').toLocaleDateString('pt-BR') : '—'}
                            </span>
                            {b.tour_time && (
                              <span className="text-xs text-zinc-500">às {b.tour_time}</span>
                            )}
                          </td>
                          <td className="px-5 py-4 tabular-nums text-xs text-zinc-700">
                            {1 + (b.dependents || 0)} pessoa(s)
                            {(b.dependents || 0) > 0 && (
                              <span className="block text-zinc-400">{b.dependents} acomp.</span>
                            )}
                          </td>
                          <td className="px-5 py-4 tabular-nums">
                            <span className="font-bold text-zinc-900 block">
                              R$ {Number(b.amount).toFixed(2)}
                            </span>
                            <span className="text-[11px] text-zinc-400">
                              Taxa: R$ {Number(b.fee_amount || 0).toFixed(2)}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <span className={`inline-block px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap ${statusMeta.tone}`}>
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <button
                              type="button"
                              onClick={() => onOpenChat?.({
                                id: b.traveler_id,
                                name: b.traveler_name,
                                role: 'traveler'
                              }, {
                                id: b.tour_id,
                                title: b.tour_title
                              })}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-blue-50 hover:border-blue-300 text-zinc-700 hover:text-blue-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" /> Chat
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: AVALIAÇÕES RECEBIDAS */}
        {activeSection === 'reviews' && (
          <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-zinc-900">Avaliações dos Seus Passeios</h3>
                <p className="text-xs text-zinc-500">
                  Feedbacks publicados pelos viajantes nas páginas públicas dos seus roteiros.
                </p>
              </div>
              <span className="text-xs font-semibold text-zinc-600 tabular-nums">
                Total: {guideReviews.length} {guideReviews.length === 1 ? 'avaliação' : 'avaliações'}
              </span>
            </div>

            {loadingReviews ? (
              <div className="p-12 text-center text-sm text-zinc-500">Carregando avaliações...</div>
            ) : guideReviews.length === 0 ? (
              <div className="p-16 text-center space-y-2">
                <Star className="w-10 h-10 text-zinc-300 mx-auto" />
                <p className="text-sm font-semibold text-zinc-700">Nenhuma avaliação recebida ainda.</p>
                <p className="text-xs text-zinc-500">
                  Quando viajantes avaliarem seus passeios na página pública, as notas e comentários aparecerão aqui.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {guideReviews.map((rev) => (
                  <div key={rev.id} className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:bg-zinc-50/60">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-full overflow-hidden bg-blue-100 text-blue-700 font-bold flex items-center justify-center flex-shrink-0 border border-zinc-200">
                        {rev.traveler_avatar ? (
                          <img src={rev.traveler_avatar} alt={rev.traveler_name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          <span>{(rev.traveler_name || 'V').charAt(0).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span className="font-bold text-sm text-zinc-900">{rev.traveler_name || 'Visitante'}</span>
                          <span aria-hidden="true" className="text-zinc-300">·</span>
                          <Link to={`/tour/${rev.tour_id}`} className="text-xs font-semibold text-blue-600 hover:underline truncate">
                            {rev.tour_title}
                          </Link>
                          <span aria-hidden="true" className="text-zinc-300">·</span>
                          <span className="text-xs text-zinc-500 tabular-nums">
                            {rev.created_at ? new Date(rev.created_at).toLocaleDateString('pt-BR') : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3.5 h-3.5 ${s <= Number(rev.rating) ? 'text-amber-500 fill-amber-500' : 'text-zinc-200'}`}
                            />
                          ))}
                          <span className="ml-1.5 text-xs font-bold text-zinc-700 tabular-nums">{Number(rev.rating).toFixed(1)}</span>
                        </div>
                        <p className="text-sm text-zinc-700 leading-relaxed">
                          {rev.comment || 'Sem comentário escrito.'}
                        </p>
                      </div>
                    </div>
                    <Link
                      to={`/tour/${rev.tour_id}`}
                      className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 whitespace-nowrap self-start shrink-0"
                    >
                      Ver no Passeio
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: PERFIL & PIX DO GUIA */}
        {activeSection === 'profile' && (
          <form onSubmit={handleSaveProfile} className="bg-white rounded-2xl border border-zinc-200 p-6 sm:p-8 space-y-6">
            <div className="border-b border-zinc-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-zinc-900">Perfil Profissional & Dados de Repasse Pix</h3>
                <p className="text-xs text-zinc-500 mt-1">
                  Estas informações ficam visíveis na sua página pública de guia e definem a chave Pix usada nas reservas dos seus passeios.
                </p>
              </div>
              <Link
                to={`/guide/${user.id}`}
                className="text-xs font-semibold text-blue-600 hover:underline whitespace-nowrap"
              >
                Abrir Perfil Público →
              </Link>
            </div>

            {profileFeedback && (
              <div className={`p-4 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-2 ${
                profileFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}>
                {profileFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
                )}
                <span>{profileFeedback.message}</span>
              </div>
            )}

            {/* Avatar Row */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-5 p-4 rounded-xl bg-zinc-50 border border-zinc-200/80">
              <div className="w-20 h-20 rounded-full overflow-hidden bg-blue-600 text-white flex items-center justify-center flex-shrink-0 border border-zinc-200">
                {profileAvatar ? (
                  <img
                    src={profileAvatar}
                    alt={profileName}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="text-2xl font-extrabold">{(profileName || 'G').charAt(0).toUpperCase()}</span>
                )}
              </div>
              <div className="flex-1 space-y-2">
                <label className="block text-xs font-bold text-zinc-700">Foto de Perfil do Guia</label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    ref={avatarFileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleAvatarUpload(e.target.files)}
                  />
                  <button
                    type="button"
                    onClick={() => avatarFileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="px-4 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {uploadingAvatar ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>{uploadingAvatar ? 'Enviando...' : 'Enviar Foto'}</span>
                  </button>
                  <input
                    type="url"
                    value={profileAvatar}
                    onChange={(e) => setProfileAvatar(e.target.value)}
                    placeholder="Ou cole a URL da sua foto..."
                    className="flex-1 px-3.5 py-2 rounded-xl border border-zinc-200 bg-white text-xs outline-none focus:border-blue-600"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-zinc-700">
                  Nome Profissional <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-zinc-700">Cidade / Estado de Atuação</label>
                <input
                  type="text"
                  value={profileCity}
                  onChange={(e) => setProfileCity(e.target.value)}
                  placeholder="Ex: Florianópolis, SC"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-zinc-700">Telefone / WhatsApp</label>
                <input
                  type="text"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="(48) 99999-9999"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-zinc-700">Número do Cadastur</label>
                <input
                  type="text"
                  value={profileCadastur}
                  onChange={(e) => setProfileCadastur(e.target.value)}
                  placeholder="Ex: 24.098765.10-1"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-zinc-700">Chave Pix para Recebimento</label>
                <input
                  type="text"
                  value={profilePixKey}
                  onChange={(e) => setProfilePixKey(e.target.value)}
                  placeholder="CPF, E-mail, Celular ou Chave Aleatória"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-zinc-700">Idiomas Falados</label>
                <input
                  type="text"
                  value={profileLanguages}
                  onChange={(e) => setProfileLanguages(e.target.value)}
                  placeholder="Ex: Português, Inglês, Espanhol"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-zinc-700">Especialidades</label>
              <input
                type="text"
                value={profileSpecialties}
                onChange={(e) => setProfileSpecialties(e.target.value)}
                placeholder="Ex: Ecoturismo, Centro Histórico, Gastronomia Regional, Mergulho"
                className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-zinc-700">Biografia / Apresentação Pública</label>
              <textarea
                rows={4}
                value={profileBio}
                onChange={(e) => setProfileBio(e.target.value)}
                placeholder="Conte sua trajetória, certificações, regiões em que atua e o diferencial dos seus roteiros..."
                className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm resize-y"
              />
            </div>

            <div className="flex justify-end pt-2 border-t border-zinc-100">
              <button
                type="submit"
                disabled={savingProfile}
                className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-bold transition-colors flex items-center gap-2 cursor-pointer"
              >
                {savingProfile ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Salvando no Neon...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" /> Salvar Perfil & Chave Pix
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Guide Photo Manager Modal */}
      {managingPhotosTour && (
        <GuidePhotoManagerModal 
          tour={managingPhotosTour}
          onClose={() => setManagingPhotosTour(null)}
          onPhotosUpdated={() => fetchTours()}
        />
      )}

      {/* Verification Modal */}
      {showVerifyModal && (
        <VerificationModal 
          userId={user.id}
          onClose={() => setShowVerifyModal(false)}
          onSuccess={() => {
            setVerificationStatus('pending');
            setShowVerifyModal(false);
            alert('Solicitação de verificação enviada com sucesso! Analisaremos seu perfil.');
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deletingTour && (
        <DeleteConfirmModal 
          tour={deletingTour}
          loading={deleteLoading}
          onClose={() => setDeletingTour(null)}
          onConfirm={handleDeleteTour}
        />
      )}
    </div>
  );
};

type AdminTabId =
  | 'bookings'
  | 'verifications'
  | 'applications'
  | 'guides'
  | 'tours'
  | 'reviews'
  | 'users'
  | 'messages'
  | 'media'
  | 'pages'
  | 'emails'
  | 'smtp_recipients'
  | 'workspace';

const AdminPanel = ({
  user,
  adminToken,
  onAdminTokenRefreshed,
  initialTab = 'bookings',
  gateSource = null,
  onLockGate,
}: {
  user: User;
  adminToken: string | null;
  onAdminTokenRefreshed: (token: string) => void;
  initialTab?: AdminTabId;
  gateSource?: 'env' | 'database' | 'unclaimed' | null;
  onLockGate?: () => void;
}) => {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [verifications, setVerifications] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [guides, setGuides] = useState<any[]>([]);
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [tours, setTours] = useState<Tour[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [emailLogs, setEmailLogs] = useState<any[]>([]);
  const [resendingEmailId, setResendingEmailId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTabId>(initialTab);
  const [sortConfig, setSortConfig] = useState<{ key: keyof Booking | 'status_label'; direction: 'asc' | 'desc' } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [confirmRejectBookingId, setConfirmRejectBookingId] = useState<number | null>(null);
  const [confirmDeleteBookingId, setConfirmDeleteBookingId] = useState<number | null>(null);
  const [confirmDeleteAppId, setConfirmDeleteAppId] = useState<number | null>(null);
  const [confirmDeleteGuideId, setConfirmDeleteGuideId] = useState<number | null>(null);
  const [confirmDeleteTourId, setConfirmDeleteTourId] = useState<number | null>(null);
  const [confirmDeleteReviewId, setConfirmDeleteReviewId] = useState<number | null>(null);
  const [confirmDeleteEmailId, setConfirmDeleteEmailId] = useState<number | null>(null);

  // Edit / Create guide modal state
  const [editingGuide, setEditingGuide] = useState<any | null>(null);
  const [isCreatingGuide, setIsCreatingGuide] = useState(false);
  const [savingGuide, setSavingGuide] = useState(false);

  // Edit / Create booking modal state
  const [bookingModal, setBookingModal] = useState<{
    id?: number;
    tour_id: string;
    traveler_id: string;
    amount: string;
    dependents: string;
    tour_date: string;
    tour_time: string;
    status: string;
    payment_status: string;
    receipt_info: string;
  } | null>(null);
  const [savingBooking, setSavingBooking] = useState(false);

  // Edit / Create guide application modal state
  const [applicationModal, setApplicationModal] = useState<{
    id?: number;
    name: string;
    email: string;
    city: string;
    experience: string;
    status: string;
  } | null>(null);
  const [savingApplication, setSavingApplication] = useState(false);

  // Edit / Create review modal state
  const [reviewModal, setReviewModal] = useState<{
    id?: number;
    tour_id: string;
    traveler_id: string;
    traveler_name: string;
    traveler_avatar: string;
    rating: number;
    comment: string;
  } | null>(null);
  const [savingReview, setSavingReview] = useState(false);

  // Restricted-access lock passcode modal state
  const [isChangeGateModalOpen, setIsChangeGateModalOpen] = useState(false);
  const [adminConfirmPass, setAdminConfirmPass] = useState('');
  const [currentGatePass, setCurrentGatePass] = useState('');
  const [newGatePass, setNewGatePass] = useState('');
  const [confirmNewGatePass, setConfirmNewGatePass] = useState('');
  const [showCurrentGatePass, setShowCurrentGatePass] = useState(false);
  const [showNewGatePass, setShowNewGatePass] = useState(false);
  const [savingGatePass, setSavingGatePass] = useState(false);
  const [gateModalError, setGateModalError] = useState<string | null>(null);

  const authHeaders = useCallback(
    (withJson = false): Record<string, string> => {
      const h: Record<string, string> = {};
      if (withJson) h['Content-Type'] = 'application/json';
      if (adminToken) h['Authorization'] = `Bearer ${adminToken}`;
      return h;
    },
    [adminToken]
  );

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadAllAdminData = useCallback(() => {
    const hdr = adminToken ? { headers: { Authorization: `Bearer ${adminToken}` } } : undefined;
    fetch('/api/admin/bookings', hdr).then(res => res.json()).then(d => Array.isArray(d) && setBookings(d)).catch(() => {});
    fetch('/api/admin/verifications', hdr).then(res => res.json()).then(d => Array.isArray(d) && setVerifications(d)).catch(() => {});
    fetch('/api/admin/guide-applications', hdr).then(res => res.json()).then(d => Array.isArray(d) && setApplications(d)).catch(() => {});
    fetch('/api/admin/guides', hdr).then(res => res.json()).then(d => Array.isArray(d) && setGuides(d)).catch(() => {});
    fetch('/api/admin/users', hdr).then(res => res.json()).then(d => Array.isArray(d) && setAllUsers(d)).catch(() => {});
    fetch('/api/tours').then(res => res.json()).then(d => Array.isArray(d) && setTours(d)).catch(() => {});
    fetch('/api/admin/reviews', hdr).then(res => res.json()).then(d => Array.isArray(d) && setReviews(d)).catch(() => {});
    fetch('/api/admin/email-logs', hdr).then(res => res.json()).then(d => Array.isArray(d) && setEmailLogs(d)).catch(() => {});
  }, [adminToken]);

  useEffect(() => {
    loadAllAdminData();
  }, [loadAllAdminData]);

  const showBanner = useCallback((type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 5000);
  }, []);

  const handleAuthorizeBooking = async (bookingId: number) => {
    try {
      const res = await fetch(`/api/admin/authorize/${bookingId}`, { method: 'POST', headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setBookings(prev => prev.map(b => b.id === bookingId ? { ...b, status: 'authorized', payment_status: 'paid' } : b));
        loadAllAdminData();
        const emailNote = data?.email_notification?.message ? ` ${data.email_notification.message}` : '';
        showBanner('success', `Pagamento aprovado e reserva confirmada no Neon.${emailNote}`);
      } else {
        showBanner('error', data?.error || 'Erro ao aprovar pagamento.');
      }
    } catch (e) {
      console.error(e);
      showBanner('error', 'Erro ao aprovar pagamento.');
    }
  };

  const handleRejectBooking = async (bookingId: number) => {
    try {
      const res = await fetch(`/api/admin/reject/${bookingId}`, { method: 'POST', headers: authHeaders() });
      if (res.ok) {
        setBookings(prev => prev.map(b => b.id === bookingId ? { ...b, status: 'canceled', payment_status: 'rejected' } : b));
        setConfirmRejectBookingId(null);
        showBanner('success', 'Reserva recusada/cancelada com sucesso.');
      }
    } catch (e) {
      console.error(e);
      showBanner('error', 'Erro ao cancelar reserva.');
    }
  };

  const handleSaveBookingAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingModal) return;
    setSavingBooking(true);
    try {
      const isEdit = Boolean(bookingModal.id);
      const url = isEdit ? `/api/admin/bookings/${bookingModal.id}` : '/api/admin/bookings';
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({
          tour_id: Number(bookingModal.tour_id),
          traveler_id: Number(bookingModal.traveler_id),
          amount: Number(bookingModal.amount || 0),
          dependents: Number(bookingModal.dependents || 0),
          tour_date: bookingModal.tour_date,
          tour_time: bookingModal.tour_time,
          status: bookingModal.status,
          payment_status: bookingModal.payment_status,
          receipt_info: bookingModal.receipt_info,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showBanner('error', data.error || data.detail || 'Erro ao salvar reserva.');
        return;
      }
      setBookingModal(null);
      loadAllAdminData();
      const emailNote = data?.email_notification?.message ? ` ${data.email_notification.message}` : '';
      showBanner('success', `${isEdit ? 'Reserva atualizada com sucesso.' : 'Nova reserva cadastrada com sucesso.'}${emailNote}`);
    } catch {
      showBanner('error', 'Erro de conexão ao salvar reserva.');
    } finally {
      setSavingBooking(false);
    }
  };

  const handleDeleteBookingAdmin = async (bookingId: number) => {
    try {
      const res = await fetch(`/api/admin/bookings/${bookingId}`, { method: 'DELETE', headers: authHeaders() });
      if (res.ok) {
        setBookings(prev => prev.filter(b => b.id !== bookingId));
        setConfirmDeleteBookingId(null);
        showBanner('success', 'Reserva excluída da plataforma.');
      } else {
        const d = await res.json().catch(() => ({}));
        showBanner('error', d.error || d.detail || 'Erro ao excluir reserva.');
      }
    } catch {
      showBanner('error', 'Erro de conexão ao excluir reserva.');
    }
  };

  const handleApproveVerification = async (userId: number) => {
    const res = await fetch('/api/admin/verify/approve', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ user_id: userId })
    });
    if (res.ok) {
      setVerifications(prev => prev.filter(v => v.id !== userId));
      setGuides(prev => prev.map(g => g.id === userId ? { ...g, is_verified: 1, verification_status: 'verified' } : g));
      showBanner('success', 'Selo de verificação aprovado para o guia.');
    }
  };

  const handleRejectVerification = async (userId: number) => {
    const res = await fetch('/api/admin/verify/reject', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ user_id: userId })
    });
    if (res.ok) {
      setVerifications(prev => prev.filter(v => v.id !== userId));
      setGuides(prev => prev.map(g => g.id === userId ? { ...g, is_verified: 0, verification_status: 'rejected' } : g));
      showBanner('success', 'Solicitação de verificação recusada.');
    }
  };

  const handleApplicationDecision = async (appId: number, action: 'approve' | 'reject') => {
    try {
      const res = await fetch(`/api/admin/guide-applications/${appId}/${action}`, { method: 'POST', headers: authHeaders() });
      if (res.ok) {
        const nextStatus = action === 'approve' ? 'approved' : 'rejected';
        setApplications(prev => prev.map(a => a.id === appId ? { ...a, status: nextStatus } : a));
        showBanner('success', action === 'approve' ? 'Candidatura aprovada.' : 'Candidatura recusada.');
      }
    } catch (e) {
      console.error(e);
      showBanner('error', 'Erro ao atualizar candidatura.');
    }
  };

  const handleSaveApplicationAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applicationModal) return;
    setSavingApplication(true);
    try {
      const isEdit = Boolean(applicationModal.id);
      const url = isEdit
        ? `/api/admin/guide-applications/${applicationModal.id}`
        : '/api/admin/guide-applications';
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({
          name: applicationModal.name,
          email: applicationModal.email,
          city: applicationModal.city,
          experience: applicationModal.experience,
          status: applicationModal.status,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showBanner('error', data.error || data.detail || 'Erro ao salvar candidatura.');
        return;
      }
      setApplicationModal(null);
      loadAllAdminData();
      showBanner('success', isEdit ? 'Candidatura atualizada.' : 'Candidatura cadastrada.');
    } catch {
      showBanner('error', 'Erro de conexão ao salvar candidatura.');
    } finally {
      setSavingApplication(false);
    }
  };

  const handleDeleteApplicationAdmin = async (appId: number) => {
    try {
      const res = await fetch(`/api/admin/guide-applications/${appId}`, { method: 'DELETE', headers: authHeaders() });
      if (res.ok) {
        setApplications(prev => prev.filter(a => a.id !== appId));
        setConfirmDeleteAppId(null);
        showBanner('success', 'Candidatura removida.');
      }
    } catch {
      showBanner('error', 'Erro ao remover candidatura.');
    }
  };

  const handleSaveGuide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGuide) return;
    setSavingGuide(true);
    try {
      const url = isCreatingGuide ? '/api/admin/guides' : `/api/admin/guides/${editingGuide.id}`;
      const res = await fetch(url, {
        method: isCreatingGuide ? 'POST' : 'PUT',
        headers: authHeaders(true),
        body: JSON.stringify({
          name: editingGuide.name,
          email: editingGuide.email,
          password: editingGuide.password || undefined,
          avatar: editingGuide.avatar || '',
          city: editingGuide.city || '',
          phone: editingGuide.phone || '',
          cadastur: editingGuide.cadastur || '',
          pix_key: editingGuide.pix_key || '',
          languages: editingGuide.languages || '',
          specialties: editingGuide.specialties || '',
          bio: editingGuide.bio || '',
          is_verified: editingGuide.is_verified ? 1 : 0,
        })
      });
      if (res.ok) {
        const updated = await res.json();
        if (isCreatingGuide) {
          setGuides(prev => [updated, ...prev]);
        } else {
          setGuides(prev => prev.map(g => g.id === updated.id ? { ...g, ...updated } : g));
        }
        setEditingGuide(null);
        setIsCreatingGuide(false);
        loadAllAdminData();
        window.dispatchEvent(new CustomEvent('tours-updated'));
        showBanner(
          'success',
          isCreatingGuide
            ? 'Novo guia cadastrado no Neon!'
            : 'Dados públicos e financeiros do guia atualizados no Neon!'
        );
      } else {
        const err = await res.json().catch(() => ({}));
        showBanner('error', err.error || err.detail || 'Erro ao salvar guia.');
      }
    } catch (err) {
      console.error(err);
      showBanner('error', 'Erro de conexão ao salvar guia.');
    } finally {
      setSavingGuide(false);
    }
  };

  const handleDeleteGuideAdmin = async (guideId: number) => {
    try {
      const res = await fetch(`/api/admin/guides/${guideId}`, { method: 'DELETE', headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setGuides(prev => prev.filter(g => g.id !== guideId));
        setConfirmDeleteGuideId(null);
        loadAllAdminData();
        window.dispatchEvent(new CustomEvent('tours-updated'));
        showBanner('success', 'Guia e passeios vinculados removidos.');
      } else {
        showBanner('error', data.error || data.detail || 'Erro ao excluir guia.');
      }
    } catch {
      showBanner('error', 'Erro de conexão ao excluir guia.');
    }
  };

  const handleDeleteTourAdmin = async (tourId: number) => {
    try {
      const res = await fetch(`/api/tours/${tourId}`, { method: 'DELETE', headers: authHeaders() });
      if (res.ok) {
        setTours(prev => prev.filter(t => t.id !== tourId));
        setConfirmDeleteTourId(null);
        window.dispatchEvent(new CustomEvent('tours-updated'));
        showBanner('success', 'Passeio removido com sucesso.');
      } else {
        const err = await res.json().catch(() => ({}));
        showBanner('error', err.error || err.detail || 'Erro ao excluir passeio.');
      }
    } catch (e) {
      console.error(e);
      showBanner('error', 'Erro ao excluir passeio.');
    }
  };

  const handleSaveReviewAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModal) return;
    setSavingReview(true);
    try {
      const isEdit = Boolean(reviewModal.id);
      const url = isEdit ? `/api/admin/reviews/${reviewModal.id}` : '/api/admin/reviews';
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({
          tour_id: Number(reviewModal.tour_id),
          traveler_id: reviewModal.traveler_id ? Number(reviewModal.traveler_id) : null,
          traveler_name: reviewModal.traveler_name,
          traveler_avatar: reviewModal.traveler_avatar || '',
          rating: Number(reviewModal.rating),
          comment: reviewModal.comment,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showBanner('error', data.error || data.detail || 'Erro ao salvar avaliação.');
        return;
      }
      setReviewModal(null);
      loadAllAdminData();
      window.dispatchEvent(new CustomEvent('tours-updated'));
      showBanner('success', isEdit ? 'Avaliação atualizada.' : 'Avaliação publicada com sucesso.');
    } catch {
      showBanner('error', 'Erro de conexão ao salvar avaliação.');
    } finally {
      setSavingReview(false);
    }
  };

  const handleDeleteReviewAdmin = async (reviewId: number) => {
    try {
      const res = await fetch(`/api/admin/reviews/${reviewId}`, { method: 'DELETE', headers: authHeaders() });
      if (res.ok) {
        setReviews(prev => prev.filter(r => r.id !== reviewId));
        setConfirmDeleteReviewId(null);
        window.dispatchEvent(new CustomEvent('tours-updated'));
        showBanner('success', 'Avaliação removida da moderação.');
      }
    } catch (e) {
      console.error(e);
      showBanner('error', 'Erro ao remover avaliação.');
    }
  };

  const handleResendWelcomeEmail = async (logId: number) => {
    setResendingEmailId(logId);
    try {
      const res = await fetch(`/api/admin/email-logs/${logId}/resend`, { method: 'POST', headers: authHeaders() });
      const data = await res.json();
      if (res.ok) {
        const notif = data.email_notification || data;
        loadAllAdminData();
        showBanner(
          notif.sent ? 'success' : 'error',
          notif.sent
            ? `E-mail reenviado com sucesso para ${notif.recipient_email || 'o usuário'}!`
            : `Não foi possível enviar o e-mail (${notif.status || 'pendente'}). Verifique as credenciais SMTP no servidor.`
        );
      } else {
        showBanner('error', data.error || 'Erro ao tentar reenviar o e-mail.');
      }
    } catch (e) {
      console.error(e);
      showBanner('error', 'Erro de conexão ao tentar reenviar o e-mail.');
    } finally {
      setResendingEmailId(null);
    }
  };

  const handleDeleteEmailLogAdmin = async (logId: number) => {
    try {
      const res = await fetch(`/api/admin/email-logs/${logId}`, { method: 'DELETE', headers: authHeaders() });
      if (res.ok) {
        setEmailLogs(prev => prev.filter(l => l.id !== logId));
        setConfirmDeleteEmailId(null);
        showBanner('success', 'Registro de e-mail removido.');
      }
    } catch {
      showBanner('error', 'Erro ao excluir registro de e-mail.');
    }
  };

  const handleUpdateGatePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateModalError(null);

    if (newGatePass.length < 4 || newGatePass.length > 128) {
      setGateModalError('A nova senha do bloqueio deve ter entre 4 e 128 caracteres.');
      return;
    }
    if (newGatePass !== confirmNewGatePass) {
      setGateModalError('A confirmação da nova senha não coincide.');
      return;
    }

    setSavingGatePass(true);
    try {
      let tokenToUse = adminToken;
      if (!tokenToUse) {
        if (!adminConfirmPass) {
          setGateModalError('Confirme a senha da sua conta de administrador para autorizar esta alteração.');
          setSavingGatePass(false);
          return;
        }
        const verifyRes = await fetch('/api/admin/verify-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: user.email, password: adminConfirmPass }),
        });
        const verifyData = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok || !verifyData.auth_token) {
          setGateModalError(verifyData.error || 'Senha da conta de administrador incorreta.');
          setSavingGatePass(false);
          return;
        }
        tokenToUse = verifyData.auth_token;
        onAdminTokenRefreshed(verifyData.auth_token);
      }

      const res = await fetch('/api/admin/access-gate/passcode', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenToUse}`,
        },
        body: JSON.stringify({
          current_passcode: currentGatePass,
          new_passcode: newGatePass,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setGateModalError(data.error || data.detail || 'Não foi possível alterar a senha do bloqueio.');
        return;
      }

      setIsChangeGateModalOpen(false);
      setAdminConfirmPass('');
      setCurrentGatePass('');
      setNewGatePass('');
      setConfirmNewGatePass('');
      showBanner('success', data.message || 'Senha do acesso restrito atualizada com sucesso!');
    } catch {
      setGateModalError('Erro de conexão ao atualizar a senha do acesso restrito.');
    } finally {
      setSavingGatePass(false);
    }
  };

  const getStatusLabel = (booking: Booking) => {
    if (booking.status === 'canceled') return 'Cancelada';
    if (booking.status === 'authorized') return 'Confirmada';
    const tourDate = new Date(booking.tour_date || booking.created_at);
    const now = new Date();
    if (tourDate > now) return 'Pendente';
    return 'Ocorrida';
  };

  const sortedBookings = React.useMemo(() => {
    const sortableBookings = [...bookings];
    if (sortConfig !== null) {
      sortableBookings.sort((a, b) => {
        const aValue = sortConfig.key === 'status_label' ? getStatusLabel(a) : a[sortConfig.key];
        const bValue = sortConfig.key === 'status_label' ? getStatusLabel(b) : b[sortConfig.key];
        if ((aValue ?? '') < (bValue ?? '')) return sortConfig.direction === 'asc' ? -1 : 1;
        if ((aValue ?? '') > (bValue ?? '')) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return sortableBookings;
  }, [bookings, sortConfig]);

  const requestSort = (key: keyof Booking | 'status_label') => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const getSortIcon = (key: keyof Booking | 'status_label') => {
    if (sortConfig?.key !== key) return <ArrowUpDown className="w-4 h-4 opacity-20" />;
    return sortConfig.direction === 'asc'
      ? <ArrowUpDown className="w-4 h-4 text-blue-600" />
      : <ArrowUpDown className="w-4 h-4 text-blue-600 rotate-180" />;
  };

  const stats = React.useMemo(() => {
    const totalRevenue = bookings.reduce((acc, b) => acc + b.amount, 0);
    const totalBookings = bookings.length;
    const tourCounts: Record<string, number> = {};
    const guideCounts: Record<string, number> = {};
    bookings.forEach(b => {
      tourCounts[b.tour_title] = (tourCounts[b.tour_title] || 0) + 1;
      guideCounts[b.guide_name] = (guideCounts[b.guide_name] || 0) + 1;
    });
    const mostPopularTour = Object.entries(tourCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'N/A';
    const topGuide = Object.entries(guideCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'N/A';
    return { totalRevenue, totalBookings, mostPopularTour, topGuide };
  }, [bookings]);

  return (
    <div className="bg-zinc-50/70 min-h-screen pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-zinc-200">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 mb-1">
              Painel Administrativo da Plataforma
            </p>
            <h2 className="text-3xl font-extrabold text-zinc-900 tracking-tight">
              Gestão Geral · travelSguide
            </h2>
            <p className="text-sm text-zinc-500 mt-1">
              Controle completo de reservas Pix, verificações, candidaturas, guias, passeios, avaliações, usuários, chat/mensagens, mídia e páginas públicas.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            {activeTab === 'smtp_recipients' ? (
              <Link
                to="/admin"
                onClick={() => setActiveTab('bookings')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-semibold whitespace-nowrap transition-colors"
              >
                ← Painel Geral
              </Link>
            ) : (
              <Link
                to="/admin/smtp"
                onClick={() => setActiveTab('smtp_recipients')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold whitespace-nowrap transition-colors"
              >
                <Server className="w-3.5 h-3.5" /> Destinatários & SMTP
              </Link>
            )}
            {gateSource !== 'env' && (
              <button
                type="button"
                onClick={() => {
                  setGateModalError(null);
                  setAdminConfirmPass('');
                  setCurrentGatePass('');
                  setNewGatePass('');
                  setConfirmNewGatePass('');
                  setIsChangeGateModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5 text-zinc-500" /> Senha do Bloqueio
              </button>
            )}
            {onLockGate && (
              <button
                type="button"
                onClick={onLockGate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" /> Bloquear Área
              </button>
            )}
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold whitespace-nowrap">
              <ShieldCheck className="w-4 h-4 text-emerald-600" /> Admin Verificado
            </div>
          </div>
        </div>

        {feedback && (
          <div className={`p-4 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}>
            {feedback.type === 'success'
              ? <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              : <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* 4-Column Flat KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-zinc-200 space-y-1">
            <span className="text-xs font-medium text-zinc-500 block">Receita Total</span>
            <p className="text-2xl sm:text-3xl font-extrabold text-zinc-900 tabular-nums">
              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(stats.totalRevenue)}
            </p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-zinc-200 space-y-1">
            <span className="text-xs font-medium text-zinc-500 block">Total de Reservas</span>
            <p className="text-2xl sm:text-3xl font-extrabold text-zinc-900 tabular-nums">{stats.totalBookings}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-zinc-200 space-y-1">
            <span className="text-xs font-medium text-zinc-500 block">Usuários · Guias · Passeios</span>
            <p className="text-2xl sm:text-3xl font-extrabold text-zinc-900 tabular-nums">
              {allUsers.length} <span className="text-base font-semibold text-zinc-400">/ {guides.length} · {tours.length}</span>
            </p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-zinc-200 space-y-1">
            <span className="text-xs font-medium text-zinc-500 block">Passeio Mais Reservado</span>
            <p className="text-base sm:text-lg font-bold text-zinc-900 truncate" title={stats.mostPopularTour}>
              {stats.mostPopularTour}
            </p>
            <span className="text-xs text-zinc-500 truncate block">Destaque: {stats.topGuide}</span>
          </div>
        </div>

        {/* Segmented Admin Tabs */}
        <div className="flex overflow-x-auto gap-1.5 p-1 bg-zinc-200/70 rounded-xl w-full">
          {[
            { id: 'bookings', label: `Reservas (${bookings.length})` },
            { id: 'verifications', label: `Verificações (${verifications.length})` },
            { id: 'applications', label: `Candidaturas (${applications.length})` },
            { id: 'guides', label: `Guias (${guides.length})` },
            { id: 'tours', label: `Passeios (${tours.length})` },
            { id: 'reviews', label: `Avaliações (${reviews.length})` },
            { id: 'users', label: `Usuários (${allUsers.length})` },
            { id: 'messages', label: 'Mensagens & Chat' },
            { id: 'media', label: 'Mídia & Uploads' },
            { id: 'pages', label: 'Páginas Públicas' },
            { id: 'emails', label: `E-mails (${emailLogs.length})` },
            { id: 'smtp_recipients', label: 'Destinatários & SMTP' },
            { id: 'workspace', label: 'Drive & Gmail' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                const nextTab = tab.id as AdminTabId;
                setActiveTab(nextTab);
                if (nextTab === 'smtp_recipients') {
                  navigate('/admin/smtp', { replace: true });
                } else if (window.location.pathname !== '/admin') {
                  navigate('/admin', { replace: true });
                }
              }}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* TAB 1: RESERVAS */}
        {activeTab === 'bookings' && (
          <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-zinc-900">Reservas & Pagamentos Pix</h3>
                <p className="text-xs text-zinc-500">Crie reservas manualmente, aprove comprovantes Pix, edite datas/valores ou exclua registros.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const defaultTour = tours[0];
                  const defaultTraveler = allUsers.find((u) => u.role === 'traveler') || allUsers[0];
                  setBookingModal({
                    tour_id: defaultTour ? String(defaultTour.id) : '',
                    traveler_id: defaultTraveler ? String(defaultTraveler.id) : '',
                    amount: defaultTour ? String(defaultTour.price) : '150',
                    dependents: '0',
                    tour_date: new Date().toISOString().slice(0, 10),
                    tour_time: '09:00',
                    status: 'pending',
                    payment_status: 'pending_verification',
                    receipt_info: '',
                  });
                }}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" /> Nova Reserva
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-zinc-50 border-b border-zinc-200 text-xs uppercase tracking-wider text-zinc-500">
                    <th className="px-5 py-3.5 font-semibold cursor-pointer hover:bg-zinc-100" onClick={() => requestSort('tour_title')}>
                      <div className="flex items-center gap-1.5">Passeio {getSortIcon('tour_title')}</div>
                    </th>
                    <th className="px-5 py-3.5 font-semibold cursor-pointer hover:bg-zinc-100" onClick={() => requestSort('traveler_name')}>
                      <div className="flex items-center gap-1.5">Viajante {getSortIcon('traveler_name')}</div>
                    </th>
                    <th className="px-5 py-3.5 font-semibold cursor-pointer hover:bg-zinc-100" onClick={() => requestSort('guide_name')}>
                      <div className="flex items-center gap-1.5">Guia {getSortIcon('guide_name')}</div>
                    </th>
                    <th className="px-5 py-3.5 font-semibold cursor-pointer hover:bg-zinc-100" onClick={() => requestSort('amount')}>
                      <div className="flex items-center gap-1.5">Valor {getSortIcon('amount')}</div>
                    </th>
                    <th className="px-5 py-3.5 font-semibold cursor-pointer hover:bg-zinc-100" onClick={() => requestSort('status_label')}>
                      <div className="flex items-center gap-1.5">Status {getSortIcon('status_label')}</div>
                    </th>
                    <th className="px-5 py-3.5 font-semibold text-right">Pagamento Pix / Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {sortedBookings.map(booking => {
                    const currentStatus = getStatusLabel(booking);
                    return (
                      <tr key={booking.id} className="hover:bg-zinc-50/70">
                        <td className="px-5 py-4">
                          <div className="font-semibold text-zinc-900">{booking.tour_title}</div>
                          {booking.tour_date && (
                            <div className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                              {new Date(booking.tour_date + 'T00:00:00').toLocaleDateString('pt-BR')}
                              {booking.tour_time ? ` às ${booking.tour_time}` : ''}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-medium text-zinc-900">{booking.traveler_name}</div>
                          <div className="text-xs text-zinc-500 tabular-nums">{booking.dependents} acompanhante(s)</div>
                          {booking.receipt_info && (
                            <div className="text-[11px] text-zinc-500 mt-1 truncate max-w-[200px]" title={booking.receipt_info}>
                              Pix: {booking.receipt_info}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full overflow-hidden bg-blue-600 text-white text-xs font-bold flex items-center justify-center flex-shrink-0 border border-zinc-200">
                              {booking.guide_avatar ? (
                                <img
                                  src={booking.guide_avatar}
                                  alt={booking.guide_name}
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <span>{(booking.guide_name || 'G').charAt(0).toUpperCase()}</span>
                              )}
                            </div>
                            <span className="text-zinc-700 font-medium">{booking.guide_name}</span>
                          </div>
                        </td>
                        <td className="px-5 py-4 font-bold text-zinc-900 tabular-nums">
                          {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(booking.amount)}
                        </td>
                        <td className="px-5 py-4">
                          <div className="text-xs text-zinc-500">{booking.tour_location}</div>
                          <span className={`inline-block mt-1 px-2.5 py-0.5 rounded-lg border text-xs font-semibold ${
                            currentStatus === 'Ocorrida' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                            currentStatus === 'Confirmada' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                            currentStatus === 'Cancelada' ? 'bg-red-50 text-red-700 border-red-200' :
                            'bg-amber-50 text-amber-800 border-amber-200'
                          }`}>
                            {currentStatus}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {confirmDeleteBookingId === booking.id ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteBookingAdmin(booking.id)}
                                  className="px-2.5 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                                >
                                  Confirmar Exclusão
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteBookingId(null)}
                                  className="px-2.5 py-1.5 bg-zinc-100 text-zinc-700 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                                >
                                  Voltar
                                </button>
                              </>
                            ) : (
                              <>
                                {booking.status === 'authorized' ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-200 whitespace-nowrap">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Pago
                                  </span>
                                ) : booking.status === 'canceled' ? (
                                  <span className="text-xs font-semibold text-red-600 px-2">Cancelado</span>
                                ) : confirmRejectBookingId === booking.id ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleRejectBooking(booking.id)}
                                      className="px-2.5 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                                    >
                                      Confirmar Recusa
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmRejectBookingId(null)}
                                      className="px-2.5 py-1.5 bg-zinc-100 text-zinc-700 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                                    >
                                      Voltar
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleAuthorizeBooking(booking.id)}
                                      className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-xs inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" /> Aprovar Pix
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmRejectBookingId(booking.id)}
                                      className="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg font-semibold text-xs cursor-pointer"
                                    >
                                      Recusar
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setBookingModal({
                                      id: booking.id,
                                      tour_id: String(booking.tour_id),
                                      traveler_id: String(booking.traveler_id),
                                      amount: String(booking.amount),
                                      dependents: String(booking.dependents || 0),
                                      tour_date: booking.tour_date || '',
                                      tour_time: booking.tour_time || '',
                                      status: booking.status || 'pending',
                                      payment_status: booking.payment_status || 'pending_verification',
                                      receipt_info: booking.receipt_info || '',
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                                  title="Editar Reserva"
                                >
                                  <Edit3 className="w-3.5 h-3.5" /> Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteBookingId(booking.id)}
                                  className="p-1.5 rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-600 hover:border-red-300 cursor-pointer"
                                  title="Excluir Reserva"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: VERIFICAÇÕES */}
        {activeTab === 'verifications' && (
          <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            {verifications.length === 0 ? (
              <div className="p-16 text-center space-y-2">
                <ShieldCheck className="w-10 h-10 text-zinc-300 mx-auto" />
                <p className="text-sm font-semibold text-zinc-700">Nenhuma solicitação de verificação pendente.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-zinc-50 border-b border-zinc-200 text-xs uppercase tracking-wider text-zinc-500">
                      <th className="px-5 py-3.5 font-semibold">Guia</th>
                      <th className="px-5 py-3.5 font-semibold">E-mail</th>
                      <th className="px-5 py-3.5 font-semibold">Documentos Enviados</th>
                      <th className="px-5 py-3.5 font-semibold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {verifications.map((v) => (
                      <tr key={v.id} className="hover:bg-zinc-50/70">
                        <td className="px-5 py-4 font-bold text-zinc-900">{v.name}</td>
                        <td className="px-5 py-4 text-zinc-600">{v.email}</td>
                        <td className="px-5 py-4">
                          <div className="max-w-md text-xs text-zinc-600 bg-zinc-50 border border-zinc-200 p-2.5 rounded-lg">
                            {v.verification_docs}
                          </div>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="inline-flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleApproveVerification(v.id)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                            >
                              Aprovar Selo
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRejectVerification(v.id)}
                              className="bg-red-50 hover:bg-red-100 text-red-700 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                            >
                              Rejeitar
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CANDIDATURAS DE GUIAS */}
        {activeTab === 'applications' && (
          <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-zinc-900">Candidaturas Públicas ("Seja um Guia")</h3>
                <p className="text-xs text-zinc-500">
                  Solicitações enviadas através do formulário público /register-guide ou cadastradas pelo painel.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setApplicationModal({
                    name: '',
                    email: '',
                    city: '',
                    experience: '',
                    status: 'pending',
                  })
                }
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" /> Nova Candidatura
              </button>
            </div>
            {applications.length === 0 ? (
              <div className="p-16 text-center space-y-2">
                <Users className="w-10 h-10 text-zinc-300 mx-auto" />
                <p className="text-sm font-semibold text-zinc-700">Nenhuma candidatura de guia registrada.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-zinc-50 border-b border-zinc-200 text-xs uppercase tracking-wider text-zinc-500">
                      <th className="px-5 py-3.5 font-semibold">Candidato</th>
                      <th className="px-5 py-3.5 font-semibold">Cidade</th>
                      <th className="px-5 py-3.5 font-semibold">Experiência</th>
                      <th className="px-5 py-3.5 font-semibold">Data</th>
                      <th className="px-5 py-3.5 font-semibold">Status</th>
                      <th className="px-5 py-3.5 font-semibold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {applications.map((app) => (
                      <tr key={app.id} className="hover:bg-zinc-50/70">
                        <td className="px-5 py-4">
                          <div className="font-semibold text-zinc-900">{app.name}</div>
                          <div className="text-xs text-zinc-500">{app.email}</div>
                        </td>
                        <td className="px-5 py-4 text-zinc-700">{app.city}</td>
                        <td className="px-5 py-4 max-w-md">
                          <p className="text-xs text-zinc-600 line-clamp-3">{app.experience}</p>
                        </td>
                        <td className="px-5 py-4 text-xs text-zinc-500 tabular-nums whitespace-nowrap">
                          {app.created_at ? new Date(app.created_at).toLocaleDateString('pt-BR') : '—'}
                        </td>
                        <td className="px-5 py-4">
                          <span className={`inline-block px-2.5 py-0.5 rounded-lg border text-xs font-semibold ${
                            app.status === 'approved' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                            app.status === 'rejected' ? 'bg-red-50 text-red-700 border-red-200' :
                            'bg-amber-50 text-amber-800 border-amber-200'
                          }`}>
                            {app.status === 'approved' ? 'Aprovada' : app.status === 'rejected' ? 'Recusada' : 'Pendente'}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right">
                          {confirmDeleteAppId === app.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDeleteApplicationAdmin(app.id)}
                                className="px-2.5 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                Confirmar Exclusão
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAppId(null)}
                                className="px-2.5 py-1.5 bg-zinc-100 text-zinc-700 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                Voltar
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleApplicationDecision(app.id, 'approve')}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                Aprovar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleApplicationDecision(app.id, 'reject')}
                                className="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                Recusar
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setApplicationModal({
                                    id: app.id,
                                    name: app.name || '',
                                    email: app.email || '',
                                    city: app.city || '',
                                    experience: app.experience || '',
                                    status: app.status || 'pending',
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" /> Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAppId(app.id)}
                                className="p-1.5 rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-600 hover:border-red-300 cursor-pointer"
                                title="Excluir Candidatura"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: GUIAS CADASTRADOS */}
        {activeTab === 'guides' && (
          <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-zinc-900">Guias Credenciados & Dados Públicos</h3>
                <p className="text-xs text-zinc-500">
                  Cadastre novos guias ou gerencie Cadastur, chave Pix, cidade, idiomas, especialidades, biografia e selo de verificação.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCreatingGuide(true);
                  setEditingGuide({
                    name: '',
                    email: '',
                    password: '',
                    city: '',
                    phone: '',
                    cadastur: '',
                    pix_key: '',
                    avatar: '',
                    languages: 'Português',
                    specialties: '',
                    bio: '',
                    is_verified: 1,
                  });
                }}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" /> Novo Guia
              </button>
            </div>
            {guides.length === 0 ? (
              <div className="p-16 text-center text-sm text-zinc-500">Nenhum guia cadastrado.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-zinc-50 border-b border-zinc-200 text-xs uppercase tracking-wider text-zinc-500">
                      <th className="px-5 py-3.5 font-semibold">Guia</th>
                      <th className="px-5 py-3.5 font-semibold">Cidade · Cadastur</th>
                      <th className="px-5 py-3.5 font-semibold">Chave Pix</th>
                      <th className="px-5 py-3.5 font-semibold">Passeios</th>
                      <th className="px-5 py-3.5 font-semibold">Selo</th>
                      <th className="px-5 py-3.5 font-semibold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {guides.map((g) => (
                      <tr key={g.id} className="hover:bg-zinc-50/70">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full overflow-hidden bg-blue-600 text-white text-xs font-bold flex items-center justify-center flex-shrink-0 border border-zinc-200">
                              {g.avatar ? (
                                <img src={g.avatar} alt={g.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              ) : (
                                <span>{(g.name || 'G').charAt(0).toUpperCase()}</span>
                              )}
                            </div>
                            <div>
                              <div className="font-semibold text-zinc-900">{g.name}</div>
                              <div className="text-xs text-zinc-500">{g.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="text-zinc-800 font-medium">{g.city || 'Não informada'}</div>
                          <div className="text-xs text-zinc-500 tabular-nums">Cadastur: {g.cadastur || '—'}</div>
                        </td>
                        <td className="px-5 py-4 font-mono text-xs text-zinc-700">{g.pix_key || 'Não configurada'}</td>
                        <td className="px-5 py-4 tabular-nums text-xs text-zinc-700">
                          {g.tours_count || 0} passeio(s) · {g.reviews_count || 0} aval.
                        </td>
                        <td className="px-5 py-4">
                          <span className={`inline-block px-2.5 py-0.5 rounded-lg border text-xs font-semibold ${
                            g.is_verified === 1
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                          }`}>
                            {g.is_verified === 1 ? 'Verificado' : 'Não verificado'}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right">
                          {confirmDeleteGuideId === g.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDeleteGuideAdmin(g.id)}
                                className="px-2.5 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                Confirmar Exclusão
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteGuideId(null)}
                                className="px-2.5 py-1.5 bg-zinc-100 text-zinc-700 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                Voltar
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              <Link
                                to={`/guide/${g.id}`}
                                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 whitespace-nowrap"
                              >
                                Perfil
                              </Link>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsCreatingGuide(false);
                                  setEditingGuide({ ...g });
                                }}
                                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" /> Editar Guia
                              </button>
                              {Number(g.id) !== Number(user.id) && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteGuideId(g.id)}
                                  className="p-1.5 rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-600 hover:border-red-300 cursor-pointer"
                                  title="Excluir Guia"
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
          </div>
        )}

        {/* TAB 5: TODOS OS PASSEIOS */}
        {activeTab === 'tours' && (
          <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-zinc-900">Catálogo Completo de Passeios</h3>
                <p className="text-xs text-zinc-500">
                  Cadastre novos passeios atribuindo ao guia responsável, edite roteiro/fotos/rotas ou remova passeios.
                </p>
              </div>
              <Link
                to="/cadastrar-passeio"
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" /> Novo Passeio
              </Link>
            </div>
            {tours.length === 0 ? (
              <div className="p-16 text-center text-sm text-zinc-500">Nenhum passeio cadastrado.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-zinc-50 border-b border-zinc-200 text-xs uppercase tracking-wider text-zinc-500">
                      <th className="px-5 py-3.5 font-semibold">Passeio</th>
                      <th className="px-5 py-3.5 font-semibold">Guia</th>
                      <th className="px-5 py-3.5 font-semibold">Categoria · Local</th>
                      <th className="px-5 py-3.5 font-semibold">Preço</th>
                      <th className="px-5 py-3.5 font-semibold">Nota</th>
                      <th className="px-5 py-3.5 font-semibold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {tours.map((t) => (
                      <tr key={t.id} className="hover:bg-zinc-50/70">
                        <td className="px-5 py-4">
                          <Link to={`/tour/${t.id}`} className="font-semibold text-zinc-900 hover:text-blue-600 block">
                            {t.title}
                          </Link>
                          <span className="text-xs text-zinc-500">{t.duration || 'Duração a definir'} · {t.difficulty || 'Leve'}</span>
                        </td>
                        <td className="px-5 py-4 text-zinc-700">{t.guide_name}</td>
                        <td className="px-5 py-4">
                          <div className="text-zinc-800 font-medium">{t.location}</div>
                          <div className="text-xs text-zinc-500">{t.category || 'Sem categoria'}</div>
                        </td>
                        <td className="px-5 py-4 font-bold text-zinc-900 tabular-nums">
                          R$ {Number(t.price).toFixed(2)}
                        </td>
                        <td className="px-5 py-4 tabular-nums text-xs text-zinc-700">
                          {Number(t.rating) > 0 ? `${Number(t.rating).toFixed(1)} (${t.review_count})` : 'Novo'}
                        </td>
                        <td className="px-5 py-4 text-right">
                          {confirmDeleteTourId === t.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDeleteTourAdmin(t.id)}
                                className="px-2.5 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                Confirmar Exclusão
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTourId(null)}
                                className="px-2.5 py-1.5 bg-zinc-100 text-zinc-700 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                Voltar
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <Link
                                to={`/tour/${t.id}`}
                                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 whitespace-nowrap"
                              >
                                Ver
                              </Link>
                              <button
                                type="button"
                                onClick={() => navigate(`/editar-passeio/${t.id}`)}
                                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" /> Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTourId(t.id)}
                                className="p-1.5 rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-600 hover:border-red-300 cursor-pointer"
                                title="Excluir Passeio"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 6: MODERAÇÃO DE AVALIAÇÕES */}
        {activeTab === 'reviews' && (
          <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-zinc-900">Avaliações Públicas dos Viajantes</h3>
                <p className="text-xs text-zinc-500">
                  Adicione, edite ou modere comentários e notas publicadas nas páginas públicas dos passeios.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setReviewModal({
                    tour_id: tours[0] ? String(tours[0].id) : '',
                    traveler_id: '',
                    traveler_name: '',
                    traveler_avatar: '',
                    rating: 5,
                    comment: '',
                  })
                }
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" /> Nova Avaliação
              </button>
            </div>
            {reviews.length === 0 ? (
              <div className="p-16 text-center text-sm text-zinc-500">Nenhuma avaliação registrada.</div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {reviews.map((rev) => (
                  <div key={rev.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-zinc-50/70">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                        <span className="font-bold text-sm text-zinc-900">{rev.traveler_name || 'Visitante'}</span>
                        <span aria-hidden="true">·</span>
                        <Link to={`/tour/${rev.tour_id}`} className="font-semibold text-blue-600 hover:underline">
                          {rev.tour_title}
                        </Link>
                        <span aria-hidden="true">·</span>
                        <span>Guia: {rev.guide_name}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums font-bold text-amber-700">★ {Number(rev.rating).toFixed(1)}</span>
                      </div>
                      <p className="text-sm text-zinc-700">{rev.comment || 'Sem comentário escrito.'}</p>
                    </div>
                    <div className="shrink-0">
                      {confirmDeleteReviewId === rev.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDeleteReviewAdmin(rev.id)}
                            className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                          >
                            Confirmar Exclusão
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteReviewId(null)}
                            className="px-3 py-1.5 bg-zinc-100 text-zinc-700 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                          >
                            Voltar
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setReviewModal({
                                id: rev.id,
                                tour_id: String(rev.tour_id),
                                traveler_id: rev.traveler_id ? String(rev.traveler_id) : '',
                                traveler_name: rev.traveler_name || '',
                                traveler_avatar: rev.traveler_avatar || '',
                                rating: Number(rev.rating) || 5,
                                comment: rev.comment || '',
                              })
                            }
                            className="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteReviewId(rev.id)}
                            className="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-red-600 hover:bg-red-50 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Remover
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB: USUÁRIOS */}
        {activeTab === 'users' && (
          <AdminUsersManager
            adminToken={adminToken}
            currentUserId={user.id}
            onShowBanner={showBanner}
            onDataMutated={loadAllAdminData}
          />
        )}

        {/* TAB: MENSAGENS & CHAT */}
        {activeTab === 'messages' && (
          <AdminMessagesManager
            adminToken={adminToken}
            currentUserId={user.id}
            tours={tours}
            onShowBanner={showBanner}
            onDataMutated={loadAllAdminData}
          />
        )}

        {/* TAB: MÍDIA & UPLOADS */}
        {activeTab === 'media' && (
          <AdminMediaManager
            adminToken={adminToken}
            currentUserId={user.id}
            onShowBanner={showBanner}
          />
        )}

        {/* TAB: PÁGINAS PÚBLICAS / CMS */}
        {activeTab === 'pages' && (
          <AdminPagesManager
            adminToken={adminToken}
            currentUserId={user.id}
            onShowBanner={showBanner}
          />
        )}

        {/* TAB 7: HISTÓRICO DE E-MAILS DE BOAS-VINDAS */}
        {activeTab === 'emails' && (
          <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-zinc-900">Histórico de E-mails da Plataforma</h3>
                <p className="text-xs text-zinc-500">
                  Acompanhe confirmações de compra, notificações Pix e e-mails de boas-vindas disparados pelo sistema.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('smtp_recipients');
                    navigate('/admin/smtp', { replace: true });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Server className="w-3.5 h-3.5" /> Cadastrar Destinatário & SMTP
                </button>
                <button
                  type="button"
                  onClick={loadAllAdminData}
                  className="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 whitespace-nowrap cursor-pointer"
                >
                  Atualizar Lista
                </button>
              </div>
            </div>
            {emailLogs.length === 0 ? (
              <div className="p-16 text-center text-sm text-zinc-500">
                Nenhum envio de e-mail registrado ainda.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-zinc-50 border-b border-zinc-200 text-xs uppercase tracking-wider text-zinc-500">
                      <th className="px-5 py-3.5 font-semibold">Destinatário</th>
                      <th className="px-5 py-3.5 font-semibold">Tipo / Perfil</th>
                      <th className="px-5 py-3.5 font-semibold">Assunto</th>
                      <th className="px-5 py-3.5 font-semibold">Status</th>
                      <th className="px-5 py-3.5 font-semibold">Data</th>
                      <th className="px-5 py-3.5 font-semibold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {emailLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-zinc-50/70">
                        <td className="px-5 py-4">
                          <div className="font-semibold text-zinc-900">{log.recipient_name || 'Usuário'}</div>
                          <div className="text-xs text-zinc-500">{log.recipient_email}</div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="text-xs font-semibold text-zinc-800">
                            {log.email_type === 'purchase_confirmed'
                              ? 'Compra Confirmada'
                              : log.email_type === 'purchase_received'
                                ? 'Compra Recebida (Pix)'
                                : log.email_type === 'smtp_test'
                                  ? 'Teste SMTP'
                                  : log.email_type === 'admin_manual'
                                    ? 'Manual'
                                    : 'Boas-vindas'}
                          </div>
                          <div className="text-[11px] uppercase tracking-wider text-zinc-400 mt-0.5">
                            {log.user_role === 'guide' ? 'Guia' : log.user_role === 'admin' ? 'Admin' : 'Viajante'}
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="text-zinc-800 font-medium">{log.subject}</div>
                          {log.error_message && (
                            <div className="text-xs text-red-600 mt-0.5 max-w-xs truncate" title={log.error_message}>
                              {log.error_message}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                            log.status === 'sent'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : log.status === 'pending_smtp'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-red-50 text-red-700 border-red-200'
                          }`}>
                            {log.status === 'sent'
                              ? 'Enviado'
                              : log.status === 'pending_smtp'
                                ? 'Aguardando SMTP'
                                : 'Falhou'}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-xs text-zinc-600 tabular-nums whitespace-nowrap">
                          {log.created_at ? new Date(log.created_at).toLocaleString('pt-BR') : '-'}
                        </td>
                        <td className="px-5 py-4 text-right">
                          {confirmDeleteEmailId === log.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDeleteEmailLogAdmin(log.id)}
                                className="px-2.5 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteEmailId(null)}
                                className="px-2.5 py-1.5 bg-zinc-100 text-zinc-700 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                Voltar
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={resendingEmailId === log.id}
                                onClick={() => handleResendWelcomeEmail(log.id)}
                                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
                              >
                                {resendingEmailId === log.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Mail className="w-3.5 h-3.5" />
                                )}
                                Reenviar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteEmailId(log.id)}
                                className="p-1.5 rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-600 hover:border-red-300 cursor-pointer"
                                title="Excluir Log"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 8: CADASTRO DE DESTINATÁRIOS & CONFIGURAÇÃO DO SISTEMA SMTP */}
        {activeTab === 'smtp_recipients' && (
          <AdminEmailSmtpManager
            adminEmail={user.email}
            adminToken={adminToken}
            onTokenRefreshed={onAdminTokenRefreshed}
            onEmailDispatched={loadAllAdminData}
          />
        )}

        {/* TAB 9: CENTRAL GOOGLE DRIVE & GMAIL */}
        {activeTab === 'workspace' && (
          <GoogleWorkspaceHub embedded={true} />
        )}

        {/* Platform Fee & Security Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-blue-600 text-white p-6 rounded-2xl">
            <div className="flex items-center gap-2 mb-3 opacity-80">
              <Star className="w-4 h-4" />
              <span className="font-bold uppercase tracking-wider text-xs">Taxa do App</span>
            </div>
            <p className="text-xs mb-1 opacity-80">Primeiros 3 meses</p>
            <p className="text-3xl font-extrabold tabular-nums">10%</p>
            <p className="text-xs mt-2 opacity-80">Após este período: 15%</p>
          </div>
          <div className="bg-white p-6 rounded-2xl border border-zinc-200">
            <div className="flex items-center gap-2 mb-3 text-zinc-500">
              <Lock className="w-4 h-4" />
              <span className="font-bold uppercase tracking-wider text-xs">Segurança</span>
            </div>
            <p className="text-zinc-600 text-sm leading-relaxed">
              O dinheiro do passeio só é liberado para o guia mediante sua autorização manual neste painel.
            </p>
          </div>
        </div>
      </div>

      {/* Edit / Create Guide Modal */}
      {editingGuide && (
        <div
          onClick={() => { setEditingGuide(null); setIsCreatingGuide(false); }}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[110] flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveGuide}
            className="bg-white w-full max-w-2xl rounded-2xl border border-zinc-200 p-6 space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-zinc-900">
                  {isCreatingGuide ? 'Cadastrar Novo Guia' : 'Editar Cadastro do Guia'}
                </h3>
                {!isCreatingGuide && <p className="text-xs text-zinc-500">{editingGuide.email}</p>}
              </div>
              <button type="button" onClick={() => { setEditingGuide(null); setIsCreatingGuide(false); }} className="p-1.5 rounded-lg hover:bg-zinc-100 text-zinc-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {isCreatingGuide && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-700">E-mail de Acesso *</label>
                    <input
                      type="email"
                      required
                      value={editingGuide.email || ''}
                      onChange={(e) => setEditingGuide({ ...editingGuide, email: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-700">Senha Inicial *</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={editingGuide.password || ''}
                      onChange={(e) => setEditingGuide({ ...editingGuide, password: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                    />
                  </div>
                </>
              )}
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Nome Profissional *</label>
                <input
                  type="text"
                  required
                  value={editingGuide.name || ''}
                  onChange={(e) => setEditingGuide({ ...editingGuide, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Cidade / Estado</label>
                <input
                  type="text"
                  value={editingGuide.city || ''}
                  onChange={(e) => setEditingGuide({ ...editingGuide, city: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Cadastur</label>
                <input
                  type="text"
                  value={editingGuide.cadastur || ''}
                  onChange={(e) => setEditingGuide({ ...editingGuide, cadastur: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm tabular-nums outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Telefone / WhatsApp</label>
                <input
                  type="text"
                  value={editingGuide.phone || ''}
                  onChange={(e) => setEditingGuide({ ...editingGuide, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm tabular-nums outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Chave Pix</label>
                <input
                  type="text"
                  value={editingGuide.pix_key || ''}
                  onChange={(e) => setEditingGuide({ ...editingGuide, pix_key: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm font-mono outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">URL da Foto de Perfil</label>
                <input
                  type="url"
                  value={editingGuide.avatar || ''}
                  onChange={(e) => setEditingGuide({ ...editingGuide, avatar: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Idiomas Falados</label>
                <input
                  type="text"
                  value={editingGuide.languages || ''}
                  onChange={(e) => setEditingGuide({ ...editingGuide, languages: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Especialidades</label>
                <input
                  type="text"
                  value={editingGuide.specialties || ''}
                  onChange={(e) => setEditingGuide({ ...editingGuide, specialties: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-zinc-700">Biografia Pública</label>
              <textarea
                rows={3}
                value={editingGuide.bio || ''}
                onChange={(e) => setEditingGuide({ ...editingGuide, bio: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600 resize-y"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm font-semibold text-zinc-800 cursor-pointer">
              <input
                type="checkbox"
                checked={editingGuide.is_verified === 1}
                onChange={(e) => setEditingGuide({ ...editingGuide, is_verified: e.target.checked ? 1 : 0 })}
                className="w-4 h-4 rounded border-zinc-300 text-blue-600"
              />
              <span>Selo de Guia Oficial Verificado ativo</span>
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-100">
              <button
                type="button"
                onClick={() => { setEditingGuide(null); setIsCreatingGuide(false); }}
                className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingGuide}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {savingGuide ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>Salvar no Neon</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create / Edit Booking Modal */}
      {bookingModal && (
        <div
          onClick={() => setBookingModal(null)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[110] flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveBookingAdmin}
            className="bg-white w-full max-w-xl rounded-2xl border border-zinc-200 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <h3 className="text-lg font-bold text-zinc-900">
                {bookingModal.id ? `Editar Reserva #${bookingModal.id}` : 'Nova Reserva Administrativa'}
              </h3>
              <button type="button" onClick={() => setBookingModal(null)} className="p-1.5 rounded-lg hover:bg-zinc-100 text-zinc-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-bold text-zinc-700">Passeio *</label>
                <select
                  required
                  value={bookingModal.tour_id}
                  onChange={(e) => setBookingModal({ ...bookingModal, tour_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white"
                >
                  <option value="">Selecione um passeio...</option>
                  {tours.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} — R$ {Number(t.price).toFixed(2)} ({t.guide_name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-bold text-zinc-700">Viajante / Usuário *</label>
                <select
                  required
                  value={bookingModal.traveler_id}
                  onChange={(e) => setBookingModal({ ...bookingModal, traveler_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white"
                >
                  <option value="">Selecione um usuário...</option>
                  {allUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.email}) — {u.role}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Valor (R$) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={bookingModal.amount}
                  onChange={(e) => setBookingModal({ ...bookingModal, amount: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Acompanhantes</label>
                <input
                  type="number"
                  min="0"
                  value={bookingModal.dependents}
                  onChange={(e) => setBookingModal({ ...bookingModal, dependents: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Data do Passeio</label>
                <input
                  type="date"
                  value={bookingModal.tour_date}
                  onChange={(e) => setBookingModal({ ...bookingModal, tour_date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Horário</label>
                <input
                  type="text"
                  value={bookingModal.tour_time}
                  onChange={(e) => setBookingModal({ ...bookingModal, tour_time: e.target.value })}
                  placeholder="09:00"
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Status da Reserva</label>
                <select
                  value={bookingModal.status}
                  onChange={(e) => setBookingModal({ ...bookingModal, status: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white"
                >
                  <option value="pending">Pendente</option>
                  <option value="authorized">Autorizada / Confirmada</option>
                  <option value="canceled">Cancelada</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Status Pagamento</label>
                <select
                  value={bookingModal.payment_status}
                  onChange={(e) => setBookingModal({ ...bookingModal, payment_status: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white"
                >
                  <option value="pending_verification">Aguardando Verificação Pix</option>
                  <option value="paid">Pago</option>
                  <option value="rejected">Recusado</option>
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-bold text-zinc-700">Comprovante / Observação Pix</label>
                <input
                  type="text"
                  value={bookingModal.receipt_info}
                  onChange={(e) => setBookingModal({ ...bookingModal, receipt_info: e.target.value })}
                  placeholder="ID da transação ou observação"
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-100">
              <button type="button" onClick={() => setBookingModal(null)} className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={savingBooking} className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                {savingBooking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>Salvar Reserva</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create / Edit Guide Application Modal */}
      {applicationModal && (
        <div
          onClick={() => setApplicationModal(null)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[110] flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveApplicationAdmin}
            className="bg-white w-full max-w-lg rounded-2xl border border-zinc-200 p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <h3 className="text-lg font-bold text-zinc-900">
                {applicationModal.id ? 'Editar Candidatura' : 'Nova Candidatura de Guia'}
              </h3>
              <button type="button" onClick={() => setApplicationModal(null)} className="p-1.5 rounded-lg hover:bg-zinc-100 text-zinc-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Nome *</label>
                <input
                  type="text"
                  required
                  value={applicationModal.name}
                  onChange={(e) => setApplicationModal({ ...applicationModal, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">E-mail *</label>
                <input
                  type="email"
                  required
                  value={applicationModal.email}
                  onChange={(e) => setApplicationModal({ ...applicationModal, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-700">Cidade *</label>
                  <input
                    type="text"
                    required
                    value={applicationModal.city}
                    onChange={(e) => setApplicationModal({ ...applicationModal, city: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-700">Status</label>
                  <select
                    value={applicationModal.status}
                    onChange={(e) => setApplicationModal({ ...applicationModal, status: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white"
                  >
                    <option value="pending">Pendente</option>
                    <option value="approved">Aprovada</option>
                    <option value="rejected">Recusada</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Experiência / Mensagem *</label>
                <textarea
                  rows={3}
                  required
                  value={applicationModal.experience}
                  onChange={(e) => setApplicationModal({ ...applicationModal, experience: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-100">
              <button type="button" onClick={() => setApplicationModal(null)} className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={savingApplication} className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                {savingApplication ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>Salvar Candidatura</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create / Edit Review Modal */}
      {reviewModal && (
        <div
          onClick={() => setReviewModal(null)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[110] flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveReviewAdmin}
            className="bg-white w-full max-w-lg rounded-2xl border border-zinc-200 p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <h3 className="text-lg font-bold text-zinc-900">
                {reviewModal.id ? 'Editar Avaliação' : 'Nova Avaliação'}
              </h3>
              <button type="button" onClick={() => setReviewModal(null)} className="p-1.5 rounded-lg hover:bg-zinc-100 text-zinc-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Passeio *</label>
                <select
                  required
                  value={reviewModal.tour_id}
                  onChange={(e) => setReviewModal({ ...reviewModal, tour_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white"
                >
                  <option value="">Selecione um passeio...</option>
                  {tours.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.guide_name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-700">Nome do Avaliador *</label>
                  <input
                    type="text"
                    required
                    value={reviewModal.traveler_name}
                    onChange={(e) => setReviewModal({ ...reviewModal, traveler_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-700">Nota (1 a 5) *</label>
                  <select
                    value={reviewModal.rating}
                    onChange={(e) => setReviewModal({ ...reviewModal, rating: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>{n} estrelas</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Vincular Usuário (opcional)</label>
                <select
                  value={reviewModal.traveler_id}
                  onChange={(e) => {
                    const selected = allUsers.find((u) => String(u.id) === e.target.value);
                    setReviewModal({
                      ...reviewModal,
                      traveler_id: e.target.value,
                      traveler_name: selected ? selected.name : reviewModal.traveler_name,
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white"
                >
                  <option value="">Sem vínculo específico (visitante)</option>
                  {allUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.email})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700">Comentário</label>
                <textarea
                  rows={3}
                  value={reviewModal.comment}
                  onChange={(e) => setReviewModal({ ...reviewModal, comment: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-100">
              <button type="button" onClick={() => setReviewModal(null)} className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={savingReview} className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                {savingReview ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>Salvar Avaliação</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Change Access Gate Passcode Modal */}
      {isChangeGateModalOpen && (
        <div
          onClick={() => setIsChangeGateModalOpen(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[110] flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleUpdateGatePasscode}
            className="bg-white w-full max-w-md rounded-2xl border border-zinc-200 p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-3.5">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-zinc-900 text-white flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-zinc-900">Alterar Senha do Bloqueio</h3>
                  <p className="text-xs text-zinc-500">
                    Atualize a senha exigida antes de abrir o acesso restrito.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsChangeGateModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-zinc-100 text-zinc-500 cursor-pointer"
                aria-label="Fechar janela"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {gateModalError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{gateModalError}</span>
              </div>
            )}

            <div className="space-y-3.5">
              {!adminToken && (
                <div className="space-y-1">
                  <label htmlFor="admin-confirm-session-pass" className="block text-xs font-bold text-zinc-700">
                    Senha da sua conta Admin ({user.email})
                  </label>
                  <input
                    id="admin-confirm-session-pass"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={adminConfirmPass}
                    onChange={(e) => setAdminConfirmPass(e.target.value)}
                    placeholder="Confirme sua senha administrativa"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="gate-current-passcode" className="block text-xs font-bold text-zinc-700">
                  Senha Atual do Bloqueio
                </label>
                <div className="relative">
                  <input
                    id="gate-current-passcode"
                    type={showCurrentGatePass ? 'text' : 'password'}
                    required
                    value={currentGatePass}
                    onChange={(e) => setCurrentGatePass(e.target.value)}
                    placeholder="Digite a senha atual do bloqueio"
                    className="w-full px-3.5 pr-10 py-2.5 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentGatePass((prev) => !prev)}
                    aria-label={showCurrentGatePass ? 'Ocultar senha atual' : 'Mostrar senha atual'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  >
                    {showCurrentGatePass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="gate-new-passcode" className="block text-xs font-bold text-zinc-700">
                  Nova Senha do Bloqueio
                </label>
                <div className="relative">
                  <input
                    id="gate-new-passcode"
                    type={showNewGatePass ? 'text' : 'password'}
                    required
                    minLength={4}
                    maxLength={128}
                    value={newGatePass}
                    onChange={(e) => setNewGatePass(e.target.value)}
                    placeholder="Mínimo 4 caracteres"
                    className="w-full px-3.5 pr-10 py-2.5 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewGatePass((prev) => !prev)}
                    aria-label={showNewGatePass ? 'Ocultar nova senha' : 'Mostrar nova senha'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  >
                    {showNewGatePass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="gate-confirm-new-passcode" className="block text-xs font-bold text-zinc-700">
                  Confirmar Nova Senha
                </label>
                <input
                  id="gate-confirm-new-passcode"
                  type={showNewGatePass ? 'text' : 'password'}
                  required
                  minLength={4}
                  maxLength={128}
                  value={confirmNewGatePass}
                  onChange={(e) => setConfirmNewGatePass(e.target.value)}
                  placeholder="Repita a nova senha"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-100">
              <button
                type="button"
                onClick={() => setIsChangeGateModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingGatePass}
                className="px-5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {savingGatePass ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                <span>Atualizar Senha</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

const Help = () => {
  const { page } = useSitePage('help');
  const c = page?.content || {};
  const title = page?.title || 'Central de Ajuda';
  const subtitle = page?.subtitle || 'Como podemos ajudar você hoje?';
  const whatsapp = c.whatsapp || '(48) 99659-7742';
  const whatsappUrl = c.whatsapp_url || 'https://wa.me/5548996597742';
  const whatsappNote = c.whatsapp_note || '* Apenas WhatsApp';
  const email = c.email || 'contato.softdesk@gmail.com';
  const bannerTitle = c.banner_title || 'Ainda tem dúvidas?';
  const bannerDescription =
    c.banner_description ||
    'Nossa equipe está pronta para ajudar você a ter a melhor experiência possível em Santa Catarina.';
  const faqs: Array<{ question: string; answer: string }> = Array.isArray(c.faqs) ? c.faqs : [];

  return (
    <div className="max-w-4xl mx-auto px-4 py-20">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-12"
      >
        <div className="text-center space-y-4">
          <h2 className="text-4xl font-bold text-zinc-900">{title}</h2>
          <p className="text-xl text-zinc-600">{subtitle}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-zinc-50 p-8 rounded-3xl space-y-6 border border-zinc-100">
            <div className="bg-green-100 w-12 h-12 rounded-2xl flex items-center justify-center">
              <MessageCircle className="text-green-600 w-6 h-6" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-zinc-900 mb-2">Suporte via WhatsApp</h3>
              <p className="text-zinc-600 mb-4">Atendimento rápido para dúvidas e suporte técnico.</p>
              <a 
                href={whatsappUrl}
                target="_blank" 
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-green-600 font-bold hover:gap-3 transition-all"
              >
                {whatsapp} <ArrowRight className="w-4 h-4" />
              </a>
              <p className="text-xs text-zinc-400 mt-2">{whatsappNote}</p>
            </div>
          </div>

          <div className="bg-zinc-50 p-8 rounded-3xl space-y-6 border border-zinc-100">
            <div className="bg-blue-100 w-12 h-12 rounded-2xl flex items-center justify-center">
              <Mail className="text-blue-600 w-6 h-6" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-zinc-900 mb-2">E-mail de Contato</h3>
              <p className="text-zinc-600 mb-4">Para parcerias, sugestões ou questões administrativas.</p>
              <a 
                href={`mailto:${email}`}
                className="inline-flex items-center gap-2 text-blue-600 font-bold hover:gap-3 transition-all"
              >
                {email} <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>

        {faqs.length > 0 && (
          <div className="space-y-4">
            <h3 className="text-2xl font-bold text-zinc-900">Perguntas Frequentes</h3>
            <div className="space-y-3">
              {faqs.map((faq, idx) => (
                <div key={idx} className="bg-zinc-50 border border-zinc-200 rounded-2xl p-5 space-y-1.5">
                  <h4 className="font-bold text-zinc-900">{faq.question}</h4>
                  <p className="text-sm text-zinc-600 leading-relaxed">{faq.answer}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="bg-blue-600 rounded-3xl p-10 text-white text-center space-y-6">
          <h3 className="text-2xl font-bold">{bannerTitle}</h3>
          <p className="text-blue-100 max-w-lg mx-auto">
            {bannerDescription}
          </p>
          <div className="flex justify-center gap-4">
            <div className="flex items-center gap-2 bg-white/10 px-4 py-2 rounded-full">
              <Phone className="w-4 h-4" />
              <span className="text-sm font-medium">{whatsapp}</span>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

const StructuredLegalPage = ({
  slug,
  fallbackTitle,
  fallbackUpdated,
  fallbackSections,
}: {
  slug: string;
  fallbackTitle: string;
  fallbackUpdated: string;
  fallbackSections: Array<{ title: string; body: string }>;
}) => {
  const { page } = useSitePage(slug);
  const title = page?.title || fallbackTitle;
  const lastUpdated = page?.content?.last_updated || fallbackUpdated;
  const sections: Array<{ title: string; body: string }> =
    Array.isArray(page?.content?.sections) && page.content.sections.length > 0
      ? page.content.sections
      : fallbackSections;

  return (
    <div className="max-w-4xl mx-auto px-4 py-20">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-8"
      >
        <div className="border-b border-zinc-100 pb-8">
          <h2 className="text-4xl font-bold text-zinc-900 mb-4">{title}</h2>
          {page?.subtitle && <p className="text-zinc-600 mb-2">{page.subtitle}</p>}
          {lastUpdated && <p className="text-zinc-500">Última atualização: {lastUpdated}</p>}
        </div>

        <div className="space-y-6 text-zinc-600 leading-relaxed">
          {sections.map((sec, idx) => (
            <section key={idx} className="space-y-3">
              {sec.title && <h3 className="text-xl font-bold text-zinc-900">{sec.title}</h3>}
              <p className="whitespace-pre-line">{sec.body}</p>
            </section>
          ))}
        </div>
      </motion.div>
    </div>
  );
};

const Terms = () => (
  <StructuredLegalPage
    slug="terms"
    fallbackTitle="Termos de Uso"
    fallbackUpdated="24 de fevereiro de 2026"
    fallbackSections={[
      {
        title: '1. Aceitação dos Termos',
        body: 'Ao acessar e usar a plataforma travelSguide, você concorda em cumprir e estar vinculado a estes Termos de Uso. Se você não concordar com qualquer parte destes termos, não deverá utilizar nossos serviços.',
      },
      {
        title: '2. Descrição do Serviço',
        body: 'A travelSguide é uma plataforma que conecta viajantes a guias de turismo locais em Santa Catarina. Facilitamos a reserva de passeios e experiências, mas não somos os prestadores diretos dos serviços de guia.',
      },
      {
        title: '3. Responsabilidades do Usuário',
        body: 'Os usuários são responsáveis por fornecer informações precisas em seus perfis e reservas. Viajantes devem respeitar as orientações dos guias e as leis locais durante os passeios.',
      },
      {
        title: '4. Pagamentos e Cancelamentos',
        body: 'Os pagamentos são processados de forma segura. O valor pago pelo viajante é retido pela plataforma e liberado ao guia somente após a realização do passeio ou autorização do viajante, garantindo segurança para ambas as partes.',
      },
      {
        title: '5. Propriedade Intelectual',
        body: 'Todo o conteúdo da plataforma, incluindo design, textos e marcas, é de propriedade da travelSguide ou de seus licenciadores, sendo protegido por leis de direitos autorais.',
      },
    ]}
  />
);

const Privacy = () => (
  <StructuredLegalPage
    slug="privacy"
    fallbackTitle="Política de Privacidade"
    fallbackUpdated="24 de fevereiro de 2026"
    fallbackSections={[
      {
        title: '1. Coleta de Informações',
        body: 'Coletamos informações que você nos fornece diretamente, como nome, e-mail e dados de perfil, além de informações sobre suas reservas e interações na plataforma.',
      },
      {
        title: '2. Uso dos Dados',
        body: 'Seus dados são utilizados para processar reservas, personalizar sua experiência, garantir a segurança da plataforma e enviar comunicações importantes sobre seus passeios.',
      },
      {
        title: '3. Compartilhamento de Informações',
        body: 'Compartilhamos informações necessárias entre viajantes e guias para a realização dos passeios. Não vendemos seus dados pessoais a terceiros.',
      },
      {
        title: '4. Segurança',
        body: 'Implementamos medidas de segurança técnicas e organizacionais para proteger seus dados contra acesso não autorizado ou perda.',
      },
    ]}
  />
);

const About = () => {
  const { page } = useSitePage('about');
  const c = page?.content || {};
  const title = page?.title || 'Sobre Nós';
  const heroUrl =
    normalizeMediaUrl(page?.hero_image_url) ||
    '/uploads/florianopolis_centro_historico.jpg';
  const lead =
    c.lead ||
    'Nossa empresa nasceu com o propósito de transformar a forma como viajantes descobrem destinos e se conectam com guias locais em Santa Catarina.';
  const paragraphs: string[] = Array.isArray(c.paragraphs) && c.paragraphs.length > 0
    ? c.paragraphs
    : [
        'Acreditamos que cada viagem deve ser uma experiência autêntica, segura e personalizada, aproximando pessoas e culturas de maneira simples e acessível. Criamos uma plataforma moderna que facilita o encontro entre quem deseja explorar e quem conhece profundamente cada detalhe da região.',
      ];
  const highlight =
    c.highlight ||
    'O projeto foi desenvolvido pela SoftDesk, empresa especializada em soluções tecnológicas inovadoras e escaláveis. Com foco em performance, segurança e experiência do usuário, a SoftDesk aplicou as melhores práticas de desenvolvimento para garantir uma plataforma confiável e preparada para crescer.';
  const closingParagraphs: string[] = Array.isArray(c.closing_paragraphs) && c.closing_paragraphs.length > 0
    ? c.closing_paragraphs
    : [
        'Nosso compromisso é valorizar o turismo local, fortalecer guias independentes e oferecer aos viajantes experiências únicas e memoráveis. Trabalhamos para criar um ambiente transparente, com avaliações reais, pagamentos seguros e comunicação facilitada.',
        'Mais do que um aplicativo, somos um ecossistema que impulsiona a economia regional e promove conexões genuínas. Começamos em Santa Catarina, mas nossa visão é expandir para novos destinos, levando nossa proposta de turismo inteligente para todo o Brasil e, futuramente, para o mundo.',
      ];
  const closingCta =
    c.closing_cta ||
    'Estamos apenas no começo de uma jornada que une tecnologia, turismo e pessoas. E convidamos você a fazer parte dela.';

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <div className="relative h-[60vh] overflow-hidden">
        <img 
          src={heroUrl}
          alt={title}
          className="w-full h-full object-cover"
          referrerPolicy="no-referrer"
          onError={(e) => {
            const img = e.currentTarget;
            if (!img.dataset.fallbackApplied) {
              img.dataset.fallbackApplied = '1';
              img.src = '/uploads/florianopolis_centro_historico.jpg';
            }
          }}
        />
        <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
          <motion.h2 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-6xl md:text-8xl font-bold text-white tracking-tighter"
          >
            {title}
          </motion.h2>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-24">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="space-y-12"
        >
          <div className="space-y-8 text-xl text-zinc-600 leading-relaxed font-light">
            <p className="text-2xl text-zinc-900 font-medium leading-snug">
              {lead}
            </p>
            
            {paragraphs.map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}

            {highlight && (
              <div className="py-8 border-y border-zinc-100 my-12">
                <p className="text-zinc-900">{highlight}</p>
              </div>
            )}

            {closingParagraphs.map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}

            {closingCta && (
              <div className="pt-8">
                <p className="text-3xl font-bold text-blue-600 tracking-tight">
                  {closingCta}
                </p>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
};

const DynamicSitePage = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { page, loaded } = useSitePage(slug || '');

  if (!loaded) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-24 text-center text-zinc-500 flex items-center justify-center gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
        <span>Carregando página...</span>
      </div>
    );
  }

  if (!page) {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center space-y-4">
        <h2 className="text-2xl font-bold text-zinc-900">Página não encontrada</h2>
        <p className="text-sm text-zinc-500">Esta página institucional não existe ou foi ocultada pelo administrador.</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold cursor-pointer"
        >
          Voltar ao Início
        </button>
      </div>
    );
  }

  const sections: Array<{ title: string; body: string }> = Array.isArray(page.content?.sections)
    ? page.content.sections
    : [];

  return (
    <div className="bg-white">
      {page.hero_image_url && (
        <div className="relative h-[40vh] overflow-hidden">
          <img
            src={page.hero_image_url}
            alt={page.title}
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-black/45 flex items-center justify-center p-6 text-center">
            <div className="space-y-2 max-w-3xl">
              <h1 className="text-4xl md:text-6xl font-extrabold text-white tracking-tight">{page.title}</h1>
              {page.subtitle && <p className="text-white/90 text-base md:text-lg">{page.subtitle}</p>}
            </div>
          </div>
        </div>
      )}
      <div className="max-w-4xl mx-auto px-4 py-16 space-y-8">
        {!page.hero_image_url && (
          <div className="border-b border-zinc-100 pb-6 space-y-2">
            <h1 className="text-4xl font-bold text-zinc-900">{page.title}</h1>
            {page.subtitle && <p className="text-zinc-600 text-lg">{page.subtitle}</p>}
            {page.content?.last_updated && (
              <p className="text-xs text-zinc-400">Última atualização: {page.content.last_updated}</p>
            )}
          </div>
        )}
        <div className="space-y-6 text-zinc-600 leading-relaxed">
          {sections.map((sec, idx) => (
            <section key={idx} className="space-y-2">
              {sec.title && <h2 className="text-xl font-bold text-zinc-900">{sec.title}</h2>}
              <p className="whitespace-pre-line">{sec.body}</p>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};

const TourDetailPage = ({ 
  onReserve, 
  user,
  onOpenChat,
  onManagePhotos
}: { 
  onReserve: (t: Tour) => void; 
  user: User | null; 
  onOpenChat?: (contact: any, tour: any) => void;
  onManagePhotos?: (tour: Tour) => void;
}) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [tour, setTour] = useState<Tour | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchTour = useCallback(() => {
    fetch(`/api/tours/${id}`)
      .then(res => res.json())
      .then(data => {
        if (!data.error) setTour(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    window.scrollTo(0, 0);
    setLoading(true);
    fetchTour();
    const handleRefresh = () => fetchTour();
    window.addEventListener('tours-updated', handleRefresh);
    return () => window.removeEventListener('tours-updated', handleRefresh);
  }, [fetchTour]);

  if (loading) return <TourLoadingBuffer message="Carregando mapa e avaliações do passeio..." />;
  if (!tour) {
    return (
      <div className="max-w-md mx-auto py-24 text-center space-y-4">
        <h3 className="text-xl font-bold">Passeio não encontrado</h3>
        <button onClick={() => navigate('/tours')} className="px-6 py-2.5 bg-blue-600 text-white rounded-xl font-bold">
          Ver todos os passeios
        </button>
      </div>
    );
  }

  return (
    <TourDetailModal
      tour={tour}
      currentUser={user}
      onClose={() => (window.history.length > 1 ? navigate(-1) : navigate('/tours'))}
      onReserve={(t) => onReserve(t)}
      onTourUpdated={(updated) => {
        setTour(updated);
        window.dispatchEvent(new CustomEvent('tours-updated'));
      }}
      onOpenChat={onOpenChat}
      onManagePhotos={onManagePhotos}
    />
  );
};

// --- Main App ---

function MainApp() {
  const [user, setUser] = useState<User | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [userAuthToken, setUserAuthToken] = useState<string | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [gateToken, setGateToken] = useState<string | null>(null);
  const [gateSource, setGateSource] = useState<'env' | 'database' | 'unclaimed' | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTour, setSelectedTour] = useState<Tour | null>(null);
  const [tourToAuth, setTourToAuth] = useState<Tour | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [isLangModalOpen, setIsLangModalOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatContact, setChatContact] = useState<any>(null);
  const [chatTour, setChatTour] = useState<any>(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [managingPhotosTour, setManagingPhotosTour] = useState<any>(null);
  const { currentLanguage, t } = useLanguage();

  useEffect(() => {
    const saved = localStorage.getItem('user');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object' && 'auth_token' in parsed) {
          delete parsed.auth_token;
          localStorage.setItem('user', JSON.stringify(parsed));
        }
        setUser(parsed);
        if (parsed?.id) {
          fetch(`/api/users/${parsed.id}`)
            .then(async res => {
              if (res.status === 404) {
                setUser(null);
                setAdminToken(null);
                localStorage.removeItem('user');
                return null;
              }
              return res.ok ? res.json() : null;
            })
            .then(freshUser => {
              if (freshUser && freshUser.id) {
                const { auth_token: _ignored, ...safeUser } = freshUser;
                setUser(safeUser as User);
                localStorage.setItem('user', JSON.stringify(safeUser));
              }
            })
            .catch(() => {});
        }
      } catch {
        localStorage.removeItem('user');
      }
    }

    const quotaHandler = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', quotaHandler);
    return () => window.removeEventListener('gmp-quota-exceeded', quotaHandler);
  }, []);

  const fetchUnreadChatCount = useCallback(() => {
    if (!user?.id) {
      setUnreadChatCount(0);
      return;
    }
    fetch(`/api/unread-messages-count?user_id=${user.id}`)
      .then(res => res.json())
      .then(data => setUnreadChatCount(data.count || 0))
      .catch(() => {});
  }, [user?.id]);

  // Keep unread messages count synced in real time via WebSocket + fallback polling
  useEffect(() => {
    if (!user?.id) {
      setUnreadChatCount(0);
      return;
    }
    fetchUnreadChatCount();
    const interval = setInterval(fetchUnreadChatCount, 12000);

    let disposed = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    let bgWs: WebSocket | null = null;
    try {
      bgWs = new WebSocket(`${protocol}//${window.location.host}/ws/chat?userId=${user.id}`);
      bgWs.onopen = () => {
        if (!disposed && bgWs?.readyState === WebSocket.OPEN) {
          bgWs.send(JSON.stringify({ type: 'auth', userId: user.id }));
        }
      };
      bgWs.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'new_message' || data.type === 'messages_read') {
            fetchUnreadChatCount();
          }
        } catch {
          // Ignore malformed WS message
        }
      };
    } catch {
      // Fallback polling stays active
    }

    return () => {
      disposed = true;
      clearInterval(interval);
      if (bgWs) {
        bgWs.close();
      }
    };
  }, [user?.id, fetchUnreadChatCount]);

  const handleOpenChat = (contact?: any, tour?: any) => {
    if (contact && user && Number(contact.id) === Number(user.id)) {
      setChatContact(null);
    } else {
      setChatContact(contact ?? null);
    }
    setChatTour(tour ?? null);
    setChatOpen(true);
  };

  const handleLogin = (u: User, token?: string) => {
    const { auth_token: _ignored, ...safeUser } = u as User & { auth_token?: string };
    setUser(safeUser);
    localStorage.setItem('user', JSON.stringify(safeUser));
    if (token) {
      setUserAuthToken(token);
      if (safeUser.role === 'admin') {
        setAdminToken(token);
      }
    } else if (safeUser.role !== 'admin') {
      setAdminToken(null);
    }
  };

  const handleLogout = () => {
    setUser(null);
    setAdminToken(null);
    setUserAuthToken(null);
    setProfileModalOpen(false);
    setGateToken(null);
    setGateSource(null);
    localStorage.removeItem('user');
    setUnreadChatCount(0);
  };

  const handleGateUnlocked = (
    tok: string,
    src: 'env' | 'database',
    adminSession?: GateAdminSessionPayload
  ) => {
    setGateToken(tok);
    setGateSource(src);
    if (adminSession?.user && adminSession?.authToken) {
      handleLogin(adminSession.user as User, adminSession.authToken);
    }
  };

  const handleLockGate = () => {
    setGateToken(null);
    setGateSource(null);
  };

  const handleReserve = (tour: Tour) => {
    if (!user) {
      setTourToAuth(tour);
    } else {
      setSelectedTour(tour);
    }
  };

  const handleAuthSuccessAndReserve = (u: User, authToken?: string) => {
    handleLogin(u, authToken);
    if (tourToAuth) {
      setSelectedTour(tourToAuth);
      setTourToAuth(null);
    }
  };

  return (
    <Router>
      <ScrollToTop />
      <div className="min-h-screen bg-white font-sans text-zinc-900">
        {quotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        <Navbar 
          user={user} 
          onLogout={handleLogout} 
          onSearch={setSearchQuery} 
          onOpenLanguageModal={() => setIsLangModalOpen(true)}
          onOpenChat={() => handleOpenChat()}
          onOpenProfile={() => setProfileModalOpen(true)}
          unreadChatCount={unreadChatCount}
        />
        
        <Routes>
          <Route path="/" element={
            <>
              <Hero />
              <HomePillarsSection />
              <TourList 
                searchQuery={searchQuery} 
                onReserve={handleReserve} 
                onOpenChat={handleOpenChat}
                onManagePhotos={(t) => setManagingPhotosTour(t)}
                user={user}
              />
            </>
          } />
          <Route 
            path="/tours" 
            element={
              <TourList 
                searchQuery={searchQuery} 
                onReserve={handleReserve} 
                onOpenChat={handleOpenChat}
                onManagePhotos={(t) => setManagingPhotosTour(t)}
                user={user}
              />
            } 
          />
          <Route path="/tour/:id" element={<TourDetailPage onReserve={handleReserve} user={user} onOpenChat={handleOpenChat} onManagePhotos={(t) => setManagingPhotosTour(t)} />} />
          <Route path="/tours/:id" element={<TourDetailPage onReserve={handleReserve} user={user} onOpenChat={handleOpenChat} onManagePhotos={(t) => setManagingPhotosTour(t)} />} />
          <Route path="/passeio/:id" element={<TourDetailPage onReserve={handleReserve} user={user} onOpenChat={handleOpenChat} onManagePhotos={(t) => setManagingPhotosTour(t)} />} />
          <Route 
            path="/guide/:id" 
            element={
              <GuideProfile 
                user={user} 
                onReserve={handleReserve} 
                onOpenChat={handleOpenChat}
                onManagePhotos={(t) => setManagingPhotosTour(t)}
              />
            } 
          />
          <Route path="/login" element={<Login onLogin={handleLogin} />} />
          <Route path="/register" element={<Register onLogin={handleLogin} />} />
          <Route path="/register-guide" element={<RegisterGuide />} />
          <Route path="/cadastrar-passeio" element={<TourRegisterPage user={user} adminToken={adminToken} mode="create" />} />
          <Route path="/editar-passeio/:id" element={<TourRegisterPage user={user} adminToken={adminToken} mode="edit" />} />
          <Route path="/my-tours" element={
            user?.role === 'guide' ? (
              <MyTours 
                user={user} 
                onManagePhotos={(t) => setManagingPhotosTour(t)}
                onUserUpdated={handleLogin}
                onOpenChat={handleOpenChat}
              />
            ) : (
              <div className="max-w-md mx-auto px-4 py-20 text-center space-y-6">
                <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-3xl flex items-center justify-center mx-auto shadow-sm">
                  <Compass className="w-8 h-8" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-2xl font-bold text-zinc-900">Área do Guia</h3>
                  <p className="text-zinc-500 text-sm">
                    {user ? 'Sua conta atual é de viajante. Para gerenciar e cadastrar passeios, entre com uma conta de guia.' : 'Faça login com sua conta de guia para cadastrar e gerenciar seus passeios.'}
                  </p>
                </div>
                <div className="flex flex-col gap-3">
                  <Link 
                    to="/login" 
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 px-6 rounded-2xl shadow-md transition-all text-sm"
                  >
                    Entrar como Guia
                  </Link>
                  <Link 
                    to="/register-guide" 
                    className="w-full border border-zinc-200 hover:bg-zinc-50 text-zinc-700 font-bold py-3.5 px-6 rounded-2xl transition-all text-sm"
                  >
                    Torne-se um Guia Parceiro
                  </Link>
                </div>
              </div>
            )
          } />
          <Route path="/my-bookings" element={
            user?.role === 'traveler' ? (
              <MyBookings user={user} onOpenChat={handleOpenChat} />
            ) : (
              <div className="max-w-md mx-auto px-4 py-20 text-center space-y-6">
                <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-3xl flex items-center justify-center mx-auto shadow-sm">
                  <Calendar className="w-8 h-8" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-2xl font-bold text-zinc-900">Minhas Reservas</h3>
                  <p className="text-zinc-500 text-sm">
                    Entre como viajante para acompanhar suas reservas e vouchers.
                  </p>
                </div>
                <Link 
                  to="/login" 
                  className="inline-block w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 px-6 rounded-2xl shadow-md transition-all text-sm"
                >
                  Entrar como Viajante
                </Link>
              </div>
            )
          } />
          <Route path="/about" element={<About />} />
          <Route path="/help" element={<Help />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/page/:slug" element={<DynamicSitePage />} />
          <Route path="/workspace" element={<GoogleWorkspaceHub />} />
          <Route
            path="/admin/login"
            element={
              !gateToken ? (
                <AdminAccessGate
                  targetLabel="Acesso Restrito · Login do Administrador"
                  onUnlocked={handleGateUnlocked}
                />
              ) : (
                <AdminLoginPage
                  currentUser={user}
                  hasActiveToken={Boolean(adminToken)}
                  gateToken={gateToken}
                  onLogin={handleLogin}
                  onLogout={handleLogout}
                  onLockGate={handleLockGate}
                  targetLabel="Login do Administrador"
                  defaultRedirect="/admin"
                  redirectOnSuccess={true}
                />
              )
            }
          />
          <Route
            path="/admin-login"
            element={
              !gateToken ? (
                <AdminAccessGate
                  targetLabel="Acesso Restrito · Login do Administrador"
                  onUnlocked={handleGateUnlocked}
                />
              ) : (
                <AdminLoginPage
                  currentUser={user}
                  hasActiveToken={Boolean(adminToken)}
                  gateToken={gateToken}
                  onLogin={handleLogin}
                  onLogout={handleLogout}
                  onLockGate={handleLockGate}
                  targetLabel="Login do Administrador"
                  defaultRedirect="/admin"
                  redirectOnSuccess={true}
                />
              )
            }
          />
          <Route
            path="/login-admin"
            element={
              !gateToken ? (
                <AdminAccessGate
                  targetLabel="Acesso Restrito · Login do Administrador"
                  onUnlocked={handleGateUnlocked}
                />
              ) : (
                <AdminLoginPage
                  currentUser={user}
                  hasActiveToken={Boolean(adminToken)}
                  gateToken={gateToken}
                  onLogin={handleLogin}
                  onLogout={handleLogout}
                  onLockGate={handleLockGate}
                  targetLabel="Login do Administrador"
                  defaultRedirect="/admin"
                  redirectOnSuccess={true}
                />
              )
            }
          />
          <Route
            path="/admin"
            element={
              !gateToken ? (
                <AdminAccessGate
                  targetLabel="Acesso Restrito · Painel Administrativo"
                  onUnlocked={handleGateUnlocked}
                />
              ) : user?.role === 'admin' && Boolean(adminToken) ? (
                <AdminPanel
                  user={user}
                  adminToken={adminToken}
                  onAdminTokenRefreshed={(token) => setAdminToken(token)}
                  initialTab="bookings"
                  gateSource={gateSource}
                  onLockGate={handleLockGate}
                />
              ) : (
                <AdminLoginPage
                  currentUser={user}
                  hasActiveToken={Boolean(adminToken)}
                  gateToken={gateToken}
                  onLogin={handleLogin}
                  onLogout={handleLogout}
                  onLockGate={handleLockGate}
                  targetLabel="Painel Administrativo · Gestão Geral"
                  defaultRedirect="/admin"
                  redirectOnSuccess={false}
                />
              )
            }
          />
          <Route
            path="/admin/smtp"
            element={
              !gateToken ? (
                <AdminAccessGate
                  targetLabel="Acesso Restrito · Destinatários & SMTP"
                  onUnlocked={handleGateUnlocked}
                />
              ) : user?.role === 'admin' && Boolean(adminToken) ? (
                <AdminPanel
                  user={user}
                  adminToken={adminToken}
                  onAdminTokenRefreshed={(token) => setAdminToken(token)}
                  initialTab="smtp_recipients"
                  gateSource={gateSource}
                  onLockGate={handleLockGate}
                />
              ) : (
                <AdminLoginPage
                  currentUser={user}
                  hasActiveToken={Boolean(adminToken)}
                  gateToken={gateToken}
                  onLogin={handleLogin}
                  onLogout={handleLogout}
                  onLockGate={handleLockGate}
                  targetLabel="Destinatários & Sistema SMTP"
                  defaultRedirect="/admin/smtp"
                  redirectOnSuccess={false}
                />
              )
            }
          />
          <Route
            path="/admin/destinatarios"
            element={
              !gateToken ? (
                <AdminAccessGate
                  targetLabel="Acesso Restrito · Destinatários & SMTP"
                  onUnlocked={handleGateUnlocked}
                />
              ) : user?.role === 'admin' && Boolean(adminToken) ? (
                <AdminPanel
                  user={user}
                  adminToken={adminToken}
                  onAdminTokenRefreshed={(token) => setAdminToken(token)}
                  initialTab="smtp_recipients"
                  gateSource={gateSource}
                  onLockGate={handleLockGate}
                />
              ) : (
                <AdminLoginPage
                  currentUser={user}
                  hasActiveToken={Boolean(adminToken)}
                  gateToken={gateToken}
                  onLogin={handleLogin}
                  onLogout={handleLogout}
                  onLockGate={handleLockGate}
                  targetLabel="Destinatários & Sistema SMTP"
                  defaultRedirect="/admin/smtp"
                  redirectOnSuccess={false}
                />
              )
            }
          />
        </Routes>

        <AnimatePresence>
          {tourToAuth && (
            <AuthRequiredModal
              tour={tourToAuth}
              onClose={() => setTourToAuth(null)}
              onSuccess={handleAuthSuccessAndReserve}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {selectedTour && (
            <CheckoutModal 
              tour={selectedTour} 
              user={user}
              onClose={() => setSelectedTour(null)} 
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isLangModalOpen && (
            <LanguageSelectorModal
              isOpen={isLangModalOpen}
              onClose={() => setIsLangModalOpen(false)}
            />
          )}
        </AnimatePresence>

        {/* Real-time Tourist <-> Guide Chat Drawer */}
        <ChatDrawer 
          isOpen={chatOpen}
          onClose={() => {
            setChatOpen(false);
            fetchUnreadChatCount();
          }}
          currentUser={user}
          initialContact={chatContact}
          initialTour={chatTour}
          onMessagesUpdated={fetchUnreadChatCount}
          onRequireLogin={() => {
            setChatOpen(false);
            window.location.href = '/login';
          }}
        />

        {/* Guide Photo Manager Modal (Direct Upload / Camera / Presets) */}
        {managingPhotosTour && (
          <GuidePhotoManagerModal 
            tour={managingPhotosTour}
            onClose={() => setManagingPhotosTour(null)}
            onPhotosUpdated={() => {
              window.dispatchEvent(new CustomEvent('tours-updated'));
            }}
          />
        )}

        {/* User Profile Edit Modal (triggered from clicking user icon in Navbar) */}
        <UserProfileModal
          isOpen={profileModalOpen}
          user={user}
          authToken={userAuthToken || adminToken}
          onClose={() => setProfileModalOpen(false)}
          onUserUpdated={(updated) => handleLogin(updated as User)}
        />

        <footer className="bg-zinc-900 text-white py-16 mt-20">
          <div className="max-w-7xl mx-auto px-4 grid grid-cols-1 md:grid-cols-4 gap-12">
            <div className="col-span-2">
              <div className="flex items-center gap-2 mb-6">
                <div className="bg-blue-600 p-2 rounded-lg">
                  <MapPin className="text-white w-5 h-5" />
                </div>
                <span className="font-bold text-2xl tracking-tight">travelSguide</span>
              </div>
              <p className="text-zinc-400 max-w-sm leading-relaxed mb-6">
                Transformando sua viagem em uma experiência inesquecível através de conexões reais com guias credenciados.
              </p>

              {/* Language Switcher Button in Footer */}
              <div>
                <button
                  type="button"
                  onClick={() => setIsLangModalOpen(true)}
                  className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-zinc-800 hover:bg-zinc-700/90 border border-zinc-700 text-white text-xs font-semibold transition-all group cursor-pointer shadow-sm"
                >
                  <Globe className="w-4 h-4 text-blue-400 group-hover:rotate-45 transition-transform" />
                  <span className="text-base leading-none">{currentLanguage.flag}</span>
                  <span>{currentLanguage.nativeName}</span>
                  <span className="text-blue-300 bg-blue-500/20 px-2 py-0.5 rounded-md text-[10px] font-bold ml-1">
                    {t('select_language')}
                  </span>
                </button>
              </div>
            </div>
            <div>
              <h4 className="font-bold mb-6 text-lg">Plataforma</h4>
              <ul className="space-y-4 text-zinc-400 text-sm">
                <li><Link to="/tours" className="hover:text-blue-500 transition-colors">{t('explore')}</Link></li>
                <li><Link to="/register-guide" className="hover:text-blue-500 transition-colors">{t('hero_guide_btn')}</Link></li>
                <li><Link to="/workspace" className="hover:text-blue-500 transition-colors">Google Drive & Gmail</Link></li>
                <li><Link to="/about" className="hover:text-blue-500 transition-colors">Sobre Nós</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-bold mb-6 text-lg">Suporte</h4>
              <ul className="space-y-4 text-zinc-400 text-sm">
                <li><Link to="/help" className="hover:text-blue-500 transition-colors">Ajuda</Link></li>
                <li><Link to="/terms" className="hover:text-blue-500 transition-colors">Termos de Uso</Link></li>
                <li><Link to="/privacy" className="hover:text-blue-500 transition-colors">Privacidade</Link></li>
                <li>
                  <Link
                    to={user?.role === 'admin' ? '/admin' : '/admin/login'}
                    className="hover:text-blue-500 transition-colors"
                  >
                    Área Administrativa
                  </Link>
                </li>
              </ul>
            </div>
          </div>
          <div className="max-w-7xl mx-auto px-4 mt-16 pt-8 border-t border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4 text-zinc-500 text-xs sm:text-sm">
            <div>
              © 2024 travelSguide. Todos os direitos reservados.
            </div>
            <div className="flex items-center gap-2">
              <Globe className="w-3.5 h-3.5 text-zinc-500" />
              <span>{currentLanguage.name} • {currentLanguage.code}</span>
            </div>
          </div>
        </footer>
      </div>
    </Router>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <MainApp />
    </LanguageProvider>
  );
}
