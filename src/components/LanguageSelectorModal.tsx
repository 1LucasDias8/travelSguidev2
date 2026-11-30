import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Globe, X, Check, Sparkles } from 'lucide-react';
import { WORLD_LANGUAGES, Language, useLanguage } from '../i18n/languages';

interface LanguageSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LanguageSelectorModal: React.FC<LanguageSelectorModalProps> = ({ isOpen, onClose }) => {
  const { currentLanguage, setLanguage, t } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const regions = [
    { id: 'all', label: t('all_languages') },
    { id: 'popular', label: t('popular_languages'), icon: Sparkles },
    { id: 'Americas', label: t('americas') },
    { id: 'Europe', label: t('europe') },
    { id: 'Asia & Pacific', label: t('asia_pacific') },
    { id: 'Africa', label: t('africa') },
    { id: 'Middle East', label: t('middle_east') }
  ];

  const filteredLanguages = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();

    return WORLD_LANGUAGES.filter((lang) => {
      // Region match
      if (selectedRegion === 'popular' && !lang.popular) return false;
      if (selectedRegion !== 'all' && selectedRegion !== 'popular' && lang.region !== selectedRegion) return false;

      // Query match
      if (!query) return true;
      return (
        lang.name.toLowerCase().includes(query) ||
        lang.nativeName.toLowerCase().includes(query) ||
        lang.code.toLowerCase().includes(query) ||
        lang.region.toLowerCase().includes(query)
      );
    });
  }, [searchQuery, selectedRegion]);

  const handleSelect = (lang: Language) => {
    setLanguage(lang);
    setToastMessage(`${lang.flag} ${lang.name}`);
    setTimeout(() => {
      setToastMessage(null);
      onClose();
    }, 400);
  };

  if (!isOpen) return null;

  return (
    <div 
      onClick={onClose}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[110] flex items-center justify-center p-3 sm:p-4"
    >
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-3xl rounded-3xl border border-zinc-100 shadow-2xl overflow-hidden flex flex-col max-h-[85vh] relative"
      >
        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-zinc-100 bg-zinc-50/70 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-zinc-900">{t('select_language')}</h3>
              <p className="text-xs text-zinc-500">
                {WORLD_LANGUAGES.length} idiomas disponíveis do mundo todo
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            title="Fechar (Esc)"
            className="p-2 hover:bg-zinc-200/60 rounded-full text-zinc-400 hover:text-zinc-700 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Region Filter Bar */}
        <div className="p-4 sm:p-5 border-b border-zinc-100 space-y-3 bg-white">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
            <input 
              autoFocus
              type="text"
              placeholder={t('search_languages')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-zinc-50 border border-zinc-200 rounded-2xl py-2.5 pl-10 pr-10 text-sm focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all"
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Region Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
            {regions.map((region) => {
              const Icon = region.icon;
              const isActive = selectedRegion === region.id;
              return (
                <button
                  key={region.id}
                  onClick={() => setSelectedRegion(region.id)}
                  className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1 ${
                    isActive 
                      ? 'bg-zinc-900 text-white shadow-xs' 
                      : 'bg-zinc-100 hover:bg-zinc-200/70 text-zinc-600'
                  }`}
                >
                  {Icon && <Icon className="w-3 h-3 text-amber-300" />}
                  {region.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Language Grid */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-zinc-50/30">
          {filteredLanguages.length === 0 ? (
            <div className="text-center py-12 space-y-2">
              <Globe className="w-10 h-10 text-zinc-300 mx-auto" />
              <p className="text-sm font-bold text-zinc-700">Nenhum idioma encontrado</p>
              <p className="text-xs text-zinc-400">Tente buscar pelo nome nativo ou código ISO.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {filteredLanguages.map((lang) => {
                const isSelected = currentLanguage.code === lang.code;

                return (
                  <button
                    key={lang.code}
                    onClick={() => handleSelect(lang)}
                    className={`flex items-center justify-between p-3 rounded-2xl border text-left transition-all group ${
                      isSelected 
                        ? 'bg-blue-50/80 border-blue-500 ring-2 ring-blue-500/20 shadow-xs' 
                        : 'bg-white hover:bg-zinc-50/80 border-zinc-100 hover:border-zinc-200 shadow-2xs'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-2xl leading-none flex-shrink-0">{lang.flag}</span>
                      <div className="min-w-0 truncate">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-xs font-bold truncate ${isSelected ? 'text-blue-900' : 'text-zinc-900'}`}>
                            {lang.nativeName}
                          </span>
                        </div>
                        <span className="text-[11px] text-zinc-400 truncate block">
                          {lang.name}
                        </span>
                      </div>
                    </div>

                    {isSelected && (
                      <div className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center flex-shrink-0 shadow-xs">
                        <Check className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer info & Toast feedback */}
        <div className="p-4 border-t border-zinc-100 bg-white flex items-center justify-between text-xs text-zinc-500">
          <div className="flex items-center gap-2">
            <span>Idioma atual:</span>
            <strong className="text-zinc-800 flex items-center gap-1">
              <span>{currentLanguage.flag}</span>
              {currentLanguage.nativeName} ({currentLanguage.code})
            </strong>
          </div>
          {toastMessage && (
            <motion.span 
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              className="font-bold text-emerald-600 flex items-center gap-1 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200/60"
            >
              <Check className="w-3.5 h-3.5" /> {toastMessage}
            </motion.span>
          )}
        </div>
      </motion.div>
    </div>
  );
};
