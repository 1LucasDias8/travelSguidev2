import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Upload, 
  Camera, 
  Plus, 
  Check, 
  Trash2, 
  Eye, 
  Sparkles, 
  Image as ImageIcon,
  Loader2,
  AlertCircle
} from 'lucide-react';
import { TourCoverCarousel, getTourPhotosList } from './TourCoverCarousel';

interface GuidePhotoManagerModalProps {
  tour: {
    id: number;
    title: string;
    location: string;
    image_url?: string;
  };
  onClose: () => void;
  onPhotosUpdated: (updatedImageUrl: string) => void;
}

const REGIONAL_PRESETS = [
  {
    title: "Ponte Hercílio Luz Iluminada",
    url: "https://images.unsplash.com/photo-1596701062351-8c2c14d1fdd0?q=80&w=1200&auto=format&fit=crop"
  },
  {
    title: "Centro Histórico & Praça XV",
    url: "https://images.unsplash.com/photo-1578002573559-689b0bb4343a?q=80&w=1200&auto=format&fit=crop"
  },
  {
    title: "Ilha do Campeche / Praia",
    url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80"
  },
  {
    title: "Mercado Público de Florianópolis",
    url: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=1200&auto=format&fit=crop"
  },
  {
    title: "Morro do Macaco / Mirante",
    url: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=80"
  },
  {
    title: "Passeio de Escuna & Náutica",
    url: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1200&q=80"
  }
];

