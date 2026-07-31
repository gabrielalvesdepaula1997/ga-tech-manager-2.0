'use client';

import { useState, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase/client';
import type {
  ServiceOrder,
  ServiceOrderStatus,
  ServiceOrderWithRelations,
} from '@/lib/types';
import {
  kanbanColumns,
  serviceOrderStatusMeta,
  priorityMeta,
} from '@/lib/status';
import { formatCurrency, initials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface KanbanBoardProps {
  orders: ServiceOrderWithRelations[];
  onStatusChange: (id: string, status: ServiceOrderStatus) => void;
}

export function KanbanBoard({ orders, onStatusChange }: KanbanBoardProps) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<ServiceOrderStatus | null>(
    null
  );

  const grouped = useMemo(
    () =>
      kanbanColumns.reduce(
        (acc, col) => {
          acc[col] = orders.filter((o) => o.status === col);
          return acc;
        },
        {} as Record<ServiceOrderStatus, ServiceOrder[]>
      ),
    [orders]
  );

  const handleDrop = useCallback(
    async (status: ServiceOrderStatus) => {
      setDragOverCol(null);
      const id = dragId;
      setDragId(null);
      if (!id) return;
      const order = orders.find((o) => o.id === id);
      if (!order || order.status === status) return;

      onStatusChange(id, status);

      const patch: Partial<ServiceOrder> = { status };
      if (status === 'pronto' && !order.completed_at)
        patch.completed_at = new Date().toISOString();
      if (status === 'entregue' && !order.delivered_at)
        patch.delivered_at = new Date().toISOString();

      const { error } = await supabase
        .from('service_orders')
        .update(patch)
        .eq('id', id);
      if (error) {
        toast.error('Erro ao mover ordem', { description: error.message });
      } else {
        toast.success('Ordem movida', {
          description: `${order.number} → ${serviceOrderStatusMeta[status].label}`,
        });
      }
    },
    [dragId, orders, onStatusChange]
  );

  return (
    <div className="scrollbar-thin flex gap-3 overflow-x-auto pb-4">
      {kanbanColumns.map((col) => {
        const meta = serviceOrderStatusMeta[col];
        const items = grouped[col];
        const isOver = dragOverCol === col;
        return (
          <div
            key={col}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverCol(col);
            }}
            onDragLeave={() => setDragOverCol((c) => (c === col ? null : c))}
            onDrop={() => handleDrop(col)}
            className={cn(
              'flex w-[260px] shrink-0 flex-col rounded-xl border bg-card/30 transition-colors',
              isOver ? 'kanban-drop-active' : 'border-border/60'
            )}
          >
            <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-3">
              <div className="flex items-center gap-2">
                <span className={cn('h-2 w-2 rounded-full', meta.dot)} />
                <span className="text-sm font-medium text-foreground">
                  {meta.label}
                </span>
              </div>
              <Badge
                variant="secondary"
                className="h-5 min-w-5 justify-center px-1.5 text-[11px]"
              >
                {items.length}
              </Badge>
            </div>
            <div className="scrollbar-thin flex-1 space-y-2 overflow-y-auto p-2" style={{ maxHeight: '520px' }}>
              {items.length === 0 && (
                <div className="flex h-20 items-center justify-center rounded-lg border border-dashed border-border/40 text-xs text-muted-foreground/60">
                  Arraste aqui
                </div>
              )}
              {items.map((order) => {
                const clientName = (order as ServiceOrderWithRelations).client?.name ?? '—';
                const priority = priorityMeta[order.priority];
                return (
                  <Card
                    key={order.id}
                    draggable
                    onDragStart={() => setDragId(order.id)}
                    onDragEnd={() => {
                      setDragId(null);
                      setDragOverCol(null);
                    }}
                    className={cn(
                      'cursor-grab border-border/60 bg-card p-3 transition-all active:cursor-grabbing',
                      dragId === order.id && 'kanban-dragging',
                      'hover:border-primary/40 hover:shadow-md'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-primary">
                        {order.number}
                      </span>
                      <span
                        className={cn(
                          'text-[10px] font-semibold uppercase tracking-wide',
                          priority.color
                        )}
                      >
                        {priority.label}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-sm text-foreground">
                      {order.problem_reported || 'Sem descrição'}
                    </p>
                    {(order as ServiceOrderWithRelations).device && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {[
                          (order as ServiceOrderWithRelations).device?.type,
                          (order as ServiceOrderWithRelations).device?.brand,
                          (order as ServiceOrderWithRelations).device?.model,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/15 text-[9px] font-semibold text-primary">
                          {initials(clientName)}
                        </div>
                        <span className="max-w-[100px] truncate text-xs text-muted-foreground">
                          {clientName}
                        </span>
                      </div>
                      {order.total_cost > 0 && (
                        <span className="text-xs font-medium text-foreground">
                          {formatCurrency(order.total_cost)}
                        </span>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
