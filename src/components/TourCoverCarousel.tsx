import React, { useState, useRef } from 'react';
import { ChevronLeft, ChevronRight, Camera, Image as ImageIcon, Sparkles } from 'lucide-react';

interface TourCoverCarouselProps {
  photos: string[];
  title: string;
  className?: string;
  showThumbnails?: boolean;
  aspectRatio?: 'card' | 'hero';
  showPhotoBadge?: boolean;
}

// Rich destination photos lookup for tourist spots in Brazil & Santa Catarina
const DESTINATION_PHOTOS_MAP: Array<{
  keywords: string[];
  photos: string[];
}> = [
  {
    keywords: ['florianópolis', 'florianopolis', 'floripa', 'ilha da magia', 'campeche', 'hercílio luz', 'hercilio luz', 'lagoa da conceição'],
    photos: [
      'https://images.unsplash.com/photo-1578002573559-689b0bb4343a?q=80&w=1200&auto=format&fit=crop', // Centro Histórico & Praça XV
      'https://images.unsplash.com/photo-1596701062351-8c2c14d1fdd0?q=80&w=1200&auto=format&fit=crop', // Ponte Hercílio Luz Iluminada
      'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=1200&auto=format&fit=crop', // Mercado Público & Arquitetura Colonial
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=1200&auto=format&fit=crop', // Ilha do Campeche / Águas Cristalinas
      'https://images.unsplash.com/photo-1544551763-46a013bb70d5?q=80&w=1200&auto=format&fit=crop'  // Lagoa da Conceição & Barcos
    ]
  },
  {
    keywords: ['rio de janeiro', 'rio', 'lapa', 'copacabana', 'ipanema', 'cristo', 'paço imperial'],
    photos: [
      'https://images.unsplash.com/photo-1483729558449-99ef09a8c325?q=80&w=1200&auto=format&fit=crop', // Centro Histórico & Praça XV
      'https://images.unsplash.com/photo-1516306580123-e6e52b1b7b5f?q=80&w=1200&auto=format&fit=crop', // Paço Imperial & Centro Cultural
      'https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=80&w=1200&auto=format&fit=crop', // Baía de Guanabara & Pão de Açúcar
      'https://images.unsplash.com/photo-1518638150340-f706e86654de?q=80&w=1200&auto=format&fit=crop'  // Arcos da Lapa & Noite
    ]
  },
  {
    keywords: ['pedra do baú', 'pedra do bau', 'sapucaí', 'sapucai', 'mantiqueira', 'campos do jordão', 'campos do jordao'],
    photos: [
      'https://images.unsplash.com/photo-1580619305218-8423a7ef79b4?q=80&w=1200&auto=format&fit=crop', // Complexo da Pedra do Baú
      'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=1200&auto=format&fit=crop', // Trilha Ecológica dos Picos
      'https://images.unsplash.com/photo-1486870591958-9b9d0d1dda99?q=80&w=1200&auto=format&fit=crop', // Pôr do Sol na Serra da Mantiqueira
      'https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?q=80&w=1200&auto=format&fit=crop'  // Cachoeiras e Natureza
    ]
  },
  {
    keywords: ['salvador', 'pelourinho', 'bahia', 'farol da barra', 'elevador lacerda', 'mercado modelo'],
    photos: [
      'https://images.unsplash.com/photo-1599408162165-01a2944579bb?q=80&w=1200&auto=format&fit=crop', // Casarões Coloridos do Pelourinho
      'https://images.unsplash.com/photo-1571407970349-bc81e7e96d47?q=80&w=1200&auto=format&fit=crop', // Elevador Lacerda & Baía de Todos-os-Santos
      'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?q=80&w=1200&auto=format&fit=crop', // Culinária Típica Baiana & Acarajé
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=1200&auto=format&fit=crop'  // Farol da Barra & Praia
    ]
  },
  {
    keywords: ['balneário camboriú', 'balneario camboriu', 'camboriu', 'roda gigante', 'molhe'],
    photos: [
      'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?q=80&w=1200&auto=format&fit=crop', // Orla e Arranha-céus de BC
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=1200&auto=format&fit=crop', // Praia Central & Areia
      'https://images.unsplash.com/photo-1544551763-46a013bb70d5?q=80&w=1200&auto=format&fit=crop'  // Passeio de Barco Pirata
    ]
  },
  {
    keywords: ['bombinhas', 'morro do macaco', 'sepultura', 'quatro ilhas'],
    photos: [
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=1200&auto=format&fit=crop', // Praia da Sepultura
      'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=1200&auto=format&fit=crop', // Mirante do Morro do Macaco
      'https://images.unsplash.com/photo-1544551763-46a013bb70d5?q=80&w=1200&auto=format&fit=crop'  // Mergulho e Vida Marinha
    ]
  },
  {
    keywords: ['blumenau', 'vila germânica', 'vila germanica', 'oktoberfest'],
    photos: [
      'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=1200&auto=format&fit=crop', // Arquitetura Enxaimel
      'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?q=80&w=1200&auto=format&fit=crop', // Cervejarias e Gastronomia Germânica
      'https://images.unsplash.com/photo-1486870591958-9b9d0d1dda99?q=80&w=1200&auto=format&fit=crop'  // Vale Europeu
    ]
  },
  {
    keywords: ['urubici', 'serra do rio do rastro', 'serra catarinense', 'morro da igreja', 'pedra furada'],
    photos: [
      'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=1200&auto=format&fit=crop', // Morro da Igreja & Neve/Frio
      'https://images.unsplash.com/photo-1486870591958-9b9d0d1dda99?q=80&w=1200&auto=format&fit=crop', // Curvas da Serra do Rio do Rastro
      'https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?q=80&w=1200&auto=format&fit=crop'  // Cascata do Avencal
    ]
  }
];

const isValidImageUrl = (url: string) =>
  url.startsWith('http') || url.startsWith('/uploads/') || url.startsWith('data:');

export function getTourPhotosList(imageUrl?: string, tourId?: number, location?: string, title?: string): string[] {
  // If multiple URLs are provided as comma-separated
  if (imageUrl && imageUrl.trim()) {
    const list = imageUrl
      .split(',')
      .map(url => url.trim())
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
      if (imageUrl && imageUrl.trim() && isValidImageUrl(imageUrl.trim())) {
        const unique = [imageUrl.trim(), ...entry.photos.filter(p => p !== imageUrl.trim())];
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

  // Generic fallback with multiple diverse high-quality travel spot photos
  if (imageUrl && imageUrl.trim() && isValidImageUrl(imageUrl.trim())) {
    return [
      imageUrl.trim(),
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80'
    ];
  }

  return [
    'https://images.unsplash.com/photo-1578002573559-689b0bb4343a?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1596701062351-8c2c14d1fdd0?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=1200&auto=format&fit=crop'
  ];
}

export function TourCoverCarousel({
  photos,
  title,
  className = '',
  showThumbnails = false,
  aspectRatio = 'card',
  showPhotoBadge = true
}: TourCoverCarouselProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [imgErrorIndex, setImgErrorIndex] = useState<Record<number, boolean>>({});
  const touchStartXRef = useRef<number | null>(null);

  const safePhotos = photos && photos.length > 0 
    ? photos 
    : ['https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80'];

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
    ? 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80'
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
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 bg-black/50 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10">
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
                src={thumb} 
                alt="" 
                className="w-full h-full object-cover" 
                referrerPolicy="no-referrer"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
