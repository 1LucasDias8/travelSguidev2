import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  MapPin,
  Star,
  User,
  Calendar,
  ShieldCheck,
  Clock,
  Navigation,
  MessageSquare,
  Send,
  Share2,
  CheckCircle2,
  Sparkles,
  Info,
  Check,
  Camera,
  Upload,
  Plus,
  Loader2,
  Image as ImageIcon,
  Edit3,
  Users,
  X,
  Globe,
  Tag,
  Accessibility,
  FileCheck2,
} from 'lucide-react';
import { TourMapRoute } from './TourMapRoute';
import { TourCoverCarousel, getTourPhotosList } from './TourCoverCarousel';

export interface TourItineraryStop {
  time: string;
  title: string;
  description: string;
  location_name?: string;
}

export interface TourItineraryDetails {
  duration?: string;
  start_time?: string;
  difficulty?: 'Leve' | 'Moderado' | 'Intenso';
  max_group_size?: number;
  included_items?: string[];
  what_to_bring?: string;
  meeting_point_notes?: string;
  route_instructions?: string;
  stops?: TourItineraryStop[];
}

export function parseItineraryDetails(raw: unknown): TourItineraryDetails | null {
  if (!raw) return null;
  if (typeof raw === 'object') return raw as TourItineraryDetails;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      return JSON.parse(trimmed) as TourItineraryDetails;
    } catch {
      return null;
    }
  }
  return null;
}

export interface TourItem {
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

export interface ReviewItem {
  id: number;
  tour_id: number;
  traveler_id?: number | null;
  traveler_name: string;
  traveler_avatar?: string;
  rating: number;
  comment: string;
  created_at: string;
}

interface TourDetailModalProps {
  tour: TourItem;
  currentUser?: { id: number; name: string; email?: string; role?: string; avatar?: string } | null;
  onClose: () => void;
  onReserve: (tour: TourItem) => void;
  onTourUpdated?: (updatedTour: TourItem) => void;
  onOpenChat?: (
    contact: { id: number; name: string; role: string; avatar?: string; is_verified?: number } | null,
    tour?: { id: number; title: string } | null
  ) => void;
  onManagePhotos?: (tour: TourItem) => void;
}

const REGIONAL_PHOTO_PRESETS = [
  {
    title: 'Ponte Hercílio Luz Iluminada (Florianópolis)',
    url: 'https://images.unsplash.com/photo-1596701062351-8c2c14d1fdd0?q=80&w=1200&auto=format&fit=crop',
  },
  {
    title: 'Centro Histórico & Praça XV (Floripa)',
    url: 'https://images.unsplash.com/photo-1578002573559-689b0bb4343a?q=80&w=1200&auto=format&fit=crop',
  },
  {
    title: 'Ilha do Campeche & Águas Cristalinas',
    url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80',
  },
  {
    title: 'Mercado Público de Florianópolis',
    url: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=1200&auto=format&fit=crop',
  },
  {
    title: 'Morro do Macaco & Mirante Natural',
    url: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=80',
  },
  {
    title: 'Passeio de Barco & Escuna',
    url: 'https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1200&q=80',
  },
  {
    title: 'Vila Germânica & Oktoberfest (Blumenau)',
    url: 'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?q=80&w=1200&auto=format&fit=crop',
  },
  {
    title: 'Serra do Rio do Rastro (Urubici)',
    url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=80&w=1200&auto=format&fit=crop',
  },
];

export function TourDetailModal({
  tour,
  currentUser,
  onClose,
  onReserve,
  onTourUpdated,
  onOpenChat,
  onManagePhotos,
}: TourDetailModalProps) {
  const [activeTab, setActiveTab] = useState<'info' | 'photos' | 'map' | 'reviews'>('info');
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(true);

  const [photosList, setPhotosList] = useState<string[]>(() =>
    getTourPhotosList(tour.image_url, tour.id, tour.location, tour.title)
  );
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [customPhotoUrl, setCustomPhotoUrl] = useState('');
  const [photoFeedback, setPhotoFeedback] = useState('');
  const photoFileInputRef = useRef<HTMLInputElement | null>(null);
  const tabsSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [tour.id]);

  const isGuideUser =
    currentUser?.role === 'guide' ||
    currentUser?.role === 'admin' ||
    (currentUser && Number(currentUser.id) === Number(tour.guide_id));

  const [currentTour, setCurrentTour] = useState<TourItem>(tour);

  useEffect(() => {
    setCurrentTour(tour);
    setPhotosList(getTourPhotosList(tour.image_url, tour.id, tour.location, tour.title));
  }, [tour]);

