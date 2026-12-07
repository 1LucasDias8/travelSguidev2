import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  X,
  Send,
  MessageSquare,
  ShieldCheck,
  Compass,
  Check,
  CheckCheck,
  ChevronLeft,
  Sparkles,
  Inbox,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

export interface ChatMessage {
  id: number;
  tour_id?: number | null;
  sender_id: number;
  receiver_id: number;
  sender_name: string;
  sender_role: 'traveler' | 'guide' | string;
  content: string;
  is_read: number;
  created_at: string;
  tour_title?: string | null;
  clientTempId?: string;
}

export interface ConversationItem {
  other_user: {
    id: number;
    name: string;
    role: string;
    email?: string;
    avatar?: string;
    is_verified?: number;
  };
  last_message?: ChatMessage | null;
  unread_count: number;
  tour_id?: number | null;
  tour_title?: string | null;
}

export interface ChatContact {
  id: number;
  name: string;
  role: string;
  avatar?: string;
  is_verified?: number;
}

interface ChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: {
    id: number;
    name: string;
    role: string;
    avatar?: string;
  } | null;
  initialContact?: ChatContact | null;
  initialTour?: {
    id: number;
    title: string;
  } | null;
  onRequireLogin?: () => void;
  onMessagesUpdated?: () => void;
}

const QUICK_INQUIRIES = [
  'Olá! O passeio ainda tem vagas disponíveis?',
  'Qual é o ponto exato de encontro?',
  'O que recomenda levar para o passeio?',
  'Vocês oferecem transporte até o local?',
];

