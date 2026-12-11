import React, { createContext, useContext, useState, useEffect } from 'react';

export interface Language {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
  region: 'Americas' | 'Europe' | 'Asia & Pacific' | 'Africa' | 'Middle East' | 'Other';
  popular?: boolean;
}

export const WORLD_LANGUAGES: Language[] = [
  // Popular / Widely Used
  { code: 'pt-BR', name: 'Português (Brasil)', nativeName: 'Português (Brasil)', flag: '🇧🇷', region: 'Americas', popular: true },
  { code: 'en-US', name: 'Inglês (EUA)', nativeName: 'English (US)', flag: '🇺🇸', region: 'Americas', popular: true },
  { code: 'es-ES', name: 'Espanhol', nativeName: 'Español', flag: '🇪🇸', region: 'Europe', popular: true },
  { code: 'fr-FR', name: 'Francês', nativeName: 'Français', flag: '🇫🇷', region: 'Europe', popular: true },
  { code: 'de-DE', name: 'Alemão', nativeName: 'Deutsch', flag: '🇩🇪', region: 'Europe', popular: true },
  { code: 'it-IT', name: 'Italiano', nativeName: 'Italiano', flag: '🇮🇹', region: 'Europe', popular: true },
  { code: 'zh-CN', name: 'Chinês (Simplificado)', nativeName: '中文 (简体)', flag: '🇨🇳', region: 'Asia & Pacific', popular: true },
  { code: 'ja-JP', name: 'Japonês', nativeName: '日本語', flag: '🇯🇵', region: 'Asia & Pacific', popular: true },
  { code: 'ko-KR', name: 'Coreano', nativeName: '한국어', flag: '🇰🇷', region: 'Asia & Pacific', popular: true },
  { code: 'ru-RU', name: 'Russo', nativeName: 'Русский', flag: '🇷🇺', region: 'Europe', popular: true },
  { code: 'ar-SA', name: 'Árabe', nativeName: 'العربية', flag: '🇸🇦', region: 'Middle East', popular: true },
  { code: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी', flag: '🇮🇳', region: 'Asia & Pacific', popular: true },

  // Americas
  { code: 'pt-PT', name: 'Português (Portugal)', nativeName: 'Português (Portugal)', flag: '🇵🇹', region: 'Europe' },
  { code: 'en-GB', name: 'Inglês (Reino Unido)', nativeName: 'English (UK)', flag: '🇬🇧', region: 'Europe', popular: true },
  { code: 'en-CA', name: 'Inglês (Canadá)', nativeName: 'English (Canada)', flag: '🇨🇦', region: 'Americas' },
  { code: 'fr-CA', name: 'Francês (Canadá)', nativeName: 'Français (Canada)', flag: '🇨🇦', region: 'Americas' },
  { code: 'es-MX', name: 'Espanhol (México)', nativeName: 'Español (México)', flag: '🇲🇽', region: 'Americas' },
  { code: 'es-AR', name: 'Espanhol (Argentina)', nativeName: 'Español (Argentina)', flag: '🇦🇷', region: 'Americas' },
  { code: 'es-CO', name: 'Espanhol (Colômbia)', nativeName: 'Español (Colombia)', flag: '🇨🇴', region: 'Americas' },
  { code: 'es-CL', name: 'Espanhol (Chile)', nativeName: 'Español (Chile)', flag: '🇨🇱', region: 'Americas' },
  { code: 'es-PE', name: 'Espanhol (Peru)', nativeName: 'Español (Perú)', flag: '🇵🇪', region: 'Americas' },
  { code: 'gn-PY', name: 'Guarani', nativeName: "Avañe'ẽ", flag: '🇵🇾', region: 'Americas' },
  { code: 'qu-PE', name: 'Quéchua', nativeName: 'Runa Simi', flag: '🇵🇪', region: 'Americas' },
  { code: 'ay-BO', name: 'Aimará', nativeName: 'Aymar aru', flag: '🇧🇴', region: 'Americas' },
  { code: 'ht-HT', name: 'Crioulo Haitiano', nativeName: 'Kreyòl Ayisyen', flag: '🇭🇹', region: 'Americas' },
  { code: 'pap-AW', name: 'Papiamento', nativeName: 'Papiamentu', flag: '🇦🇼', region: 'Americas' },

  // Europe
  { code: 'nl-NL', name: 'Holandês / Neerlandês', nativeName: 'Nederlands', flag: '🇳🇱', region: 'Europe', popular: true },
  { code: 'pl-PL', name: 'Polonês', nativeName: 'Polski', flag: '🇵🇱', region: 'Europe', popular: true },
  { code: 'uk-UA', name: 'Ucraniano', nativeName: 'Українська', flag: '🇺🇦', region: 'Europe' },
  { code: 'sv-SE', name: 'Sueco', nativeName: 'Svenska', flag: '🇸🇪', region: 'Europe' },
  { code: 'no-NO', name: 'Norueguês', nativeName: 'Norsk', flag: '🇳🇴', region: 'Europe' },
  { code: 'da-DK', name: 'Dinamarquês', nativeName: 'Dansk', flag: '🇩🇰', region: 'Europe' },
  { code: 'fi-FI', name: 'Finlandês', nativeName: 'Suomi', flag: '🇫🇮', region: 'Europe' },
  { code: 'el-GR', name: 'Grego', nativeName: 'Ελληνικά', flag: '🇬🇷', region: 'Europe' },
  { code: 'cs-CZ', name: 'Tcheco', nativeName: 'Čeština', flag: '🇨🇿', region: 'Europe' },
  { code: 'ro-RO', name: 'Romeno', nativeName: 'Română', flag: '🇷🇴', region: 'Europe' },
  { code: 'hu-HU', name: 'Húngaro', nativeName: 'Magyar', flag: '🇭🇺', region: 'Europe' },
  { code: 'bg-BG', name: 'Búlgaro', nativeName: 'Български', flag: '🇧🇬', region: 'Europe' },
  { code: 'hr-HR', name: 'Croata', nativeName: 'Hrvatski', flag: '🇭🇷', region: 'Europe' },
  { code: 'sr-RS', name: 'Sérvio', nativeName: 'Српски', flag: '🇷🇸', region: 'Europe' },
  { code: 'sk-SK', name: 'Eslovaco', nativeName: 'Slovenčina', flag: '🇸🇰', region: 'Europe' },
  { code: 'sl-SI', name: 'Esloveno', nativeName: 'Slovenščina', flag: '🇸🇮', region: 'Europe' },
  { code: 'lt-LT', name: 'Lituano', nativeName: 'Lietuvių', flag: '🇱🇹', region: 'Europe' },
  { code: 'lv-LV', name: 'Letão', nativeName: 'Latviešu', flag: '🇱🇻', region: 'Europe' },
  { code: 'et-EE', name: 'Estoniano', nativeName: 'Eesti', flag: '🇪🇪', region: 'Europe' },
  { code: 'ga-IE', name: 'Irlandês', nativeName: 'Gaeilge', flag: '🇮🇪', region: 'Europe' },
  { code: 'cy-GB', name: 'Galês', nativeName: 'Cymraeg', flag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', region: 'Europe' },
  { code: 'is-IS', name: 'Islandês', nativeName: 'Íslenska', flag: '🇮🇸', region: 'Europe' },
  { code: 'mt-MT', name: 'Maltês', nativeName: 'Malti', flag: '🇲🇹', region: 'Europe' },
  { code: 'sq-AL', name: 'Albanês', nativeName: 'Shqip', flag: '🇦🇱', region: 'Europe' },
  { code: 'mk-MK', name: 'Macedônio', nativeName: 'Македонски', flag: '🇲🇰', region: 'Europe' },
  { code: 'bs-BA', name: 'Bósnio', nativeName: 'Bosanski', flag: '🇧🇦', region: 'Europe' },
  { code: 'ca-ES', name: 'Catalão', nativeName: 'Català', flag: '🇪🇸', region: 'Europe' },
  { code: 'gl-ES', name: 'Galego', nativeName: 'Galego', flag: '🇪🇸', region: 'Europe' },
  { code: 'eu-ES', name: 'Basco', nativeName: 'Euskara', flag: '🇪🇸', region: 'Europe' },

  // Asia & Pacific
  { code: 'zh-TW', name: 'Chinês (Tradicional)', nativeName: '中文 (繁體)', flag: '🇹🇼', region: 'Asia & Pacific' },
  { code: 'zh-HK', name: 'Cantonês (Hong Kong)', nativeName: '粵語 (香港)', flag: '🇭🇰', region: 'Asia & Pacific' },
  { code: 'vi-VN', name: 'Vietnamita', nativeName: 'Tiếng Việt', flag: '🇻🇳', region: 'Asia & Pacific', popular: true },
  { code: 'th-TH', name: 'Tailandês', nativeName: 'ไทย', flag: '🇹🇭', region: 'Asia & Pacific', popular: true },
  { code: 'id-ID', name: 'Indonésio', nativeName: 'Bahasa Indonesia', flag: '🇮🇩', region: 'Asia & Pacific', popular: true },
  { code: 'ms-MY', name: 'Malaio', nativeName: 'Bahasa Melayu', flag: '🇲🇾', region: 'Asia & Pacific' },
  { code: 'tl-PH', name: 'Filipino / Tagalo', nativeName: 'Wikang Filipino', flag: '🇵🇭', region: 'Asia & Pacific', popular: true },
  { code: 'bn-BD', name: 'Bengali', nativeName: 'বাংলা', flag: '🇧🇩', region: 'Asia & Pacific' },
  { code: 'ta-IN', name: 'Tâmil', nativeName: 'தமிழ்', flag: '🇮🇳', region: 'Asia & Pacific' },
  { code: 'te-IN', name: 'Telugu', nativeName: 'తెలుగు', flag: '🇮🇳', region: 'Asia & Pacific' },
  { code: 'mr-IN', name: 'Marata', nativeName: 'मराठी', flag: '🇮🇳', region: 'Asia & Pacific' },
  { code: 'ur-PK', name: 'Urdu', nativeName: 'اردو', flag: '🇵🇰', region: 'Asia & Pacific' },
  { code: 'pa-IN', name: 'Panjabi', nativeName: 'ਪੰਜਾਬੀ', flag: '🇮🇳', region: 'Asia & Pacific' },
  { code: 'gu-IN', name: 'Guzerate', nativeName: 'ગુજરાતી', flag: '🇮🇳', region: 'Asia & Pacific' },
  { code: 'kn-IN', name: 'Canarês', nativeName: 'ಕನ್ನಡ', flag: '🇮🇳', region: 'Asia & Pacific' },
  { code: 'ml-IN', name: 'Malaiala', nativeName: 'മലയാളം', flag: '🇮🇳', region: 'Asia & Pacific' },
  { code: 'ne-NP', name: 'Nepalês', nativeName: 'नेपाली', flag: '🇳🇵', region: 'Asia & Pacific' },
  { code: 'si-LK', name: 'Cingalês', nativeName: 'සිංහල', flag: '🇱🇰', region: 'Asia & Pacific' },
  { code: 'my-MM', name: 'Birmanês', nativeName: 'မြန်မာစာ', flag: '🇲🇲', region: 'Asia & Pacific' },
  { code: 'km-KH', name: 'Khmer (Camboja)', nativeName: 'ភាសាខ្មែរ', flag: '🇰🇭', region: 'Asia & Pacific' },
  { code: 'lo-LA', name: 'Laosiano', nativeName: 'ພາສາລາວ', flag: '🇱🇦', region: 'Asia & Pacific' },
  { code: 'mn-MN', name: 'Mongol', nativeName: 'Монгол хэл', flag: '🇲🇳', region: 'Asia & Pacific' },
  { code: 'ka-GE', name: 'Georgiano', nativeName: 'ქართული', flag: '🇬🇪', region: 'Asia & Pacific' },
  { code: 'hy-AM', name: 'Armênio', nativeName: 'Հայերեն', flag: '🇦🇲', region: 'Asia & Pacific' },
  { code: 'az-AZ', name: 'Azerbaijano', nativeName: 'Azərbaycan dili', flag: '🇦🇿', region: 'Asia & Pacific' },
  { code: 'kk-KZ', name: 'Cazaque', nativeName: 'Қазақ тілі', flag: '🇰🇿', region: 'Asia & Pacific' },
  { code: 'uz-UZ', name: 'Uzbeque', nativeName: "O'zbek tili", flag: '🇺🇿', region: 'Asia & Pacific' },
  { code: 'sm-WS', name: 'Samoano', nativeName: 'Gagana Sāmoa', flag: '🇼🇸', region: 'Asia & Pacific' },
  { code: 'mi-NZ', name: 'Maori', nativeName: 'Te Reo Māori', flag: '🇳🇿', region: 'Asia & Pacific' },
  { code: 'to-TO', name: 'Tonganês', nativeName: 'Lea Fakatonga', flag: '🇹🇴', region: 'Asia & Pacific' },
  { code: 'fj-FJ', name: 'Fijiano', nativeName: 'Na Vosa Vakaviti', flag: '🇫🇯', region: 'Asia & Pacific' },

  // Middle East
  { code: 'tr-TR', name: 'Turco', nativeName: 'Türkçe', flag: '🇹🇷', region: 'Middle East', popular: true },
  { code: 'fa-IR', name: 'Persa / Farsi', nativeName: 'فارسی', flag: '🇮🇷', region: 'Middle East', popular: true },
  { code: 'he-IL', name: 'Hebraico', nativeName: 'עברית', flag: '🇮🇱', region: 'Middle East', popular: true },
  { code: 'ku-TR', name: 'Curdo', nativeName: 'Kurdî', flag: '🇮🇶', region: 'Middle East' },
  { code: 'ps-AF', name: 'Pashto', nativeName: 'پښتو', flag: '🇦🇫', region: 'Middle East' },

  // Africa
  { code: 'sw-KE', name: 'Suaíli', nativeName: 'Kiswahili', flag: '🇰🇪', region: 'Africa', popular: true },
  { code: 'am-ET', name: 'Amárico', nativeName: 'አማርኛ', flag: '🇪🇹', region: 'Africa' },
  { code: 'yo-NG', name: 'Iorubá', nativeName: 'Èdè Yorùbá', flag: '🇳🇬', region: 'Africa' },
  { code: 'ig-NG', name: 'Igbo', nativeName: 'Ásụ̀sụ́ Ìgbò', flag: '🇳🇬', region: 'Africa' },
  { code: 'ha-NG', name: 'Hauçá', nativeName: 'Harshen Hausa', flag: '🇳🇬', region: 'Africa' },
  { code: 'zu-ZA', name: 'Zulu', nativeName: 'isiZulu', flag: '🇿🇦', region: 'Africa' },
  { code: 'xh-ZA', name: 'Xhosa', nativeName: 'isiXhosa', flag: '🇿🇦', region: 'Africa' },
  { code: 'af-ZA', name: 'Africâner', nativeName: 'Afrikaans', flag: '🇿🇦', region: 'Africa' },
  { code: 'so-SO', name: 'Somali', nativeName: 'Af-Soomaali', flag: '🇸🇴', region: 'Africa' },
  { code: 'mg-MG', name: 'Malgaxe', nativeName: 'Fiteny Malagasy', flag: '🇲🇬', region: 'Africa' },
  { code: 'sn-ZW', name: 'Shona', nativeName: 'chiShona', flag: '🇿🇼', region: 'Africa' },
  { code: 'rw-RW', name: 'Kinyarwanda', nativeName: 'Ikinyarwanda', flag: '🇷🇼', region: 'Africa' },
  { code: 'ny-MW', name: 'Chichewa', nativeName: 'Chichewa', flag: '🇲🇼', region: 'Africa' },
  { code: 'st-LS', name: 'Sesotho', nativeName: 'Sesotho', flag: '🇱🇸', region: 'Africa' },
  { code: 'ln-CD', name: 'Lingala', nativeName: 'Lingála', flag: '🇨🇩', region: 'Africa' },

  // International / Constructed / Classical
  { code: 'eo-EO', name: 'Esperanto', nativeName: 'Esperanto', flag: '🌐', region: 'Other' },
  { code: 'la-VA', name: 'Latim', nativeName: 'Latina', flag: '🇻🇦', region: 'Other' }
];

export interface Translations {
  // Navigation
  explore: string;
  my_tours: string;
  my_bookings: string;
  admin_panel: string;
  login: string;
  logout: string;
  search_placeholder: string;
  hello_user: string;
  
  // Hero
  hero_title_1: string;
  hero_title_highlight: string;
  hero_subtitle: string;
  hero_explore_btn: string;
  hero_guide_btn: string;
  
  // Features
  verified_guides_title: string;
  verified_guides_desc: string;
  safe_payments_title: string;
  safe_payments_desc: string;
  easy_booking_title: string;
  easy_booking_desc: string;

  // Tours Section
  popular_tours: string;
  tour_location: string;
  tour_duration: string;
  tour_price: string;
  tour_reserve_btn: string;
  tour_view_guide: string;
  
  // Language Modal
  select_language: string;
  search_languages: string;
  all_languages: string;
  popular_languages: string;
  americas: string;
  europe: string;
  asia_pacific: string;
  africa: string;
  middle_east: string;
  language_changed_toast: string;

  // Checkout & Reservations
  schedule_tour: string;
  select_date: string;
  tour_time: string;
  allowed_time_range: string;
  pix_payment: string;
  confirm_reservation: string;
  official_voucher: string;
  booking_confirmed: string;
  booking_pending: string;
}

const TRANSLATIONS: Record<string, Partial<Translations>> = {
  'pt-BR': {
    explore: 'Explorar',
    my_tours: 'Meus Passeios',
    my_bookings: 'Minhas Reservas',
    admin_panel: 'Painel Admin',
    login: 'Entrar',
    logout: 'Sair',
    search_placeholder: 'Buscar passeios...',
    hello_user: 'Olá',
    hero_title_1: 'Visite lugares com',
    hero_title_highlight: 'guias locais',
    hero_subtitle:
      'Experiências autênticas, roteiros personalizados e a segurança\nde explorar novos destinos com quem realmente conhece\ncada canto.',
    hero_explore_btn: 'Explorar Passeios',
    hero_guide_btn: 'Torne-se um Guia',
    verified_guides_title: 'Guias Verificados',
    verified_guides_desc: 'Todos os guias passam por um rigoroso processo de seleção.',
    safe_payments_title: 'Pagamento Seguro',
    safe_payments_desc: 'Transações protegidas e liberação direta após a confirmação.',
    easy_booking_title: 'Reserva Fácil',
    easy_booking_desc: 'Reserve seu passeio em poucos cliques e receba confirmação imediata.',
    popular_tours: 'Passeios em Destaque',
    tour_location: 'Local',
    tour_duration: 'Duração',
    tour_price: 'Preço',
    tour_reserve_btn: 'Reservar Agora',
    tour_view_guide: 'Ver Guia',
    select_language: 'Selecionar Idioma',
    search_languages: 'Buscar idioma ou país...',
    all_languages: 'Todos',
    popular_languages: 'Populares',
    americas: 'Américas',
    europe: 'Europa',
    asia_pacific: 'Ásia & Pacífico',
    africa: 'África',
    middle_east: 'Oriente Médio',
    language_changed_toast: 'Idioma alterado com sucesso!',
    schedule_tour: 'Agendar Passeio',
    select_date: 'Data do Passeio',
    tour_time: 'Horário do Passeio',
    allowed_time_range: '07:00 às 17:30',
    pix_payment: 'Pagamento Pix',
    confirm_reservation: 'Confirmar Reserva',
    official_voucher: 'Voucher Oficial',
    booking_confirmed: 'Confirmada',
    booking_pending: 'Aguardando Pagamento'
  },
  'en-US': {
    explore: 'Explore',
    my_tours: 'My Tours',
    my_bookings: 'My Bookings',
    admin_panel: 'Admin Panel',
    login: 'Log In',
    logout: 'Log Out',
    search_placeholder: 'Search tours...',
    hello_user: 'Hello',
    hero_title_1: 'Discover',
    hero_title_highlight: 'incredible destinations',
    hero_subtitle: 'Connecting travelers to passionate local guides. Secure payments, authentic tours, and unforgettable memories.',
    hero_explore_btn: 'Explore Tours',
    hero_guide_btn: 'Become a Guide',
    verified_guides_title: 'Verified Guides',
    verified_guides_desc: 'All certified guides undergo rigorous validation and credential checks.',
    safe_payments_title: 'Secure Payments',
    safe_payments_desc: 'Protected transactions and instant verification upon confirmation.',
    easy_booking_title: 'Easy Booking',
    easy_booking_desc: 'Book your local adventure in just a few clicks with instant voucher access.',
    popular_tours: 'Featured Tours',
    tour_location: 'Location',
    tour_duration: 'Duration',
    tour_price: 'Price',
    tour_reserve_btn: 'Book Now',
    tour_view_guide: 'View Guide',
    select_language: 'Select Language',
    search_languages: 'Search language or country...',
    all_languages: 'All',
    popular_languages: 'Popular',
    americas: 'Americas',
    europe: 'Europe',
    asia_pacific: 'Asia & Pacific',
    africa: 'Africa',
    middle_east: 'Middle East',
    language_changed_toast: 'Language updated successfully!',
    schedule_tour: 'Schedule Tour',
    select_date: 'Tour Date',
    tour_time: 'Tour Time',
    allowed_time_range: '07:00 AM to 05:30 PM',
    pix_payment: 'Pix Instant Payment',
    confirm_reservation: 'Confirm Booking',
    official_voucher: 'Official Voucher',
    booking_confirmed: 'Confirmed',
    booking_pending: 'Awaiting Payment'
  },
  'es-ES': {
    explore: 'Explorar',
    my_tours: 'Mis Tours',
    my_bookings: 'Mis Reservas',
    admin_panel: 'Panel Admin',
    login: 'Iniciar Sesión',
    logout: 'Cerrar Sesión',
    search_placeholder: 'Buscar tours y paseos...',
    hello_user: 'Hola',
    hero_title_1: 'Descubre',
    hero_title_highlight: 'lugares increíbles',
    hero_subtitle: 'Conectamos viajeros con guías locales apasionados. Pagos seguros y experiencias auténticas.',
    hero_explore_btn: 'Explorar Tours',
    hero_guide_btn: 'Sé un Guía',
    verified_guides_title: 'Guías Verificados',
    verified_guides_desc: 'Todos los guías pasan por un riguroso proceso de verificación.',
    safe_payments_title: 'Pago Seguro',
    safe_payments_desc: 'Transacciones protegidas y liberación inmediata tras confirmación.',
    easy_booking_title: 'Reserva Fácil',
    easy_booking_desc: 'Reserva tu tour en pocos clics y recibe tu voucher al instante.',
    popular_tours: 'Tours Destacados',
    tour_location: 'Ubicación',
    tour_duration: 'Duración',
    tour_price: 'Precio',
    tour_reserve_btn: 'Reservar Ahora',
    tour_view_guide: 'Ver Guía',
    select_language: 'Seleccionar Idioma',
    search_languages: 'Buscar idioma o país...',
    all_languages: 'Todos',
    popular_languages: 'Populares',
    americas: 'Américas',
    europe: 'Europa',
    asia_pacific: 'Asia y Pacífico',
    africa: 'África',
    middle_east: 'Oriente Medio',
    language_changed_toast: '¡Idioma cambiado con éxito!',
    schedule_tour: 'Agendar Tour',
    select_date: 'Fecha del Tour',
    tour_time: 'Horario del Tour',
    allowed_time_range: '07:00 a 17:30',
    pix_payment: 'Pago Pix',
    confirm_reservation: 'Confirmar Reserva',
    official_voucher: 'Voucher Oficial',
    booking_confirmed: 'Confirmada',
    booking_pending: 'Esperando Pago'
  },
  'fr-FR': {
    explore: 'Explorer',
    my_tours: 'Mes Visites',
    my_bookings: 'Mes Réservations',
    admin_panel: 'Panneau Admin',
    login: 'Connexion',
    logout: 'Déconnexion',
    search_placeholder: 'Rechercher des excursions...',
    hello_user: 'Bonjour',
    hero_title_1: 'Découvrez',
    hero_title_highlight: 'de nouveaux horizons',
    hero_subtitle: 'Connectez-vous avec des guides locaux passionnés. Paiements sécurisés et aventures inoubliables.',
    hero_explore_btn: 'Explorer les Visites',
    hero_guide_btn: 'Devenir Guide',
    verified_guides_title: 'Guides Vérifiés',
    verified_guides_desc: 'Tous nos guides sont certifiés et rigoureusement validés.',
    safe_payments_title: 'Paiement Sécurisé',
    safe_payments_desc: 'Transactions protégées et confirmation instantanée.',
    easy_booking_title: 'Réservation Simple',
    easy_booking_desc: 'Réservez en quelques clics et accédez immédiatement à votre voucher.',
    popular_tours: 'Excursions en Vedette',
    tour_location: 'Lieu',
    tour_duration: 'Durée',
    tour_price: 'Prix',
    tour_reserve_btn: 'Réserver',
    tour_view_guide: 'Voir le Guide',
    select_language: 'Choisir la Langue',
    search_languages: 'Rechercher une langue...',
    all_languages: 'Toutes',
    popular_languages: 'Populaires',
    americas: 'Amériques',
    europe: 'Europe',
    asia_pacific: 'Asie & Pacifique',
    africa: 'Afrique',
    middle_east: 'Moyen-Orient',
    language_changed_toast: 'Langue modifiée avec succès!',
    schedule_tour: 'Planifier la Visite',
    select_date: 'Date de la Visite',
    tour_time: 'Heure de la Visite',
    allowed_time_range: '07:00 à 17:30',
    pix_payment: 'Paiement Pix',
    confirm_reservation: 'Confirmer la Réservation',
    official_voucher: 'Voucher Officiel',
    booking_confirmed: 'Confirmée',
    booking_pending: 'En Attente de Paiement'
  },
  'de-DE': {
    explore: 'Entdecken',
    my_tours: 'Meine Touren',
    my_bookings: 'Meine Buchungen',
    admin_panel: 'Admin-Bereich',
    login: 'Anmelden',
    logout: 'Abmelden',
    search_placeholder: 'Touren suchen...',
    hello_user: 'Hallo',
    hero_title_1: 'Entdecke',
    hero_title_highlight: 'neue Reiseziele',
    hero_subtitle: 'Verbindet Reisende mit leidenschaftlichen lokalen Guides. Sichere Zahlungen und unvergessliche Erlebnisse.',
    hero_explore_btn: 'Touren Entdecken',
    hero_guide_btn: 'Guide Werden',
    verified_guides_title: 'Geprüfte Guides',
    verified_guides_desc: 'Alle lizenzierten Guides durchlaufen einen strengen Auswahlprozess.',
    safe_payments_title: 'Sichere Zahlung',
    safe_payments_desc: 'Geschützte Transaktionen und direkte Bestätigung.',
    easy_booking_title: 'Einfache Buchung',
    easy_booking_desc: 'Buchen Sie in wenigen Klicks mit sofortigem Voucher-Zugang.',
    popular_tours: 'Beliebte Touren',
    tour_location: 'Ort',
    tour_duration: 'Dauer',
    tour_price: 'Preis',
    tour_reserve_btn: 'Jetzt Buchen',
    tour_view_guide: 'Guide Ansehen',
    select_language: 'Sprache Wählen',
    search_languages: 'Sprache oder Land suchen...',
    all_languages: 'Alle',
    popular_languages: 'Beliebt',
    americas: 'Amerika',
    europe: 'Europa',
    asia_pacific: 'Asien & Pazifik',
    africa: 'Afrika',
    middle_east: 'Naher Osten',
    language_changed_toast: 'Sprache erfolgreich geändert!',
    schedule_tour: 'Tour Planen',
    select_date: 'Datum der Tour',
    tour_time: 'Uhrzeit der Tour',
    allowed_time_range: '07:00 bis 17:30',
    pix_payment: 'Pix Zahlung',
    confirm_reservation: 'Buchung Bestätigen',
    official_voucher: 'Offizieller Voucher',
    booking_confirmed: 'Bestätigt',
    booking_pending: 'Zahlung Ausstehend'
  },
  'it-IT': {
    explore: 'Esplora',
    my_tours: 'I Miei Tour',
    my_bookings: 'Le Mie Prenotazioni',
    admin_panel: 'Pannello Admin',
    login: 'Accedi',
    logout: 'Esci',
    search_placeholder: 'Cerca tour e guide...',
    hello_user: 'Ciao',
    hero_title_1: 'Scopri',
    hero_title_highlight: 'luoghi straordinari',
    hero_subtitle: 'Colleghiamo i viaggiatori con guide locali entusiaste. Pagamenti sicuri ed esperienze autentiche.',
    hero_explore_btn: 'Esplora i Tour',
    hero_guide_btn: 'Diventa una Guida',
    verified_guides_title: 'Guide Verificate',
    verified_guides_desc: 'Tutte le guide autorizzate sono rigorosamente selezionate.',
    safe_payments_title: 'Pagamento Sicuro',
    safe_payments_desc: 'Transazioni protette e rilascio immediato del voucher.',
    easy_booking_title: 'Prenotazione Facile',
    easy_booking_desc: 'Prenota in pochi clic e ottieni subito la conferma.',
    popular_tours: 'Tour in Evidenza',
    tour_location: 'Luogo',
    tour_duration: 'Durata',
    tour_price: 'Prezzo',
    tour_reserve_btn: 'Prenota Ora',
    tour_view_guide: 'Vedi Guida',
    select_language: 'Seleziona Lingua',
    search_languages: 'Cerca lingua o paese...',
    all_languages: 'Tutte',
    popular_languages: 'Popolari',
    americas: 'Americhe',
    europe: 'Europa',
    asia_pacific: 'Asia e Pacifico',
    africa: 'Africa',
    middle_east: 'Medio Oriente',
    language_changed_toast: 'Lingua aggiornata con successo!',
    schedule_tour: 'Pianifica Tour',
    select_date: 'Data del Tour',
    tour_time: 'Orario del Tour',
    allowed_time_range: '07:00 alle 17:30',
    pix_payment: 'Pagamento Pix',
    confirm_reservation: 'Conferma Prenotazione',
    official_voucher: 'Voucher Ufficiale',
    booking_confirmed: 'Confermata',
    booking_pending: 'In Attesa di Pagamento'
  },
  'ja-JP': {
    explore: '探検する',
    my_tours: 'マイツアー',
    my_bookings: '予約一覧',
    admin_panel: '管理者画面',
    login: 'ログイン',
    logout: 'ログアウト',
    search_placeholder: 'ツアーを検索...',
    hello_user: 'こんにちは',
    hero_title_1: '新しい世界を',
    hero_title_highlight: '地元ガイドと巡る',
    hero_subtitle: '情熱的な認定ローカルガイドと旅行者を繋ぎます。安心・安全な決済と本物の体験。',
    hero_explore_btn: 'ツアーを見る',
    hero_guide_btn: 'ガイドとして登録',
    verified_guides_title: '認定ガイド',
    verified_guides_desc: 'すべてのガイドは厳格な審査と資格確認を通過しています。',
    safe_payments_title: '安全な決済',
    safe_payments_desc: '暗号化された保護決済と迅速なバウチャー発行。',
    easy_booking_title: 'かんたん予約',
    easy_booking_desc: '数クリックでツアーを即座に予約・確認できます。',
    popular_tours: '人気のツアー',
    tour_location: '場所',
    tour_duration: '所要時間',
    tour_price: '料金',
    tour_reserve_btn: '今すぐ予約',
    tour_view_guide: 'ガイドを見る',
    select_language: '言語を選択',
    search_languages: '言語や国を検索...',
    all_languages: 'すべて',
    popular_languages: '人気言語',
    americas: '南北アメリカ',
    europe: 'ヨーロッパ',
    asia_pacific: 'アジア・太平洋',
    africa: 'アフリカ',
    middle_east: '中東',
    language_changed_toast: '言語が変更されました！',
    schedule_tour: 'ツアー予約',
    select_date: 'ツアー日',
    tour_time: 'ツアー時間',
    allowed_time_range: '07:00 〜 17:30',
    pix_payment: 'Pix決済',
    confirm_reservation: '予約を確定する',
    official_voucher: '公式バウチャー',
    booking_confirmed: '予約確定済み',
    booking_pending: '決済確認待ち'
  },
  'zh-CN': {
    explore: '探索',
    my_tours: '我的行程',
    my_bookings: '我的预订',
    admin_panel: '管理面板',
    login: '登录',
    logout: '退出',
    search_placeholder: '搜索行程和导游...',
    hello_user: '您好',
    hero_title_1: '探索',
    hero_title_highlight: '精彩绝伦的旅行',
    hero_subtitle: '连接旅行者与充满热情的本地持证导游。安全支付，地道体验。',
    hero_explore_btn: '探索行程',
    hero_guide_btn: '成为导游',
    verified_guides_title: '认证导游',
    verified_guides_desc: '所有持证导游均通过严格的资质审查。',
    safe_payments_title: '安全支付',
    safe_payments_desc: '受保护的交易体系，确认后即刻生效。',
    easy_booking_title: '便捷预订',
    easy_booking_desc: '只需几下点击即可轻松预订，并获取官方凭证。',
    popular_tours: '精选行程',
    tour_location: '地点',
    tour_duration: '时长',
    tour_price: '价格',
    tour_reserve_btn: '立即预订',
    tour_view_guide: '查看导游',
    select_language: '选择语言',
    search_languages: '搜索语言或国家...',
    all_languages: '全部',
    popular_languages: '热门语言',
    americas: '美洲',
    europe: '欧洲',
    asia_pacific: '亚太地区',
    africa: '非洲',
    middle_east: '中东',
    language_changed_toast: '语言切换成功！',
    schedule_tour: '预订行程',
    select_date: '行程日期',
    tour_time: '行程时间',
    allowed_time_range: '07:00 至 17:30',
    pix_payment: 'Pix 快速支付',
    confirm_reservation: '确认预订',
    official_voucher: '官方凭证',
    booking_confirmed: '已确认',
    booking_pending: '等待付款'
  },
  'ru-RU': {
    explore: 'Обзор',
    my_tours: 'Мои Туры',
    my_bookings: 'Мои Бронирования',
    admin_panel: 'Панель Администратора',
    login: 'Войти',
    logout: 'Выйти',
    search_placeholder: 'Поиск экскурсий...',
    hello_user: 'Привет',
    hero_title_1: 'Откройте для себя',
    hero_title_highlight: 'новые горизонты',
    hero_subtitle: 'Объединяем путешественников с опытными местными гидами. Безопасная оплата и яркие впечатления.',
    hero_explore_btn: 'Все Экскурсии',
    hero_guide_btn: 'Стать Гидом',
    verified_guides_title: 'Проверенные Гиды',
    verified_guides_desc: 'Все гиды проходят строгую проверку лицензий.',
    safe_payments_title: 'Безопасная Оплата',
    safe_payments_desc: 'Защищенные платежи и мгновенный доступ к ваучеру.',
    easy_booking_title: 'Легкое Бронирование',
    easy_booking_desc: 'Забронируйте тур в пару кликов и получите мгновенное подтверждение.',
    popular_tours: 'Популярные Туры',
    tour_location: 'Локация',
    tour_duration: 'Длительность',
    tour_price: 'Цена',
    tour_reserve_btn: 'Забронировать',
    tour_view_guide: 'Профиль Гида',
    select_language: 'Выбрать Язык',
    search_languages: 'Поиск языка или страны...',
    all_languages: 'Все',
    popular_languages: 'Популярные',
    americas: 'Америка',
    europe: 'Европа',
    asia_pacific: 'Азия и Океания',
    africa: 'Африка',
    middle_east: 'Ближний Восток',
    language_changed_toast: 'Язык успешно изменен!',
    schedule_tour: 'Забронировать Тур',
    select_date: 'Дата Экскурсии',
    tour_time: 'Время Экскурсии',
    allowed_time_range: 'с 07:00 до 17:30',
    pix_payment: 'Оплата Pix',
    confirm_reservation: 'Подтвердить Бронь',
    official_voucher: 'Официальный Ваучер',
    booking_confirmed: 'Подтверждено',
    booking_pending: 'Ожидает Оплаты'
  },
  'ar-SA': {
    explore: 'استكشاف',
    my_tours: 'جولاتي',
    my_bookings: 'حجوزاتي',
    admin_panel: 'لوحة التحكم',
    login: 'تسجيل الدخول',
    logout: 'تسجيل الخروج',
    search_placeholder: 'البحث عن الجولات...',
    hello_user: 'مرحبًا',
    hero_title_1: 'اكتشف',
    hero_title_highlight: 'وجهات مذهلة',
    hero_subtitle: 'نربط المسافرين بمرشدين سياحيين محليين متميزين. دفع آمن وتجارب أصيلة.',
    hero_explore_btn: 'استكشاف الجولات',
    hero_guide_btn: 'كن مرشدًا سياحيًا',
    verified_guides_title: 'مرشدون معتمدون',
    verified_guides_desc: 'يخضع جميع المرشدين لعملية فحص وتوثيق صارمة.',
    safe_payments_title: 'دفع آمن',
    safe_payments_desc: 'معاملات محمية وتأكيد فوري للحجز.',
    easy_booking_title: 'حجز سهل',
    easy_booking_desc: 'احجز جولتك بنقرات معدودة واحصل على القسيمة مباشرة.',
    popular_tours: 'الجولات المميزة',
    tour_location: 'الموقع',
    tour_duration: 'المدة',
    tour_price: 'السعر',
    tour_reserve_btn: 'احجز الآن',
    tour_view_guide: 'عرض المرشد',
    select_language: 'اختر اللغة',
    search_languages: 'ابحث عن اللغة أو الدولة...',
    all_languages: 'الكل',
    popular_languages: 'الأكثر استخدامًا',
    americas: 'الأمريكتان',
    europe: 'أوروبا',
    asia_pacific: 'آسيا والمحيط الهادئ',
    africa: 'أفريقيا',
    middle_east: 'الشرق الأوسط',
    language_changed_toast: 'تم تغيير اللغة بنجاح!',
    schedule_tour: 'جدولة الجولة',
    select_date: 'تاريخ الجولة',
    tour_time: 'وقت الجولة',
    allowed_time_range: 'من 07:00 إلى 17:30',
    pix_payment: 'الدفع عبر Pix',
    confirm_reservation: 'تأكيد الحجز',
    official_voucher: 'القسيمة الرسمية',
    booking_confirmed: 'مؤكدة',
    booking_pending: 'في انتظار الدفع'
  }
};

interface LanguageContextType {
  currentLanguage: Language;
  setLanguage: (lang: Language) => void;
  t: (key: keyof Translations) => string;
  isRTL: boolean;
}

const defaultLanguage = WORLD_LANGUAGES[0]; // pt-BR

const LanguageContext = createContext<LanguageContextType>({
  currentLanguage: defaultLanguage,
  setLanguage: () => {},
  t: (key) => (TRANSLATIONS['pt-BR']?.[key] as string) || key,
  isRTL: false
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentLanguage, setCurrentLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('travelsguide_lang');
    if (saved) {
      const found = WORLD_LANGUAGES.find(l => l.code === saved);
      if (found) return found;
    }
    return defaultLanguage;
  });

  const setLanguage = (lang: Language) => {
    setCurrentLanguageState(lang);
    localStorage.setItem('travelsguide_lang', lang.code);
    document.documentElement.lang = lang.code.split('-')[0];
    document.documentElement.dir = ['ar-SA', 'he-IL', 'fa-IR', 'ur-PK', 'ps-AF', 'ku-TR'].includes(lang.code) ? 'rtl' : 'ltr';
  };

  useEffect(() => {
    document.documentElement.lang = currentLanguage.code.split('-')[0];
    document.documentElement.dir = ['ar-SA', 'he-IL', 'fa-IR', 'ur-PK', 'ps-AF', 'ku-TR'].includes(currentLanguage.code) ? 'rtl' : 'ltr';
  }, [currentLanguage]);

  const t = (key: keyof Translations): string => {
    const langDict = TRANSLATIONS[currentLanguage.code];
    if (langDict && langDict[key]) {
      return langDict[key] as string;
    }
    // Fallback to English, then Portuguese
    const enDict = TRANSLATIONS['en-US'];
    if (enDict && enDict[key]) {
      return enDict[key] as string;
    }
    const ptDict = TRANSLATIONS['pt-BR'];
    if (ptDict && ptDict[key]) {
      return ptDict[key] as string;
    }
    return key;
  };

  const isRTL = ['ar-SA', 'he-IL', 'fa-IR', 'ur-PK', 'ps-AF', 'ku-TR'].includes(currentLanguage.code);

  return (
    <LanguageContext.Provider value={{ currentLanguage, setLanguage, t, isRTL }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);
