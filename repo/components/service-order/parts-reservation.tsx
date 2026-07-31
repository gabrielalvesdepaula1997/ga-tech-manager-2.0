'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import {
  Search,
  Package,
  Plus,
  Check,
  RotateCcw,
  X,
  MapPin,
  Loader2,
  PackageCheck,
  Layers,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { useAuth } from '@/lib/context/auth-context';
import { logAudit } from '@/lib/audit';
import type {
  InventoryItem,
  OsPartReservationWithItem,
  ReservationStatus,
  PartCondition,
  TestStatus,
} from '@/lib/types';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState } from '@/components/shared/empty-state';

const conditionLabels: Record<PartCondition, string> = {
  nova: 'Nova',
  seminova: 'Seminova',
  usada: 'Usada',
  recondicionada: 'Recondicionada',
};

const testStatusLabels: Record<TestStatus, string> = {
  nao_testada: 'Não testada',
  testada: 'Testada',
  aguardando_teste: 'Aguardando teste',
  defeituosa: 'Defeituosa',
};

const reservationStatusMeta: Record<
  ReservationStatus,
  { label: string; color: string }
> = {
  reservada: { label: 'Reservada', color: 'border-info/30 bg-info/10 text-info' },
  consumida: { label: 'Consumida', color: 'border-success/30 bg-success/10 text-success' },
  devolvida: { label: 'Devolvida', color: 'border-chart-4/30 bg-chart-4/10 text-chart-4' },
  cancelada: { label: 'Cancelada', color: 'border-muted-foreground/30 bg-muted/30 text-muted-foreground' },
};

