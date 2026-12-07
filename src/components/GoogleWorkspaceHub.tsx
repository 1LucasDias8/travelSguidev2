import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  ChevronRight,
  Download,
  Edit3,
  ExternalLink,
  File as FileIcon,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  Inbox,
  Loader2,
  LogOut,
  Mail,
  MailOpen,
  RefreshCw,
  Reply,
  RotateCcw,
  Search,
  Send,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  getWorkspaceAccessToken,
  getWorkspaceFirebaseUser,
  googleWorkspaceSignIn,
  initWorkspaceAuth,
  logoutWorkspace,
  workspaceApiFetch,
  WorkspaceAuthExpiredError,
} from '../lib/googleWorkspaceAuth';
import { GoogleSignInButton } from './GoogleSignInButton';

interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  trashed?: boolean;
  starred?: boolean;
  parents?: string[];
}

interface GmailMessageHeader {
  name: string;
  value: string;
}

interface GmailPart {
  mimeType?: string;
  body?: { data?: string; size?: number };
  parts?: GmailPart[];
}

interface GmailMessageSummary {
  id: string;
  threadId: string;
  snippet: string;
  labelIds: string[];
  subject: string;
  from: string;
  to: string;
  date: string;
  isUnread: boolean;
  isStarred: boolean;
  plainText: string;
  htmlBody: string;
}

interface ConfirmActionState {
  title: string;
  description: string;
  items?: string[];
  confirmLabel: string;
  variant: 'primary' | 'danger';
  onConfirm: () => Promise<void>;
}

interface GoogleWorkspaceHubProps {
  embedded?: boolean;
  initialSection?: 'drive' | 'gmail';
}

const FOLDER_MIME = 'application/vnd.google-apps.folder';

function decodeBase64UrlUtf8(raw?: string): string {
  if (!raw) return '';
  try {
    const normalized = raw.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return '';
  }
}