export function ChatDrawer({
  isOpen,
  onClose,
  currentUser,
  initialContact,
  initialTour,
  onRequireLogin,
  onMessagesUpdated,
}: ChatDrawerProps) {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeContact, setActiveContact] = useState<ChatContact | null>(null);
  const [activeTour, setActiveTour] = useState<{ id: number; title: string } | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [inputContent, setInputContent] = useState('');
  const [sending, setSending] = useState(false);
  const [isConnectedWs, setIsConnectedWs] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Refs to keep latest state accessible inside persistent WebSocket callbacks
  const activeContactRef = useRef<ChatContact | null>(activeContact);
  const currentUserRef = useRef(currentUser);
  const onMessagesUpdatedRef = useRef(onMessagesUpdated);

  useEffect(() => {
    activeContactRef.current = activeContact;
  }, [activeContact]);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    onMessagesUpdatedRef.current = onMessagesUpdated;
  }, [onMessagesUpdated]);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  }, []);

  // Synchronize initial contact/tour whenever drawer opens or selection props change
  useEffect(() => {
    if (!isOpen) return;

    setErrorBanner(null);
    if (initialContact && currentUser && Number(initialContact.id) === Number(currentUser.id)) {
      // Never open a self-chat; fall back to inbox with optional tour context
      setActiveContact(null);
      setActiveTour(initialTour || null);
      return;
    }

    setActiveContact(initialContact || null);
    setActiveTour(initialTour || null);
  }, [isOpen, initialContact, initialTour, currentUser?.id]);

  // Fetch all conversations for current user
  const fetchConversations = useCallback(async () => {
    const user = currentUserRef.current;
    if (!user) return;
    setLoadingConversations(true);
    try {
      const res = await fetch(`/api/conversations?user_id=${user.id}`);
      if (res.ok) {
        const data: ConversationItem[] = await res.json();
        setConversations(data);
      }
    } catch (err) {
      console.error('Erro ao carregar conversas:', err);
    } finally {
      setLoadingConversations(false);
    }
  }, []);

  const fetchConversationsRef = useRef(fetchConversations);
  useEffect(() => {
    fetchConversationsRef.current = fetchConversations;
  }, [fetchConversations]);

  // Fetch unified message thread between current user and active contact
  const fetchMessages = useCallback(
    async (silent = false) => {
      const user = currentUserRef.current;
      const contact = activeContactRef.current;
      if (!user || !contact) return;

      if (!silent) setLoadingMessages(true);
      try {
        const res = await fetch(`/api/messages?user_id=${user.id}&with_user=${contact.id}`);
        if (res.ok) {
          const data: ChatMessage[] = await res.json();
          setMessages((prev) => {
            // Preserve any still-pending optimistic messages while syncing persisted rows
            const pendingTemps = prev.filter(
              (m) => m.id < 0 && !data.some((persisted) => persisted.content === m.content && persisted.sender_id === m.sender_id)
            );
            return [...data, ...pendingTemps];
          });
          if (!silent) scrollToBottom();
          onMessagesUpdatedRef.current?.();
        }
      } catch (err) {
        console.error('Erro ao carregar mensagens:', err);
      } finally {
        if (!silent) setLoadingMessages(false);
      }
    },
    [scrollToBottom]
  );

  // Persistent WebSocket connection on /ws/chat with auto-reconnect (independent of activeContact changes)
  useEffect(() => {
    if (!isOpen || !currentUser?.id) {
      setIsConnectedWs(false);
      return;
    }

    let isDisposed = false;
    let attempt = 0;
    let hasOpened = false;

    const connect = () => {
      if (isDisposed) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/chat?userId=${currentUser.id}`;

      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (isDisposed) {
            ws.close();
            return;
          }
          attempt = 0;
          hasOpened = true;
          setIsConnectedWs(true);
          ws.send(JSON.stringify({ type: 'auth', userId: currentUser.id }));

          if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
          pingTimerRef.current = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'ping' }));
            }
          }, 25000);

          // Re-sync state after reconnect
          fetchConversationsRef.current();
          if (activeContactRef.current) {
            fetchMessages(true);
          }
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            const me = currentUserRef.current;
            const contact = activeContactRef.current;
            if (!me) return;

            if (data.type === 'new_message') {
              const newMsg: ChatMessage = data.payload;
              const clientTempId = data.clientTempId;

              const belongsToActiveThread =
                contact &&
                ((Number(newMsg.sender_id) === Number(contact.id) && Number(newMsg.receiver_id) === Number(me.id)) ||
                  (Number(newMsg.sender_id) === Number(me.id) && Number(newMsg.receiver_id) === Number(contact.id)));

              if (belongsToActiveThread) {
                setMessages((prev) => {
                  if (prev.some((m) => m.id === newMsg.id)) {
                    return prev;
                  }
                  if (clientTempId) {
                    const tempIdx = prev.findIndex((m) => m.clientTempId === clientTempId);
                    if (tempIdx !== -1) {
                      const next = [...prev];
                      next[tempIdx] = newMsg;
                      return next;
                    }
                  }
                  return [...prev, newMsg];
                });
                scrollToBottom();

                // If incoming message from active partner while drawer is open, mark as read immediately
                if (Number(newMsg.sender_id) === Number(contact.id) && Number(newMsg.receiver_id) === Number(me.id)) {
                  if (ws.readyState === WebSocket.OPEN) {
                    ws.send(JSON.stringify({ type: 'mark_read', userId: me.id, withUserId: contact.id }));
                  } else {
                    fetch('/api/messages/mark-read', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ user_id: me.id, with_user: contact.id }),
                    }).catch(() => {});
                  }
                }
              }

              fetchConversationsRef.current();
              onMessagesUpdatedRef.current?.();
            } else if (data.type === 'messages_read') {
              const readerId = Number(data.reader_id);
              if (contact && Number(contact.id) === readerId) {
                setMessages((prev) =>
                  prev.map((m) => (Number(m.sender_id) === Number(me.id) ? { ...m, is_read: 1 } : m))
                );
              }
              fetchConversationsRef.current();
            } else if (data.type === 'chat_error') {
              const clientTempId = data.clientTempId;
              if (clientTempId) {
                setMessages((prev) => prev.filter((m) => m.clientTempId !== clientTempId));
              }
              setErrorBanner(data.error || 'Não foi possível entregar a mensagem.');
            }
          } catch (e) {
            console.error('WS message parse error:', e);
          }
        };

        ws.onclose = () => {
          setIsConnectedWs(false);
          if (pingTimerRef.current) {
            window.clearInterval(pingTimerRef.current);
            pingTimerRef.current = null;
          }
          if (!isDisposed) {
            attempt += 1;
            if (!hasOpened && attempt >= 2) {
              // Serverless environments (e.g. Vercel) do not support persistent WebSockets; rely on HTTP polling
              return;
            }
            const delay = Math.min(1000 * Math.pow(1.6, attempt), 8000);
            reconnectTimerRef.current = window.setTimeout(connect, delay);
          }
        };

        ws.onerror = () => {
          setIsConnectedWs(false);
        };
      } catch (e) {
        console.error('WS connection error:', e);
        setIsConnectedWs(false);
      }
    };

    connect();

    return () => {
      isDisposed = true;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (pingTimerRef.current) {
        window.clearInterval(pingTimerRef.current);
        pingTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [isOpen, currentUser?.id, fetchMessages, scrollToBottom]);

  // Load conversations when opening drawer or returning to inbox
  useEffect(() => {
    if (isOpen && currentUser) {
      fetchConversations();
    }
  }, [isOpen, currentUser, activeContact, fetchConversations]);

  // Load messages whenever active contact changes
  useEffect(() => {
    if (isOpen && currentUser && activeContact) {
      setMessages([]);
      fetchMessages(false);
    }
  }, [isOpen, currentUser, activeContact?.id, fetchMessages]);

  // Fallback polling every 4 seconds when WS is unavailable
  useEffect(() => {
    if (!isOpen || !currentUser || isConnectedWs) return;

    const interval = window.setInterval(() => {
      fetchConversations();
      if (activeContact) {
        fetchMessages(true);
      }
    }, 4000);

    return () => window.clearInterval(interval);
  }, [isOpen, currentUser, activeContact, isConnectedWs, fetchMessages, fetchConversations]);

  // Send message reliably via HTTP + WS broadcast, with optimistic UI & rollback
  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend ?? inputContent).trim();
    if (!text || !currentUser || !activeContact || sending) return;

    if (Number(currentUser.id) === Number(activeContact.id)) {
      setErrorBanner('Não é possível enviar mensagens para si mesmo.');
      return;
    }

    setErrorBanner(null);
    setSending(true);

    const clientTempId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const optimisticMsg: ChatMessage = {
      id: -Date.now(),
      tour_id: activeTour?.id || null,
      tour_title: activeTour?.title || null,
      sender_id: currentUser.id,
      receiver_id: activeContact.id,
      sender_name: currentUser.name,
      sender_role: currentUser.role,
      content: text,
      is_read: 0,
      created_at: new Date().toISOString(),
      clientTempId,
    };

    setMessages((prev) => [...prev, optimisticMsg]);
    if (!textToSend) setInputContent('');
    scrollToBottom();

    const payload = {
      tour_id: activeTour?.id || null,
      sender_id: currentUser.id,
      receiver_id: activeContact.id,
      sender_name: currentUser.name,
      sender_role: currentUser.role,
      content: text,
      clientTempId,
    };

    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        // Rollback optimistic message and restore draft if needed
        setMessages((prev) => prev.filter((m) => m.clientTempId !== clientTempId));
        if (!textToSend) setInputContent(text);
        setErrorBanner(data?.error || 'Erro ao enviar mensagem. Tente novamente.');
        return;
      }

      const persistedMsg: ChatMessage = data;
      setMessages((prev) => {
        if (prev.some((m) => m.id === persistedMsg.id)) {
          return prev.filter((m) => m.clientTempId !== clientTempId);
        }
        const tempIdx = prev.findIndex((m) => m.clientTempId === clientTempId);
        if (tempIdx !== -1) {
          const next = [...prev];
          next[tempIdx] = persistedMsg;
          return next;
        }
        return [...prev, persistedMsg];
      });
      fetchConversations();
      onMessagesUpdated?.();
    } catch (err) {
      console.error('Erro ao enviar mensagem:', err);
      setMessages((prev) => prev.filter((m) => m.clientTempId !== clientTempId));
      if (!textToSend) setInputContent(text);
      setErrorBanner('Falha de conexão ao enviar mensagem. Verifique sua rede e tente novamente.');
    } finally {
      setSending(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[130] flex justify-end transition-opacity"
    >
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 280 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white h-full shadow-2xl flex flex-col justify-between overflow-hidden relative"
      >
        {/* Top Header */}
        <div className="p-4 sm:p-5 border-b border-zinc-100 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            {activeContact && (
              <button
                type="button"
                onClick={() => {
                  setActiveContact(null);
                  setActiveTour(null);
                  setErrorBanner(null);
                }}
                className="p-1.5 hover:bg-white/20 rounded-full transition-colors cursor-pointer shrink-0"
                title="Voltar para todas as conversas"
              >
                <ChevronLeft className="w-5 h-5 text-white" />
              </button>
            )}

            <div className="relative shrink-0">
              <div className="w-10 h-10 rounded-2xl bg-white/20 text-white flex items-center justify-center font-black overflow-hidden shadow-inner">
                {activeContact ? (
                  activeContact.avatar ? (
                    <img src={activeContact.avatar} alt="" className="w-full h-full object-cover" />
                  ) : (
                    activeContact.name.charAt(0).toUpperCase()
                  )
                ) : (
                  <MessageSquare className="w-5 h-5 text-white" />
                )}
              </div>
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-blue-600 ${
                  isConnectedWs ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
                title={isConnectedWs ? 'Conectado em tempo real' : 'Sincronização ativa'}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-base font-bold text-white leading-tight truncate">
                  {activeContact ? activeContact.name : 'Mensagens & Chat'}
                </h3>
                {activeContact?.is_verified === 1 && (
                  <span title="Guia Verificado" className="inline-flex shrink-0">
                    <ShieldCheck className="w-4 h-4 text-emerald-300" />
                  </span>
                )}
              </div>
              <p className="text-[11px] text-blue-100 flex items-center gap-1 truncate">
                {activeContact
                  ? activeContact.role === 'guide'
                    ? 'Guia Turístico Parceiro'
                    : 'Viajante'
                  : currentUser?.role === 'guide'
                    ? 'Conversas com viajantes'
                    : 'Converse diretamente com o guia'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {currentUser && (
              <button
                type="button"
                onClick={() => {
                  fetchConversations();
                  if (activeContact) fetchMessages(true);
                }}
                className="p-2 hover:bg-white/20 rounded-full transition-colors text-white cursor-pointer"
                title="Atualizar mensagens"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 hover:bg-white/20 rounded-full transition-colors text-white cursor-pointer"
              title="Fechar chat"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tour context banner if attached */}
        {activeContact && activeTour && (
          <div className="bg-blue-50/80 px-4 py-2 border-b border-blue-100 flex items-center justify-between text-xs text-blue-900">
            <span className="flex items-center gap-1.5 font-medium truncate">
              <Compass className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
              <span className="truncate">
                Assunto: <strong>{activeTour.title}</strong>
              </span>
            </span>
          </div>
        )}

        {/* Inline error alert */}
        {errorBanner && (
          <div className="bg-red-50 border-b border-red-200 px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-red-700 font-medium">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorBanner}</span>
            </span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-red-500 hover:text-red-700 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Content Body: Either active chat or conversations list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-zinc-50/60">
          {!currentUser ? (
            /* Unauthenticated state */
            <div className="text-center py-20 px-6 space-y-4">
              <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-3xl flex items-center justify-center mx-auto">
                <MessageSquare className="w-8 h-8" />
              </div>
              <h4 className="text-xl font-bold text-zinc-900">Faça login para conversar</h4>
              <p className="text-xs text-zinc-500 max-w-xs mx-auto">
                Para enviar e receber mensagens em tempo real entre viajante e guia, acesse sua conta.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequireLogin?.();
                }}
                className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer"
              >
                Entrar ou Criar Conta
              </button>
            </div>
          ) : !activeContact ? (
            /* Conversations List */
            <div className="space-y-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Suas Conversas Ativas
                </span>
                <span className="text-xs text-zinc-500 font-medium tabular-nums">
                  {conversations.length} {conversations.length === 1 ? 'conversa' : 'conversas'}
                </span>
              </div>

              {loadingConversations && conversations.length === 0 ? (
                <div className="text-center py-12 text-xs text-zinc-400">
                  Carregando suas conversas...
                </div>
              ) : conversations.length === 0 ? (
                <div className="text-center py-16 px-4 bg-white rounded-3xl border border-dashed border-zinc-200 space-y-3">
                  <Inbox className="w-10 h-10 text-zinc-300 mx-auto" />
                  <p className="text-sm font-bold text-zinc-700">Nenhuma conversa iniciada ainda.</p>
                  <p className="text-xs text-zinc-400">
                    {currentUser.role === 'guide'
                      ? 'Quando um viajante enviar uma dúvida ou fizer uma reserva, a conversa aparecerá aqui automaticamente.'
                      : 'Acesse qualquer passeio turístico e clique em "Conversar com o Guia" para tirar dúvidas em tempo real.'}
                  </p>
                </div>
              ) : (
                conversations.map((conv) => (
                  <div
                    key={conv.other_user.id}
                    onClick={() => {
                      setErrorBanner(null);
                      setActiveContact(conv.other_user);
                      if (conv.tour_id && conv.tour_title) {
                        setActiveTour({ id: conv.tour_id, title: conv.tour_title });
                      } else {
                        setActiveTour(null);
                      }
                    }}
                    className="p-3.5 bg-white rounded-2xl border border-zinc-200/80 hover:border-blue-400 hover:shadow-md transition-all cursor-pointer flex items-center justify-between gap-3 group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-zinc-100 flex items-center justify-center font-bold text-zinc-700 overflow-hidden flex-shrink-0">
                        {conv.other_user.avatar ? (
                          <img src={conv.other_user.avatar} alt="" className="w-full h-full object-cover" />
                        ) : (
                          conv.other_user.name.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h4 className="text-sm font-bold text-zinc-900 group-hover:text-blue-600 transition-colors truncate">
                            {conv.other_user.name}
                          </h4>
                          {conv.other_user.is_verified === 1 && (
                            <ShieldCheck className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
                          )}
                          <span className="text-[10px] font-semibold text-zinc-400">
                            · {conv.other_user.role === 'guide' ? 'Guia' : 'Viajante'}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 truncate">
                          {conv.last_message?.sender_id === currentUser.id ? 'Você: ' : ''}
                          {conv.last_message?.content || 'Inicie a conversa'}
                        </p>
                        {conv.tour_title && (
                          <span className="text-[10px] text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md font-medium inline-block mt-1 truncate max-w-full">
                            {conv.tour_title}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 flex-shrink-0">
                      {conv.last_message && (
                        <span className="text-[10px] text-zinc-400 tabular-nums">
                          {new Date(conv.last_message.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      )}
                      {conv.unread_count > 0 && (
                        <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-black flex items-center justify-center shadow-xs tabular-nums">
                          {conv.unread_count}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            /* Active Chat Messages */
            <div className="space-y-3">
              {loadingMessages ? (
                <div className="text-center py-12 text-xs text-zinc-400">
                  Carregando histórico da conversa...
                </div>
              ) : messages.length === 0 ? (
                <div className="text-center py-10 px-4 bg-white/80 rounded-3xl border border-zinc-200/80 space-y-2">
                  <Sparkles className="w-8 h-8 text-blue-500 mx-auto" />
                  <p className="text-sm font-bold text-zinc-800">Inicie uma conversa direta!</p>
                  <p className="text-xs text-zinc-500">
                    Envie uma mensagem para {activeContact.name} sobre horários, ponto de encontro ou roteiro.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = Number(msg.sender_id) === Number(currentUser.id);
                  const isTemp = msg.id < 0;

                  return (
                    <div
                      key={msg.clientTempId || msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-1.5 mb-1 px-1 text-[11px] text-zinc-400 font-medium">
                        <span>{isMine ? 'Você' : msg.sender_name || activeContact.name}</span>
                        {msg.sender_role === 'guide' && (
                          <span className="text-[9px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-bold">
                            Guia
                          </span>
                        )}
                      </div>

                      {msg.tour_title && (
                        <span className="text-[10px] text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md mb-1 border border-blue-100">
                          {msg.tour_title}
                        </span>
                      )}

                      <div
                        className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed shadow-xs break-words ${
                          isMine
                            ? 'bg-blue-600 text-white rounded-tr-xs'
                            : 'bg-white text-zinc-800 border border-zinc-200 rounded-tl-xs'
                        } ${isTemp ? 'opacity-80' : ''}`}
                      >
                        {msg.content}
                      </div>

                      <div className="flex items-center gap-1 text-[10px] text-zinc-400 mt-1 px-1 tabular-nums">
                        <span>
                          {new Date(msg.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {isMine && (
                          msg.is_read ? (
                            <span title="Lida" className="inline-flex">
                              <CheckCheck className="w-3.5 h-3.5 text-blue-500" />
                            </span>
                          ) : (
                            <span title={isTemp ? 'Enviando...' : 'Enviada'} className="inline-flex">
                              <Check className="w-3.5 h-3.5 text-zinc-400" />
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Bottom Input Area (only when in active conversation) */}
        {currentUser && activeContact && (
          <div className="p-3 sm:p-4 bg-white border-t border-zinc-100 space-y-2">
            {/* Quick Inquiries suggestions (only for travelers starting a conversation) */}
            {currentUser.role !== 'guide' && messages.length < 3 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                {QUICK_INQUIRIES.map((q, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSendMessage(q)}
                    className="text-[11px] bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium px-3 py-1 rounded-full whitespace-nowrap transition-colors border border-blue-100 flex-shrink-0 cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                placeholder={`Mensagem para ${activeContact.name}...`}
                value={inputContent}
                onChange={(e) => setInputContent(e.target.value)}
                className="flex-1 bg-zinc-100 border border-zinc-200 rounded-2xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-medium text-zinc-800"
              />

              <button
                type="submit"
                disabled={!inputContent.trim() || sending}
                className="bg-blue-600 disabled:opacity-40 hover:bg-blue-700 text-white p-3 rounded-2xl shadow-md transition-all active:scale-95 flex items-center justify-center cursor-pointer"
                title="Enviar mensagem"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </motion.div>
    </div>
  );
}