export function GuidePhotoManagerModal({
  tour,
  onClose,
  onPhotosUpdated
}: GuidePhotoManagerModalProps) {
  const [currentPhotos, setCurrentPhotos] = useState<string[]>(() => {
    return getTourPhotosList(tour.image_url, tour.id, tour.location, tour.title);
  });

  const [uploading, setUploading] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Helper to persist updated photos list to server
  const savePhotosToServer = async (newList: string[]) => {
    const updatedString = newList.join(',');
    try {
      const res = await fetch(`/api/tours/${tour.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image_url: updatedString })
      });
      if (res.ok) {
        onPhotosUpdated(updatedString);
      }
    } catch (e) {
      console.error("Erro ao sincronizar fotos:", e);
    }
  };

  // Convert File to Base64 and upload to /api/upload
  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    setUploading(true);
    setSuccessMessage('');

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
        const merged = [...currentPhotos, ...uploadedUrls];
        setCurrentPhotos(merged);
        await savePhotosToServer(merged);
        setSuccessMessage(`${uploadedUrls.length} foto(s) do local adicionada(s) à capa com sucesso!`);
        setTimeout(() => setSuccessMessage(''), 4000);
      }
    } catch (err) {
      console.error("Erro no upload de foto:", err);
      alert("Erro ao enviar a imagem. Tente novamente.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddUrl = async () => {
    if (!urlInput.trim()) return;
    const url = urlInput.trim();
    if (!currentPhotos.includes(url)) {
      const merged = [...currentPhotos, url];
      setCurrentPhotos(merged);
      await savePhotosToServer(merged);
      setSuccessMessage("Foto adicionada à capa do passeio!");
      setTimeout(() => setSuccessMessage(''), 3000);
    }
    setUrlInput('');
  };

  const handleRemovePhoto = async (index: number) => {
    if (currentPhotos.length <= 1) {
      alert("O passeio deve ter pelo menos uma foto do lugar na capa.");
      return;
    }
    const updated = currentPhotos.filter((_, idx) => idx !== index);
    setCurrentPhotos(updated);
    await savePhotosToServer(updated);
  };

  const handleSetPrimary = async (index: number) => {
    if (index === 0) return;
    const target = currentPhotos[index];
    const rest = currentPhotos.filter((_, idx) => idx !== index);
    const updated = [target, ...rest];
    setCurrentPhotos(updated);
    await savePhotosToServer(updated);
    setSuccessMessage("Capa principal atualizada!");
    setTimeout(() => setSuccessMessage(''), 3000);
  };

  const handleTogglePreset = async (presetUrl: string) => {
    if (currentPhotos.includes(presetUrl)) {
      if (currentPhotos.length <= 1) {
        alert("O passeio deve ter pelo menos uma foto do lugar na capa.");
        return;
      }
      const updated = currentPhotos.filter(u => u !== presetUrl);
      setCurrentPhotos(updated);
      await savePhotosToServer(updated);
    } else {
      const updated = [...currentPhotos, presetUrl];
      setCurrentPhotos(updated);
      await savePhotosToServer(updated);
    }
  };

  return (
    <div 
      onClick={onClose}
      className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[130] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-2xl rounded-[2.5rem] shadow-2xl border border-zinc-100 overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="p-6 border-b border-zinc-100 bg-gradient-to-r from-blue-50/80 via-white to-zinc-50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
              <Camera className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-xl font-black text-zinc-900 leading-tight">
                Fotos do Local na Capa
              </h3>
              <p className="text-xs text-zinc-500">
                Passeio: <strong>{tour.title}</strong> ({tour.location})
              </p>
            </div>
          </div>

          <button 
            type="button"
            onClick={onClose}
            className="p-2 hover:bg-zinc-100 rounded-full transition-colors text-zinc-400 hover:text-zinc-700"
            title="Fechar (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {successMessage && (
            <motion.div 
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-2xl text-xs font-bold flex items-center gap-2"
            >
              <Check className="w-4 h-4 text-emerald-600" />
              <span>{successMessage}</span>
            </motion.div>
          )}

          {/* Live Cover Preview */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-700 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-blue-600" />
                Como os turistas veem a capa do seu passeio
              </span>
              <span className="text-blue-600 text-xs font-black">
                {currentPhotos.length} {currentPhotos.length === 1 ? 'foto' : 'fotos'}
              </span>
            </label>

            <div className="h-56 rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-200 shadow-sm relative">
              <TourCoverCarousel
                photos={currentPhotos}
                title={tour.title}
                className="w-full h-full"
                showThumbnails={true}
              />
            </div>
          </div>

          {/* File Upload / Drag and Drop Area */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-700">
              Enviar Fotos do Computador ou Celular (Guia):
            </label>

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
              className={`border-2 border-dashed rounded-3xl p-6 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-2 ${
                isDragging 
                  ? 'border-blue-600 bg-blue-50/60 scale-[1.01]' 
                  : 'border-zinc-200 bg-zinc-50/70 hover:bg-blue-50/30 hover:border-blue-300'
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

              <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center shadow-xs">
                {uploading ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <Upload className="w-6 h-6" />
                )}
              </div>

              <div>
                <p className="text-sm font-bold text-zinc-800">
                  {uploading ? 'Enviando imagens do local...' : 'Clique para selecionar fotos ou arraste aqui'}
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Formatos suportados: JPG, PNG, WEBP. Você pode enviar várias fotos de uma vez!
                </p>
              </div>
            </div>
          </div>

          {/* Add by URL */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-700">
              Ou adicionar foto por link / URL:
            </label>
            <div className="flex gap-2">
              <input 
                type="url"
                placeholder="https://exemplo.com/foto-do-ponto-turistico.jpg"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddUrl();
                  }
                }}
                className="flex-1 px-4 py-2.5 rounded-xl border-2 border-zinc-200 text-sm focus:border-blue-600 outline-none"
              />
              <button
                type="button"
                onClick={handleAddUrl}
                disabled={!urlInput.trim()}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Adicionar
              </button>
            </div>
          </div>

          {/* Current Photos Grid */}
          <div className="space-y-2 bg-zinc-50 p-4 rounded-3xl border border-zinc-200">
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-700 flex items-center justify-between">
              <span>Fotos Ativas no Carrossel da Capa ({currentPhotos.length})</span>
              <span className="text-[10px] text-zinc-400 font-normal">A primeira foto é a capa principal do card</span>
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              {currentPhotos.map((photoUrl, idx) => (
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
                        onClick={() => handleSetPrimary(idx)}
                        className="bg-black/60 hover:bg-blue-600 text-white text-[9px] font-bold px-2 py-0.5 rounded-md transition-colors shadow-xs cursor-pointer"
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
                    className="absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-full bg-red-600/80 hover:bg-red-600 text-white flex items-center justify-center transition-colors shadow-xs cursor-pointer"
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

          {/* Preset regional suggestions */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-700">
              Sugestões de Fotos em Alta Resolução de Pontos Turísticos:
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {REGIONAL_PRESETS.map((preset, idx) => {
                const isSelected = currentPhotos.includes(preset.url);

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleTogglePreset(preset.url)}
                    className={`relative rounded-xl overflow-hidden group text-left border-2 transition-all aspect-video cursor-pointer ${
                      isSelected 
                        ? 'border-blue-600 ring-2 ring-blue-500/30' 
                        : 'border-transparent hover:border-zinc-300 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img 
                      src={preset.url} 
                      alt={preset.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-1.5">
                      <span className="text-[10px] font-bold text-white leading-tight truncate">
                        {preset.title}
                      </span>
                    </div>
                    {isSelected && (
                      <div className="absolute top-1.5 right-1.5 bg-blue-600 text-white rounded-full p-0.5 shadow-sm">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-zinc-100 bg-zinc-50 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold transition-all active:scale-95 cursor-pointer"
          >
            Concluir Edição de Fotos
          </button>
        </div>
      </motion.div>
    </div>
  );
}
