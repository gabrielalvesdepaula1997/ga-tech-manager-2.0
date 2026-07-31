'use client';

import { useState, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import {
  Upload,
  Trash2,
  ImageIcon,
  Loader2,
  X,
  Maximize2,
  Camera,
  LogIn,
  LogOut,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/lib/context/auth-context';
import type { ServiceOrderPhoto } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDateTime } from '@/lib/format';

interface MediaUploadProps {
  orderId: string;
  photos: ServiceOrderPhoto[];
  onRefresh: () => void;
}

const MAX_FILE_MB = 50;

type PhotoType = 'antes' | 'depois';

export function MediaUpload({ orderId, photos, onRefresh }: MediaUploadProps) {
  const { user } = useAuth();
  const [uploadingType, setUploadingType] = useState<PhotoType | null>(null);
  const [fullscreenPhoto, setFullscreenPhoto] = useState<ServiceOrderPhoto | null>(null);
  const entradaRef = useRef<HTMLInputElement>(null);
  const saidaRef = useRef<HTMLInputElement>(null);

  const entradaPhotos = photos.filter(
    (p) => p.photo_type === 'antes' || p.photo_type === 'recebimento'
  );
  const saidaPhotos = photos.filter(
    (p) => p.photo_type === 'depois' || p.photo_type === 'entrega'
  );
  const otherPhotos = photos.filter(
    (p) =>
      p.photo_type !== 'antes' &&
      p.photo_type !== 'depois' &&
      p.photo_type !== 'recebimento' &&
      p.photo_type !== 'entrega'
  );

  const handleFiles = useCallback(
    async (files: FileList, photoType: PhotoType) => {
      if (!files || files.length === 0) return;
      setUploadingType(photoType);

      for (const file of Array.from(files)) {
        if (file.size > MAX_FILE_MB * 1024 * 1024) {
          toast.error(`${file.name} excede ${MAX_FILE_MB}MB`);
          continue;
        }

        const ext = file.name.split('.').pop() ?? 'bin';
        const path = `${orderId}/${photoType}/${Date.now()}-${Math.random()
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
            photo_type: photoType,
            media_type: 'foto',
            file_size: file.size,
            mime_type: file.type,
          });

        if (dbErr) {
          toast.error(`Erro ao registrar: ${file.name}`, { description: dbErr.message });
        }
      }

      setUploadingType(null);
      if (entradaRef.current) entradaRef.current.value = '';
      if (saidaRef.current) saidaRef.current.value = '';
      onRefresh();
      toast.success('Upload concluído');
      logAudit({
        action: 'photo_upload',
        module: 'ordens',
        entity_type: 'service_order_photo',
        description: `Fotos de ${photoType === 'antes' ? 'entrada' : 'saída'} adicionadas`,
        user_id: user?.id,
        user_email: user?.email,
      });
    },
    [orderId, onRefresh, user]
  );

  async function handleDelete(photo: ServiceOrderPhoto) {
    const { error: stErr } = await supabase.storage
      .from('service-order-photos')
      .remove([photo.storage_path]);
    if (stErr) {
      toast.error('Erro ao remover arquivo', { description: stErr.message });
      return;
    }
    const { error: dbErr } = await supabase
      .from('service_order_photos')
      .delete()
      .eq('id', photo.id);
    if (dbErr) {
      toast.error('Erro ao remover registro', { description: dbErr.message });
      return;
    }
    toast.success('Foto removida');
    logAudit({
      action: 'photo_delete',
      module: 'ordens',
      entity_type: 'service_order_photo',
      description: 'Foto removida da OS',
    });
    onRefresh();
  }

  return (
    <>
      <Card className="border-border/60 bg-card/40">
        <CardHeader>
          <CardTitle className="text-base">Fotos da Ordem de Serviço</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <PhotoSection
            title="Fotos de Entrada"
            description="Como o aparelho chegou"
            icon={LogIn}
            photos={entradaPhotos}
            uploading={uploadingType === 'antes'}
            onUploadClick={() => entradaRef.current?.click()}
            onDelete={handleDelete}
            onFullscreen={setFullscreenPhoto}
          />
          <input
            ref={entradaRef}
            type="file"
            multiple
            accept="image/*"
            onChange={(e) => e.target.files && handleFiles(e.target.files, 'antes')}
            className="hidden"
          />

          <div className="border-t border-border/40" />

          <PhotoSection
            title="Fotos de Saída"
            description="Como o aparelho foi entregue"
            icon={LogOut}
            photos={saidaPhotos}
            uploading={uploadingType === 'depois'}
            onUploadClick={() => saidaRef.current?.click()}
            onDelete={handleDelete}
            onFullscreen={setFullscreenPhoto}
          />
          <input
            ref={saidaRef}
            type="file"
            multiple
            accept="image/*"
            onChange={(e) => e.target.files && handleFiles(e.target.files, 'depois')}
            className="hidden"
          />

          {otherPhotos.length > 0 && (
            <>
              <div className="border-t border-border/40" />
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <ImageIcon className="h-4 w-4 text-muted-foreground" />
                  <h4 className="text-sm font-medium">Outras Mídias</h4>
                  <span className="text-xs text-muted-foreground">({otherPhotos.length})</span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {otherPhotos.map((photo) => (
                    <PhotoCard
                      key={photo.id}
                      photo={photo}
                      onDelete={handleDelete}
                      onFullscreen={setFullscreenPhoto}
                    />
                  ))}
                </div>
              </div>
            </>
          )}

          {photos.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Nenhuma foto anexada a esta ordem
            </p>
          )}
        </CardContent>
      </Card>

      {fullscreenPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setFullscreenPhoto(null)}
        >
          <button
            className="absolute right-4 top-4 rounded-lg bg-white/10 p-2 text-white transition-colors hover:bg-white/20"
            onClick={() => setFullscreenPhoto(null)}
          >
            <X className="h-6 w-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={fullscreenPhoto.file_url ?? ''}
            alt={fullscreenPhoto.caption ?? 'Foto da OS'}
            className="max-h-full max-w-full rounded-lg object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}

function PhotoSection({
  title,
  description,
  icon: Icon,
  photos,
  uploading,
  onUploadClick,
  onDelete,
  onFullscreen,
}: {
  title: string;
  description: string;
  icon: typeof LogIn;
  photos: ServiceOrderPhoto[];
  uploading: boolean;
  onUploadClick: () => void;
  onDelete: (p: ServiceOrderPhoto) => void;
  onFullscreen: (p: ServiceOrderPhoto) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-primary" />
          <div>
            <h4 className="text-sm font-medium">{title}</h4>
            <p className="text-xs text-muted-foreground">{description}</p>
          </div>
          {photos.length > 0 && (
            <span className="ml-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
              {photos.length}
            </span>
          )}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-2"
          disabled={uploading}
          onClick={onUploadClick}
        >
          {uploading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Camera className="h-4 w-4" />
          )}
          Adicionar
        </Button>
      </div>

      {photos.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {photos.map((photo) => (
            <PhotoCard
              key={photo.id}
              photo={photo}
              onDelete={onDelete}
              onFullscreen={onFullscreen}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border/40 py-6 text-center">
          <Upload className="mb-2 h-6 w-6 text-muted-foreground/40" />
          <p className="text-xs text-muted-foreground">
            Nenhuma foto. Clique em &quot;Adicionar&quot;.
          </p>
        </div>
      )}
    </div>
  );
}

function PhotoCard({
  photo,
  onDelete,
  onFullscreen,
}: {
  photo: ServiceOrderPhoto;
  onDelete: (p: ServiceOrderPhoto) => void;
  onFullscreen: (p: ServiceOrderPhoto) => void;
}) {
  return (
    <div className="group relative aspect-square overflow-hidden rounded-lg border border-border/60">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photo.file_url ?? ''}
        alt={photo.caption ?? 'Foto da OS'}
        className="h-full w-full cursor-zoom-in object-cover transition-transform group-hover:scale-105"
        loading="lazy"
        onClick={() => onFullscreen(photo)}
      />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 py-1.5">
        <div className="text-[10px] text-white/90">
          {photo.created_at ? formatDateTime(photo.created_at) : ''}
        </div>
      </div>
      <div className="absolute right-1.5 top-1.5 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
        <button
          onClick={() => onFullscreen(photo)}
          className="rounded bg-black/60 p-1 text-white transition-colors hover:bg-black/80"
        >
          <Maximize2 className="h-3 w-3" />
        </button>
        <button
          onClick={() => onDelete(photo)}
          className="rounded bg-black/60 p-1 text-white transition-colors hover:bg-destructive/80"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
