import React, { useState, useRef } from 'react';
import { ChevronLeft, ChevronRight, Camera, Image as ImageIcon, Sparkles } from 'lucide-react';

interface TourCoverCarouselProps {
  photos: string[];
  title: string;
  className?: string;
  showThumbnails?: boolean;
  aspectRatio?: 'card' | 'hero';
  showPhotoBadge?: boolean;
  dotsPosition?: 'center' | 'right';
}

// Rich destination photos lookup for tourist spots in Brazil & Santa Catarina (persisted in DB + /uploads)
const DESTINATION_PHOTOS_MAP: Array<{
  keywords: string[];
  photos: string[];
}> = [
  {
    keywords: ['florianópolis', 'florianopolis', 'floripa', 'ilha da magia', 'campeche', 'hercílio luz', 'hercilio luz', 'lagoa da conceição'],
    photos: [
      '/uploads/florianopolis_centro_historico.jpg', // Centro Histórico & Praça XV
      '/uploads/florianopolis_ponte_hercilio.jpg',   // Ponte Hercílio Luz Iluminada
      '/uploads/mercado_publico_arquitetura.jpg',    // Mercado Público & Arquitetura Colonial
      '/uploads/praia_aguas_cristalinas.jpg',        // Ilha do Campeche / Águas Cristalinas
      '/uploads/lagoa_barco_passeio.jpg'             // Lagoa da Conceição & Barcos
    ]
  },
  {
    keywords: ['rio de janeiro', 'rio', 'lapa', 'copacabana', 'ipanema', 'cristo', 'paço imperial'],
    photos: [
      '/uploads/rio_cristo_vista.jpg',   // Centro Histórico & Cristo Redentor
      '/uploads/rio_paco_cidade.jpg',    // Paço Imperial & Centro Cultural
      '/uploads/rio_baia_montanhas.jpg', // Baía de Guanabara & Pão de Açúcar
      '/uploads/rio_lapa_noite.jpg'      // Arcos da Lapa & Noite
    ]
  },
  {
    keywords: ['pedra do baú', 'pedra do bau', 'sapucaí', 'sapucai', 'mantiqueira', 'campos do jordão', 'campos do jordao'],
    photos: [
      '/uploads/pedra_bau_pico.jpg',     // Complexo da Pedra do Baú
      '/uploads/trilha_montanha.jpg',    // Trilha Ecológica dos Picos
      '/uploads/serra_por_do_sol.jpg',   // Pôr do Sol na Serra da Mantiqueira
      '/uploads/cachoeira_natureza.jpg'  // Cachoeiras e Natureza
    ]
  },
  {
    keywords: ['salvador', 'pelourinho', 'bahia', 'farol da barra', 'elevador lacerda', 'mercado modelo'],
    photos: [
      '/uploads/salvador_pelourinho.jpg',    // Casarões Coloridos do Pelourinho
      '/uploads/salvador_baia_elevador.jpg', // Elevador Lacerda & Baía de Todos-os-Santos
      '/uploads/culinaria_baiana.jpg',       // Culinária Típica Baiana & Acarajé
      '/uploads/praia_aguas_cristalinas.jpg' // Farol da Barra & Praia
    ]
  },
  {
    keywords: ['balneário camboriú', 'balneario camboriu', 'camboriu', 'roda gigante', 'molhe'],
    photos: [
      '/uploads/balneario_camboriu_orla.jpg', // Orla e Arranha-céus de BC
      '/uploads/praia_aguas_cristalinas.jpg', // Praia Central & Areia
      '/uploads/lagoa_barco_passeio.jpg'      // Passeio de Barco Pirata
    ]
  },
  {
    keywords: ['bombinhas', 'morro do macaco', 'sepultura', 'quatro ilhas'],
    photos: [
      '/uploads/praia_aguas_cristalinas.jpg', // Praia da Sepultura
      '/uploads/trilha_montanha.jpg',         // Mirante do Morro do Macaco
      '/uploads/lagoa_barco_passeio.jpg'      // Mergulho e Vida Marinha
    ]
  },
  {
    keywords: ['blumenau', 'vila germânica', 'vila germanica', 'oktoberfest'],
    photos: [
      '/uploads/mercado_publico_arquitetura.jpg', // Arquitetura Enxaimel
      '/uploads/culinaria_baiana.jpg',            // Cervejarias e Gastronomia
      '/uploads/serra_por_do_sol.jpg'             // Vale Europeu
    ]
  },
  {
    keywords: ['urubici', 'serra do rio do rastro', 'serra catarinense', 'morro da igreja', 'pedra furada'],
    photos: [
      '/uploads/trilha_montanha.jpg',    // Morro da Igreja & Neve/Frio
      '/uploads/serra_por_do_sol.jpg',   // Curvas da Serra do Rio do Rastro
      '/uploads/cachoeira_natureza.jpg'  // Cascata do Avencal
    ]
  }
];

