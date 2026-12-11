import React, { useEffect, useState } from 'react';

export const FacebookIcon = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M22.675 0H1.325C.593 0 0 .593 0 1.325v21.351C0 23.407.593 24 1.325 24H12.82v-9.294H9.692v-3.622h3.128V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12V24h6.116c.73 0 1.323-.593 1.323-1.325V1.325C24 .593 23.407 0 22.675 0z" />
  </svg>
);

interface FacebookAuthButtonProps {
  role: 'traveler' | 'guide';
  label: string;
  compact?: boolean;
  onOAuthSuccess: (user: any, emailNotification?: any, authToken?: string) => void;
  onFallbackModal: () => void;
  onError?: (message: string) => void;
}

const isTrustedOAuthOrigin = (origin: string): boolean => {
  if (!origin) return false;
  if (origin === window.location.origin) return true;
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    return (
      (parsed.protocol === 'https:' && host.endsWith('.run.app')) ||
      ((parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        (host === 'localhost' || host === '127.0.0.1'))
    );
  } catch {
    return false;
  }
};

export const FacebookAuthButton: React.FC<FacebookAuthButtonProps> = ({
  role,
  label,
  compact = false,
  onOAuthSuccess,
  onFallbackModal,
  onError,
}) => {
  const [oauthUrl, setOauthUrl] = useState<string | null>(null);
  const [isConfigured, setIsConfigured] = useState(false);

  useEffect(() => {
    let active = true;
    const origin = window.location.origin;
    fetch(`/api/auth/facebook/url?role=${encodeURIComponent(role)}&origin=${encodeURIComponent(origin)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.configured && typeof data.url === 'string') {
          setIsConfigured(true);
          setOauthUrl(data.url);
        } else {
          setIsConfigured(false);
          setOauthUrl(null);
        }
      })
      .catch(() => {
        if (!active) return;
        setIsConfigured(false);
        setOauthUrl(null);
      });

    return () => {
      active = false;
    };
  }, [role]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      const data = event.data;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'FACEBOOK_OAUTH_SUCCESS' && data.user) {
        onOAuthSuccess(data.user, data.email_notification, data.auth_token);
      } else if (data.type === 'FACEBOOK_OAUTH_ERROR') {
        onError?.(data.error || 'Não foi possível concluir a entrada com o Facebook.');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onOAuthSuccess, onError]);

  const handleClick = () => {
    if (isConfigured && oauthUrl) {
      const popup = window.open(oauthUrl, 'facebook_oauth_popup', 'width=600,height=700');
      if (!popup) {
        onError?.('Permita pop-ups no navegador para entrar com sua conta do Facebook.');
        onFallbackModal();
      }
      return;
    }
    onFallbackModal();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`w-full flex items-center justify-center gap-3 ${
        compact ? 'py-3.5 px-6' : 'py-4 px-6'
      } rounded-2xl bg-[#1877F2] hover:bg-[#166FE5] text-white font-bold text-sm transition-all shadow-sm active:scale-[0.99] group cursor-pointer`}
    >
      <FacebookIcon className="w-5 h-5 text-white group-hover:scale-110 transition-transform" />
      <span>{label}</span>
    </button>
  );
};