  const saveUpdatedPhotos = async (newList: string[]) => {
    const updatedString = newList.join(',');
    try {
      const res = await fetch(`/api/tours/${currentTour.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image_url: updatedString }),
      });
      if (res.ok) {
        const updated = { ...currentTour, image_url: updatedString };
        setCurrentTour(updated);
        onTourUpdated?.(updated);
      }
    } catch (e) {
      console.error('Erro ao salvar fotos:', e);
    }
  };

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingPhoto(true);
    setPhotoFeedback('');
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
            mimeType: file.type,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          uploadedUrls.push(data.url);
        }
      }

      if (uploadedUrls.length > 0) {
        const merged = [...photosList, ...uploadedUrls];
        setPhotosList(merged);
        await saveUpdatedPhotos(merged);
        setPhotoFeedback(`${uploadedUrls.length} foto(s) do local adicionada(s) à capa com sucesso!`);
        setTimeout(() => setPhotoFeedback(''), 4000);
      }
    } catch (err) {
      console.error(err);
      alert('Erro ao enviar imagem.');
    } finally {
      setUploadingPhoto(false);
      if (photoFileInputRef.current) photoFileInputRef.current.value = '';
    }
  };

  const handleAddPhotoUrl = async () => {
    if (!customPhotoUrl.trim()) return;
    const url = customPhotoUrl.trim();
    if (!photosList.includes(url)) {
      const merged = [...photosList, url];
      setPhotosList(merged);
      await saveUpdatedPhotos(merged);
      setPhotoFeedback('Foto do local adicionada à capa com sucesso!');
      setTimeout(() => setPhotoFeedback(''), 4000);
    }
    setCustomPhotoUrl('');
  };

  const handleTogglePresetPhoto = async (presetUrl: string) => {
    if (photosList.includes(presetUrl)) {
      if (photosList.length <= 1) {
        alert('O passeio deve ter pelo menos uma foto de capa.');
        return;
      }
      const updated = photosList.filter((p) => p !== presetUrl);
      setPhotosList(updated);
      await saveUpdatedPhotos(updated);
      setPhotoFeedback('Foto removida da capa.');
    } else {
      const updated = [...photosList, presetUrl];
      setPhotosList(updated);
      await saveUpdatedPhotos(updated);
      setPhotoFeedback('Foto turística adicionada à capa!');
    }
    setTimeout(() => setPhotoFeedback(''), 3000);
  };

  const handleRemovePhoto = async (index: number) => {
    if (photosList.length <= 1) {
      alert('O passeio deve ter pelo menos uma foto do lugar na capa.');
      return;
    }
    const updated = photosList.filter((_, idx) => idx !== index);
    setPhotosList(updated);
    await saveUpdatedPhotos(updated);
    setPhotoFeedback('Foto removida da capa.');
    setTimeout(() => setPhotoFeedback(''), 3000);
  };

  const handleSetPrimaryPhoto = async (index: number) => {
    if (index === 0) return;
    const target = photosList[index];
    const rest = photosList.filter((_, idx) => idx !== index);
    const updated = [target, ...rest];
    setPhotosList(updated);
    await saveUpdatedPhotos(updated);
    setPhotoFeedback('Capa principal atualizada!');
    setTimeout(() => setPhotoFeedback(''), 3000);
  };

  const [newRating, setNewRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [newComment, setNewComment] = useState('');
  const [visitorName, setVisitorName] = useState(currentUser?.name || '');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSuccessMsg, setReviewSuccessMsg] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (currentUser?.name && !visitorName) {
      setVisitorName(currentUser.name);
    }
  }, [currentUser?.name, visitorName]);

  const fetchReviews = useCallback(async () => {
    setLoadingReviews(true);
    try {
      const res = await fetch(`/api/tours/${tour.id}/reviews`);
      if (res.ok) {
        const data = await res.json();
        setReviews(data);
      }
    } catch (e) {
      console.error('Erro ao carregar avaliações:', e);
    } finally {
      setLoadingReviews(false);
    }
  }, [tour.id]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) {
      alert('Por favor, escreva um comentário sobre o passeio ou local turístico.');
      return;
    }

    const finalName = visitorName.trim() || currentUser?.name || 'Visitante';

    setSubmittingReview(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tour_id: tour.id,
          traveler_id: currentUser?.id || null,
          rating: newRating,
          comment: newComment.trim(),
          traveler_name: finalName,
          traveler_avatar:
            currentUser?.avatar ||
            `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(finalName)}`,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setNewComment('');
        setReviewSuccessMsg(true);
        setTimeout(() => setReviewSuccessMsg(false), 4000);

        const updated = {
          ...currentTour,
          rating: data.rating,
          review_count: data.review_count,
        };
        setCurrentTour(updated);
        onTourUpdated?.(updated);

        fetchReviews();
      } else {
        const err = await res.json();
        alert(err.error || 'Erro ao publicar avaliação.');
      }
    } catch (error) {
      console.error('Erro ao salvar comentário:', error);
      alert('Erro de conexão ao publicar avaliação.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleShare = () => {
    const url = window.location.href;
    if (navigator.share) {
      navigator
        .share({
          title: currentTour.title,
          text: `Confira este passeio incrível em ${currentTour.location} no travelSguide!`,
          url,
        })
        .catch(() => {});
    } else {
      navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const availableDatesList = currentTour.available_dates
    ? currentTour.available_dates
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean)
    : [];

  const availableTimesList = currentTour.available_times
    ? currentTour.available_times
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  const parsedItinerary = parseItineraryDetails(currentTour.itinerary_details);
  const effectiveDuration = currentTour.duration || parsedItinerary?.duration;
  const effectiveDifficulty = currentTour.difficulty || parsedItinerary?.difficulty;
  const effectiveMaxGroup = currentTour.max_group_size || parsedItinerary?.max_group_size;
  const effectiveStartTime = parsedItinerary?.start_time || availableTimesList[0];

  const ratingDescriptions: Record<number, string> = {
    1: 'Péssimo',
    2: 'Ruim',
    3: 'Bom',
    4: 'Muito Bom',
    5: 'Excelente / Incrível!',
  };

  return (
    <div className="bg-zinc-50/70 min-h-screen pb-20">
      {/* Top Page Breadcrumb & Actions Bar */}
      <div className="bg-white border-b border-zinc-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>
            <div className="flex items-center gap-2 text-xs text-zinc-500 min-w-0 truncate">
              <Link to="/tours" className="hover:text-blue-600 transition-colors whitespace-nowrap">
                Passeios
              </Link>
              <span aria-hidden="true">/</span>
              <span className="truncate">{currentTour.location}</span>
              <span aria-hidden="true">/</span>
              <span className="text-zinc-900 font-semibold truncate">{currentTour.title}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isGuideUser && (
              <>
                <Link
                  to={`/editar-passeio/${currentTour.id}`}
                  className="px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                  <span>Editar Passeio</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    if (onManagePhotos) {
                      onManagePhotos(currentTour);
                    } else {
                      setActiveTab('photos');
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Gerenciar Fotos</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleShare}
              className="px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-700">Link Copiado</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4" />
                  <span>Compartilhar</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Full-Page Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Main Content Column (8 cols) */}
          <div className="lg:col-span-8 space-y-6">
            {/* Large Unobstructed Cover Gallery */}
            <div className="relative h-64 sm:h-80 lg:h-[400px] w-full rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-200">
              <TourCoverCarousel
                photos={photosList}
                title={currentTour.title}
                className="w-full h-full"
                showThumbnails={true}
              />
            </div>

            {/* Clean Title & Metadata Card (Below photo so nothing overlaps!) */}
            <div className="bg-white rounded-2xl border border-zinc-200 p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
                <span className="font-semibold text-blue-700 inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {currentTour.location}
                </span>
                {currentTour.category && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-zinc-700">
                      <Tag className="w-3.5 h-3.5 text-zinc-400" />
                      {currentTour.category}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums font-semibold text-zinc-900">
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                  {currentTour.rating > 0 ? currentTour.rating.toFixed(1) : 'Novo'}
                  <span className="text-zinc-500 font-normal">({currentTour.review_count} avaliações)</span>
                </span>
                <span aria-hidden="true">·</span>
                <Link
                  to={`/guide/${currentTour.guide_id}`}
                  className="inline-flex items-center gap-1 font-semibold text-zinc-800 hover:text-blue-600 transition-colors"
                >
                  <User className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Guia: {currentTour.guide_name}</span>
                  {currentTour.is_verified === 1 && (
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-label="Guia Verificado" />
                  )}
                </Link>
                {currentTour.guide_cadastur && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-zinc-500 tabular-nums">Cadastur {currentTour.guide_cadastur}</span>
                  </>
                )}
              </div>

              <h1 className="text-2xl sm:text-4xl font-extrabold text-zinc-900 tracking-tight leading-tight">
                {currentTour.title}
              </h1>

              {(effectiveDuration ||
                effectiveStartTime ||
                effectiveDifficulty ||
                effectiveMaxGroup) && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-zinc-100">
                    {effectiveDuration && (
                      <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/70">
                        <span className="text-[11px] font-medium text-zinc-500 block">Duração</span>
                        <strong className="text-sm font-bold text-zinc-900 tabular-nums">
                          {effectiveDuration}
                        </strong>
                      </div>
                    )}
                    {effectiveStartTime && (
                      <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/70">
                        <span className="text-[11px] font-medium text-zinc-500 block">Horário de início</span>
                        <strong className="text-sm font-bold text-zinc-900 tabular-nums">
                          {effectiveStartTime}
                        </strong>
                      </div>
                    )}
                    {effectiveDifficulty && (
                      <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/70">
                        <span className="text-[11px] font-medium text-zinc-500 block">Nível</span>
                        <strong className="text-sm font-bold text-zinc-900">{effectiveDifficulty}</strong>
                      </div>
                    )}
                    {effectiveMaxGroup && (
                      <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/70">
                        <span className="text-[11px] font-medium text-zinc-500 block">Grupo máximo</span>
                        <strong className="text-sm font-bold text-zinc-900 tabular-nums">
                          {effectiveMaxGroup} pessoas
                        </strong>
                      </div>
                    )}
                  </div>
                )}
            </div>

            {/* Section Tabs & Content */}
            <div ref={tabsSectionRef} className="bg-white rounded-2xl border border-zinc-200 overflow-hidden scroll-mt-24">
              <div className="flex overflow-x-auto whitespace-nowrap border-b border-zinc-200 bg-zinc-50/80 px-4 sm:px-6 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('info')}
                  className={`pb-3 px-3 sm:px-4 text-xs sm:text-sm font-bold transition-colors border-b-2 flex items-center gap-1.5 cursor-pointer flex-shrink-0 ${
                    activeTab === 'info'
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-zinc-500 hover:text-zinc-900'
                  }`}
                >
                  <Info className="w-4 h-4" /> Detalhes & Roteiro
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('photos')}
                  className={`pb-3 px-3 sm:px-4 text-xs sm:text-sm font-bold transition-colors border-b-2 flex items-center gap-1.5 cursor-pointer flex-shrink-0 ${
                    activeTab === 'photos'
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-zinc-500 hover:text-zinc-900'
                  }`}
                >
                  <Camera className="w-4 h-4" /> Fotos do Local ({photosList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('map')}
                  className={`pb-3 px-3 sm:px-4 text-xs sm:text-sm font-bold transition-colors border-b-2 flex items-center gap-1.5 cursor-pointer flex-shrink-0 ${
                    activeTab === 'map'
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-zinc-500 hover:text-zinc-900'
                  }`}
                >
                  <Navigation className="w-4 h-4" /> Endereço & Rotas
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('reviews')}
                  className={`pb-3 px-3 sm:px-4 text-xs sm:text-sm font-bold transition-colors border-b-2 flex items-center gap-1.5 cursor-pointer flex-shrink-0 ${
                    activeTab === 'reviews'
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-zinc-500 hover:text-zinc-900'
                  }`}
                >
                  <MessageSquare className="w-4 h-4" /> Avaliações ({currentTour.review_count})
                </button>
              </div>

              <div className="p-6 sm:p-8 space-y-8">
                {/* TAB 1: DETALHES & ROTEIRO */}
                {activeTab === 'info' && (
                  <div className="space-y-8">
                    <div className="space-y-3">
                      <h2 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-blue-600" /> Sobre o Passeio
                      </h2>
                      <p className="text-zinc-700 text-sm sm:text-base leading-relaxed whitespace-pre-line">
                        {currentTour.description || 'Descrição detalhada do roteiro turístico com guia credenciado.'}
                      </p>
                    </div>

                    {parsedItinerary?.stops && parsedItinerary.stops.length > 0 && (
                      <div className="space-y-4 pt-6 border-t border-zinc-100">
                        <h3 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                          <Clock className="w-4 h-4 text-blue-600" /> Etapas e Paradas do Roteiro
                        </h3>
                        <div className="space-y-3">
                          {parsedItinerary.stops.map((stop, idx) => (
                            <div
                              key={idx}
                              className="flex items-start gap-4 p-4 rounded-xl bg-zinc-50 border border-zinc-200/70"
                            >
                              <span className="text-xs font-bold text-blue-700 tabular-nums pt-0.5 whitespace-nowrap">
                                {stop.time || `Etapa ${idx + 1}`}
                              </span>
                              <div className="min-w-0 flex-1 space-y-1">
                                <h4 className="text-sm font-bold text-zinc-900">{stop.title}</h4>
                                {stop.location_name && (
                                  <p className="text-xs text-zinc-500">{stop.location_name}</p>
                                )}
                                {stop.description && (
                                  <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">{stop.description}</p>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {((parsedItinerary?.included_items && parsedItinerary.included_items.length > 0) ||
                      parsedItinerary?.what_to_bring) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6 border-t border-zinc-100">
                        {parsedItinerary?.included_items && parsedItinerary.included_items.length > 0 && (
                          <div className="p-5 rounded-xl bg-emerald-50/60 border border-emerald-200/70 space-y-2.5">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                              O que está incluso
                            </h4>
                            <ul className="space-y-2">
                              {parsedItinerary.included_items.map((item, i) => (
                                <li key={i} className="text-xs sm:text-sm text-zinc-700 flex items-center gap-2">
                                  <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {parsedItinerary?.what_to_bring && (
                          <div className="p-5 rounded-xl bg-zinc-50 border border-zinc-200/80 space-y-2.5">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                              O que levar / Recomendações
                            </h4>
                            <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed whitespace-pre-line">
                              {parsedItinerary.what_to_bring}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {(currentTour.tour_languages || currentTour.accessibility_info || currentTour.cancellation_policy) && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-zinc-100">
                        {currentTour.tour_languages && (
                          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200/80 space-y-1.5">
                            <h4 className="text-xs font-bold text-zinc-800 flex items-center gap-1.5">
                              <Globe className="w-3.5 h-3.5 text-blue-600" /> Idiomas de Condução
                            </h4>
                            <p className="text-xs sm:text-sm text-zinc-600">{currentTour.tour_languages}</p>
                          </div>
                        )}
                        {currentTour.accessibility_info && (
                          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200/80 space-y-1.5">
                            <h4 className="text-xs font-bold text-zinc-800 flex items-center gap-1.5">
                              <Accessibility className="w-3.5 h-3.5 text-blue-600" /> Acessibilidade & Público
                            </h4>
                            <p className="text-xs sm:text-sm text-zinc-600">{currentTour.accessibility_info}</p>
                          </div>
                        )}
                        {currentTour.cancellation_policy && (
                          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200/80 space-y-1.5">
                            <h4 className="text-xs font-bold text-zinc-800 flex items-center gap-1.5">
                              <FileCheck2 className="w-3.5 h-3.5 text-blue-600" /> Cancelamento & Reagendamento
                            </h4>
                            <p className="text-xs sm:text-sm text-zinc-600">{currentTour.cancellation_policy}</p>
                          </div>
                        )}
                      </div>
                    )}

                    {(availableDatesList.length > 0 || availableTimesList.length > 0) && (
                      <div className="space-y-4 pt-6 border-t border-zinc-100">
                        {availableTimesList.length > 0 && (
                          <div className="space-y-2">
                            <h3 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                              <Clock className="w-4 h-4 text-blue-600" /> Horários Disponíveis
                            </h3>
                            <div className="flex flex-wrap gap-2">
                              {availableTimesList.map((timeStr) => (
                                <span
                                  key={timeStr}
                                  className="px-3 py-1.5 rounded-lg bg-zinc-100 border border-zinc-200 text-zinc-800 text-xs font-bold tabular-nums"
                                >
                                  {timeStr}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {availableDatesList.length > 0 && (
                          <div className="space-y-3">
                            <h3 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                              <Calendar className="w-4 h-4 text-blue-600" /> Datas Disponíveis para Reserva
                            </h3>
                            <div className="flex flex-wrap gap-2">
                              {availableDatesList.map((dateStr) => (
                                <span
                                  key={dateStr}
                                  className="px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200/80 text-blue-800 text-xs font-bold inline-flex items-center gap-1.5 tabular-nums"
                                >
                                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                                  {new Date(dateStr + 'T00:00:00').toLocaleDateString('pt-BR')}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-zinc-100">
                      <button
                        type="button"
                        onClick={() => setActiveTab('map')}
                        className="p-5 rounded-2xl bg-blue-50/80 border border-blue-200/70 hover:bg-blue-100/60 transition-colors text-left cursor-pointer group"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                            <Navigation className="w-4 h-4" />
                          </div>
                          <span className="text-xs font-bold text-blue-600">Ver Mapa →</span>
                        </div>
                        <h4 className="font-bold text-zinc-900 text-sm">Ponto de Encontro & Rotas</h4>
                        <p className="text-xs text-zinc-600 mt-1 line-clamp-2">
                          {currentTour.address || currentTour.location}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveTab('photos')}
                        className="p-5 rounded-2xl bg-indigo-50/80 border border-indigo-200/70 hover:bg-indigo-100/60 transition-colors text-left cursor-pointer group"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                            <Camera className="w-4 h-4" />
                          </div>
                          <span className="text-xs font-bold text-indigo-700">
                            Ver {photosList.length} Fotos →
                          </span>
                        </div>
                        <h4 className="font-bold text-zinc-900 text-sm">Galeria do Local</h4>
                        <p className="text-xs text-zinc-600 mt-1 line-clamp-2">
                          Visualize todas as fotos em tamanho ampliado.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveTab('reviews')}
                        className="p-5 rounded-2xl bg-amber-50/80 border border-amber-200/70 hover:bg-amber-100/60 transition-colors text-left cursor-pointer group"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center">
                            <MessageSquare className="w-4 h-4" />
                          </div>
                          <span className="text-xs font-bold text-amber-700">
                            {currentTour.review_count} avaliações →
                          </span>
                        </div>
                        <h4 className="font-bold text-zinc-900 text-sm">Avaliações</h4>
                        <p className="text-xs text-zinc-600 mt-1 line-clamp-2">
                          Relatos de visitantes e campo para avaliar.
                        </p>
                      </button>
                    </div>
                  </div>
                )}

                {/* TAB 2: FOTOS DO LOCAL */}
                {activeTab === 'photos' && (
                  <div className="space-y-8">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-100">
                      <div>
                        <h2 className="text-lg font-bold text-zinc-900">Fotos do Local Turístico</h2>
                        <p className="text-xs text-zinc-500 mt-1">
                          {photosList.length}{' '}
                          {photosList.length === 1 ? 'foto cadastrada' : 'fotos cadastradas'} para este passeio.
                        </p>
                      </div>
                      {isGuideUser && (
                        <button
                          type="button"
                          onClick={() => photoFileInputRef.current?.click()}
                          className="px-4 py-2 bg-zinc-900 hover:bg-blue-600 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
                        >
                          <Plus className="w-4 h-4" /> Enviar Fotos
                        </button>
                      )}
                    </div>

                    {photoFeedback && (
                      <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                        <span>{photoFeedback}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {photosList.map((photoUrl, idx) => (
                        <div
                          key={idx}
                          className="relative rounded-2xl overflow-hidden border border-zinc-200 bg-zinc-100 aspect-video group"
                        >
                          <img
                            src={photoUrl}
                            alt={`${currentTour.title} - foto ${idx + 1}`}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                          {isGuideUser && (
                            <>
                              <div className="absolute top-2 left-2 z-10">
                                {idx === 0 ? (
                                  <span className="bg-blue-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg">
                                    Capa Principal
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleSetPrimaryPhoto(idx)}
                                    className="bg-black/70 hover:bg-blue-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                                  >
                                    Definir como Capa
                                  </button>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemovePhoto(idx)}
                                className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-red-600/85 hover:bg-red-600 text-white flex items-center justify-center cursor-pointer"
                                title="Remover foto"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      ))}
                    </div>

                    {isGuideUser && (
                      <div className="p-6 rounded-2xl border border-zinc-200 bg-zinc-50/70 space-y-5">
                        <h3 className="text-sm font-bold text-zinc-900">
                          Gerenciamento de Fotos do Guia
                        </h3>
                        <input
                          ref={photoFileInputRef}
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => handleFileUpload(e.target.files)}
                        />
                        <div
                          onClick={() => photoFileInputRef.current?.click()}
                          className="border-2 border-dashed border-blue-200 hover:border-blue-600 bg-white rounded-xl p-5 text-center cursor-pointer transition-colors flex flex-col items-center justify-center gap-2"
                        >
                          {uploadingPhoto ? (
                            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                          ) : (
                            <Upload className="w-6 h-6 text-blue-600" />
                          )}
                          <span className="text-sm font-bold text-zinc-900">
                            {uploadingPhoto
                              ? 'Enviando foto ao servidor...'
                              : 'Clique para selecionar fotos do seu dispositivo'}
                          </span>
                          <span className="text-xs text-zinc-500">JPG, PNG ou WEBP</span>
                        </div>

                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <ImageIcon className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="url"
                              placeholder="https://exemplo.com/foto-do-ponto-turistico.jpg"
                              value={customPhotoUrl}
                              onChange={(e) => setCustomPhotoUrl(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddPhotoUrl();
                                }
                              }}
                              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 bg-white focus:border-blue-600 outline-none text-sm"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={handleAddPhotoUrl}
                            disabled={!customPhotoUrl.trim()}
                            className="px-4 py-2.5 rounded-xl bg-blue-600 disabled:opacity-40 text-white text-xs font-bold hover:bg-blue-700 cursor-pointer whitespace-nowrap"
                          >
                            Adicionar URL
                          </button>
                        </div>

                        <div className="space-y-2">
                          <span className="text-xs font-semibold text-zinc-600 block">
                            Sugestões rápidas:
                          </span>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {REGIONAL_PHOTO_PRESETS.map((preset, idx) => {
                              const isAdded = photosList.includes(preset.url);
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => handleTogglePresetPhoto(preset.url)}
                                  className={`p-1.5 rounded-xl border text-left relative overflow-hidden aspect-video cursor-pointer ${
                                    isAdded ? 'border-blue-600 ring-2 ring-blue-500/20' : 'border-zinc-200'
                                  }`}
                                >
                                  <img
                                    src={preset.url}
                                    alt={preset.title}
                                    className="absolute inset-0 w-full h-full object-cover"
                                    referrerPolicy="no-referrer"
                                  />
                                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                                  <span className="relative z-10 text-[10px] font-bold text-white line-clamp-2">
                                    {preset.title}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 3: ENDEREÇO & ROTAS */}
                {activeTab === 'map' && (
                  <div className="space-y-4">
                    <TourMapRoute
                      tourTitle={currentTour.title}
                      destinationAddress={currentTour.address || currentTour.location}
                      destinationLocation={currentTour.location}
                      destinationCoords={
                        currentTour.lat && currentTour.lng
                          ? { lat: currentTour.lat, lng: currentTour.lng }
                          : null
                      }
                      meetingPointNotes={parsedItinerary?.meeting_point_notes}
                      routeInstructions={parsedItinerary?.route_instructions}
                    />
                  </div>
                )}

                {/* TAB 4: COMENTÁRIOS E AVALIAÇÕES */}
                {activeTab === 'reviews' && (
                  <div className="space-y-8">
                    <div className="bg-amber-50/70 p-6 rounded-2xl border border-amber-200/80 flex flex-col sm:flex-row items-center justify-between gap-6">
                      <div className="flex items-center gap-5 text-center sm:text-left">
                        <div className="w-16 h-16 rounded-2xl bg-amber-500 text-white flex flex-col items-center justify-center flex-shrink-0">
                          <span className="text-2xl font-black leading-none tabular-nums">
                            {currentTour.rating > 0 ? currentTour.rating.toFixed(1) : '-'}
                          </span>
                          <Star className="w-3 h-3 fill-white text-white mt-1" />
                        </div>
                        <div className="space-y-1">
                          <h3 className="text-base font-bold text-zinc-900">Avaliação Média dos Viajantes</h3>
                          <p className="text-xs text-zinc-600 tabular-nums">
                            Baseado em {currentTour.review_count}{' '}
                            {currentTour.review_count === 1 ? 'avaliação' : 'avaliações'}.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="bg-zinc-50 p-6 rounded-2xl border border-zinc-200 space-y-5">
                      <div>
                        <h4 className="text-base font-bold text-zinc-900">
                          Deixe sua Avaliação e Comentário
                        </h4>
                        <p className="text-xs text-zinc-500">
                          Como foi sua experiência no {currentTour.title}?
                        </p>
                      </div>

                      {reviewSuccessMsg && (
                        <motion.div
                          initial={{ opacity: 0, y: -8 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2"
                        >
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                          <span>Avaliação publicada com sucesso!</span>
                        </motion.div>
                      )}

                      <form onSubmit={handleSubmitReview} className="space-y-4">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-zinc-700">Sua Nota</label>
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                  key={star}
                                  type="button"
                                  onClick={() => setNewRating(star)}
                                  onMouseEnter={() => setHoverRating(star)}
                                  onMouseLeave={() => setHoverRating(0)}
                                  className="p-1 cursor-pointer"
                                >
                                  <Star
                                    className={`w-7 h-7 ${
                                      (hoverRating || newRating) >= star
                                        ? 'text-yellow-500 fill-yellow-500'
                                        : 'text-zinc-300'
                                    }`}
                                  />
                                </button>
                              ))}
                            </div>
                            <span className="text-xs font-semibold text-zinc-700">
                              {ratingDescriptions[hoverRating || newRating]}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-zinc-700">Seu Nome</label>
                          <input
                            type="text"
                            placeholder="Ex: Lucas Dias ou Maria Silva"
                            value={visitorName}
                            onChange={(e) => setVisitorName(e.target.value)}
                            className="w-full px-4 py-2.5 text-sm bg-white border border-zinc-200 rounded-xl focus:border-blue-600 outline-none"
                            required
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-zinc-700">
                            Seu Comentário <span className="text-red-500">*</span>
                          </label>
                          <textarea
                            rows={3}
                            value={newComment}
                            onChange={(e) => setNewComment(e.target.value)}
                            placeholder="Conte detalhes sobre o passeio, atendimento do guia e dicas para outros viajantes..."
                            className="w-full px-4 py-2.5 text-sm bg-white border border-zinc-200 rounded-xl focus:border-blue-600 outline-none resize-none"
                            required
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={submittingReview}
                          className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Send className="w-4 h-4" />
                          <span>
                            {submittingReview ? 'Publicando...' : 'Publicar Avaliação'}
                          </span>
                        </button>
                      </form>
                    </div>

                    <div className="space-y-4">
                      <h4 className="text-base font-bold text-zinc-900">
                        Comentários Recentes ({reviews.length})
                      </h4>

                      {loadingReviews ? (
                        <div className="p-8 text-center text-zinc-400 text-sm">
                          Carregando avaliações...
                        </div>
                      ) : reviews.length === 0 ? (
                        <div className="p-8 text-center bg-zinc-50 rounded-2xl border border-dashed border-zinc-200 text-zinc-500 text-sm">
                          Seja o primeiro a avaliar este passeio!
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {reviews.map((rev) => (
                            <div
                              key={rev.id}
                              className="bg-white p-5 rounded-2xl border border-zinc-200 space-y-3"
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                  <img
                                    src={
                                      rev.traveler_avatar ||
                                      `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
                                        rev.traveler_name
                                      )}`
                                    }
                                    alt={rev.traveler_name}
                                    className="w-10 h-10 rounded-full object-cover bg-blue-100"
                                    referrerPolicy="no-referrer"
                                  />
                                  <div>
                                    <strong className="text-sm font-bold text-zinc-900 block">
                                      {rev.traveler_name}
                                    </strong>
                                    <span className="text-xs text-zinc-400 tabular-nums">
                                      {rev.created_at
                                        ? new Date(rev.created_at).toLocaleDateString('pt-BR')
                                        : 'Data recente'}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-0.5">
                                  {[1, 2, 3, 4, 5].map((s) => (
                                    <Star
                                      key={s}
                                      className={`w-4 h-4 ${
                                        s <= rev.rating
                                          ? 'text-amber-500 fill-amber-500'
                                          : 'text-zinc-200'
                                      }`}
                                    />
                                  ))}
                                </div>
                              </div>

                              <p className="text-zinc-700 text-sm leading-relaxed">{rev.comment}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Sticky Booking & Action Sidebar (4 cols) */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-5">
            <div className="bg-white rounded-2xl border border-zinc-200 p-6 space-y-5">
              <div className="flex items-baseline justify-between border-b border-zinc-100 pb-4">
                <div>
                  <span className="text-xs font-medium text-zinc-500 block">Valor por pessoa</span>
                  <span className="text-3xl font-black text-blue-600 tabular-nums">
                    R$ {currentTour.price.toFixed(2)}
                  </span>
                </div>
                <span className="text-xs font-semibold text-emerald-700">Pix Direto</span>
              </div>

              <div className="space-y-3 text-xs text-zinc-600">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-zinc-900 block">Ponto de encontro</span>
                    <span>{currentTour.address || currentTour.location}</span>
                  </div>
                </div>

                {currentTour.category && (
                  <div className="flex items-center gap-2.5">
                    <Tag className="w-4 h-4 text-blue-600 flex-shrink-0" />
                    <span>
                      Categoria: <strong className="text-zinc-900">{currentTour.category}</strong>
                    </span>
                  </div>
                )}

                {effectiveDuration && (
                  <div className="flex items-center gap-2.5">
                    <Clock className="w-4 h-4 text-blue-600 flex-shrink-0" />
                    <span>
                      Duração: <strong className="text-zinc-900">{effectiveDuration}</strong>
                      {effectiveStartTime ? ` · Saída às ${effectiveStartTime}` : ''}
                    </span>
                  </div>
                )}

                {effectiveMaxGroup && (
                  <div className="flex items-center gap-2.5">
                    <Users className="w-4 h-4 text-blue-600 flex-shrink-0" />
                    <span>
                      Grupo máximo:{' '}
                      <strong className="text-zinc-900 tabular-nums">
                        {effectiveMaxGroup} viajantes
                      </strong>
                    </span>
                  </div>
                )}

                {currentTour.tour_languages && (
                  <div className="flex items-center gap-2.5">
                    <Globe className="w-4 h-4 text-blue-600 flex-shrink-0" />
                    <span>
                      Idiomas: <strong className="text-zinc-900">{currentTour.tour_languages}</strong>
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => onReserve(currentTour)}
                  className="w-full py-3.5 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Reservar Passeio</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (currentUser && Number(currentUser.id) === Number(currentTour.guide_id)) {
                      onOpenChat?.(null, {
                        id: currentTour.id,
                        title: currentTour.title,
                      });
                    } else {
                      onOpenChat?.(
                        {
                          id: currentTour.guide_id,
                          name: currentTour.guide_name,
                          role: 'guide',
                          avatar: currentTour.guide_avatar,
                          is_verified: currentTour.is_verified,
                        },
                        {
                          id: currentTour.id,
                          title: currentTour.title,
                        }
                      );
                    }
                  }}
                  className="w-full py-3 px-4 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800 text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4 text-blue-600" />
                  <span>
                    {currentUser && Number(currentUser.id) === Number(currentTour.guide_id)
                      ? 'Ver Mensagens dos Viajantes'
                      : 'Conversar com o Guia'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('map');
                    tabsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="w-full py-3 px-4 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-zinc-700 text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Navigation className="w-4 h-4 text-blue-600" />
                  <span>Ver Endereço & Traçar Rota</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
