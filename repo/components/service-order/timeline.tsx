'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  History,
  CheckCircle2,
  Clock,
  Wrench,
  PackageCheck,
  AlertCircle,
  CircleDot,
  Package,
  MapPin,
  Image as ImageIcon,
  Video,
  FileAudio,
  ShieldCheck,
  DollarSign,
  User,
  TestTube,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import type { ServiceOrderHistory, ServiceOrder } from '@/lib/types';
import { serviceOrderStatusMeta } from '@/lib/status';
import { formatDateTime, formatDate, formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface TimelineProps {
  orderId: string;
  order: ServiceOrder;
}

interface UnifiedEntry {
  id: string;
  type: 'status' | 'location' | 'part' | 'media' | 'warranty' | 'revenue' | 'note';
  label: string;
  description?: string | null;
  date: string | null;
  actor?: string | null;
  icon: typeof Clock;
  color: string;
}

const fieldIconMap: Record<string, { icon: typeof Clock; color: string }> = {
  status: { icon: CircleDot, color: 'bg-primary/15 text-primary' },
  localizacao: { icon: MapPin, color: 'bg-info/15 text-info' },
  part: { icon: Package, color: 'bg-chart-4/15 text-chart-4' },
  media: { icon: ImageIcon, color: 'bg-chart-5/15 text-chart-5' },
  warranty: { icon: ShieldCheck, color: 'bg-success/15 text-success' },
  revenue: { icon: DollarSign, color: 'bg-success/15 text-success' },
  note: { icon: History, color: 'bg-muted text-muted-foreground' },
};

export function Timeline({ orderId, order }: TimelineProps) {
  const [history, setHistory] = useState<ServiceOrderHistory[]>([]);
  const [reservations, setReservations] = useState<ReservationLog[]>([]);
  const [photos, setPhotos] = useState<PhotoLog[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [histRes, resRes, photoRes] = await Promise.all([
      supabase
        .from('service_order_history')
        .select('*')
        .eq('service_order_id', orderId)
        .order('created_at', { ascending: false }),
      supabase
        .from('os_parts_reservations')
        .select('id, status, quantity, unit_cost, created_at, consumed_at, returned_at, cancelled_at, notes, inventory_item:inventory_items(name)')
        .eq('service_order_id', orderId)
        .order('created_at', { ascending: false }),
      supabase
        .from('service_order_photos')
        .select('id, media_type, photo_type, created_at, caption')
        .eq('service_order_id', orderId)
        .order('created_at', { ascending: false }),
    ]);

    setHistory((histRes.data ?? []) as ServiceOrderHistory[]);
    setReservations((resRes.data ?? []) as ReservationLog[]);
    setPhotos((photoRes.data ?? []) as PhotoLog[]);
    setLoading(false);
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  const meta = serviceOrderStatusMeta[order.status];

  // Build status milestones (static, from order dates)
  const milestones: UnifiedEntry[] = (
    [
      { id: 'm-received', type: 'status' as const, label: 'Ordem Recebida', date: order.received_at, icon: Clock, color: 'bg-slate-500/15 text-slate-300' },
      { id: 'm-approved', type: 'status' as const, label: 'Orçamento Aprovado', date: order.budget_approved_at, icon: CheckCircle2, color: 'bg-success/15 text-success' },
      { id: 'm-repair', type: 'status' as const, label: 'Em Reparo', description: order.service_description, date: order.approved_at, icon: Wrench, color: 'bg-primary/15 text-primary' },
      { id: 'm-tests', type: 'status' as const, label: 'Em Testes', date: order.status === 'em_testes' || order.status === 'pronto' || order.status === 'entregue' ? order.completed_at ?? order.updated_at : null, icon: TestTube, color: 'bg-chart-5/15 text-chart-5' },
      { id: 'm-completed', type: 'status' as const, label: 'Concluída', date: order.completed_at, icon: PackageCheck, color: 'bg-success/15 text-success' },
      { id: 'm-delivered', type: 'status' as const, label: 'Entregue', date: order.delivered_at, icon: CheckCircle2, color: 'bg-success/20 text-success' },
    ] satisfies UnifiedEntry[]
  ).filter((e) => e.date !== null && e.date !== undefined) as UnifiedEntry[];

  // Build dynamic entries from history
  const historyEntries: UnifiedEntry[] = history.map((h) => {
    const fieldMeta = fieldIconMap[h.field] ?? fieldIconMap.note;
    let label = h.field;
    let description: string | null = null;

    if (h.field === 'status') {
      label = 'Mudança de status';
      const oldMeta = serviceOrderStatusMeta[h.old_value as keyof typeof serviceOrderStatusMeta];
      const newMeta = serviceOrderStatusMeta[h.new_value as keyof typeof serviceOrderStatusMeta];
      description = `${oldMeta?.label ?? h.old_value} → ${newMeta?.label ?? h.new_value}`;
    } else if (h.field === 'localizacao') {
      label = 'Mudança de localização';
      description = `${h.old_value ?? '—'} → ${h.new_value ?? '—'}`;
    } else {
      description = h.new_value;
    }

    return {
      id: h.id,
      type: h.field as UnifiedEntry['type'],
      label,
      description,
      date: h.created_at,
      actor: h.actor,
      icon: fieldMeta.icon,
      color: fieldMeta.color,
    };
  });

  // Build reservation entries
  const reservationEntries: UnifiedEntry[] = reservations.flatMap((r) => {
    const itemName = (r.inventory_item as { name?: string } | null)?.name ?? 'Peça';
    const entries: UnifiedEntry[] = [];
    const baseIcon = Package;
    const baseColor = 'bg-chart-4/15 text-chart-4';

    entries.push({
      id: `res-${r.id}`,
      type: 'part',
      label: 'Peça reservada',
      description: `${itemName} (${r.quantity} un.)`,
      date: r.created_at,
      icon: baseIcon,
      color: baseColor,
    });
    if (r.consumed_at) {
      entries.push({
        id: `con-${r.id}`,
        type: 'part',
        label: 'Peça consumida',
        description: `${itemName} (${r.quantity} un.)`,
        date: r.consumed_at,
        icon: PackageCheck,
        color: 'bg-success/15 text-success',
      });
    }
    if (r.returned_at) {
      entries.push({
        id: `ret-${r.id}`,
        type: 'part',
        label: 'Peça devolvida',
        description: `${itemName} (${r.quantity} un.)`,
        date: r.returned_at,
        icon: Package,
        color: 'bg-info/15 text-info',
      });
    }
    if (r.cancelled_at) {
      entries.push({
        id: `can-${r.id}`,
        type: 'part',
        label: 'Reserva cancelada',
        description: `${itemName} (${r.quantity} un.)`,
        date: r.cancelled_at,
        icon: AlertCircle,
        color: 'bg-muted text-muted-foreground',
      });
    }
    return entries;
  });

  // Build photo entries
  const photoEntries: UnifiedEntry[] = photos.map((p) => {
    const icon = p.media_type === 'video' ? Video : p.media_type === 'audio' ? FileAudio : ImageIcon;
    return {
      id: `photo-${p.id}`,
      type: 'media',
      label:
        p.media_type === 'video'
          ? 'Vídeo adicionado'
          : p.media_type === 'audio'
            ? 'Áudio adicionado'
            : 'Foto adicionada',
      description: p.caption ?? labelPhotoGroup(p.photo_type),
      date: p.created_at,
      icon,
      color: 'bg-chart-5/15 text-chart-5',
    };
  });

  // Build warranty milestone from order data
  const warrantyEntries: UnifiedEntry[] = [];
  if (order.warranty_expires_at) {
    warrantyEntries.push({
      id: 'warranty-set',
      type: 'warranty',
      label: 'Garantia definida',
      description: `${order.warranty_months ?? 0} meses — válida até ${formatDate(order.warranty_expires_at)}`,
      date: order.warranty_expires_at,
      icon: ShieldCheck,
      color: 'bg-success/15 text-success',
    });
  }

  // Build revenue milestone from order data
  const revenueEntries: UnifiedEntry[] = [];
  if (order.delivered_at && order.total_cost > 0) {
    revenueEntries.push({
      id: 'revenue-gen',
      type: 'revenue',
      label: 'Receita gerada',
      description: formatCurrency(order.total_cost),
      date: order.delivered_at,
      icon: DollarSign,
      color: 'bg-success/15 text-success',
    });
  }

  // Merge and sort all dynamic entries chronologically (newest first)
  const allDynamic = [...historyEntries, ...reservationEntries, ...photoEntries, ...warrantyEntries, ...revenueEntries]
    .filter((e) => e.date !== null)
    .sort(
      (a, b) => new Date(b.date as string).getTime() - new Date(a.date as string).getTime()
    );

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader>
        <CardTitle className="text-base">Linha do Tempo</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Status milestones (visual flow) */}
        {milestones.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Nenhum marco registrado
          </p>
        ) : (
          <div className="relative space-y-5 before:absolute before:left-[15px] before:top-2 before:h-[calc(100%-1rem)] before:w-px before:bg-border/60">
            {milestones.map((entry) => {
              const Icon = entry.icon;
              return (
                <div key={entry.id} className="relative flex gap-4">
                  <div
                    className={cn(
                      'relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-card',
                      entry.color
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1 pt-1">
                    <p className="text-sm font-medium">{entry.label}</p>
                    {entry.description && (
                      <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">
                        {entry.description}
                      </p>
                    )}
                    <p className="mt-0.5 text-xs text-muted-foreground/70">
                      {entry.date ? formatDateTime(entry.date) : ''}
                    </p>
                  </div>
                </div>
              );
            })}
            {/* Current status indicator */}
            <div className="relative flex gap-4">
              <div
                className={cn(
                  'relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-card animate-pulse-ring',
                  meta.color
                )}
              >
                <CircleDot className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1 pt-1">
                <p className="text-sm font-medium">Status atual</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{meta.label}</p>
              </div>
            </div>
          </div>
        )}

        {/* Unified chronological history */}
        {loading ? (
          <p className="py-4 text-center text-sm text-muted-foreground">Carregando...</p>
        ) : allDynamic.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Nenhum evento registrado
          </p>
        ) : (
          <div className="border-t border-border/60 pt-4">
            <div className="mb-3 flex items-center gap-2">
              <History className="h-4 w-4 text-muted-foreground" />
              <h4 className="text-sm font-medium">Histórico completo</h4>
            </div>
            <div className="scrollbar-thin max-h-96 space-y-2 overflow-y-auto pr-1">
              {allDynamic.map((entry) => {
                const Icon = entry.icon;
                return (
                  <div
                    key={entry.id}
                    className="flex items-start gap-2.5 rounded-lg border border-border/40 bg-background/30 px-3 py-2.5"
                  >
                    <div
                      className={cn(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                        entry.color
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-foreground">{entry.label}</p>
                      {entry.description && (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {entry.description}
                        </p>
                      )}
                      <div className="mt-1 flex items-center gap-2 text-[10px] text-muted-foreground/70">
                        <span>{entry.date ? formatDateTime(entry.date) : ''}</span>
                        {entry.actor && (
                          <>
                            <span>·</span>
                            <span className="flex items-center gap-1">
                              <User className="h-2.5 w-2.5" /> {entry.actor}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface ReservationLog {
  id: string;
  status: string;
  quantity: number;
  unit_cost: number;
  created_at: string;
  consumed_at: string | null;
  returned_at: string | null;
  cancelled_at: string | null;
  notes: string | null;
  inventory_item: { name?: string } | null;
}

interface PhotoLog {
  id: string;
  media_type: string;
  photo_type: string;
  created_at: string;
  caption: string | null;
}

function labelPhotoGroup(type: string): string {
  const map: Record<string, string> = {
    recebimento: 'Recebimento',
    processo: 'Processo',
    entrega: 'Entrega',
    outros: 'Outros',
    antes: 'Antes',
    depois: 'Depois',
    diagnostico: 'Diagnóstico',
    video: 'Vídeo',
    audio: 'Áudio',
    outro: 'Outro',
  };
  return map[type] ?? type;
}