function encodeUtf8Base64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeMimeHeaderWord(text: string): string {
  const cleaned = text.replace(/[\r\n]+/g, ' ').trim();
  if (/^[\x20-\x7E]*$/.test(cleaned)) return cleaned;
  const bytes = new TextEncoder().encode(cleaned);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function extractEmailBodies(payload?: GmailPart): { plainText: string; htmlBody: string } {
  let plainText = '';
  let htmlBody = '';

  const walk = (part?: GmailPart) => {
    if (!part) return;
    if (part.mimeType === 'text/plain' && part.body?.data && !plainText) {
      plainText = decodeBase64UrlUtf8(part.body.data);
    } else if (part.mimeType === 'text/html' && part.body?.data && !htmlBody) {
      htmlBody = decodeBase64UrlUtf8(part.body.data);
    }
    if (Array.isArray(part.parts)) {
      for (const child of part.parts) {
        walk(child);
      }
    }
  };

  walk(payload);

  if (!plainText && htmlBody && typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(htmlBody, 'text/html');
      doc.querySelectorAll('script, style, noscript').forEach((el) => el.remove());
      plainText = (doc.body?.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
    } catch {
      plainText = '';
    }
  }

  return { plainText, htmlBody };
}

function formatFileSize(bytesStr?: string): string {
  if (!bytesStr) return '—';
  const bytes = Number(bytesStr);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDateTime(isoOrDate?: string): string {
  if (!isoOrDate) return '—';
  const dt = new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) return isoOrDate;
  return dt.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getFriendlyMimeLabel(mimeType: string): string {
  if (mimeType === FOLDER_MIME) return 'Pasta';
  if (mimeType === 'application/vnd.google-apps.document') return 'Google Docs';
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return 'Google Sheets';
  if (mimeType === 'application/vnd.google-apps.presentation') return 'Google Slides';
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType.startsWith('image/')) return 'Imagem';
  if (mimeType.startsWith('text/')) return 'Texto';
  return 'Arquivo';
}

function isSafeExternalUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const GoogleWorkspaceHub: React.FC<GoogleWorkspaceHubProps> = ({
  embedded = false,
  initialSection = 'drive',
}) => {
  const [needsAuth, setNeedsAuth] = useState<boolean>(() => !getWorkspaceAccessToken());
  const [googleUser, setGoogleUser] = useState<FirebaseUser | null>(() => getWorkspaceFirebaseUser());
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [activeSection, setActiveSection] = useState<'drive' | 'gmail'>(initialSection);

  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmActionState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Google Drive state
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveSearch, setDriveSearch] = useState('');
  const [driveFilter, setDriveFilter] = useState<'all' | 'folders' | 'docs' | 'images' | 'starred' | 'trash'>('all');
  const [folderTrail, setFolderTrail] = useState<Array<{ id: string; name: string }>>([
    { id: 'root', name: 'Meu Drive' },
  ]);
  const [selectedFileIds, setSelectedFileIds] = useState<Set<string>>(new Set());
  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewNoteModal, setShowNewNoteModal] = useState(false);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteBody, setNewNoteBody] = useState('');
  const [renameTarget, setRenameTarget] = useState<DriveFileItem | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const fileUploadInputRef = useRef<HTMLInputElement | null>(null);

  // Gmail state
  const [gmailLabel, setGmailLabel] = useState<'INBOX' | 'SENT' | 'DRAFT' | 'STARRED' | 'TRASH'>('INBOX');
  const [gmailSearch, setGmailSearch] = useState('');
  const [gmailMessages, setGmailMessages] = useState<GmailMessageSummary[]>([]);
  const [gmailLoading, setGmailLoading] = useState(false);
  const [selectedGmailIds, setSelectedGmailIds] = useState<Set<string>>(new Set());
  const [activeEmail, setActiveEmail] = useState<GmailMessageSummary | null>(null);
  const [emailDetailLoading, setEmailDetailLoading] = useState(false);
  const [showHtmlFrame, setShowHtmlFrame] = useState(false);

  // Compose Email state
  const [showComposeModal, setShowComposeModal] = useState(false);
  const [composeTo, setComposeTo] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
  }, []);

  const handleApiError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (err instanceof WorkspaceAuthExpiredError) {
        setNeedsAuth(true);
        showNotice('error', err.message);
        return;
      }
      const msg = err instanceof Error ? err.message : fallbackMessage;
      showNotice('error', msg || fallbackMessage);
    },
    [showNotice]
  );

  useEffect(() => {
    const unsubscribe = initWorkspaceAuth(
      (user) => {
        setGoogleUser(user);
        setNeedsAuth(false);
      },
      () => {
        setGoogleUser(getWorkspaceFirebaseUser());
        setNeedsAuth(!getWorkspaceAccessToken());
      }
    );
    return () => unsubscribe();
  }, []);

  const currentFolder = folderTrail[folderTrail.length - 1];

  const loadDriveFiles = useCallback(async () => {
    if (!getWorkspaceAccessToken()) {
      setNeedsAuth(true);
      return;
    }

    setDriveLoading(true);
    try {
      const clauses: string[] = [];
      if (driveFilter === 'trash') {
        clauses.push('trashed = true');
      } else {
        clauses.push('trashed = false');
        if (driveFilter === 'starred') {
          clauses.push('starred = true');
        } else {
          clauses.push(`'${currentFolder.id}' in parents`);
          if (driveFilter === 'folders') {
            clauses.push(`mimeType = '${FOLDER_MIME}'`);
          } else if (driveFilter === 'docs') {
            clauses.push(
              `(mimeType = 'application/vnd.google-apps.document' or mimeType = 'application/vnd.google-apps.spreadsheet' or mimeType = 'application/pdf' or mimeType contains 'text/')`
            );
          } else if (driveFilter === 'images') {
            clauses.push(`mimeType contains 'image/'`);
          }
        }
      }

      const trimmedSearch = driveSearch.trim();
      if (trimmedSearch) {
        const escaped = trimmedSearch.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        clauses.push(`name contains '${escaped}'`);
      }

      const params = new URLSearchParams({
        q: clauses.join(' and '),
        pageSize: '40',
        orderBy: 'folder,modifiedTime desc',
        fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink,trashed,starred,parents)',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true',
      });

      const res = await workspaceApiFetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || 'Não foi possível listar os arquivos do Google Drive.');
      }

      setDriveFiles(Array.isArray(data.files) ? data.files : []);
      setSelectedFileIds(new Set());
    } catch (err) {
      handleApiError(err, 'Erro ao carregar arquivos do Google Drive.');
    } finally {
      setDriveLoading(false);
    }
  }, [currentFolder.id, driveFilter, driveSearch, handleApiError]);

  const parseGmailMessage = useCallback((raw: any): GmailMessageSummary => {
    const headers: GmailMessageHeader[] = raw?.payload?.headers || [];
    const getHeader = (name: string) =>
      headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
    const labels: string[] = Array.isArray(raw?.labelIds) ? raw.labelIds : [];
    const { plainText, htmlBody } = extractEmailBodies(raw?.payload);

    return {
      id: raw.id,
      threadId: raw.threadId,
      snippet: raw.snippet || '',
      labelIds: labels,
      subject: getHeader('Subject') || '(Sem assunto)',
      from: getHeader('From') || 'Remetente desconhecido',
      to: getHeader('To') || '',
      date: getHeader('Date') || '',
      isUnread: labels.includes('UNREAD'),
      isStarred: labels.includes('STARRED'),
      plainText,
      htmlBody,
    };
  }, []);

  const loadGmailMessages = useCallback(async () => {
    if (!getWorkspaceAccessToken()) {
      setNeedsAuth(true);
      return;
    }

    setGmailLoading(true);
    try {
      const params = new URLSearchParams({
        maxResults: '20',
        labelIds: gmailLabel,
      });
      if (gmailSearch.trim()) {
        params.set('q', gmailSearch.trim());
      }

      const listRes = await workspaceApiFetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`
      );
      const listData = await listRes.json();
      if (!listRes.ok) {
        throw new Error(listData?.error?.message || 'Não foi possível carregar as mensagens do Gmail.');
      }

      const refs: Array<{ id: string }> = Array.isArray(listData.messages) ? listData.messages : [];
      if (refs.length === 0) {
        setGmailMessages([]);
        setSelectedGmailIds(new Set());
        setActiveEmail(null);
        return;
      }

      const detailResults = await Promise.all(
        refs.slice(0, 15).map(async (ref) => {
          const msgRes = await workspaceApiFetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${ref.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date`
          );
          if (!msgRes.ok) return null;
          const msgData = await msgRes.json();
          return parseGmailMessage(msgData);
        })
      );

      const valid = detailResults.filter((m): m is GmailMessageSummary => Boolean(m));
      setGmailMessages(valid);
      setSelectedGmailIds(new Set());
    } catch (err) {
      handleApiError(err, 'Erro ao carregar mensagens do Gmail.');
    } finally {
      setGmailLoading(false);
    }
  }, [gmailLabel, gmailSearch, handleApiError, parseGmailMessage]);

  const openEmailDetail = async (summary: GmailMessageSummary) => {
    setShowHtmlFrame(false);
    setActiveEmail(summary);
    setEmailDetailLoading(true);
    try {
      const res = await workspaceApiFetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${summary.id}?format=full`
      );
      const fullData = await res.json();
      if (!res.ok) {
        throw new Error(fullData?.error?.message || 'Erro ao abrir conteúdo do e-mail.');
      }
      setActiveEmail(parseGmailMessage(fullData));
    } catch (err) {
      handleApiError(err, 'Erro ao carregar detalhes do e-mail.');
    } finally {
      setEmailDetailLoading(false);
    }
  };

  useEffect(() => {
    if (needsAuth) return;
    if (activeSection === 'drive') {
      loadDriveFiles();
    } else {
      loadGmailMessages();
    }
  }, [needsAuth, activeSection, loadDriveFiles, loadGmailMessages]);

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    setBanner(null);
    try {
      const result = await googleWorkspaceSignIn();
      setGoogleUser(result.user);
      setNeedsAuth(false);
      showNotice('success', `Conta Google conectada (${result.user.email || result.user.displayName}).`);
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') {
        showNotice('error', 'O login com Google foi cancelado antes da confirmação.');
      } else {
        showNotice('error', err?.message || 'Não foi possível conectar com sua conta Google.');
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logoutWorkspace();
    setGoogleUser(null);
    setNeedsAuth(true);
    setDriveFiles([]);
    setGmailMessages([]);
    setActiveEmail(null);
    showNotice('success', 'Conta Google desconectada com segurança.');
  };

  const executeConfirmedAction = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  // --- GOOGLE DRIVE MUTATION HANDLERS (ALL GUARDED BY EXPLICIT CONFIRMATION MODAL) ---

  const requestCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      showNotice('error', 'Informe o nome da pasta.');
      return;
    }

    setConfirmState({
      title: 'Criar nova pasta no Google Drive?',
      description: `A pasta "${trimmed}" será criada dentro de "${currentFolder.name}".`,
      confirmLabel: 'Confirmar criação',
      variant: 'primary',
      onConfirm: async () => {
        try {
          const res = await workspaceApiFetch('https://www.googleapis.com/drive/v3/files', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: trimmed,
              mimeType: FOLDER_MIME,
              parents: [currentFolder.id],
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data?.error?.message || 'Erro ao criar pasta.');
          setShowNewFolderModal(false);
          setNewFolderName('');
          showNotice('success', `Pasta "${trimmed}" criada no Google Drive.`);
          await loadDriveFiles();
        } catch (err) {
          handleApiError(err, 'Erro ao criar pasta no Drive.');
        }
      },
    });
  };

  const requestCreateTextNote = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newNoteTitle.trim();
    if (!title) {
      showNotice('error', 'Informe o nome do arquivo.');
      return;
    }
    const finalName = title.endsWith('.txt') || title.endsWith('.md') ? title : `${title}.txt`;

    setConfirmState({
      title: 'Salvar documento no Google Drive?',
      description: `O arquivo "${finalName}" será criado em "${currentFolder.name}".`,
      confirmLabel: 'Salvar no Drive',
      variant: 'primary',
      onConfirm: async () => {
        try {
          const boundary = `travelsguide_note_${Date.now()}`;
          const metadata = JSON.stringify({
            name: finalName,
            mimeType: 'text/plain',
            parents: [currentFolder.id],
          });
          const body =
            `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
            `--${boundary}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n${newNoteBody}\r\n` +
            `--${boundary}--`;

          const res = await workspaceApiFetch(
            'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
            {
              method: 'POST',
              headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
              body,
            }
          );
          const data = await res.json();
          if (!res.ok) throw new Error(data?.error?.message || 'Erro ao criar arquivo.');
          setShowNewNoteModal(false);
          setNewNoteTitle('');
          setNewNoteBody('');
          showNotice('success', `Arquivo "${finalName}" salvo no Google Drive.`);
          await loadDriveFiles();
        } catch (err) {
          handleApiError(err, 'Erro ao criar arquivo no Drive.');
        }
      },
    });
  };

  const handleFileUploadSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      showNotice('error', 'Selecione um arquivo de até 10 MB para envio direto.');
      return;
    }

    setConfirmState({
      title: 'Enviar arquivo para o Google Drive?',
      description: `Você confirma o envio de "${file.name}" (${formatFileSize(String(file.size))}) para "${currentFolder.name}"?`,
      items: [`Arquivo: ${file.name}`, `Destino: ${currentFolder.name}`],
      confirmLabel: 'Enviar arquivo',
      variant: 'primary',
      onConfirm: async () => {
        try {
          const form = new FormData();
          form.append(
            'metadata',
            new Blob(
              [
                JSON.stringify({
                  name: file.name,
                  parents: [currentFolder.id],
                }),
              ],
              { type: 'application/json' }
            )
          );
          form.append('file', file);

          const res = await workspaceApiFetch(
            'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
            {
              method: 'POST',
              body: form,
            }
          );
          const data = await res.json();
          if (!res.ok) throw new Error(data?.error?.message || 'Erro no envio para o Google Drive.');
          showNotice('success', `Arquivo "${file.name}" enviado com sucesso para o Google Drive.`);
          await loadDriveFiles();
        } catch (err) {
          handleApiError(err, 'Erro ao enviar arquivo para o Drive.');
        }
      },
    });
  };

  const requestRenameFile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget) return;
    const nextName = renameValue.trim();
    if (!nextName) {
      showNotice('error', 'Informe o novo nome do item.');
      return;
    }

    const target = renameTarget;
    setConfirmState({
      title: 'Renomear item no Google Drive?',
      description: `O item "${target.name}" será renomeado para "${nextName}".`,
      confirmLabel: 'Confirmar alteração',
      variant: 'primary',
      onConfirm: async () => {
        try {
          const res = await workspaceApiFetch(
            `https://www.googleapis.com/drive/v3/files/${target.id}`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name: nextName }),
            }
          );
          const data = await res.json();
          if (!res.ok) throw new Error(data?.error?.message || 'Erro ao renomear item.');
          setRenameTarget(null);
          setRenameValue('');
          showNotice('success', `Item renomeado para "${nextName}".`);
          await loadDriveFiles();
        } catch (err) {
          handleApiError(err, 'Erro ao renomear item no Drive.');
        }
      },
    });
  };

  const requestTrashOrRestoreFiles = (items: DriveFileItem[], trashed: boolean) => {
    if (items.length === 0) return;
    const names = items.slice(0, 5).map((f) => f.name);
    if (items.length > 5) names.push(`+ ${items.length - 5} outro(s)`);

    setConfirmState({
      title: trashed
        ? `Mover ${items.length} ${items.length === 1 ? 'item' : 'itens'} para a lixeira?`
        : `Restaurar ${items.length} ${items.length === 1 ? 'item' : 'itens'} da lixeira?`,
      description: trashed
        ? 'Os arquivos selecionados serão movidos para a lixeira do Google Drive.'
        : 'Os arquivos selecionados voltarão para o Google Drive.',
      items: names,
      confirmLabel: trashed ? 'Mover para lixeira' : 'Restaurar',
      variant: trashed ? 'danger' : 'primary',
      onConfirm: async () => {
        try {
          for (const item of items) {
            const res = await workspaceApiFetch(
              `https://www.googleapis.com/drive/v3/files/${item.id}`,
              {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ trashed }),
              }
            );
            if (!res.ok) {
              const errData = await res.json().catch(() => ({}));
              throw new Error(errData?.error?.message || `Falha ao atualizar "${item.name}".`);
            }
          }
          showNotice(
            'success',
            trashed
              ? `${items.length} item(ns) movido(s) para a lixeira.`
              : `${items.length} item(ns) restaurado(s).`
          );
          await loadDriveFiles();
        } catch (err) {
          handleApiError(err, 'Erro ao atualizar arquivos no Drive.');
        }
      },
    });
  };

  const requestPermanentDeleteFiles = (items: DriveFileItem[]) => {
    if (items.length === 0) return;
    const names = items.slice(0, 5).map((f) => f.name);
    if (items.length > 5) names.push(`+ ${items.length - 5} outro(s)`);

    setConfirmState({
      title: `Excluir permanentemente ${items.length} ${items.length === 1 ? 'arquivo' : 'arquivos'}?`,
      description:
        'Esta ação exclui os itens definitivamente do Google Drive e não pode ser desfeita.',
      items: names,
      confirmLabel: 'Excluir definitivamente',
      variant: 'danger',
      onConfirm: async () => {
        try {
          for (const item of items) {
            const res = await workspaceApiFetch(
              `https://www.googleapis.com/drive/v3/files/${item.id}`,
              { method: 'DELETE' }
            );
            if (!res.ok) {
              const errData = await res.json().catch(() => ({}));
              throw new Error(errData?.error?.message || `Falha ao excluir "${item.name}".`);
            }
          }
          showNotice('success', `${items.length} item(ns) excluído(s) permanentemente.`);
          await loadDriveFiles();
        } catch (err) {
          handleApiError(err, 'Erro ao excluir arquivos do Drive.');
        }
      },
    });
  };

  const handleDownloadDriveFile = async (item: DriveFileItem) => {
    try {
      const isGoogleWorkspaceDoc = item.mimeType.startsWith('application/vnd.google-apps.');
      const url = isGoogleWorkspaceDoc
        ? `https://www.googleapis.com/drive/v3/files/${item.id}/export?mimeType=application/pdf`
        : `https://www.googleapis.com/drive/v3/files/${item.id}?alt=media`;

      const res = await workspaceApiFetch(url);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || 'Não foi possível baixar este arquivo.');
      }

      const blob = await res.blob();
      const downloadUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.download = isGoogleWorkspaceDoc ? `${item.name}.pdf` : item.name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      handleApiError(err, 'Erro ao baixar arquivo do Google Drive.');
    }
  };

  // --- GMAIL MUTATION HANDLERS (ALL GUARDED BY EXPLICIT CONFIRMATION MODAL) ---

  const buildMimeRaw = (to: string, subject: string, body: string) => {
    const cleanTo = sanitizeHeaderValue(to);
    const cleanSubject = encodeMimeHeaderWord(subject);
    const lines = [
      `To: ${cleanTo}`,
      `Subject: ${cleanSubject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: 8bit',
      '',
      body,
    ];
    return encodeUtf8Base64Url(lines.join('\r\n'));
  };

  const requestSendEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const to = composeTo.trim();
    const subject = composeSubject.trim();
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.replace(/.*<([^>]+)>.*/, '$1').trim())) {
      showNotice('error', 'Informe um endereço de e-mail válido no campo Para.');
      return;
    }
    if (!subject || !composeBody.trim()) {
      showNotice('error', 'Informe o assunto e a mensagem do e-mail.');
      return;
    }

    setConfirmState({
      title: 'Enviar e-mail pelo Gmail?',
      description: `Esta mensagem será enviada em seu nome pela conta Gmail conectada.`,
      items: [`Para: ${to}`, `Assunto: ${subject}`],
      confirmLabel: 'Enviar e-mail agora',
      variant: 'primary',
      onConfirm: async () => {
        try {
          const raw = buildMimeRaw(to, subject, composeBody);
          const res = await workspaceApiFetch(
            'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ raw }),
            }
          );
          const data = await res.json();
          if (!res.ok) throw new Error(data?.error?.message || 'Erro ao enviar e-mail.');
          setShowComposeModal(false);
          setComposeTo('');
          setComposeSubject('');
          setComposeBody('');
          showNotice('success', `E-mail enviado para ${to}.`);
          await loadGmailMessages();
        } catch (err) {
          handleApiError(err, 'Erro ao enviar e-mail pelo Gmail.');
        }
      },
    });
  };

  const requestSaveDraft = () => {
    const to = composeTo.trim();
    const subject = composeSubject.trim() || '(Sem assunto)';

    setConfirmState({
      title: 'Salvar rascunho no Gmail?',
      description: 'Um novo rascunho será salvo na sua conta Gmail.',
      items: [`Para: ${to || '(vazio)'}`, `Assunto: ${subject}`],
      confirmLabel: 'Salvar rascunho',
      variant: 'primary',
      onConfirm: async () => {
        try {
          const raw = buildMimeRaw(to, subject, composeBody);
          const res = await workspaceApiFetch(
            'https://gmail.googleapis.com/gmail/v1/users/me/drafts',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ message: { raw } }),
            }
          );
          const data = await res.json();
          if (!res.ok) throw new Error(data?.error?.message || 'Erro ao salvar rascunho.');
          setShowComposeModal(false);
          showNotice('success', 'Rascunho salvo no Gmail.');
          if (gmailLabel === 'DRAFT') {
            await loadGmailMessages();
          }
        } catch (err) {
          handleApiError(err, 'Erro ao salvar rascunho no Gmail.');
        }
      },
    });
  };

  const requestModifyEmailLabels = (
    items: GmailMessageSummary[],
    actionLabel: string,
    addLabelIds: string[],
    removeLabelIds: string[]
  ) => {
    if (items.length === 0) return;
    const subjects = items.slice(0, 5).map((m) => m.subject);
    if (items.length > 5) subjects.push(`+ ${items.length - 5} outro(s)`);

    setConfirmState({
      title: `${actionLabel} (${items.length} ${items.length === 1 ? 'e-mail' : 'e-mails'})?`,
      description: 'Confirme a atualização das mensagens selecionadas no Gmail.',
      items: subjects,
      confirmLabel: 'Confirmar',
      variant: 'primary',
      onConfirm: async () => {
        try {
          for (const item of items) {
            const res = await workspaceApiFetch(
              `https://gmail.googleapis.com/gmail/v1/users/me/messages/${item.id}/modify`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ addLabelIds, removeLabelIds }),
              }
            );
            if (!res.ok) {
              const errData = await res.json().catch(() => ({}));
              throw new Error(errData?.error?.message || 'Erro ao atualizar rótulos da mensagem.');
            }
          }
          showNotice('success', `${items.length} mensagem(ns) atualizada(s).`);
          await loadGmailMessages();
          if (activeEmail && items.some((i) => i.id === activeEmail.id)) {
            setActiveEmail(null);
          }
        } catch (err) {
          handleApiError(err, 'Erro ao modificar mensagens no Gmail.');
        }
      },
    });
  };

  const requestTrashEmails = (items: GmailMessageSummary[]) => {
    if (items.length === 0) return;
    const subjects = items.slice(0, 5).map((m) => m.subject);
    if (items.length > 5) subjects.push(`+ ${items.length - 5} outro(s)`);

    setConfirmState({
      title: `Mover ${items.length} ${items.length === 1 ? 'e-mail' : 'e-mails'} para a lixeira?`,
      description: 'As mensagens selecionadas serão movidas para a lixeira do Gmail.',
      items: subjects,
      confirmLabel: 'Mover para lixeira',
      variant: 'danger',
      onConfirm: async () => {
        try {
          for (const item of items) {
            const res = await workspaceApiFetch(
              `https://gmail.googleapis.com/gmail/v1/users/me/messages/${item.id}/trash`,
              { method: 'POST' }
            );
            if (!res.ok) {
              const errData = await res.json().catch(() => ({}));
              throw new Error(errData?.error?.message || 'Erro ao mover mensagem para lixeira.');
            }
          }
          showNotice('success', `${items.length} e-mail(s) movido(s) para a lixeira.`);
          if (activeEmail && items.some((i) => i.id === activeEmail.id)) {
            setActiveEmail(null);
          }
          await loadGmailMessages();
        } catch (err) {
          handleApiError(err, 'Erro ao mover e-mails para a lixeira.');
        }
      },
    });
  };

  const requestPermanentDeleteEmails = (items: GmailMessageSummary[]) => {
    if (items.length === 0) return;
    const subjects = items.slice(0, 5).map((m) => m.subject);
    if (items.length > 5) subjects.push(`+ ${items.length - 5} outro(s)`);

    setConfirmState({
      title: `Excluir permanentemente ${items.length} ${items.length === 1 ? 'e-mail' : 'e-mails'}?`,
      description:
        'Esta ação remove definitivamente as mensagens do Gmail e não pode ser desfeita.',
      items: subjects,
      confirmLabel: 'Excluir definitivamente',
      variant: 'danger',
      onConfirm: async () => {
        try {
          for (const item of items) {
            const res = await workspaceApiFetch(
              `https://gmail.googleapis.com/gmail/v1/users/me/messages/${item.id}`,
              { method: 'DELETE' }
            );
            if (!res.ok) {
              const errData = await res.json().catch(() => ({}));
              throw new Error(errData?.error?.message || 'Erro ao excluir mensagem.');
            }
          }
          showNotice('success', `${items.length} e-mail(s) excluído(s) permanentemente.`);
          if (activeEmail && items.some((i) => i.id === activeEmail.id)) {
            setActiveEmail(null);
          }
          await loadGmailMessages();
        } catch (err) {
          handleApiError(err, 'Erro ao excluir e-mails no Gmail.');
        }
      },
    });
  };

  const selectedDriveItems = useMemo(
    () => driveFiles.filter((f) => selectedFileIds.has(f.id)),
    [driveFiles, selectedFileIds]
  );

  const selectedGmailItems = useMemo(
    () => gmailMessages.filter((m) => selectedGmailIds.has(m.id)),
    [gmailMessages, selectedGmailIds]
  );

  const openReplyComposer = (msg: GmailMessageSummary) => {
    const replyMatch = msg.from.match(/<([^>]+)>/);
    const replyEmail = replyMatch ? replyMatch[1] : msg.from;
    setComposeTo(replyEmail);
    setComposeSubject(msg.subject.startsWith('Re:') ? msg.subject : `Re: ${msg.subject}`);
    setComposeBody(`\n\n--- Mensagem original de ${msg.from} ---\n${msg.plainText.slice(0, 800)}`);
    setShowComposeModal(true);
  };

  const shellClass = embedded
    ? 'space-y-6'
    : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6 min-h-[75vh]';

  return (
    <div className={shellClass}>
      {/* Workspace Header */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-blue-700">
            Workspace Conectado · Google Drive & Gmail
          </p>
          <h2 className="text-2xl font-bold text-zinc-900 tracking-tight">
            Central Google Drive e Gmail
          </h2>
          <p className="text-sm text-zinc-500 max-w-2xl">
            Gerencie documentos de passeios, fotos e comprovantes no Google Drive e acompanhe ou envie mensagens diretamente pelo Gmail.
          </p>
        </div>

        {!needsAuth && googleUser && (
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="flex items-center gap-2.5 pr-3 border-r border-zinc-200">
              {googleUser.photoURL ? (
                <img
                  src={googleUser.photoURL}
                  alt={googleUser.displayName || 'Google'}
                  className="w-8 h-8 rounded-full border border-zinc-200 object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold">
                  {(googleUser.displayName || googleUser.email || 'G').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="text-xs leading-tight max-w-[200px]">
                <p className="font-semibold text-zinc-900 truncate">
                  {googleUser.displayName || 'Conta Google'}
                </p>
                <p className="text-zinc-500 truncate">{googleUser.email}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGoogleLogout}
              className="px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Desconectar</span>
            </button>
          </div>
        )}
      </div>

      {banner && (
        <div
          className={`p-4 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-current opacity-60 hover:opacity-100 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {needsAuth ? (
        <div className="bg-white border border-zinc-200 rounded-2xl p-8 sm:p-12">
          <div className="max-w-2xl mx-auto text-center space-y-6">
            <div className="flex items-center justify-center gap-4 text-zinc-700">
              <div className="w-12 h-12 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-center">
                <HardDrive className="w-6 h-6 text-blue-600" />
              </div>
              <div className="w-12 h-12 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-center">
                <Mail className="w-6 h-6 text-red-600" />
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xl font-bold text-zinc-900">
                Conecte sua conta Google para acessar Drive e Gmail
              </h3>
              <p className="text-sm text-zinc-500">
                Com sua permissão, você poderá navegar pelos seus arquivos, enviar fotos ou roteiros para o Google Drive, ler e-mails recebidos e enviar mensagens pelo Gmail sem sair da plataforma.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left pt-2">
              <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1">
                <p className="text-sm font-semibold text-zinc-900">Google Drive</p>
                <p className="text-xs text-zinc-500">
                  Listar pastas, baixar arquivos, enviar anexos, criar anotações e organizar documentos.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1">
                <p className="text-sm font-semibold text-zinc-900">Gmail</p>
                <p className="text-xs text-zinc-500">
                  Ler caixa de entrada, responder viajantes e guias, salvar rascunhos e gerenciar mensagens.
                </p>
              </div>
            </div>

            <div className="pt-2 flex justify-center">
              <GoogleSignInButton onClick={handleGoogleLogin} loading={isLoggingIn} />
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Primary Section Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-zinc-200/70 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveSection('drive')}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'drive'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <HardDrive className="w-4 h-4 text-blue-600" />
                <span>Google Drive</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('gmail')}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'gmail'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Mail className="w-4 h-4 text-red-600" />
                <span>Gmail</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => (activeSection === 'drive' ? loadDriveFiles() : loadGmailMessages())}
              disabled={driveLoading || gmailLoading}
              className="px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${driveLoading || gmailLoading ? 'animate-spin' : ''}`}
              />
              <span>Atualizar</span>
            </button>
          </div>

          {/* SECTION 1: GOOGLE DRIVE */}
          {activeSection === 'drive' && (
            <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
              {/* Drive Toolbar */}
              <div className="p-4 sm:p-5 border-b border-zinc-200 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  {/* Folder Breadcrumbs */}
                  <div className="flex flex-wrap items-center gap-1 text-sm font-medium text-zinc-600">
                    {folderTrail.map((crumb, idx) => (
                      <React.Fragment key={crumb.id}>
                        {idx > 0 && <ChevronRight className="w-4 h-4 text-zinc-400" />}
                        <button
                          type="button"
                          onClick={() => {
                            setDriveFilter('all');
                            setFolderTrail((prev) => prev.slice(0, idx + 1));
                          }}
                          className={`px-2 py-1 rounded-lg hover:bg-zinc-100 transition-colors cursor-pointer whitespace-nowrap ${
                            idx === folderTrail.length - 1
                              ? 'text-zinc-900 font-semibold'
                              : 'text-zinc-500'
                          }`}
                        >
                          {crumb.name}
                        </button>
                      </React.Fragment>
                    ))}
                  </div>

                  {/* Drive Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileUploadInputRef}
                      type="file"
                      className="hidden"
                      onChange={handleFileUploadSelected}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setNewFolderName('');
                        setShowNewFolderModal(true);
                      }}
                      className="px-3 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FolderPlus className="w-3.5 h-3.5 text-zinc-600" />
                      <span>Nova Pasta</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewNoteTitle('');
                        setNewNoteBody('');
                        setShowNewNoteModal(true);
                      }}
                      className="px-3 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FilePlus2 className="w-3.5 h-3.5 text-zinc-600" />
                      <span>Novo Texto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileUploadInputRef.current?.click()}
                      className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Enviar Arquivo</span>
                    </button>
                  </div>
                </div>

                {/* Search & Type Filter */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-lg">
                    {[
                      { id: 'all', label: 'Todos' },
                      { id: 'folders', label: 'Pastas' },
                      { id: 'docs', label: 'Documentos' },
                      { id: 'images', label: 'Imagens' },
                      { id: 'starred', label: 'Com estrela' },
                      { id: 'trash', label: 'Lixeira' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDriveFilter(opt.id as typeof driveFilter)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          driveFilter === opt.id
                            ? 'bg-white text-zinc-900 shadow-xs'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      loadDriveFiles();
                    }}
                    className="relative w-full md:w-72"
                  >
                    <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={driveSearch}
                      onChange={(e) => setDriveSearch(e.target.value)}
                      placeholder="Buscar no Google Drive..."
                      className="w-full pl-9 pr-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </form>
                </div>

                {/* Bulk Drive Selection Bar */}
                {selectedDriveItems.length > 0 && (
                  <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-zinc-800 tabular-nums">
                      {selectedDriveItems.length} item(ns) selecionado(s)
                    </span>
                    <div className="flex items-center gap-2">
                      {driveFilter === 'trash' ? (
                        <button
                          type="button"
                          onClick={() => requestTrashOrRestoreFiles(selectedDriveItems, false)}
                          className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-semibold text-zinc-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restaurar</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => requestTrashOrRestoreFiles(selectedDriveItems, true)}
                          className="px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Mover para Lixeira</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => requestPermanentDeleteFiles(selectedDriveItems)}
                        className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Excluir em definitivo</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Drive File List */}
              {driveLoading ? (
                <div className="p-12 text-center text-sm text-zinc-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  <span>Carregando arquivos do Google Drive...</span>
                </div>
              ) : driveFiles.length === 0 ? (
                <div className="p-14 text-center space-y-3">
                  <p className="text-sm font-semibold text-zinc-800">
                    Nenhum arquivo encontrado nesta visualização
                  </p>
                  <p className="text-xs text-zinc-500">
                    Envie um novo arquivo, crie uma pasta ou ajuste o filtro de busca.
                  </p>
                  <button
                    type="button"
                    onClick={() => fileUploadInputRef.current?.click()}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Enviar Primeiro Arquivo</span>
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="bg-zinc-50 border-b border-zinc-200 text-xs uppercase tracking-wider text-zinc-500">
                        <th className="pl-5 pr-2 py-3 w-10">
                          <input
                            type="checkbox"
                            checked={
                              driveFiles.length > 0 && selectedFileIds.size === driveFiles.length
                            }
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedFileIds(new Set(driveFiles.map((f) => f.id)));
                              } else {
                                setSelectedFileIds(new Set());
                              }
                            }}
                            aria-label="Selecionar todos os arquivos"
                          />
                        </th>
                        <th className="px-4 py-3 font-semibold">Nome</th>
                        <th className="px-4 py-3 font-semibold">Tipo · Tamanho</th>
                        <th className="px-4 py-3 font-semibold">Modificado em</th>
                        <th className="px-5 py-3 font-semibold text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {driveFiles.map((file) => {
                        const isFolder = file.mimeType === FOLDER_MIME;
                        const isImage = file.mimeType.startsWith('image/');
                        return (
                          <tr key={file.id} className="hover:bg-zinc-50/80">
                            <td className="pl-5 pr-2 py-3">
                              <input
                                type="checkbox"
                                checked={selectedFileIds.has(file.id)}
                                onChange={(e) => {
                                  const next = new Set(selectedFileIds);
                                  if (e.target.checked) next.add(file.id);
                                  else next.delete(file.id);
                                  setSelectedFileIds(next);
                                }}
                                aria-label={`Selecionar ${file.name}`}
                              />
                            </td>
                            <td className="px-4 py-3 max-w-xs">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {isFolder ? (
                                  <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                                ) : isImage ? (
                                  <ImageIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                                ) : file.mimeType.includes('document') ||
                                  file.mimeType.includes('pdf') ||
                                  file.mimeType.startsWith('text/') ? (
                                  <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                                ) : (
                                  <FileIcon className="w-4 h-4 text-zinc-500 shrink-0" />
                                )}

                                {isFolder && driveFilter !== 'trash' ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDriveFilter('all');
                                      setFolderTrail((prev) => [
                                        ...prev,
                                        { id: file.id, name: file.name },
                                      ]);
                                    }}
                                    className="font-semibold text-zinc-900 hover:text-blue-600 truncate text-left cursor-pointer"
                                  >
                                    {file.name}
                                  </button>
                                ) : (
                                  <span
                                    className="font-medium text-zinc-900 truncate"
                                    title={file.name}
                                  >
                                    {file.name}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs text-zinc-500 whitespace-nowrap tabular-nums">
                              <span>{getFriendlyMimeLabel(file.mimeType)}</span>
                              <span aria-hidden="true"> · </span>
                              <span>{isFolder ? '—' : formatFileSize(file.size)}</span>
                            </td>
                            <td className="px-4 py-3 text-xs text-zinc-500 whitespace-nowrap tabular-nums">
                              {formatDateTime(file.modifiedTime)}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {isSafeExternalUrl(file.webViewLink) && (
                                  <a
                                    href={file.webViewLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Abrir no Google Drive"
                                    className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-blue-600 hover:border-blue-200 transition-colors"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}
                                {!isFolder && (
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadDriveFile(file)}
                                    title="Baixar arquivo"
                                    className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRenameTarget(file);
                                    setRenameValue(file.name);
                                  }}
                                  title="Renomear"
                                  className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                {driveFilter === 'trash' ? (
                                  <button
                                    type="button"
                                    onClick={() => requestTrashOrRestoreFiles([file], false)}
                                    title="Restaurar"
                                    className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-emerald-700 hover:border-emerald-200 transition-colors cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => requestTrashOrRestoreFiles([file], true)}
                                    title="Mover para lixeira"
                                    className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-red-600 hover:border-red-200 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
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

          {/* SECTION 2: GMAIL */}
          {activeSection === 'gmail' && (
            <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
              {/* Gmail Toolbar */}
              <div className="p-4 sm:p-5 border-b border-zinc-200 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-lg">
                    {[
                      { id: 'INBOX', label: 'Entrada', icon: Inbox },
                      { id: 'STARRED', label: 'Com estrela', icon: Star },
                      { id: 'SENT', label: 'Enviados', icon: Send },
                      { id: 'DRAFT', label: 'Rascunhos', icon: FileText },
                      { id: 'TRASH', label: 'Lixeira', icon: Trash2 },
                    ].map((folder) => {
                      const Icon = folder.icon;
                      return (
                        <button
                          key={folder.id}
                          type="button"
                          onClick={() => {
                            setActiveEmail(null);
                            setGmailLabel(folder.id as typeof gmailLabel);
                          }}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            gmailLabel === folder.id
                              ? 'bg-white text-zinc-900 shadow-xs'
                              : 'text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{folder.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        loadGmailMessages();
                      }}
                      className="relative w-full sm:w-64"
                    >
                      <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={gmailSearch}
                        onChange={(e) => setGmailSearch(e.target.value)}
                        placeholder="Pesquisar no Gmail..."
                        className="w-full pl-9 pr-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </form>

                    <button
                      type="button"
                      onClick={() => {
                        setComposeTo('');
                        setComposeSubject('');
                        setComposeBody('');
                        setShowComposeModal(true);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Escrever E-mail</span>
                    </button>
                  </div>
                </div>

                {/* Bulk Gmail Selection Bar */}
                {selectedGmailItems.length > 0 && (
                  <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-zinc-800 tabular-nums">
                      {selectedGmailItems.length} e-mail(s) selecionado(s)
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          requestModifyEmailLabels(
                            selectedGmailItems,
                            'Marcar como lido',
                            [],
                            ['UNREAD']
                          )
                        }
                        className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-semibold text-zinc-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <MailOpen className="w-3.5 h-3.5" />
                        <span>Marcar como lido</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          requestModifyEmailLabels(
                            selectedGmailItems,
                            'Arquivar mensagens',
                            [],
                            ['INBOX']
                          )
                        }
                        className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-semibold text-zinc-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Arquivar</span>
                      </button>
                      {gmailLabel !== 'TRASH' && (
                        <button
                          type="button"
                          onClick={() => requestTrashEmails(selectedGmailItems)}
                          className="px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Lixeira</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => requestPermanentDeleteEmails(selectedGmailItems)}
                        className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Excluir definitivamente</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Split View: Thread List + Detail Pane */}
              <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[460px]">
                <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-zinc-200 divide-y divide-zinc-100 max-h-[560px] overflow-y-auto">
                  {gmailLoading ? (
                    <div className="p-10 text-center text-sm text-zinc-500 flex items-center justify-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                      <span>Carregando mensagens...</span>
                    </div>
                  ) : gmailMessages.length === 0 ? (
                    <div className="p-12 text-center space-y-2">
                      <p className="text-sm font-semibold text-zinc-800">
                        Nenhuma mensagem encontrada
                      </p>
                      <p className="text-xs text-zinc-500">
                        Tente outro marcador ou envie um novo e-mail.
                      </p>
                    </div>
                  ) : (
                    gmailMessages.map((msg) => {
                      const isSelected = activeEmail?.id === msg.id;
                      return (
                        <div
                          key={msg.id}
                          className={`p-4 flex items-start gap-3 transition-colors ${
                            isSelected ? 'bg-blue-50/70' : 'hover:bg-zinc-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="mt-1 shrink-0"
                            checked={selectedGmailIds.has(msg.id)}
                            onChange={(e) => {
                              const next = new Set(selectedGmailIds);
                              if (e.target.checked) next.add(msg.id);
                              else next.delete(msg.id);
                              setSelectedGmailIds(next);
                            }}
                            aria-label={`Selecionar ${msg.subject}`}
                          />
                          <button
                            type="button"
                            onClick={() => openEmailDetail(msg)}
                            className="flex-1 min-w-0 text-left cursor-pointer space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                              <span
                                className={`truncate ${
                                  msg.isUnread ? 'font-bold text-zinc-900' : 'font-medium text-zinc-700'
                                }`}
                              >
                                {msg.from}
                              </span>
                              <span className="shrink-0 tabular-nums">
                                {formatDateTime(msg.date)}
                              </span>
                            </div>
                            <p
                              className={`text-sm truncate ${
                                msg.isUnread ? 'font-bold text-zinc-900' : 'font-medium text-zinc-800'
                              }`}
                            >
                              {msg.subject}
                            </p>
                            <div className="flex items-center gap-2 text-xs text-zinc-500">
                              {msg.isUnread && (
                                <span className="font-semibold text-blue-700 shrink-0">
                                  Não lido ·
                                </span>
                              )}
                              <span className="truncate">{msg.snippet}</span>
                            </div>
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Email Reader Pane */}
                <div className="lg:col-span-7 p-6 flex flex-col">
                  {!activeEmail ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center text-zinc-500 space-y-2 py-12">
                      <MailOpen className="w-8 h-8 text-zinc-300" />
                      <p className="text-sm font-medium text-zinc-700">
                        Selecione uma mensagem para leitura
                      </p>
                      <p className="text-xs text-zinc-500 max-w-sm">
                        Você pode ler o conteúdo completo, responder, arquivar ou mover para a lixeira com confirmação explícita.
                      </p>
                    </div>
                  ) : emailDetailLoading ? (
                    <div className="flex-1 flex items-center justify-center gap-2 text-sm text-zinc-500">
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                      <span>Carregando conteúdo do e-mail...</span>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <div className="pb-4 border-b border-zinc-200 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <h3 className="text-lg font-bold text-zinc-900">
                            {activeEmail.subject}
                          </h3>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openReplyComposer(activeEmail)}
                              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                            >
                              <Reply className="w-3.5 h-3.5" />
                              <span>Responder</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                requestModifyEmailLabels(
                                  [activeEmail],
                                  activeEmail.isUnread ? 'Marcar como lido' : 'Marcar como não lido',
                                  activeEmail.isUnread ? [] : ['UNREAD'],
                                  activeEmail.isUnread ? ['UNREAD'] : []
                                )
                              }
                              className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                            >
                              {activeEmail.isUnread ? 'Marcar lido' : 'Marcar não lido'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                gmailLabel === 'TRASH'
                                  ? requestPermanentDeleteEmails([activeEmail])
                                  : requestTrashEmails([activeEmail])
                              }
                              className="px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{gmailLabel === 'TRASH' ? 'Excluir' : 'Lixeira'}</span>
                            </button>
                          </div>
                        </div>

                        <div className="text-xs text-zinc-600 space-y-1">
                          <div>
                            <span className="font-semibold text-zinc-800">De: </span>
                            <span>{activeEmail.from}</span>
                          </div>
                          {activeEmail.to && (
                            <div>
                              <span className="font-semibold text-zinc-800">Para: </span>
                              <span>{activeEmail.to}</span>
                            </div>
                          )}
                          <div className="tabular-nums text-zinc-500">
                            <span className="font-semibold text-zinc-700">Data: </span>
                            <span>{formatDateTime(activeEmail.date)}</span>
                          </div>
                        </div>
                      </div>

                      {activeEmail.htmlBody && (
                        <div className="flex items-center justify-end">
                          <button
                            type="button"
                            onClick={() => setShowHtmlFrame((v) => !v)}
                            className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                          >
                            {showHtmlFrame ? 'Ver texto simples' : 'Visualizar layout HTML'}
                          </button>
                        </div>
                      )}

                      {showHtmlFrame && activeEmail.htmlBody ? (
                        <iframe
                          title="Conteúdo do e-mail"
                          sandbox=""
                          srcDoc={activeEmail.htmlBody}
                          className="w-full h-80 rounded-xl border border-zinc-200 bg-white"
                        />
                      ) : (
                        <pre className="whitespace-pre-wrap break-words font-sans text-sm text-zinc-700 leading-relaxed max-h-96 overflow-y-auto">
                          {activeEmail.plainText || activeEmail.snippet || '(Sem conteúdo de texto)'}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL: NEW FOLDER */}
      {showNewFolderModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={requestCreateFolder}
            className="bg-white rounded-2xl border border-zinc-200 max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-zinc-900">Nova Pasta no Google Drive</h3>
              <button
                type="button"
                onClick={() => setShowNewFolderModal(false)}
                className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700">Nome da pasta</label>
              <input
                type="text"
                autoFocus
                required
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Ex: Roteiros travelSguide"
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewFolderModal(false)}
                className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                Continuar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: NEW TEXT / ITINERARY FILE */}
      {showNewNoteModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={requestCreateTextNote}
            className="bg-white rounded-2xl border border-zinc-200 max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-zinc-900">Novo Arquivo de Texto no Drive</h3>
              <button
                type="button"
                onClick={() => setShowNewNoteModal(false)}
                className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">Nome do arquivo</label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={newNoteTitle}
                  onChange={(e) => setNewNoteTitle(e.target.value)}
                  placeholder="Ex: roteiro-florianopolis.txt"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">Conteúdo</label>
                <textarea
                  rows={6}
                  value={newNoteBody}
                  onChange={(e) => setNewNoteBody(e.target.value)}
                  placeholder="Escreva o roteiro, checklist ou informações do passeio..."
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewNoteModal(false)}
                className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                Salvar no Drive
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: RENAME DRIVE ITEM */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={requestRenameFile}
            className="bg-white rounded-2xl border border-zinc-200 max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-zinc-900">Renomear Arquivo ou Pasta</h3>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700">Novo nome</label>
              <input
                type="text"
                autoFocus
                required
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                Continuar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: COMPOSE / REPLY EMAIL */}
      {showComposeModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={requestSendEmail}
            className="bg-white rounded-2xl border border-zinc-200 max-w-xl w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-zinc-900">Nova Mensagem via Gmail</h3>
              <button
                type="button"
                onClick={() => setShowComposeModal(false)}
                className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-700">Para</label>
                <input
                  type="email"
                  required
                  value={composeTo}
                  onChange={(e) => setComposeTo(e.target.value)}
                  placeholder="destinatario@exemplo.com"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-700">Assunto</label>
                <input
                  type="text"
                  required
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  placeholder="Assunto do e-mail"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-700">Mensagem</label>
                <textarea
                  rows={7}
                  required
                  value={composeBody}
                  onChange={(e) => setComposeBody(e.target.value)}
                  placeholder="Digite sua mensagem..."
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={requestSaveDraft}
                className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Salvar Rascunho
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowComposeModal(false)}
                  className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* MANDATORY CONFIRMATION DIALOG FOR MUTATING / DESTRUCTIVE WORKSPACE OPERATIONS */}
      {confirmState && (
        <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white rounded-2xl border border-zinc-200 max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="space-y-1.5">
              <h4 className="text-base font-bold text-zinc-900">{confirmState.title}</h4>
              <p className="text-sm text-zinc-600">{confirmState.description}</p>
            </div>

            {confirmState.items && confirmState.items.length > 0 && (
              <ul className="bg-zinc-50 border border-zinc-200 rounded-xl p-3 space-y-1 text-xs text-zinc-700 max-h-40 overflow-y-auto">
                {confirmState.items.map((item, idx) => (
                  <li key={idx} className="truncate font-medium">
                    · {item}
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={executeConfirmedAction}
                className={`px-4 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                  confirmState.variant === 'danger'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {confirmBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{confirmState.confirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
