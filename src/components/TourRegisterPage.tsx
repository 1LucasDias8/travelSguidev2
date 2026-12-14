import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  DollarSign,
  Eye,
  FileText,
  Image as ImageIcon,
  LocateFixed,
  MapPin,
  Navigation,
  Plus,
  Route as RouteIcon,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  Loader2,
  ChevronUp,
  ChevronDown,
  AlertCircle,
  Globe,
  Tag,
} from 'lucide-react';
import { TourCoverCarousel } from './TourCoverCarousel';
import { TourMapRoute } from './TourMapRoute';
import {
  TourItineraryDetails,
  TourItineraryStop,
  parseItineraryDetails,
} from './TourDetailModal';

interface RegisterPageUser {
  id: number;
  name: string;
  email: string;
  role: 'traveler' | 'guide' | 'admin';
  is_verified?: number;
  verification_status?: 'none' | 'pending' | 'verified' | 'rejected';
  avatar?: string;
}

interface TourRegisterPageProps {
  user: RegisterPageUser | null;
  authToken?: string | null;
  onUserUpdated?: (updatedUser: any, token?: string) => void;
  mode?: 'create' | 'edit';
}

const BRAZIL_DESTINATIONS: Array<{
  label: string;
  lat: number;
  lng: number;
  defaultAddress: string;
}> = [
  {
    label: 'Florianópolis, SC',
    lat: -27.5973,
    lng: -48.5496,
    defaultAddress: 'Praça XV de Novembro, Centro Histórico, Florianópolis - SC',
  },
  {
    label: 'Balneário Camboriú, SC',
    lat: -26.9926,
    lng: -48.6346,
    defaultAddress: 'Av. Atlântica, Centro, Balneário Camboriú - SC',
  },
  {
    label: 'Bombinhas, SC',
    lat: -27.1352,
    lng: -48.5147,
    defaultAddress: 'Av. Vereador Manoel José dos Santos, Centro, Bombinhas - SC',
  },
  {
    label: 'Urubici, SC',
    lat: -28.015,
    lng: -49.5931,
    defaultAddress: 'Av. Adolfo Konder, Centro, Urubici - SC',
  },
  {
    label: 'Rio de Janeiro, RJ',
    lat: -22.9035,
    lng: -43.1729,
    defaultAddress: 'Praça XV de Novembro, Centro Histórico, Rio de Janeiro - RJ',
  },
  {
    label: 'São Bento do Sapucaí, SP',
    lat: -22.6826,
    lng: -45.6592,
    defaultAddress: 'Estrada da Pedra do Baú, Paiol Grande, São Bento do Sapucaí - SP',
  },
  {
    label: 'Salvador, BA',
    lat: -12.9714,
    lng: -38.508,
    defaultAddress: 'Largo do Pelourinho, Pelourinho, Salvador - BA',
  },
  {
    label: 'Curitiba, PR',
    lat: -25.429,
    lng: -49.2671,
    defaultAddress: 'Praça Tiradentes, Centro, Curitiba - PR',
  },
];

const PLACE_PHOTO_SUGGESTIONS = [
  {
    category: 'Florianópolis, SC',
    title: 'Ponte Hercílio Luz Iluminada',
    url: '/uploads/florianopolis_ponte_hercilio.jpg',
  },
  {
    category: 'Centro Histórico',
    title: 'Praça XV & Arquitetura Colonial',
    url: '/uploads/florianopolis_centro_historico.jpg',
  },
  {
    category: 'Litoral Brasileiro',
    title: 'Praia de Águas Cristalinas',
    url: '/uploads/praia_aguas_cristalinas.jpg',
  },
  {
    category: 'Serra & Mirantes',
    title: 'Trilha e Mirante Panorâmico',
    url: '/uploads/trilha_montanha.jpg',
  },
  {
    category: 'Náutica & Escuna',
    title: 'Passeio Marítimo e Baía',
    url: '/uploads/lagoa_barco_passeio.jpg',
  },
  {
    category: 'Gastronomia Local',
    title: 'Mercado Público e Cultura',
    url: '/uploads/mercado_publico_arquitetura.jpg',
  },
];

const INCLUDED_OPTIONS = [
  'Guia local especializado',
  'Seguro aventura',
  'Fotos digitais do passeio',
  'Água mineral',
  'Lanche ou degustação local',
  'Equipamentos de segurança',
  'Transporte durante o roteiro',
  'Ingressos e taxas de acesso',
];

const DURATION_PRESETS = ['2 horas', '3 horas', '4 horas', '6 horas', 'Dia inteiro (8h)'];

const TOUR_CATEGORIES = [
  'Cultural & Histórico',
  'Trilhas & Natureza',
  'Gastronomia',
  'Praias & Ilhas',
  'Náutico',
  'Aventura',
];

const LANGUAGE_OPTIONS = ['Português', 'Inglês', 'Espanhol', 'Francês', 'Alemão', 'Italiano'];

const TIME_SLOT_PRESETS = ['07:30', '08:00', '09:00', '10:00', '13:30', '14:30', '16:00', '17:00'];

const CANCELLATION_PRESETS = [
  'Reagendamento ou reembolso integral com até 24h de antecedência.',
  'Reembolso integral até 48h antes; após esse prazo, crédito para nova data.',
  'Em caso de mau tempo, reagendamento gratuito sem custos.',
];

type RegisterStep = 'info' | 'itinerary' | 'photos' | 'routes';

