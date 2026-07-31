'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  Camera,
  Upload,
  CheckCircle2,
  Loader2,
  X,
  Maximize2,
  Trash2,
  ArrowLeft,
} from 'lucide-react';
import { createClient } from '@supabase/supabase-js';
import type { ServiceOrderPhoto } from '@/lib/types';
import { formatDateTime } from '@/lib/format';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, anonKey);

type PhotoType = 'antes' | 'depois';

export default function PhotoUploadPage() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id ?? '';
  const [order, setOrder] = useState<{ number: string; status: string } | null>(null);
  const [photos, setPhotos] = useState<ServiceOrderPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [activeType, setActiveType] = useState<PhotoType>('antes');
  const [fullscreen, setFullscreen] = useState<ServiceOrderPhoto | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setError(null);
    const [orderRes, photosRes] = await Promise.all([
      supabase
        .from('service_orders')
        .select('number, status')
        .eq('id', orderId)
        .maybeSingle(),
      supabase
        .from('service_order_photos')
        .select('*')
        .eq('service_order_id', orderId)
        .order('created_at', { ascending: true }),
    ]);
    if (orderRes.error || !orderRes.data) {
      setError('Ordem de serviço não encontrada');
      setLoading(false);
      return;
    }
    setOrder(orderRes.data as { number: string; status: string });
    setPhotos((photosRes.data ?? []) as ServiceOrderPhoto[]);
    setLoading(false);
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleFiles = useCallback(
    async (files: FileList) => {
      if (!files || files.length === 0) return;
      setUploading(true);
      for (const file of Array.from(files)) {
        const ext = file.name.split('.').pop() ?? 'bin';
        const path = `${orderId}/${activeType}/${Date.now()}-${Math.random()
          .toString(36)
          .slice(2)}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('service-order-photos')
          .upload(path, file, { cacheControl: '3600', upsert: false });
        if (upErr) {
          toast.error(`Erro no upload: ${file.name}`, { description: upErr.message });
          continue;
        }
        const { data: urlData } = supabase.storage
          .from('service-order-photos')
          .getPublicUrl(path);
        const { error: dbErr } = await supabase
          .from('service_order_photos')
          .insert({
            service_order_id: orderId,
            storage_path: path,
            file_url: urlData.publicUrl,
            photo_type: activeType,
            media_type: 'foto',
            file_size: file.size,
            mime_type: file.type,
          });
        if (dbErr) {
          toast.error('Erro ao registrar foto', { description: dbErr.message });
        }
      }
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
      if (cameraRef.current) cameraRef.current.value = '';
      toast.success('Foto(s) enviada(s)');
      load();
    },
    [orderId, activeType, load]
  );

  async function handleDelete(photo: ServiceOrderPhoto) {
    const { error: stErr } = await supabase.storage
      .from('service-order-photos')
      .remove([photo.storage_path]);
    if (stErr) {
      toast.error('Erro ao remover', { description: stErr.message });
      return;
    }
    await supabase.from('service_order_photos').delete().eq('id', photo.id);
    toast.success('Foto removida');
    load();
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
        <div className="text-center">
          <X className="mx-auto mb-4 h-12 w-12 text-red-400" />
          <h1 className="text-xl font-semibold text-white">{error}</h1>
        </div>
      </div>
    );
  }

  const entradaFotos = photos.filter(
    (p) => p.photo_type === 'antes' || p.photo_type === 'recebimento'
  );
  const saidaFotos = photos.filter(
    (p) => p.photo_type === 'depois' || p.photo_type === 'entrega'
  );

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div>
            <h1 className="text-lg font-bold">OS {order?.number}</h1>
            <p className="text-xs text-slate-400">Envio de fotos</p>
          </div>
          <CheckCircle2 className="h-5 w-5 text-green-400" />
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6">
        {/* Type selector */}
        <div className="mb-6 flex gap-2 rounded-xl bg-slate-900 p-1">
          <button
            onClick={() => setActiveType('antes')}
            className={`flex-1 rounded-lg py-2.5 text-sm font-medium transition-colors ${
              activeType === 'antes'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Fotos de Entrada
          </button>
          <button
            onClick={() => setActiveType('depois')}
            className={`flex-1 rounded-lg py-2.5 text-sm font-medium transition-colors ${
              activeType === 'depois'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Fotos de Saída
          </button>
        </div>

        {/* Upload buttons */}
        <div className="mb-6 grid grid-cols-2 gap-3">
          <button
            onClick={() => cameraRef.current?.click()}
            disabled={uploading}
            className="flex flex-col items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 py-6 transition-colors hover:bg-slate-800 disabled:opacity-50"
          >
            {uploading ? (
              <Loader2 className="h-8 w-8 animate-spin text-blue-400" />
            ) : (
              <Camera className="h-8 w-8 text-blue-400" />
            )}
            <span className="text-sm font-medium">Tirar Foto</span>
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="flex flex-col items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 py-6 transition-colors hover:bg-slate-800 disabled:opacity-50"
          >
            <Upload className="h-8 w-8 text-blue-400" />
            <span className="text-sm font-medium">Escolher Arquivo</span>
          </button>
        </div>

        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => e.target.files && handleFiles(e.target.files)}
          className="hidden"
        />
        <input
          ref={fileRef}
          type="file"
          multiple
          accept="image/*"
          onChange={(e) => e.target.files && handleFiles(e.target.files)}
          className="hidden"
        />

        {/* Photos grid */}
        <PhotoGrid
          title="Fotos de Entrada"
          photos={entradaFotos}
          onDelete={handleDelete}
          onFullscreen={setFullscreen}
        />
        <div className="h-4" />
        <PhotoGrid
          title="Fotos de Saída"
          photos={saidaFotos}
          onDelete={handleDelete}
          onFullscreen={setFullscreen}
        />
      </main>

      {fullscreen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setFullscreen(null)}
        >
          <button className="absolute right-4 top-4 rounded-lg bg-white/10 p-2 text-white hover:bg-white/20">
            <X className="h-6 w-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={fullscreen.file_url ?? ''}
            alt="Foto"
            className="max-h-full max-w-full rounded-lg object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

function PhotoGrid({
  title,
  photos,
  onDelete,
  onFullscreen,
}: {
  title: string;
  photos: ServiceOrderPhoto[];
  onDelete: (p: ServiceOrderPhoto) => void;
  onFullscreen: (p: ServiceOrderPhoto) => void;
}) {
  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold text-slate-300">
        {title} ({photos.length})
      </h2>
      {photos.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-800 py-6 text-center text-sm text-slate-500">
          Nenhuma foto
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((photo) => (
            <div
              key={photo.id}
              className="group relative aspect-square overflow-hidden rounded-lg border border-slate-800"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo.file_url ?? ''}
                alt="Foto"
                className="h-full w-full cursor-zoom-in object-cover"
                loading="lazy"
                onClick={() => onFullscreen(photo)}
              />
              <button
                onClick={() => onDelete(photo)}
                className="absolute right-1 top-1 rounded bg-black/60 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-red-600"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