export const DEFAULT_TOUR_FALLBACK_PHOTO = '/uploads/praia_aguas_cristalinas.jpg';

const LEGACY_BROKEN_IMAGE_MAP: Array<[string, string]> = [
  ['photo-1502923466035-21b97aeb9ac4', '/uploads/hero_home_travel.jpg'],
  ['photo-1578002573559-689b0bb4343a', '/uploads/florianopolis_centro_historico.jpg'],
  ['photo-1599408162165-01a2944579bb', '/uploads/salvador_pelourinho.jpg'],
];

export function normalizeMediaUrl(url?: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  for (const [legacyId, replacement] of LEGACY_BROKEN_IMAGE_MAP) {
    if (trimmed.includes(legacyId)) return replacement;
  }
  return trimmed;
}

const isValidImageUrl = (url: string) =>
  url.startsWith('http') || url.startsWith('/uploads/') || url.startsWith('data:');

export function getTourPhotosList(imageUrl?: string, tourId?: number, location?: string, title?: string): string[] {
  // If multiple URLs are provided as comma-separated
  if (imageUrl && imageUrl.trim()) {
    const list = imageUrl
      .split(',')
      .map(url => normalizeMediaUrl(url))
      .filter(url => url.length > 5 && !url.includes('placeholder') && isValidImageUrl(url));
    if (list.length > 1) {
      return list;
    }
    if (list.length === 1 && list[0].startsWith('/uploads/')) {
      return list;
    }
  }

  // Find matching destination photos by location or title keywords
  const searchTarget = `${location || ''} ${title || ''}`.toLowerCase();
  
  for (const entry of DESTINATION_PHOTOS_MAP) {
    if (entry.keywords.some(k => searchTarget.includes(k))) {
      // If a custom primary image was given, put it first, then append other place photos
      const firstCustom = normalizeMediaUrl(imageUrl?.split(',')[0]);
      if (firstCustom && isValidImageUrl(firstCustom)) {
        const unique = [firstCustom, ...entry.photos.filter(p => p !== firstCustom)];
        return unique;
      }
      return entry.photos;
    }
  }

  // Check tourId fallbacks
  if (tourId === 1) {
    return DESTINATION_PHOTOS_MAP[1].photos;
  }
  if (tourId === 2) {
    return DESTINATION_PHOTOS_MAP[2].photos;
  }
  if (tourId === 3) {
    return DESTINATION_PHOTOS_MAP[3].photos;
  }
  if (tourId === 4) {
    return DESTINATION_PHOTOS_MAP[0].photos;
  }

  // Generic fallback with multiple diverse local/DB travel spot photos
  const firstCustom = normalizeMediaUrl(imageUrl?.split(',')[0]);
  if (firstCustom && isValidImageUrl(firstCustom)) {
    return [
      firstCustom,
      '/uploads/praia_aguas_cristalinas.jpg',
      '/uploads/trilha_montanha.jpg',
      '/uploads/mercado_publico_arquitetura.jpg'
    ];
  }

  return [
    '/uploads/florianopolis_centro_historico.jpg',
    '/uploads/florianopolis_ponte_hercilio.jpg',
    '/uploads/praia_aguas_cristalinas.jpg'
  ];
}

export function getPrimaryTourPhoto(imageUrl?: string, tourId?: number, location?: string, title?: string): string {
  const photos = getTourPhotosList(imageUrl, tourId, location, title);
  return photos[0] || DEFAULT_TOUR_FALLBACK_PHOTO;
}