export function TourRegisterPage({ user, authToken, onUserUpdated, mode = 'create' }: TourRegisterPageProps) {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isEditing = mode === 'edit' && !!id;

  const [activeStep, setActiveStep] = useState<RegisterStep>('info');
  const [initialLoading, setInitialLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [becomingGuide, setBecomingGuide] = useState(false);
  const [checkingApproval, setCheckingApproval] = useState(false);
  const [approvalCheckMsg, setApprovalCheckMsg] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Section 1: Dados gerais & datas
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState('Cultural & Histórico');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [singleDateInput, setSingleDateInput] = useState('');
  const [availableTimes, setAvailableTimes] = useState<string[]>(['09:00', '14:30']);
  const [customTimeInput, setCustomTimeInput] = useState('');
  const [tourLanguages, setTourLanguages] = useState<string[]>(['Português']);

  // Section 2: Detalhes do roteiro
  const [duration, setDuration] = useState('4 horas');
  const [startTime, setStartTime] = useState('09:00');
  const [difficulty, setDifficulty] = useState<'Leve' | 'Moderado' | 'Intenso'>('Leve');
  const [maxGroupSize, setMaxGroupSize] = useState('10');
  const [includedItems, setIncludedItems] = useState<string[]>([
    'Guia local especializado',
    'Fotos digitais do passeio',
  ]);
  const [customIncludedInput, setCustomIncludedInput] = useState('');
  const [whatToBring, setWhatToBring] = useState(
    'Protetor solar, chapéu, calçado confortável para caminhada e garrafa de água.'
  );
  const [accessibilityInfo, setAccessibilityInfo] = useState(
    'Indicado para todas as idades; caminhada leve em áreas urbanas e mirantes acessíveis.'
  );
  const [cancellationPolicy, setCancellationPolicy] = useState(
    'Reagendamento ou reembolso integral com até 24h de antecedência.'
  );
  const [stops, setStops] = useState<TourItineraryStop[]>([
    {
      time: '09:00',
      title: 'Recepção e briefing inicial',
      location_name: 'Ponto de encontro principal',
      description: 'Boas-vindas com o guia, orientações de segurança e apresentação do roteiro.',
    },
    {
      time: '10:30',
      title: 'Parada principal para visita e fotos',
      location_name: 'Mirante / Atrativo histórico',
      description: 'Explicação cultural, tempo livre para registros e contemplação.',
    },
  ]);

  // Section 3: Fotos do local
  const [photos, setPhotos] = useState<string[]>([
    PLACE_PHOTO_SUGGESTIONS[0].url,
    PLACE_PHOTO_SUGGESTIONS[1].url,
  ]);
  const [customPhotoUrl, setCustomPhotoUrl] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Section 4: Endereço & rotas
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState<string>('');
  const [lng, setLng] = useState<string>('');
  const [meetingPointNotes, setMeetingPointNotes] = useState('');
  const [routeInstructions, setRouteInstructions] = useState('');
  const [tourOwnerGuideId, setTourOwnerGuideId] = useState<number | null>(null);

  // Load existing tour data in edit mode
  useEffect(() => {
    if (!isEditing || !id) return;
    let active = true;
    setInitialLoading(true);
    fetch(`/api/tours/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error('Passeio não encontrado');
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        if (data.guide_id) setTourOwnerGuideId(Number(data.guide_id));
        setTitle(data.title || '');
        setLocation(data.location || '');
        if (data.category) setCategory(data.category);
        setPrice(data.price ? String(data.price) : '');
        setDescription(data.description || '');
        setAddress(data.address || '');
        setLat(data.lat !== null && data.lat !== undefined ? String(data.lat) : '');
        setLng(data.lng !== null && data.lng !== undefined ? String(data.lng) : '');

        if (data.available_dates) {
          setAvailableDates(
            String(data.available_dates)
              .split(',')
              .map((d) => d.trim())
              .filter(Boolean)
          );
        }

        if (data.available_times) {
          const parsedTimes = String(data.available_times)
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);
          if (parsedTimes.length > 0) setAvailableTimes(parsedTimes);
        }

        if (data.tour_languages) {
          const parsedLangs = String(data.tour_languages)
            .split(',')
            .map((l) => l.trim())
            .filter(Boolean);
          if (parsedLangs.length > 0) setTourLanguages(parsedLangs);
        }

        if (data.duration) setDuration(data.duration);
        if (data.difficulty) setDifficulty(data.difficulty);
        if (data.max_group_size) setMaxGroupSize(String(data.max_group_size));
        if (data.accessibility_info !== undefined && data.accessibility_info !== null) {
          setAccessibilityInfo(data.accessibility_info);
        }
        if (data.cancellation_policy !== undefined && data.cancellation_policy !== null) {
          setCancellationPolicy(data.cancellation_policy);
        }

        if (data.image_url) {
          const parsedPhotos = String(data.image_url)
            .split(',')
            .map((u) => u.trim())
            .filter(Boolean);
          if (parsedPhotos.length > 0) setPhotos(parsedPhotos);
        }

        const it = parseItineraryDetails(data.itinerary_details);
        if (it) {
          if (it.duration && !data.duration) setDuration(it.duration);
          if (it.start_time) setStartTime(it.start_time);
          if (it.difficulty && !data.difficulty) setDifficulty(it.difficulty);
          if (it.max_group_size && !data.max_group_size) setMaxGroupSize(String(it.max_group_size));
          if (Array.isArray(it.included_items)) setIncludedItems(it.included_items);
          if (it.what_to_bring !== undefined) setWhatToBring(it.what_to_bring);
          if (it.meeting_point_notes !== undefined) setMeetingPointNotes(it.meeting_point_notes);
          if (it.route_instructions !== undefined) setRouteInstructions(it.route_instructions);
          if (Array.isArray(it.stops) && it.stops.length > 0) setStops(it.stops);
        }
      })
      .catch((err) => {
        console.error(err);
        if (active) setErrorMsg('Não foi possível carregar os dados do passeio para edição.');
      })
      .finally(() => {
        if (active) setInitialLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isEditing, id]);

  // Helper: fill coordinates based on destination string
  const findCityMatch = (cityText: string) => {
    const normalized = cityText.toLowerCase();
    return BRAZIL_DESTINATIONS.find((d) =>
      normalized.includes(d.label.split(',')[0].toLowerCase())
    );
  };

  const handleSelectDestination = (dest: (typeof BRAZIL_DESTINATIONS)[number]) => {
    setLocation(dest.label);
    if (!address.trim()) {
      setAddress(dest.defaultAddress);
    }
    if (!lat.trim() || !lng.trim()) {
      setLat(String(dest.lat));
      setLng(String(dest.lng));
    }
  };

  const handleFillCoordsFromCity = () => {
    const match = findCityMatch(location || address);
    if (match) {
      setLat(String(match.lat));
      setLng(String(match.lng));
      if (!address.trim()) setAddress(match.defaultAddress);
      setErrorMsg('');
    } else {
      setErrorMsg('Cidade não encontrada nas sugestões. Informe as coordenadas manualmente ou use o GPS.');
    }
  };

  const handleUseCurrentGPS = () => {
    if (!navigator.geolocation) {
      setErrorMsg('Geolocalização não suportada pelo navegador.');
      return;
    }
    setIsLocating(true);
    setErrorMsg('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
        setErrorMsg('Não foi possível acessar o GPS. Verifique as permissões do navegador.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Dates helpers
  const handleAddDate = (dateStr: string) => {
    if (!dateStr) return;
    if (!availableDates.includes(dateStr)) {
      setAvailableDates((prev) => [...prev, dateStr].sort());
    }
    setSingleDateInput('');
  };

  const handleRemoveDate = (dateStr: string) => {
    setAvailableDates((prev) => prev.filter((d) => d !== dateStr));
  };

  const handleToggleTimeSlot = (slot: string) => {
    setAvailableTimes((prev) => {
      if (prev.includes(slot)) {
        if (prev.length <= 1) return prev;
        return prev.filter((t) => t !== slot);
      }
      return [...prev, slot].sort();
    });
  };

  const handleAddCustomTime = () => {
    if (!customTimeInput) return;
    if (!availableTimes.includes(customTimeInput)) {
      setAvailableTimes((prev) => [...prev, customTimeInput].sort());
    }
    setCustomTimeInput('');
  };

  const handleToggleLanguage = (lang: string) => {
    setTourLanguages((prev) => {
      if (prev.includes(lang)) {
        if (prev.length <= 1) return prev;
        return prev.filter((l) => l !== lang);
      }
      return [...prev, lang];
    });
  };

  const handleApplyQuickDates = (type: 'next7' | 'weekends' | 'nextMonth') => {
    const now = new Date();
    const batch: string[] = [];
    if (type === 'next7') {
      for (let i = 1; i <= 7; i++) {
        const d = new Date(now);
        d.setDate(now.getDate() + i);
        batch.push(d.toISOString().split('T')[0]);
      }
    } else if (type === 'weekends') {
      let count = 0;
      const d = new Date(now);
      while (count < 8) {
        d.setDate(d.getDate() + 1);
        if (d.getDay() === 0 || d.getDay() === 6) {
          batch.push(d.toISOString().split('T')[0]);
          count++;
        }
      }
    } else {
      for (let i = 1; i <= 30; i += 2) {
        const d = new Date(now);
        d.setDate(now.getDate() + i);
        batch.push(d.toISOString().split('T')[0]);
      }
    }
    setAvailableDates((prev) => Array.from(new Set([...prev, ...batch])).sort());
  };

  // Itinerary stops helpers
  const handleAddStop = () => {
    setStops((prev) => [
      ...prev,
      { time: '', title: '', location_name: '', description: '' },
    ]);
  };

  const handleUpdateStop = (idx: number, field: keyof TourItineraryStop, value: string) => {
    setStops((prev) =>
      prev.map((stop, i) => (i === idx ? { ...stop, [field]: value } : stop))
    );
  };

  const handleMoveStop = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= stops.length) return;
    setStops((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleRemoveStop = (idx: number) => {
    setStops((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleToggleIncluded = (item: string) => {
    setIncludedItems((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]
    );
  };

  const handleAddCustomIncluded = () => {
    const val = customIncludedInput.trim();
    if (!val) return;
    if (!includedItems.includes(val)) {
      setIncludedItems((prev) => [...prev, val]);
    }
    setCustomIncludedInput('');
  };

  // Photos helpers
  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingPhoto(true);
    setErrorMsg('');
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

        const uploadHeaders: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        };
        if (authToken) {
          uploadHeaders['Authorization'] = `Bearer ${authToken}`;
        }
        const res = await fetch('/api/upload', {
          method: 'POST',
          credentials: 'include',
          headers: uploadHeaders,
          body: JSON.stringify({
            base64,
            filename: file.name,
            mimeType: file.type,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          uploadedUrls.push(data.url);
        } else {
          const errData = await res.json().catch(() => ({}));
          setErrorMsg(errData.error || 'Erro ao enviar imagem. Verifique sua sessão de guia.');
        }
      }
      if (uploadedUrls.length > 0) {
        setPhotos((prev) => [...prev, ...uploadedUrls]);
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Erro ao enviar uma ou mais imagens do local.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddPhotoUrl = () => {
    const val = customPhotoUrl.trim();
    if (!val) return;
    if (!photos.includes(val)) {
      setPhotos((prev) => [...prev, val]);
    }
    setCustomPhotoUrl('');
  };

  const handleTogglePresetPhoto = (url: string) => {
    if (photos.includes(url)) {
      if (photos.length <= 1) {
        setErrorMsg('Mantenha pelo menos uma foto do local na capa do passeio.');
        return;
      }
      setPhotos((prev) => prev.filter((p) => p !== url));
    } else {
      setPhotos((prev) => [...prev, url]);
    }
  };

  const handleSetPrimaryPhoto = (idx: number) => {
    if (idx === 0) return;
    setPhotos((prev) => {
      const chosen = prev[idx];
      return [chosen, ...prev.filter((_, i) => i !== idx)];
    });
  };

  const handleRemovePhoto = (idx: number) => {
    if (photos.length <= 1) {
      setErrorMsg('O passeio deve ter pelo menos uma foto do local.');
      return;
    }
    setPhotos((prev) => prev.filter((_, i) => i !== idx));
  };

  // Submit form
  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!user) {
      setErrorMsg('Faça login como guia para publicar ou editar passeios.');
      return;
    }
    if (!title.trim()) {
      setActiveStep('info');
      setErrorMsg('Informe o título do passeio antes de publicar.');
      return;
    }
    if (!location.trim()) {
      setActiveStep('info');
      setErrorMsg('Informe a cidade e estado do passeio.');
      return;
    }
    const parsedPrice = parseFloat(price);
    if (!price || isNaN(parsedPrice) || parsedPrice <= 0) {
      setActiveStep('info');
      setErrorMsg('Informe um preço válido maior que zero.');
      return;
    }
    if (!description.trim()) {
      setActiveStep('info');
      setErrorMsg('Escreva uma descrição geral do passeio.');
      return;
    }

    // Default dates if none selected
    let finalDates = availableDates;
    if (finalDates.length === 0) {
      const now = new Date();
      finalDates = Array.from({ length: 5 }, (_, idx) => {
        const d = new Date(now);
        d.setDate(now.getDate() + idx + 1);
        return d.toISOString().split('T')[0];
      });
    }

    // Build structured itinerary details
    const cleanStops = stops.filter((s) => s.title.trim() || s.description.trim());
    const itineraryPayload: TourItineraryDetails = {
      duration: duration.trim() || undefined,
      start_time: startTime.trim() || undefined,
      difficulty,
      max_group_size: maxGroupSize ? Number(maxGroupSize) : undefined,
      included_items: includedItems,
      what_to_bring: whatToBring.trim() || undefined,
      meeting_point_notes: meetingPointNotes.trim() || undefined,
      route_instructions: routeInstructions.trim() || undefined,
      stops: cleanStops,
    };

    const parsedLat = lat.trim() ? Number(lat) : null;
    const parsedLng = lng.trim() ? Number(lng) : null;

    setSaving(true);
    try {
      const url = isEditing ? `/api/tours/${id}` : '/api/tours';
      const method = isEditing ? 'PUT' : 'POST';

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
      }
      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers,
        body: JSON.stringify({
          guide_id:
            isEditing && tourOwnerGuideId
              ? tourOwnerGuideId
              : user.id,
          title: title.trim(),
          description: description.trim(),
          price: parsedPrice,
          location: location.trim(),
          address: address.trim() || location.trim(),
          lat: parsedLat !== null && !isNaN(parsedLat) ? parsedLat : null,
          lng: parsedLng !== null && !isNaN(parsedLng) ? parsedLng : null,
          available_dates: finalDates.join(','),
          available_times: availableTimes.join(','),
          image_url: photos.join(','),
          category,
          duration: duration.trim(),
          difficulty,
          max_group_size: maxGroupSize ? Number(maxGroupSize) : null,
          tour_languages: tourLanguages.join(', '),
          cancellation_policy: cancellationPolicy.trim(),
          accessibility_info: accessibilityInfo.trim(),
          itinerary_details: itineraryPayload,
        }),
      });

      const resData = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(
          resData.error ||
            (res.status === 401
              ? 'Sessão expirada. Entre novamente como guia para salvar o passeio.'
              : 'Erro ao salvar passeio.')
        );
        return;
      }

      window.dispatchEvent(new CustomEvent('tours-updated'));
      setSuccessMsg(
        isEditing
          ? 'Passeio atualizado com sucesso! Redirecionando para o painel...'
          : 'Passeio publicado com sucesso! Redirecionando para seus passeios...'
      );
      setTimeout(() => {
        navigate('/my-tours');
      }, 900);
    } catch (err) {
      console.error(err);
      setErrorMsg('Erro de conexão ao salvar passeio no servidor.');
    } finally {
      setSaving(false);
    }
  };

  const handleBecomeGuide = async () => {
    setBecomingGuide(true);
    setErrorMsg('');
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
      }
      const res = await fetch('/api/auth/become-guide', {
        method: 'POST',
        credentials: 'include',
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'Não foi possível ativar o perfil de guia nesta conta.');
        return;
      }
      const { auth_token: nextToken, ...cleanUser } = data;
      onUserUpdated?.(cleanUser, nextToken);
    } catch (err) {
      console.error(err);
      setErrorMsg('Erro de conexão ao ativar perfil de guia.');
    } finally {
      setBecomingGuide(false);
    }
  };

  const handleCheckApprovalStatus = async () => {
    setCheckingApproval(true);
    setApprovalCheckMsg('');
    try {
      const headers: Record<string, string> = {};
      if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
      }
      const res = await fetch('/api/auth/me', {
        credentials: 'include',
        headers,
      });
      if (!res.ok) {
        setApprovalCheckMsg('Não foi possível consultar o status agora. Faça login novamente se necessário.');
        return;
      }
      const data = await res.json();
      if (data?.user) {
        onUserUpdated?.(data.user, data.auth_token);
        const nowApproved = Number(data.user.is_verified) === 1 || data.user.verification_status === 'verified';
        if (!nowApproved) {
          setApprovalCheckMsg(
            data.user.verification_status === 'rejected'
              ? 'Seu cadastro de guia não foi aprovado no momento.'
              : 'Seu cadastro ainda está aguardando a aprovação do administrador pelo e-mail enviado.'
          );
        }
      }
    } catch (err) {
      console.error(err);
      setApprovalCheckMsg('Erro de conexão ao verificar aprovação.');
    } finally {
      setCheckingApproval(false);
    }
  };

  // Access guard for non-guides / non-admins
  if (!user || (user.role !== 'guide' && user.role !== 'admin')) {
    const redirectTarget = isEditing && id ? `/editar-passeio/${id}` : '/cadastrar-passeio';
    const encodedRedirect = encodeURIComponent(redirectTarget);
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-6">
        <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto border border-blue-100">
          <Compass className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-zinc-900">Cadastro de Passeios</h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            {user
              ? 'Sua conta atual está configurada como Viajante. Ative o perfil de Guia nesta conta ou entre com uma conta de Guia para cadastrar novos passeios, roteiros, fotos e rotas.'
              : 'Entre com sua conta de Guia ou faça seu cadastro gratuito para criar e publicar passeios com roteiro, fotos e mapa.'}
          </p>
        </div>
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center justify-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        <div className="flex flex-col gap-3">
          {user ? (
            <>
              <button
                type="button"
                onClick={handleBecomeGuide}
                disabled={becomingGuide}
                className="w-full px-6 py-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold rounded-xl text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {becomingGuide ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Ativando Perfil de Guia...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Ativar Perfil de Guia nesta Conta</span>
                  </>
                )}
              </button>
              <Link
                to={`/login?role=guide&redirect=${encodedRedirect}`}
                className="w-full px-6 py-3 border border-zinc-200 hover:bg-zinc-50 text-zinc-800 font-semibold rounded-xl text-sm transition-colors"
              >
                Entrar com Outra Conta de Guia
              </Link>
            </>
          ) : (
            <>
              <Link
                to={`/login?role=guide&redirect=${encodedRedirect}`}
                className="w-full px-6 py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm transition-colors"
              >
                Entrar como Guia
              </Link>
              <Link
                to={`/register?role=guide&redirect=${encodedRedirect}`}
                className="w-full px-6 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm transition-colors"
              >
                Criar Conta de Guia Rápida
              </Link>
              <Link
                to="/register-guide"
                className="w-full px-6 py-3 border border-zinc-200 hover:bg-zinc-50 text-zinc-800 font-semibold rounded-xl text-sm transition-colors"
              >
                Cadastro Completo de Guia Parceiro
              </Link>
            </>
          )}
        </div>
      </div>
    );
  }

  const isGuideApproved = Boolean(
    user.role === 'guide' && (Number(user.is_verified) === 1 || user.verification_status === 'verified')
  );

  if (!isEditing && user.role === 'guide' && !isGuideApproved) {
    const isRejected = user.verification_status === 'rejected';
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-6">
        <div
          className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto border ${
            isRejected
              ? 'bg-red-50 text-red-600 border-red-100'
              : 'bg-amber-50 text-amber-600 border-amber-200'
          }`}
        >
          {isRejected ? <AlertCircle className="w-8 h-8" /> : <Clock className="w-8 h-8" />}
        </div>
        <div className="space-y-2">
          <span
            className={`inline-block px-3 py-1 rounded-lg text-xs font-bold border ${
              isRejected
                ? 'bg-red-50 text-red-700 border-red-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {isRejected ? 'Cadastro Não Aprovado' : 'Aguardando Aprovação do Administrador'}
          </span>
          <h1 className="text-2xl font-bold text-zinc-900">Criação de Passeios Bloqueada</h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            {isRejected
              ? 'Seu cadastro como guia não foi aprovado para publicação de passeios. Revise seus dados ou entre em contato com a equipe.'
              : 'O cadastro de novos passeios só é liberado após a aprovação do seu perfil de guia feita pelo administrador através do botão enviado no e-mail com os seus dados.'}
          </p>
        </div>

        {approvalCheckMsg && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
            {approvalCheckMsg}
          </div>
        )}

        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={handleCheckApprovalStatus}
            disabled={checkingApproval}
            className="w-full px-6 py-3.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold rounded-xl text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            {checkingApproval ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            <span>{checkingApproval ? 'Verificando Status...' : 'Verificar se Já Fui Aprovado'}</span>
          </button>
          <Link
            to="/my-tours"
            className="w-full px-6 py-3 border border-zinc-200 hover:bg-zinc-50 text-zinc-800 font-semibold rounded-xl text-sm transition-colors"
          >
            Ir para Painel do Guia
          </Link>
          <Link
            to="/register-guide"
            className="w-full px-6 py-3 border border-zinc-200 hover:bg-zinc-50 text-zinc-700 font-semibold rounded-xl text-sm transition-colors"
          >
            Enviar / Atualizar Dados de Guia Parceiro
          </Link>
        </div>
      </div>
    );
  }

  if (initialLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-24 flex flex-col items-center justify-center gap-3 text-zinc-500">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        <p className="text-sm font-medium">Carregando dados do passeio...</p>
      </div>
    );
  }

  const parsedLatNum = lat.trim() && !isNaN(Number(lat)) ? Number(lat) : null;
  const parsedLngNum = lng.trim() && !isNaN(Number(lng)) ? Number(lng) : null;
  const validStopsCount = stops.filter((s) => s.title.trim()).length;

  const steps: Array<{ id: RegisterStep; label: string; icon: React.ReactNode; complete: boolean }> = [
    {
      id: 'info',
      label: 'Dados & Datas',
      icon: <FileText className="w-4 h-4" />,
      complete: Boolean(title.trim() && location.trim() && Number(price) > 0 && description.trim()),
    },
    {
      id: 'itinerary',
      label: 'Detalhes do Roteiro',
      icon: <Clock className="w-4 h-4" />,
      complete: Boolean(duration.trim() && validStopsCount > 0),
    },
    {
      id: 'photos',
      label: `Fotos do Local (${photos.length})`,
      icon: <Camera className="w-4 h-4" />,
      complete: photos.length > 0,
    },
    {
      id: 'routes',
      label: 'Endereço & Rotas',
      icon: <RouteIcon className="w-4 h-4" />,
      complete: Boolean(address.trim() || location.trim()),
    },
  ];

  const stepOrder: RegisterStep[] = ['info', 'itinerary', 'photos', 'routes'];
  const currentStepIndex = stepOrder.indexOf(activeStep);

  return (
    <div className="bg-zinc-50/70 min-h-screen pb-20">
      {/* Top Workspace Bar */}
      <div className="bg-white border-b border-zinc-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-zinc-500">
                <Link
                  to="/my-tours"
                  className="inline-flex items-center gap-1 font-semibold text-zinc-600 hover:text-blue-600 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Meus Passeios
                </Link>
                <span aria-hidden="true">/</span>
                <span className="text-zinc-900 font-medium">
                  {isEditing ? 'Editar passeio' : 'Novo passeio'}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-900 tracking-tight">
                {isEditing ? 'Editar Passeio & Roteiro' : 'Cadastrar Novo Passeio'}
              </h1>
              <p className="text-sm text-zinc-500">
                Configure as informações do passeio, etapas do roteiro, fotos reais do local e ponto de encontro com rotas no mapa.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/my-tours')}
                className="px-4 py-2.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleSubmit()}
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-bold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Salvando...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    {isEditing ? 'Salvar Alterações' : 'Publicar Passeio'}
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Step Tabs */}
          <div className="flex overflow-x-auto gap-1.5 mt-6 p-1 bg-zinc-100 rounded-xl w-full sm:w-fit">
            {steps.map((step, index) => {
              const isActive = activeStep === step.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActiveStep(step.id)}
                  className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  <span className="tabular-nums text-xs text-zinc-400">0{index + 1}.</span>
                  {step.icon}
                  <span>{step.label}</span>
                  {step.complete && (
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-label="Preenchido" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        {errorMsg && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-medium flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Form Column (8 cols) */}
          <form onSubmit={handleSubmit} className="lg:col-span-8 space-y-6">
            {/* TAB 1: DADOS GERAIS & DATAS */}
            {activeStep === 'info' && (
              <div className="bg-white rounded-2xl border border-zinc-200 p-6 sm:p-8 space-y-6">
                <div className="border-b border-zinc-100 pb-4">
                  <h2 className="text-lg font-bold text-zinc-900">01. Informações Principais & Valores</h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    Defina o nome do passeio, cidade de realização, valor por pessoa e datas disponíveis.
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-zinc-700">
                    Título do Passeio <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex: Trilha Panorâmica & Pôr do Sol na Ilha"
                    className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:border-blue-600 focus:ring-2 focus:ring-blue-500/15 outline-none text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-zinc-700">
                      Cidade / Estado <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="Ex: Florianópolis, SC"
                        className="w-full pl-10 pr-4 py-3 rounded-xl border border-zinc-200 focus:border-blue-600 focus:ring-2 focus:ring-blue-500/15 outline-none text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-zinc-700">
                      Valor por Viajante (R$) <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <DollarSign className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="number"
                        required
                        min="1"
                        step="0.01"
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        placeholder="180.00"
                        className="w-full pl-10 pr-4 py-3 rounded-xl border border-zinc-200 focus:border-blue-600 focus:ring-2 focus:ring-blue-500/15 outline-none text-sm font-semibold tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                {/* Quick Destination Suggestions */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-zinc-500">
                    Destinos populares (preenche cidade e coordenadas iniciais):
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {BRAZIL_DESTINATIONS.map((dest) => (
                      <button
                        key={dest.label}
                        type="button"
                        onClick={() => handleSelectDestination(dest)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                          location === dest.label
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                        }`}
                      >
                        {dest.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Category & Languages */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-zinc-700 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-blue-600" />
                      Categoria da Experiência <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm bg-white font-medium"
                    >
                      {TOUR_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-zinc-700 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-blue-600" />
                      Idiomas do Passeio
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {LANGUAGE_OPTIONS.map((lang) => {
                        const selected = tourLanguages.includes(lang);
                        return (
                          <button
                            key={lang}
                            type="button"
                            onClick={() => handleToggleLanguage(lang)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                              selected
                                ? 'bg-blue-600 border-blue-600 text-white'
                                : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                            }`}
                          >
                            {lang}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Description */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-zinc-700">
                    Descrição Geral da Experiência <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Apresente os diferenciais do passeio, história do local, perfil do público e experiência proporcionada..."
                    className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:border-blue-600 focus:ring-2 focus:ring-blue-500/15 outline-none text-sm resize-y"
                  />
                </div>

                {/* Dates */}
                <div className="pt-4 border-t border-zinc-100 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-zinc-900">Datas Disponíveis</h3>
                      <p className="text-xs text-zinc-500">
                        Selecione manualmente ou adicione blocos de datas para reserva.
                      </p>
                    </div>
                    {availableDates.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setAvailableDates([])}
                        className="text-xs font-semibold text-red-600 hover:underline self-start sm:self-auto cursor-pointer"
                      >
                        Limpar datas ({availableDates.length})
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleApplyQuickDates('next7')}
                      className="px-3 py-2 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-blue-50 hover:border-blue-300 text-xs font-semibold text-zinc-700 hover:text-blue-700 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      + Próximos 7 dias
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyQuickDates('weekends')}
                      className="px-3 py-2 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-blue-50 hover:border-blue-300 text-xs font-semibold text-zinc-700 hover:text-blue-700 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      + Próximos 4 fins de semana
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyQuickDates('nextMonth')}
                      className="px-3 py-2 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-blue-50 hover:border-blue-300 text-xs font-semibold text-zinc-700 hover:text-blue-700 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      + Dias alternados (30 dias)
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="date"
                      min={new Date().toISOString().split('T')[0]}
                      value={singleDateInput}
                      onChange={(e) => setSingleDateInput(e.target.value)}
                      className="flex-1 px-4 py-2.5 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddDate(singleDateInput)}
                      disabled={!singleDateInput}
                      className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-blue-600 disabled:opacity-40 text-white text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> Adicionar data
                    </button>
                  </div>

                  {availableDates.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1 max-h-40 overflow-y-auto">
                      {availableDates.map((d) => (
                        <span
                          key={d}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-800 tabular-nums"
                        >
                          <Calendar className="w-3.5 h-3.5 text-blue-600" />
                          {new Date(d + 'T00:00:00').toLocaleDateString('pt-BR')}
                          <button
                            type="button"
                            onClick={() => handleRemoveDate(d)}
                            className="text-zinc-400 hover:text-red-600 ml-1 cursor-pointer"
                            title="Remover data"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Available Times */}
                <div className="pt-4 border-t border-zinc-100 space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-zinc-900">Horários Disponíveis para Reserva</h3>
                    <p className="text-xs text-zinc-500">
                      Selecione os horários de saída que o viajante poderá escolher ao reservar (07:00 às 17:30).
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {TIME_SLOT_PRESETS.map((slot) => {
                      const active = availableTimes.includes(slot);
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => handleToggleTimeSlot(slot)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border tabular-nums transition-colors cursor-pointer ${
                            active
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                          }`}
                        >
                          {slot}
                        </button>
                      );
                    })}
                    {availableTimes
                      .filter((t) => !TIME_SLOT_PRESETS.includes(t))
                      .map((customSlot) => (
                        <button
                          key={customSlot}
                          type="button"
                          onClick={() => handleToggleTimeSlot(customSlot)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold border bg-blue-600 border-blue-600 text-white tabular-nums cursor-pointer"
                          title="Clique para remover"
                        >
                          {customSlot} ×
                        </button>
                      ))}
                  </div>
                  <div className="flex items-center gap-2 max-w-xs">
                    <input
                      type="time"
                      min="07:00"
                      max="17:30"
                      value={customTimeInput}
                      onChange={(e) => setCustomTimeInput(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl border border-zinc-200 text-xs font-semibold tabular-nums outline-none focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomTime}
                      disabled={!customTimeInput}
                      className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-blue-600 disabled:opacity-40 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      + Horário
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: DETALHES DO ROTEIRO */}
            {activeStep === 'itinerary' && (
              <div className="bg-white rounded-2xl border border-zinc-200 p-6 sm:p-8 space-y-6">
                <div className="border-b border-zinc-100 pb-4">
                  <h2 className="text-lg font-bold text-zinc-900">02. Detalhes do Roteiro & Etapas</h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    Informe duração, horário de início, nível de esforço, itens inclusos e o passo a passo das paradas do roteiro.
                  </p>
                </div>

                {/* Logistics Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-zinc-700">Duração Estimada</label>
                    <input
                      type="text"
                      value={duration}
                      onChange={(e) => setDuration(e.target.value)}
                      placeholder="Ex: 4 horas"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-zinc-700">Horário de Início</label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-zinc-700">Nível de Dificuldade</label>
                    <select
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value as 'Leve' | 'Moderado' | 'Intenso')}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm bg-white"
                    >
                      <option value="Leve">Leve (caminhada tranquila)</option>
                      <option value="Moderado">Moderado (trilhas/escadas)</option>
                      <option value="Intenso">Intenso (esforço físico alto)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-zinc-700">Grupo Máximo</label>
                    <div className="relative">
                      <Users className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={maxGroupSize}
                        onChange={(e) => setMaxGroupSize(e.target.value)}
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                {/* Quick Duration Presets */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-zinc-500">Durações rápidas:</span>
                  {DURATION_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDuration(preset)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        duration === preset
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                {/* Stops / Itinerary Timeline Builder */}
                <div className="pt-4 border-t border-zinc-100 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-zinc-900">Paradas e Etapas do Roteiro</h3>
                      <p className="text-xs text-zinc-500">
                        Organize a ordem cronológica do passeio para que o viajante saiba exatamente o que esperar.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddStop}
                      className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-blue-600 text-white text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Adicionar Etapa
                    </button>
                  </div>

                  {stops.length === 0 ? (
                    <div className="p-6 rounded-xl border border-dashed border-zinc-300 text-center text-xs text-zinc-500">
                      Nenhuma etapa adicionada. Clique em "Adicionar Etapa" para montar o cronograma do roteiro.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {stops.map((stop, idx) => (
                        <div
                          key={idx}
                          className="p-4 rounded-xl bg-zinc-50/70 border border-zinc-200 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-blue-700 tabular-nums">
                              Etapa {idx + 1}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleMoveStop(idx, -1)}
                                disabled={idx === 0}
                                className="p-1.5 rounded-lg hover:bg-zinc-200 disabled:opacity-30 text-zinc-600 cursor-pointer"
                                title="Mover para cima"
                              >
                                <ChevronUp className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveStop(idx, 1)}
                                disabled={idx === stops.length - 1}
                                className="p-1.5 rounded-lg hover:bg-zinc-200 disabled:opacity-30 text-zinc-600 cursor-pointer"
                                title="Mover para baixo"
                              >
                                <ChevronDown className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveStop(idx)}
                                className="p-1.5 rounded-lg hover:bg-red-100 text-zinc-500 hover:text-red-600 cursor-pointer"
                                title="Remover etapa"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                            <div className="sm:col-span-3">
                              <input
                                type="text"
                                value={stop.time}
                                onChange={(e) => handleUpdateStop(idx, 'time', e.target.value)}
                                placeholder="Horário (ex: 09:30)"
                                className="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white text-xs font-medium tabular-nums outline-none focus:border-blue-600"
                              />
                            </div>
                            <div className="sm:col-span-5">
                              <input
                                type="text"
                                value={stop.title}
                                onChange={(e) => handleUpdateStop(idx, 'title', e.target.value)}
                                placeholder="Título da parada / atividade"
                                className="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white text-xs font-semibold outline-none focus:border-blue-600"
                              />
                            </div>
                            <div className="sm:col-span-4">
                              <input
                                type="text"
                                value={stop.location_name || ''}
                                onChange={(e) => handleUpdateStop(idx, 'location_name', e.target.value)}
                                placeholder="Local (ex: Mirante Central)"
                                className="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white text-xs outline-none focus:border-blue-600"
                              />
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            value={stop.description}
                            onChange={(e) => handleUpdateStop(idx, 'description', e.target.value)}
                            placeholder="O que acontece nesta parada (atrações, tempo de visita, destaques)..."
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white text-xs outline-none focus:border-blue-600 resize-none"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Included Items */}
                <div className="pt-4 border-t border-zinc-100 space-y-3">
                  <label className="block text-sm font-bold text-zinc-900">O que está incluso no passeio</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {INCLUDED_OPTIONS.map((item) => {
                      const active = includedItems.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => handleToggleIncluded(item)}
                          className={`px-3.5 py-2.5 rounded-xl border text-left text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                            active
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                              : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center border ${
                              active
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-zinc-300 bg-white'
                            }`}
                          >
                            {active && <Check className="w-3 h-3" />}
                          </span>
                          <span>{item}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom included items */}
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={customIncludedInput}
                      onChange={(e) => setCustomIncludedInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomIncluded();
                        }
                      }}
                      placeholder="Adicionar outro item incluso (ex: Passeio de barco)"
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-200 text-xs outline-none focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomIncluded}
                      disabled={!customIncludedInput.trim()}
                      className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-blue-600 disabled:opacity-40 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      + Incluir
                    </button>
                  </div>

                  {includedItems.some((i) => !INCLUDED_OPTIONS.includes(i)) && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {includedItems
                        .filter((i) => !INCLUDED_OPTIONS.includes(i))
                        .map((customItem) => (
                          <span
                            key={customItem}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900"
                          >
                            {customItem}
                            <button
                              type="button"
                              onClick={() => handleToggleIncluded(customItem)}
                              className="text-emerald-700 hover:text-red-600 cursor-pointer"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                    </div>
                  )}
                </div>

                {/* What to bring */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-zinc-700">
                    O que o viajante deve levar / Recomendações
                  </label>
                  <textarea
                    rows={2}
                    value={whatToBring}
                    onChange={(e) => setWhatToBring(e.target.value)}
                    placeholder="Ex: Protetor solar, tênis com boa aderência, documento com foto, roupa de banho..."
                    className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm resize-none"
                  />
                </div>

                {/* Accessibility & Cancellation Policy */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-zinc-100">
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-zinc-700">
                      Acessibilidade, Faixa Etária & Restrições
                    </label>
                    <textarea
                      rows={3}
                      value={accessibilityInfo}
                      onChange={(e) => setAccessibilityInfo(e.target.value)}
                      placeholder="Ex: Indicado para todas as idades, acessível para carrinhos, não recomendado para quem tem mobilidade reduzida em trilhas..."
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-xs sm:text-sm resize-none"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-zinc-700">
                      Política de Cancelamento & Reagendamento
                    </label>
                    <textarea
                      rows={3}
                      value={cancellationPolicy}
                      onChange={(e) => setCancellationPolicy(e.target.value)}
                      placeholder="Defina as regras de cancelamento e remarcação por clima..."
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-xs sm:text-sm resize-none"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {CANCELLATION_PRESETS.map((preset, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setCancellationPolicy(preset)}
                          className="text-[11px] px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-blue-50 text-zinc-700 hover:text-blue-700 font-medium cursor-pointer"
                        >
                          Modelo {idx + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: FOTOS DO LOCAL */}
            {activeStep === 'photos' && (
              <div className="bg-white rounded-2xl border border-zinc-200 p-6 sm:p-8 space-y-6">
                <div className="border-b border-zinc-100 pb-4 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-zinc-900">03. Fotos do Local Turístico</h2>
                    <p className="text-xs text-zinc-500 mt-1">
                      Envie fotos reais do ponto turístico ou adicione por link. A primeira foto será exibida como capa principal.
                    </p>
                  </div>
                  <span className="text-xs font-bold text-blue-700 tabular-nums whitespace-nowrap">
                    {photos.length} {photos.length === 1 ? 'foto' : 'fotos'}
                  </span>
                </div>

                {/* Live Cover Carousel */}
                <div className="h-60 rounded-2xl overflow-hidden border border-zinc-200 bg-zinc-900">
                  <TourCoverCarousel
                    photos={photos}
                    title={title || 'Pré-visualização do passeio'}
                    className="w-full h-full"
                    showThumbnails={true}
                  />
                </div>

                {/* Drag and Drop Upload */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    handleFileUpload(e.dataTransfer.files);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-colors flex flex-col items-center justify-center gap-2 ${
                    isDragging
                      ? 'border-blue-600 bg-blue-50/70'
                      : 'border-zinc-300 bg-zinc-50 hover:border-blue-400 hover:bg-blue-50/30'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => handleFileUpload(e.target.files)}
                  />
                  <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                    {uploadingPhoto ? <Loader2 className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
                  </div>
                  <p className="text-sm font-bold text-zinc-800">
                    {uploadingPhoto
                      ? 'Enviando imagens para o banco...'
                      : 'Clique para enviar fotos do computador ou celular'}
                  </p>
                  <p className="text-xs text-zinc-500">
                    JPG, PNG ou WEBP — persistidas diretamente no banco de dados Neon.
                  </p>
                </div>

                {/* Add by URL */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-zinc-700">Adicionar foto por URL</label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <ImageIcon className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="url"
                        value={customPhotoUrl}
                        onChange={(e) => setCustomPhotoUrl(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddPhotoUrl();
                          }
                        }}
                        placeholder="https://exemplo.com/foto-do-local.jpg"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddPhotoUrl}
                      disabled={!customPhotoUrl.trim()}
                      className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> Adicionar
                    </button>
                  </div>
                </div>

                {/* Active Photos Grid */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-zinc-700">Fotos selecionadas ({photos.length})</span>
                    <span className="text-zinc-500">A primeira foto aparece na capa principal</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {photos.map((photoUrl, idx) => (
                      <div
                        key={idx}
                        className="relative rounded-xl overflow-hidden border border-zinc-200 bg-zinc-100 aspect-video group"
                      >
                        <img
                          src={photoUrl}
                          alt={`Foto do local ${idx + 1}`}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                        <div className="absolute top-1.5 left-1.5">
                          {idx === 0 ? (
                            <span className="bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5 rounded">
                              Capa
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSetPrimaryPhoto(idx)}
                              className="bg-black/70 hover:bg-blue-600 text-white text-[10px] font-semibold px-2 py-0.5 rounded cursor-pointer"
                            >
                              Definir capa
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(idx)}
                          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-600/85 hover:bg-red-600 text-white flex items-center justify-center text-xs cursor-pointer"
                          title="Remover foto"
                        >
                          ×
                        </button>
                        <span className="absolute bottom-1.5 left-2 text-[10px] text-white/90 font-medium tabular-nums">
                          #{idx + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Regional Suggested Photos */}
                <div className="pt-4 border-t border-zinc-100 space-y-2">
                  <label className="block text-xs font-bold text-zinc-700">
                    Banco de fotos sugeridas (clique para incluir ou remover)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {PLACE_PHOTO_SUGGESTIONS.map((preset) => {
                      const selected = photos.includes(preset.url);
                      return (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() => handleTogglePresetPhoto(preset.url)}
                          className={`relative rounded-xl overflow-hidden aspect-video border-2 text-left transition-all cursor-pointer ${
                            selected ? 'border-blue-600 ring-2 ring-blue-500/20' : 'border-zinc-200 hover:border-zinc-400'
                          }`}
                        >
                          <img
                            src={preset.url}
                            alt={preset.title}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent p-2 flex flex-col justify-between">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-medium text-white/90 bg-black/50 px-1.5 py-0.5 rounded">
                                {preset.category}
                              </span>
                              {selected && (
                                <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center">
                                  <Check className="w-3 h-3" />
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-bold text-white line-clamp-1">
                              {preset.title}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: ENDEREÇO & ROTAS */}
            {activeStep === 'routes' && (
              <div className="space-y-6">
                <div className="bg-white rounded-2xl border border-zinc-200 p-6 sm:p-8 space-y-6">
                  <div className="border-b border-zinc-100 pb-4">
                    <h2 className="text-lg font-bold text-zinc-900">04. Endereço, Ponto de Encontro & Rotas</h2>
                    <p className="text-xs text-zinc-500 mt-1">
                      Informe o endereço exato e coordenadas GPS para que o viajante visualize o mapa e trace rotas até o local.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-zinc-700">
                      Endereço Completo / Ponto de Encontro <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Ex: Praça XV de Novembro, Centro Histórico, Florianópolis - SC"
                        className="w-full pl-10 pr-4 py-3 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-zinc-700">
                        Ponto de Referência para Encontro
                      </label>
                      <input
                        type="text"
                        value={meetingPointNotes}
                        onChange={(e) => setMeetingPointNotes(e.target.value)}
                        placeholder="Ex: Em frente à figueira centenária, guia com placa azul"
                        className="w-full px-4 py-2.5 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-zinc-700">
                        Orientações de Acesso & Rota
                      </label>
                      <input
                        type="text"
                        value={routeInstructions}
                        onChange={(e) => setRouteInstructions(e.target.value)}
                        placeholder="Ex: Estacionamento rotativo a 80m; ponto de ônibus na esquina"
                        className="w-full px-4 py-2.5 rounded-xl border border-zinc-200 focus:border-blue-600 outline-none text-sm"
                      />
                    </div>
                  </div>

                  {/* Coordinates Picker */}
                  <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold text-zinc-900">Coordenadas GPS do Ponto de Encontro</h3>
                        <p className="text-[11px] text-zinc-500">
                          Opcional — aumenta a precisão do marcador e do traçador de rotas no mapa.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleFillCoordsFromCity}
                          className="px-3 py-1.5 rounded-lg bg-white border border-zinc-200 hover:border-blue-500 text-xs font-semibold text-zinc-700 hover:text-blue-600 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Preencher pela cidade
                        </button>
                        <button
                          type="button"
                          onClick={handleUseCurrentGPS}
                          disabled={isLocating}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <LocateFixed className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} />
                          <span>{isLocating ? 'Obtendo GPS...' : 'Usar meu GPS'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">Latitude</label>
                        <input
                          type="text"
                          value={lat}
                          onChange={(e) => setLat(e.target.value)}
                          placeholder="-27.5973"
                          className="w-full px-3.5 py-2 rounded-lg border border-zinc-200 bg-white text-sm font-mono tabular-nums outline-none focus:border-blue-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">Longitude</label>
                        <input
                          type="text"
                          value={lng}
                          onChange={(e) => setLng(e.target.value)}
                          placeholder="-48.5496"
                          className="w-full px-3.5 py-2 rounded-lg border border-zinc-200 bg-white text-sm font-mono tabular-nums outline-none focus:border-blue-600"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Interactive Map & Route Preview */}
                <div className="bg-white rounded-2xl border border-zinc-200 p-6 sm:p-8 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                        <Navigation className="w-4 h-4 text-blue-600" />
                        Pré-visualização do Mapa & Rotas para Viajantes
                      </h3>
                      <p className="text-xs text-zinc-500">
                        Teste como os turistas visualizarão o endereço e calcularão rotas até o ponto cadastrado.
                      </p>
                    </div>
                  </div>

                  <TourMapRoute
                    tourTitle={title || 'Novo Passeio'}
                    destinationAddress={address || location || 'Brasil'}
                    destinationLocation={location || 'Brasil'}
                    destinationCoords={
                      parsedLatNum !== null && parsedLngNum !== null
                        ? { lat: parsedLatNum, lng: parsedLngNum }
                        : null
                    }
                    meetingPointNotes={meetingPointNotes}
                    routeInstructions={routeInstructions}
                  />
                </div>
              </div>
            )}

            {/* Step Navigation Footer */}
            <div className="bg-white rounded-2xl border border-zinc-200 p-4 sm:p-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  if (currentStepIndex > 0) {
                    setActiveStep(stepOrder[currentStepIndex - 1]);
                  } else {
                    navigate('/my-tours');
                  }
                }}
                className="px-4 py-2.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-zinc-700 text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                {currentStepIndex > 0 ? 'Etapa anterior' : 'Voltar'}
              </button>

              <div className="flex items-center gap-2">
                {currentStepIndex < stepOrder.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setActiveStep(stepOrder[currentStepIndex + 1])}
                    className="px-5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <span>Próxima etapa</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold flex items-center gap-2 whitespace-nowrap cursor-pointer shadow-sm"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Salvando...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        {isEditing ? 'Salvar Alterações' : 'Publicar Passeio'}
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </form>

          {/* Right Live Preview Column (4 cols) */}
          <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
            <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-zinc-100 flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-700 flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-blue-600" /> Pré-visualização ao vivo
                </span>
                <span className="text-xs font-bold text-blue-600 tabular-nums">
                  {price && !isNaN(Number(price)) ? `R$ ${Number(price).toFixed(2)}` : 'R$ 0,00'}
                </span>
              </div>

              <div className="h-44 bg-zinc-900 relative">
                <TourCoverCarousel
                  photos={photos}
                  title={title || 'Pré-visualização do passeio'}
                  className="w-full h-full"
                  showThumbnails={false}
                />
              </div>

              <div className="p-5 space-y-3">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
                  <span>{location || 'Cidade, UF'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-blue-700">{category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{duration || '4 horas'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{difficulty}</span>
                </div>

                <h3 className="text-base font-bold text-zinc-900 line-clamp-2">
                  {title || 'Título do seu passeio'}
                </h3>

                <p className="text-xs text-zinc-600 line-clamp-3 leading-relaxed">
                  {description || 'A descrição completa do passeio e os destaques do roteiro aparecerão aqui para os viajantes.'}
                </p>

                <div className="pt-3 border-t border-zinc-100 space-y-1.5 text-xs text-zinc-600">
                  <div className="flex items-center justify-between">
                    <span>Guia responsável</span>
                    <span className="font-semibold text-zinc-900 inline-flex items-center gap-1">
                      {user.name}
                      {user.is_verified === 1 && <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Etapas no roteiro</span>
                    <span className="font-semibold text-zinc-900 tabular-nums">
                      {validStopsCount} {validStopsCount === 1 ? 'parada' : 'paradas'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Fotos do local</span>
                    <span className="font-semibold text-zinc-900 tabular-nums">
                      {photos.length} {photos.length === 1 ? 'foto' : 'fotos'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Datas disponíveis</span>
                    <span className="font-semibold text-zinc-900 tabular-nums">
                      {availableDates.length > 0 ? `${availableDates.length} datas` : '5 datas padrão'}
                    </span>
                  </div>
                </div>

                {(address || location) && (
                  <div className="pt-3 border-t border-zinc-100 text-xs text-zinc-600 space-y-1">
                    <span className="font-semibold text-zinc-800 block">Ponto de encontro</span>
                    <p className="line-clamp-2">{address || location}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Checklist */}
            <div className="bg-white rounded-2xl border border-zinc-200 p-5 space-y-3">
              <h4 className="text-xs font-bold text-zinc-900">Resumo do Cadastro</h4>
              <div className="space-y-2">
                {steps.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveStep(s.id)}
                    className="w-full flex items-center justify-between text-left text-xs py-1.5 hover:text-blue-600 transition-colors cursor-pointer"
                  >
                    <span className="font-medium text-zinc-700">{s.label}</span>
                    <span className={s.complete ? 'text-emerald-600 font-semibold' : 'text-zinc-400'}>
                      {s.complete ? 'Pronto' : 'Pendente'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
