'use client';

import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { toast } from 'sonner';
import {
  Library,
  Plus,
  Search,
  Pencil,
  Trash2,
  Star,
  StarOff,
  FileText,
  Video,
  Music,
  Link as LinkIcon,
  FileCode2,
  CircuitBoard,
  Wrench,
  Bug,
  Cpu,
  Monitor,
  Download,
  ExternalLink,
  Loader2,
  Upload,
  X,
  FileArchive,
  Image as ImageIcon,
  ClipboardList,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { useAuth } from '@/lib/context/auth-context';
import type {
  KnowledgeItem,
  KnowledgeCategory,
  KnowledgeItemType,
} from '@/lib/types';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import { EmptyState } from '@/components/shared/empty-state';
import { LoadingState, ErrorState } from '@/components/shared/states';

const CATEGORIES: { value: KnowledgeCategory; label: string; icon: typeof FileText }[] = [
  { value: 'procedimentos', label: 'Procedimentos', icon: ClipboardList },
  { value: 'firmwares', label: 'Firmwares', icon: Cpu },
  { value: 'binarios', label: 'Binários', icon: FileCode2 },
  { value: 'esquemas_eletricos', label: 'Esquemas Elétricos', icon: CircuitBoard },
  { value: 'boardviews', label: 'Boardviews', icon: Monitor },
  { value: 'documentos', label: 'Documentos', icon: FileText },
  { value: 'videos', label: 'Vídeos', icon: Video },
  { value: 'audios', label: 'Áudios', icon: Music },
  { value: 'links', label: 'Links', icon: LinkIcon },
  { value: 'defeitos_conhecidos', label: 'Defeitos Conhecidos', icon: Bug },
  { value: 'ferramentas', label: 'Ferramentas', icon: Wrench },
  { value: 'notas_tecnicas', label: 'Notas Técnicas', icon: FileText },
];

const categoryLabels: Record<string, string> = Object.fromEntries(
  CATEGORIES.map((c) => [c.value, c.label])
);

const ACCEPTED_FILE_TYPES = '.pdf,.docx,.xlsx,.png,.jpg,.webp,.mp4,.mp3,.zip,.rar';
const STORAGE_BUCKET = 'knowledge-base';

function categoryIcon(category: string): typeof FileText {
  return CATEGORIES.find((c) => c.value === category)?.icon ?? FileText;
}

function formatFileSize(bytes: number | null): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

interface FormState {
  title: string;
  category: KnowledgeCategory;
  brand: string;
  model: string;
  tags: string;
  description: string;
  notes: string;
  item_type: KnowledgeItemType;
  external_url: string;
}

const emptyForm: FormState = {
  title: '',
  category: 'procedimentos',
  brand: '',
  model: '',
  tags: '',
  description: '',
  notes: '',
  item_type: 'arquivo',
  external_url: '',
};

export default function BaseConhecimentoPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [modelFilter, setModelFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [favFilter, setFavFilter] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<KnowledgeItem | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [existingFile, setExistingFile] = useState<{
    file_name: string | null;
    file_url: string | null;
  } | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('knowledge_base')
      .select('*')
      .is('deleted_at', null)
      .order('created_at', { ascending: false });
    if (error) setError(error.message);
    else {
      setItems((data ?? []) as KnowledgeItem[]);
      setError(null);
    }

    const { data: favs, error: favError } = await supabase
      .from('knowledge_favorites')
      .select('knowledge_base_id');
    if (favError) console.error('Erro ao carregar favoritos:', favError.message);
    if (favs) {
      setFavorites(new Set(favs.map((f: { knowledge_base_id: string }) => f.knowledge_base_id)));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const brands = useMemo(
    () => Array.from(new Set(items.map((i) => i.brand).filter(Boolean))) as string[],
    [items]
  );
  const models = useMemo(
    () => Array.from(new Set(items.map((i) => i.model).filter(Boolean))) as string[],
    [items]
  );
  const allTags = useMemo(
    () => Array.from(new Set(items.flatMap((i) => i.tags ?? []))),
    [items]
  );

  const filtered = useMemo(
    () =>
      items.filter((i) => {
        const q = search.toLowerCase();
        const matchesSearch =
          i.title.toLowerCase().includes(q) ||
          (i.description?.toLowerCase().includes(q) ?? false) ||
          (i.notes?.toLowerCase().includes(q) ?? false) ||
          (i.tags?.some((t) => t.toLowerCase().includes(q)) ?? false);
        const matchesCategory = categoryFilter === 'all' || i.category === categoryFilter;
        const matchesBrand = brandFilter === 'all' || i.brand === brandFilter;
        const matchesModel = modelFilter === 'all' || i.model === modelFilter;
        const matchesTag = tagFilter === 'all' || (i.tags?.includes(tagFilter) ?? false);
        const matchesFav = !favFilter || favorites.has(i.id);
        return matchesSearch && matchesCategory && matchesBrand && matchesModel && matchesTag && matchesFav;
      }),
    [items, search, categoryFilter, brandFilter, modelFilter, tagFilter, favFilter, favorites]
  );

  const stats = useMemo(
    () => ({
      total: items.length,
      links: items.filter((i) => i.item_type === 'link').length,
      firmwares: items.filter((i) => i.category === 'firmwares').length,
      procedimentos: items.filter((i) => i.category === 'procedimentos').length,
      favoritos: favorites.size,
    }),
    [items, favorites]
  );

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setSelectedFile(null);
    setExistingFile(null);
    setDialogOpen(true);
  }

  function openEdit(item: KnowledgeItem) {
    setEditing(item);
    setForm({
      title: item.title,
      category: item.category,
      brand: item.brand ?? '',
      model: item.model ?? '',
      tags: (item.tags ?? []).join(', '),
      description: item.description ?? '',
      notes: item.notes ?? '',
      item_type: item.item_type,
      external_url: item.external_url ?? '',
    });
    setSelectedFile(null);
    setExistingFile({
      file_name: item.file_name,
      file_url: item.file_url,
    });
    setDialogOpen(true);
  }

  async function handleFileUpload(file: File): Promise<string | null> {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const filePath = `${user?.id ?? 'unknown'}/${fileName}`;
    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(filePath, file, { upsert: true });
    if (uploadError) {
      toast.error('Erro ao enviar arquivo', { description: uploadError.message });
      return null;
    }
    const { data: urlData } = supabase.storage
      .from(STORAGE_BUCKET)
      .getPublicUrl(filePath);
    return filePath;
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) return;
    if (form.item_type === 'link' && !form.external_url.trim()) {
      toast.error('Informe a URL do link');
      return;
    }
    setSaving(true);

    const tagsArray = form.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    let filePath: string | null = null;
    let fileUrl: string | null = null;
    let fileName: string | null = null;
    let fileSize: number | null = null;
    let fileType: string | null = null;

    if (form.item_type === 'arquivo' && selectedFile) {
      filePath = await handleFileUpload(selectedFile);
      if (!filePath) {
        setSaving(false);
        return;
      }
      const { data: urlData } = supabase.storage
        .from(STORAGE_BUCKET)
        .getPublicUrl(filePath);
      fileUrl = urlData.publicUrl;
      fileName = selectedFile.name;
      fileSize = selectedFile.size;
      fileType = selectedFile.type;
    } else if (editing && form.item_type === 'arquivo') {
      filePath = editing.file_path;
      fileUrl = editing.file_url;
      fileName = editing.file_name;
      fileSize = editing.file_size;
      fileType = editing.file_type;
    }

    const payload = {
      title: form.title.trim(),
      category: form.category,
      brand: form.brand.trim() || null,
      model: form.model.trim() || null,
      tags: tagsArray.length > 0 ? tagsArray : null,
      description: form.description.trim() || null,
      notes: form.notes.trim() || null,
      item_type: form.item_type,
      file_path: filePath,
      file_url: fileUrl,
      file_name: fileName,
      file_size: fileSize,
      file_type: fileType,
      external_url:
        form.item_type === 'link' ? form.external_url.trim() : null,
    };

    if (editing) {
      const { error } = await supabase
        .from('knowledge_base')
        .update(payload)
        .eq('id', editing.id);
      if (error) {
        toast.error('Erro ao atualizar', { description: error.message });
      } else {
        toast.success('Item atualizado');
      }
    } else {
      const { error } = await supabase.from('knowledge_base').insert(payload);
      if (error) {
        toast.error('Erro ao criar', { description: error.message });
      } else {
        toast.success('Item criado');
      }
    }
    setSaving(false);
    setDialogOpen(false);
    setSelectedFile(null);
    load();
  }

  async function handleDelete() {
    if (!deleteId) return;
    const { error } = await supabase
      .from('knowledge_base')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', deleteId);
    if (error) {
      toast.error('Erro ao excluir', { description: error.message });
    } else {
      toast.success('Item excluído');
    }
    setDeleteId(null);
    load();
  }

  async function toggleFavorite(itemId: string) {
    if (favorites.has(itemId)) {
      await supabase
        .from('knowledge_favorites')
        .delete()
        .eq('knowledge_base_id', itemId);
      setFavorites((prev) => {
        const next = new Set(prev);
        next.delete(itemId);
        return next;
      });
    } else {
      await supabase.from('knowledge_favorites').insert({
        knowledge_base_id: itemId,
      });
      setFavorites((prev) => new Set(prev).add(itemId));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Base de Conhecimento"
        description="Repositório técnico de procedimentos, firmwares, esquemas e documentos"
        actions={
          <Button onClick={openCreate} className="gap-2">
            <Plus className="h-4 w-4" /> Novo Item
          </Button>
        }
      />

      {/* Dashboard stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: 'Documentos', value: stats.total, icon: FileText },
          { label: 'Links', value: stats.links, icon: LinkIcon },
          { label: 'Firmwares', value: stats.firmwares, icon: Cpu },
          { label: 'Procedimentos', value: stats.procedimentos, icon: ClipboardList },
          { label: 'Favoritos', value: stats.favoritos, icon: Star },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <Card
              key={stat.label}
              className="border-border/60 bg-card/40 p-4"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                  <Icon className="h-5 w-5 text-primary" />
                </div>
                <div className="min-w-0">
                  <p className="text-2xl font-bold tabular-nums text-foreground">
                    {stat.value}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {stat.label}
                  </p>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Search & filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por título, descrição, tags..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-full lg:w-[180px]">
            <SelectValue placeholder="Categoria" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as categorias</SelectItem>
            {CATEGORIES.map((c) => (
              <SelectItem key={c.value} value={c.value}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={brandFilter} onValueChange={setBrandFilter}>
          <SelectTrigger className="w-full lg:w-[160px]">
            <SelectValue placeholder="Marca" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as marcas</SelectItem>
            {brands.map((b) => (
              <SelectItem key={b} value={b}>
                {b}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={modelFilter} onValueChange={setModelFilter}>
          <SelectTrigger className="w-full lg:w-[160px]">
            <SelectValue placeholder="Modelo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os modelos</SelectItem>
            {models.map((m) => (
              <SelectItem key={m} value={m}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={tagFilter} onValueChange={setTagFilter}>
          <SelectTrigger className="w-full lg:w-[160px]">
            <SelectValue placeholder="Tag" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as tags</SelectItem>
            {allTags.map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant={favFilter ? 'default' : 'outline'}
          onClick={() => setFavFilter((v) => !v)}
          className="gap-2"
        >
          <Star className={cn('h-4 w-4', favFilter && 'fill-current')} />
          Favoritos
        </Button>
      </div>

      {/* Content grid */}
      {error ? (
        <ErrorState message={error} />
      ) : loading ? (
        <LoadingState label="Carregando base de conhecimento..." />
      ) : filtered.length === 0 ? (
        <Card className="border-border/60 bg-card/40">
          <EmptyState
            icon={Library}
            title={
              search || categoryFilter !== 'all' || favFilter
                ? 'Nenhum item encontrado'
                : 'Base de Conhecimento vazia'
            }
            description={
              search || categoryFilter !== 'all' || favFilter
                ? 'Tente outros filtros de busca.'
                : 'Adicione seu primeiro documento, procedimento ou firmware.'
            }
            action={
              !search &&
              categoryFilter === 'all' &&
              !favFilter && (
                <Button onClick={openCreate} className="gap-2">
                  <Plus className="h-4 w-4" /> Adicionar item
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((item) => {
            const Icon = categoryIcon(item.category);
            const isFav = favorites.has(item.id);
            return (
              <Card
                key={item.id}
                className="group relative flex flex-col border-border/60 bg-card/40 p-4 transition-all hover:border-border hover:shadow-md"
              >
                {/* Favorite toggle */}
                <button
                  onClick={() => toggleFavorite(item.id)}
                  className="absolute right-3 top-3 text-muted-foreground/50 transition-colors hover:text-warning"
                  title={isFav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                >
                  {isFav ? (
                    <Star className="h-4 w-4 fill-warning text-warning" />
                  ) : (
                    <StarOff className="h-4 w-4" />
                  )}
                </button>

                {/* Icon + category */}
                <div className="mb-3 flex items-center gap-2.5 pr-7">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                    <Icon className="h-5 w-5 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <Badge variant="outline" className="font-normal">
                      {categoryLabels[item.category]}
                    </Badge>
                  </div>
                </div>

                {/* Title */}
                <h3 className="mb-1 line-clamp-2 font-medium text-foreground">
                  {item.title}
                </h3>

                {/* Description */}
                {item.description && (
                  <p className="mb-2 line-clamp-2 text-sm text-muted-foreground">
                    {item.description}
                  </p>
                )}

                {/* Brand / Model */}
                {(item.brand || item.model) && (
                  <p className="mb-2 text-xs text-muted-foreground">
                    {[item.brand, item.model].filter(Boolean).join(' · ')}
                  </p>
                )}

                {/* Tags */}
                {item.tags && item.tags.length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-1">
                    {item.tags.slice(0, 4).map((tag) => (
                      <Badge
                        key={tag}
                        variant="secondary"
                        className="text-[10px] font-normal"
                      >
                        {tag}
                      </Badge>
                    ))}
                  </div>
                )}

                {/* File/Link info */}
                <div className="mt-auto space-y-2">
                  {item.item_type === 'link' ? (
                    <a
                      href={item.external_url ?? '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-xs font-medium text-primary transition-colors hover:text-primary-hover"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Abrir link
                    </a>
                  ) : item.file_url ? (
                    <a
                      href={item.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-xs font-medium text-primary transition-colors hover:text-primary-hover"
                    >
                      <Download className="h-3 w-3" />
                      {item.file_name ?? 'Baixar arquivo'}
                    </a>
                  ) : null}

                  {item.file_size != null && (
                    <p className="text-[10px] text-muted-foreground/70">
                      {formatFileSize(item.file_size)}
                    </p>
                  )}

                  <p className="text-[10px] text-muted-foreground/70">
                    {formatDateTime(item.created_at)}
                  </p>
                </div>

                {/* Action buttons */}
                <div className="flex gap-1 border-t border-border/40 pt-2 opacity-0 transition-opacity group-hover:opacity-100">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => openEdit(item)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-destructive hover:text-destructive"
                    onClick={() => setDeleteId(item.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create/Edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Editar Item' : 'Novo Item'}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? 'Atualize as informações do item da base de conhecimento.'
                : 'Adicione um novo documento, arquivo ou link à base de conhecimento.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            {/* Item type toggle */}
            <div className="flex gap-2">
              <Button
                type="button"
                variant={form.item_type === 'arquivo' ? 'default' : 'outline'}
                onClick={() => setForm({ ...form, item_type: 'arquivo' })}
                className="flex-1 gap-2"
              >
                <Upload className="h-4 w-4" />
                Arquivo
              </Button>
              <Button
                type="button"
                variant={form.item_type === 'link' ? 'default' : 'outline'}
                onClick={() => setForm({ ...form, item_type: 'link' })}
                className="flex-1 gap-2"
              >
                <LinkIcon className="h-4 w-4" />
                Link Externo
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="title">Título *</Label>
                <Input
                  id="title"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Ex: Procedimento de troca de tela iPhone 13"
                />
              </div>
              <div className="space-y-2">
                <Label>Categoria *</Label>
                <Select
                  value={form.category}
                  onValueChange={(v) =>
                    setForm({ ...form, category: v as KnowledgeCategory })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="brand">Marca</Label>
                <Input
                  id="brand"
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  placeholder="Ex: Apple"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="model">Modelo</Label>
                <Input
                  id="model"
                  value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                  placeholder="Ex: iPhone 13 Pro"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tags">Tags</Label>
                <Input
                  id="tags"
                  value={form.tags}
                  onChange={(e) => setForm({ ...form, tags: e.target.value })}
                  placeholder="Ex: tela, oled, substituição"
                />
                <p className="text-xs text-muted-foreground">
                  Separe as tags por vírgula.
                </p>
              </div>
            </div>

            {/* File upload or link URL */}
            {form.item_type === 'arquivo' ? (
              <div className="space-y-2">
                <Label>Arquivo</Label>
                {existingFile && !selectedFile ? (
                  <div className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/20 p-3">
                    <FileArchive className="h-8 w-8 shrink-0 text-primary" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {existingFile.file_name ?? 'Arquivo atual'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Arquivo já enviado. Selecione um novo para substituir.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() => {
                        setExistingFile(null);
                      }}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : selectedFile ? (
                  <div className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/20 p-3">
                    <FileArchive className="h-8 w-8 shrink-0 text-primary" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {selectedFile.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatFileSize(selectedFile.size)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() => setSelectedFile(null)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-border/60 bg-muted/20 p-6 transition-colors hover:border-primary/40 hover:bg-primary/5"
                  >
                    <Upload className="h-8 w-8 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">
                      Clique para selecionar um arquivo
                    </p>
                    <p className="text-xs text-muted-foreground/70">
                      PDF, DOCX, XLSX, PNG, JPG, WEBP, MP4, MP3, ZIP, RAR
                    </p>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPTED_FILE_TYPES}
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setSelectedFile(file);
                  }}
                />
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="external_url">URL do link *</Label>
                <Input
                  id="external_url"
                  type="url"
                  required={form.item_type === 'link'}
                  value={form.external_url}
                  onChange={(e) =>
                    setForm({ ...form, external_url: e.target.value })
                  }
                  placeholder="https://exemplo.com/procedimento"
                />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="description">Descrição</Label>
              <Textarea
                id="description"
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Descrição detalhada do conteúdo..."
                rows={3}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="notes">Observações</Label>
              <Textarea
                id="notes"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Observações técnicas, alertas, referências..."
                rows={2}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving || uploading}>
                {saving ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                {editing ? 'Salvar' : 'Criar item'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <AlertDialog
        open={!!deleteId}
        onOpenChange={(o) => !o && setDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir item?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O item será removido
              permanentemente da base de conhecimento.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