export function TourCoverCarousel({
  photos,
  title,
  className = '',
  showThumbnails = false,
  aspectRatio = 'card',
  showPhotoBadge = true,
  dotsPosition = 'center'
}: TourCoverCarouselProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [imgErrorIndex, setImgErrorIndex] = useState<Record<number, boolean>>({});
  const touchStartXRef = useRef<number | null>(null);

  const normalizedPhotos = (photos || [])
    .map((p) => normalizeMediaUrl(p))
    .filter((p) => p && isValidImageUrl(p));

  const safePhotos = normalizedPhotos.length > 0
    ? normalizedPhotos
    : [DEFAULT_TOUR_FALLBACK_PHOTO];

  const hasMultiple = safePhotos.length > 1;

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex(prev => (prev === 0 ? safePhotos.length - 1 : prev - 1));
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex(prev => (prev === safePhotos.length - 1 ? 0 : prev + 1));
  };

  const handleDotClick = (e: React.MouseEvent, idx: number) => {
    e.stopPropagation();
    setCurrentIndex(idx);
  };

  // Touch Swipe Handlers for mobile
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const diff = touchStartXRef.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 40) {
      if (diff > 0) {
        // Swiped left -> next photo
        setCurrentIndex(prev => (prev === safePhotos.length - 1 ? 0 : prev + 1));
      } else {
        // Swiped right -> prev photo
        setCurrentIndex(prev => (prev === 0 ? safePhotos.length - 1 : prev - 1));
      }
    }
    touchStartXRef.current = null;
  };

  const currentPhotoSrc = imgErrorIndex[currentIndex]
    ? DEFAULT_TOUR_FALLBACK_PHOTO
    : safePhotos[currentIndex];

  return (
    <div 
      className={`relative group/carousel overflow-hidden select-none ${className}`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Active Cover Image */}
      <img
        key={currentPhotoSrc}
        src={currentPhotoSrc}
        alt={`${title} - foto do local ${currentIndex + 1} de ${safePhotos.length}`}
        className="w-full h-full object-cover transition-all duration-500 group-hover/carousel:scale-105"
        referrerPolicy="no-referrer"
        onError={() => setImgErrorIndex(prev => ({ ...prev, [currentIndex]: true }))}
      />

      {/* Multiple Photos Indicator Pill on Tour Cover */}
      {showPhotoBadge && hasMultiple && (
        <div className="absolute top-4 left-4 z-10 bg-black/65 backdrop-blur-md text-white text-[11px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1.5 shadow-md border border-white/10 pointer-events-none transition-transform group-hover/carousel:scale-105">
          <Camera className="w-3.5 h-3.5 text-blue-300" />
          <span>{currentIndex + 1} / {safePhotos.length} fotos do lugar</span>
        </div>
      )}

      {/* Navigation Arrows (accessible on hover and mobile friendly) */}
      {hasMultiple && (
        <>
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Foto anterior do lugar"
            title="Foto anterior do lugar"
            className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 md:w-9 md:h-9 rounded-full bg-black/60 hover:bg-blue-600 text-white flex items-center justify-center backdrop-blur-md opacity-90 sm:opacity-0 group-hover/carousel:opacity-100 transition-all duration-200 active:scale-90 cursor-pointer shadow-lg border border-white/20"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          
          <button
            type="button"
            onClick={handleNext}
            aria-label="Próxima foto do lugar"
            title="Próxima foto do lugar"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 md:w-9 md:h-9 rounded-full bg-black/60 hover:bg-blue-600 text-white flex items-center justify-center backdrop-blur-md opacity-90 sm:opacity-0 group-hover/carousel:opacity-100 transition-all duration-200 active:scale-90 cursor-pointer shadow-lg border border-white/20"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}

      {/* Bottom Pagination Dots (hidden in compact hero mode to keep title unobstructed) */}
      {hasMultiple && aspectRatio !== 'hero' && (
        <div
          className={`absolute bottom-3 z-10 flex items-center gap-1.5 bg-black/50 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10 ${
            dotsPosition === 'right' ? 'right-3' : 'left-1/2 -translate-x-1/2'
          }`}
        >
          {safePhotos.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={(e) => handleDotClick(e, idx)}
              className={`rounded-full transition-all cursor-pointer ${
                currentIndex === idx 
                  ? 'w-5 h-1.5 bg-white shadow-xs' 
                  : 'w-1.5 h-1.5 bg-white/45 hover:bg-white/90'
              }`}
              title={`Foto do lugar ${idx + 1}`}
              aria-label={`Ver foto ${idx + 1}`}
            />
          ))}
        </div>
      )}

      {/* Optional Thumbnail Strip (used in TourDetailModal or previews) */}
      {showThumbnails && hasMultiple && (
        <div 
          onClick={(e) => e.stopPropagation()} 
          className="absolute bottom-4 right-4 z-10 hidden sm:flex items-center gap-1.5 bg-black/65 backdrop-blur-md p-1.5 rounded-2xl border border-white/15 shadow-xl"
        >
          {safePhotos.map((thumb, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              className={`w-11 h-8 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                currentIndex === idx 
                  ? 'border-blue-400 scale-105 ring-2 ring-blue-400/50 shadow-md' 
                  : 'border-transparent opacity-60 hover:opacity-100'
              }`}
              title={`Ver foto ${idx + 1}`}
            >
              <img 
                src={imgErrorIndex[idx] ? DEFAULT_TOUR_FALLBACK_PHOTO : thumb} 
                alt="" 
                className="w-full h-full object-cover" 
                referrerPolicy="no-referrer"
                onError={() => setImgErrorIndex(prev => ({ ...prev, [idx]: true }))}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
