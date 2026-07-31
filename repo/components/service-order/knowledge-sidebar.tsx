'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Library,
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
  ExternalLink,
  Download,
  ClipboardList,
  Search,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import type { KnowledgeItem } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';

const categoryIcons: Record<string, typeof FileText> = {
  procedimentos: ClipboardList,
  firmwares: Cpu,
  binarios: FileCode2,
  esquemas_eletricos: CircuitBoard,
  boardviews: Monitor,
  documentos: FileText,
  videos: Video,
  audios: Music,
  links: LinkIcon,
  defeitos_conhecidos: Bug,
  ferramentas: Wrench,
  notas_tecnicas: FileText,
};

const categoryLabels: Record<string, string> = {
  procedimentos: 'Procedimentos',
  firmwares: 'Firmwares',
  binarios: 'Binários',
  esquemas_eletricos: 'Esquemas Elétricos',
  boardviews: 'Boardviews',
  documentos: 'Documentos',
  videos: 'Vídeos',
  audios: 'Áudios',
  links: 'Links',
  defeitos_conhecidos: 'Defeitos Conhecidos',
  ferramentas: 'Ferramentas',
  notas_tecnicas: 'Notas Técnicas',
};

interface KnowledgeSidebarProps {
  deviceBrand?: string | null;
  deviceModel?: string | null;
  problemReported?: string | null;
}

export function KnowledgeSidebar({
  deviceBrand,
  deviceModel,
  problemReported,
}: KnowledgeSidebarProps) {
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [filtered, setFiltered] = useState<KnowledgeItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('knowledge_base')
        .select('*')
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(50);

      const all = (data ?? []) as KnowledgeItem[];
      setItems(all);

      // Auto-filter by brand/model if available
      const brand = deviceBrand?.toLowerCase().trim();
      const model = deviceModel?.toLowerCase().trim();
      if (brand || model) {
        const matched = all.filter((item) => {
          const itemBrand = item.brand?.toLowerCase().trim() ?? '';
          const itemModel = item.model?.toLowerCase().trim() ?? '';
          if (brand && itemBrand === brand) return true;
          if (model && itemModel === model) return true;
          if (brand && itemModel.includes(brand)) return true;
          if (model && itemModel.includes(model)) return true;
          return false;
        });
        setFiltered(matched.length > 0 ? matched : all);
      } else {
        setFiltered(all);
      }
      setLoading(false);
    }
    load();
  }, [deviceBrand, deviceModel, problemReported]);

  useEffect(() => {
    if (!search.trim()) {
      setFiltered(items);
      return;
    }
    const q = search.toLowerCase();
    setFiltered(
      items.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          (i.description?.toLowerCase().includes(q) ?? false) ||
          (i.tags?.some((t) => t.toLowerCase().includes(q)) ?? false)
      )
    );
  }, [search, items]);

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Library className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">Base de Conhecimento</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Filtrar documentos..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 pl-10 text-sm"
          />
        </div>

        <ScrollArea className="max-h-[400px] pr-3">
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-lg bg-muted/40" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-6 text-center text-sm text-muted-foreground">
              Nenhum documento encontrado.
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((item) => {
                const Icon = categoryIcons[item.category] ?? FileText;
                return (
                  <div
                    key={item.id}
                    className="group rounded-lg border border-border/40 bg-background/30 p-3 transition-colors hover:border-border hover:bg-accent"
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                        <Icon className="h-4 w-4 text-primary" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">
                          {item.title}
                        </p>
                        <div className="mt-1 flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className="text-[10px] font-normal"
                          >
                            {categoryLabels[item.category] ?? item.category}
                          </Badge>
                          {(item.brand || item.model) && (
                            <span className="text-[10px] text-muted-foreground">
                              {[item.brand, item.model].filter(Boolean).join(' · ')}
                            </span>
                          )}
                        </div>
                        {item.description && (
                          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                            {item.description}
                          </p>
                        )}
                        <div className="mt-2 flex items-center gap-3">
                          {item.item_type === 'link' && item.external_url ? (
                            <a
                              href={item.external_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
                            >
                              <ExternalLink className="h-3 w-3" /> Abrir
                            </a>
                          ) : item.file_url ? (
                            <a
                              href={item.file_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
                            >
                              <Download className="h-3 w-3" /> Baixar
                            </a>
                          ) : null}
                          <Link
                            href="/base-conhecimento"
                            className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                          >
                            Ver mais
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