function buildLocationString(item: Pick<
  InventoryItem,
  'loc_deposito' | 'loc_armario' | 'loc_gaveta' | 'loc_prateleira' | 'loc_posicao' | 'location'
>): string | null {
  const parts = [
    item.loc_deposito,
    item.loc_armario,
    item.loc_gaveta,
    item.loc_prateleira,
    item.loc_posicao,
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(' · ');
  return item.location ?? null;
}

interface PartsReservationProps {
  orderId: string;
  order: {
    id: string;
    number: string;
    labor_cost: number;
    parts_cost: number;
    total_cost: number;
    parts_auto_cost: number;
  };
  deviceBrand?: string | null;
  deviceModel?: string | null;
  onCostsChange: (partsCost: number) => void;
  onRefresh: () => void;
}

export function PartsReservation({
  orderId,
  order,
  deviceBrand,
  deviceModel,
  onCostsChange,
  onRefresh,
}: PartsReservationProps) {
  const { user, isOwner } = useAuth();
  const [reservations, setReservations] = useState<OsPartReservationWithItem[]>([]);
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<InventoryItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState('1');
  const [showSearch, setShowSearch] = useState(false);

  const loadReservations = useCallback(async () => {
    const { data } = await supabase
      .from('os_parts_reservations')
      .select(
        '*, inventory_item:inventory_items(id,sku,name,quantity,unit_cost,location,part_condition,test_status,compatibility,loc_deposito,loc_armario,loc_gaveta,loc_prateleira,loc_posicao,technical_notes)'
      )
      .eq('service_order_id', orderId)
      .order('created_at', { ascending: false });
    setReservations((data ?? []) as OsPartReservationWithItem[]);
    setLoading(false);
  }, [orderId]);

  useEffect(() => {
    loadReservations();
  }, [loadReservations]);

  // Auto-cost: sum of consumed reservations' unit_cost * quantity
  const consumedPartsCost = reservations
    .filter((r) => r.status === 'consumida')
    .reduce((sum, r) => sum + Number(r.unit_cost) * r.quantity, 0);

  useEffect(() => {
    onCostsChange(consumedPartsCost);
  }, [consumedPartsCost, onCostsChange]);

  async function handleSearch(value: string) {
    setSearch(value);
    if (value.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    const q = value.trim().toLowerCase();
    const { data } = await supabase
      .from('inventory_items')
      .select('*')
      .is('deleted_at', null)
      .order('name', { ascending: true });

    if (data) {
      const filtered = (data as InventoryItem[]).filter((item) => {
        return (
          item.name.toLowerCase().includes(q) ||
          item.sku.toLowerCase().includes(q) ||
          (item.compatibility?.toLowerCase().includes(q) ?? false) ||
          (item.technical_notes?.toLowerCase().includes(q) ?? false) ||
          (item.loc_deposito?.toLowerCase().includes(q) ?? false) ||
          (item.loc_armario?.toLowerCase().includes(q) ?? false)
        );
      });
      setSearchResults(filtered.slice(0, 20));
    }
    setSearching(false);
  }

  async function handleReserve() {
    if (!selectedItemId || !quantity) return;
    const qty = Number(quantity);
    if (qty <= 0) {
      toast.error('Quantidade inválida');
      return;
    }

    const item = searchResults.find((i) => i.id === selectedItemId);
    if (!item) return;

    // Check if there's enough available (quantity minus active reservations from other OS)
    const activeRes = reservations
      .filter((r) => r.inventory_item_id === item.id && (r.status === 'reservada' || r.status === 'consumida'))
      .reduce((sum, r) => sum + r.quantity, 0);
    const available = item.quantity - activeRes;
    if (qty > available) {
      toast.error('Quantidade indisponível', {
        description: `Disponível: ${available} unidades.`,
      });
      return;
    }

    const { error } = await supabase.from('os_parts_reservations').insert({
      service_order_id: orderId,
      inventory_item_id: item.id,
      quantity: qty,
      status: 'reservada',
      unit_cost: Number(item.unit_cost) || 0,
    });

    if (error) {
      toast.error('Erro ao reservar', { description: error.message });
      return;
    }

    await logAudit({
      action: 'reserva',
      module: 'ordens',
      description: `Peça "${item.name}" reservada para OS ${order.number}`,
      entity_type: 'os_parts_reservations',
      entity_id: item.id,
      metadata: { quantity: qty, inventory_item: item.sku },
      user_id: user?.id,
      user_email: user?.email,
    });

    toast.success('Peça reservada');
    setSelectedItemId(null);
    setQuantity('1');
    setSearch('');
    setSearchResults([]);
    setShowSearch(false);
    loadReservations();
    onRefresh();
  }

  async function handleStatusChange(
    reservationId: string,
    newStatus: ReservationStatus,
    itemName: string
  ) {
    const updates: Record<string, unknown> = { status: newStatus };
    const now = new Date().toISOString();
    if (newStatus === 'consumida') updates.consumed_at = now;
    if (newStatus === 'devolvida') updates.returned_at = now;
    if (newStatus === 'cancelada') updates.cancelled_at = now;

    const { error } = await supabase
      .from('os_parts_reservations')
      .update(updates)
      .eq('id', reservationId);

    if (error) {
      toast.error('Erro ao atualizar reserva', { description: error.message });
      return;
    }

    // If consuming: decrement inventory and log history
    if (newStatus === 'consumida') {
      const res = reservations.find((r) => r.id === reservationId);
      if (res?.inventory_item_id) {
        const item = res.inventory_item;
        const newQty = Math.max(0, (item?.quantity ?? 0) - res.quantity);
        await supabase
          .from('inventory_items')
          .update({ quantity: newQty })
          .eq('id', res.inventory_item_id);
        await supabase.from('inventory_history').insert({
          inventory_item_id: res.inventory_item_id,
          action: 'uso_os',
          user_id: user?.id ?? null,
          user_email: user?.email ?? null,
          description: `Consumida em OS ${order.number} (${res.quantity} un.)`,
        });
      }
    }

    // If returning or cancelling from 'reservada': no inventory change needed
    // If returning from 'consumida': restore inventory
    if (newStatus === 'devolvida') {
      const res = reservations.find((r) => r.id === reservationId);
      if (res?.inventory_item_id && res.status === 'consumida') {
        const item = res.inventory_item;
        const restoredQty = (item?.quantity ?? 0) + res.quantity;
        await supabase
          .from('inventory_items')
          .update({ quantity: restoredQty })
          .eq('id', res.inventory_item_id);
        await supabase.from('inventory_history').insert({
          inventory_item_id: res.inventory_item_id,
          action: 'entrada',
          user_id: user?.id ?? null,
          user_email: user?.email ?? null,
          description: `Devolvida da OS ${order.number} (${res.quantity} un.)`,
        });
      }
    }

    await logAudit({
      action: newStatus,
      module: 'ordens',
      description: `Peça "${itemName}" ${reservationStatusMeta[newStatus].label.toLowerCase()} na OS ${order.number}`,
      entity_type: 'os_parts_reservations',
      entity_id: reservationId,
      user_id: user?.id,
      user_email: user?.email,
    });

    toast.success(`Peça ${reservationStatusMeta[newStatus].label.toLowerCase()}`);
    loadReservations();
    onRefresh();
  }

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader className="flex flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <Package className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">Peças Utilizadas</CardTitle>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="gap-2"
          onClick={() => setShowSearch((v) => !v)}
        >
          <Plus className="h-4 w-4" /> Reservar Peça
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Search panel */}
        {showSearch && (
          <div className="space-y-3 rounded-lg border border-border/60 bg-muted/20 p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar por nome, SKU, compatibilidade, localização..."
                value={search}
                onChange={(e) => handleSearch(e.target.value)}
                className="pl-10"
                autoFocus
              />
            </div>

            {searching && (
              <div className="flex items-center justify-center py-4">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            )}

            {searchResults.length > 0 && (
              <div className="max-h-64 space-y-1 overflow-y-auto">
                {searchResults.map((item) => {
                  const locString = buildLocationString(item);
                  return (
                    <button
                      key={item.id}
                      onClick={() => setSelectedItemId(item.id)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors',
                        selectedItemId === item.id
                          ? 'border-primary bg-primary/5'
                          : 'border-border/40 hover:border-border hover:bg-accent'
                      )}
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted/50">
                        <Package className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{item.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {item.sku}
                          {item.compatibility ? ` · ${item.compatibility}` : ''}
                        </p>
                        {locString && (
                          <p className="flex items-center gap-1 text-xs text-muted-foreground/70">
                            <MapPin className="h-3 w-3" /> {locString}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs text-muted-foreground">Disponível</p>
                        <p className="text-sm font-semibold tabular-nums">{item.quantity}</p>
                        <p className="text-xs text-muted-foreground">{formatCurrency(item.unit_cost)}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {selectedItemId && (
              <div className="flex items-end gap-3 border-t border-border/40 pt-3">
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="reserve-qty" className="text-xs">Quantidade</Label>
                  <Input
                    id="reserve-qty"
                    type="number"
                    min="1"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="h-9 w-24"
                  />
                </div>
                <Button onClick={handleReserve} className="gap-2">
                  <Check className="h-4 w-4" /> Confirmar Reserva
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setSelectedItemId(null);
                    setShowSearch(false);
                    setSearch('');
                    setSearchResults([]);
                  }}
                >
                  Cancelar
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Reservations table */}
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : reservations.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="Nenhuma peça reservada"
            description="Reserve peças do estoque para usar nesta ordem de serviço."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border/60 hover:bg-transparent">
                  <TableHead>Peça</TableHead>
                  <TableHead>Localização</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Teste</TableHead>
                  <TableHead className="text-right">Qtd.</TableHead>
                  <TableHead className="text-right">Custo Unit.</TableHead>
                  <TableHead className="text-right">Subtotal</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reservations.map((res) => {
                  const item = res.inventory_item;
                  const locString = item ? buildLocationString(item) : null;
                  const subtotal = Number(res.unit_cost) * res.quantity;
                  return (
                    <TableRow key={res.id} className="group border-border/60">
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted/50">
                            <Package className="h-3.5 w-3.5 text-muted-foreground" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {item?.name ?? '—'}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {item?.sku}
                              {item?.compatibility ? ` · ${item.compatibility}` : ''}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {locString ? (
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span className="truncate">{locString}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground/50">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {item?.part_condition && (
                          <Badge variant="outline" className="font-normal text-xs">
                            {conditionLabels[item.part_condition]}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {item?.test_status && (
                          <Badge variant="outline" className="font-normal text-xs">
                            {testStatusLabels[item.test_status]}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{res.quantity}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        {formatCurrency(res.unit_cost)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-sm font-medium">
                        {formatCurrency(subtotal)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn('font-normal', reservationStatusMeta[res.status].color)}
                        >
                          {reservationStatusMeta[res.status].label}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                          {res.status === 'reservada' && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-success hover:text-success"
                                onClick={() =>
                                  handleStatusChange(res.id, 'consumida', item?.name ?? '—')
                                }
                                title="Consumir"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-chart-4 hover:text-chart-4"
                                onClick={() =>
                                  handleStatusChange(res.id, 'devolvida', item?.name ?? '—')
                                }
                                title="Devolver"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-destructive hover:text-destructive"
                                onClick={() =>
                                  handleStatusChange(res.id, 'cancelada', item?.name ?? '—')
                                }
                                title="Cancelar"
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                          {res.status === 'consumida' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-chart-4 hover:text-chart-4"
                              onClick={() =>
                                handleStatusChange(res.id, 'devolvida', item?.name ?? '—')
                              }
                              title="Devolver ao estoque"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {/* Cost summary */}
        {reservations.length > 0 && (
          <div className="flex items-center justify-between rounded-lg border border-border/60 bg-muted/20 px-4 py-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <PackageCheck className="h-4 w-4" />
              Custo total de peças consumidas
            </div>
            <span className="text-lg font-semibold tabular-nums text-foreground">
              {formatCurrency(consumedPartsCost)}
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
