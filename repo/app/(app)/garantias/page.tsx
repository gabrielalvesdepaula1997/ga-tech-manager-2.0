'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import { toast } from 'sonner';
import {
  ShieldCheck,
  ShieldAlert,
  ShieldX,
  RotateCcw,
  Search,
  Loader2,
  Plus,
  Clock,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/lib/context/auth-context';
import type { ServiceOrderWithRelations } from '@/lib/types';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LoadingState, ErrorState } from '@/components/shared/states';

interface WarrantyOrder extends ServiceOrderWithRelations {
  warranty_returns?: { id: string; return_reason: string; return_date: string; resolved_at: string | null }[];
}

export default function GarantiasPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<WarrantyOrder[]>([]);
  const [returns, setReturns] = useState<{ id: string; return_reason: string; return_date: string; resolved_at: string | null; service_order: { number: string; client: { name: string } | null } }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [returnDialogOpen, setReturnDialogOpen] = useState(false);
  const [returnOrder, setReturnOrder] = useState<WarrantyOrder | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [ordersRes, returnsRes] = await Promise.all([
      supabase
        .from('service_orders')
        .select(`
          *,
          client:clients(name, phone),
          device:devices(type, brand, model),
          warranty_returns(id, return_reason, return_date, resolved_at)
        `)
        .eq('status', 'entregue')
        .not('warranty_expires_at', 'is', null)
        .order('warranty_expires_at', { ascending: true }),
      supabase
        .from('warranty_returns')
        .select(`
          id, return_reason, return_date, resolved_at,
          service_order:service_orders(number, client:clients(name))
        `)
        .order('return_date', { ascending: false }),
    ]);

    if (ordersRes.error) setError(ordersRes.error.message);
    else setOrders((ordersRes.data ?? []) as WarrantyOrder[]);

    if (returnsRes.data) setReturns(returnsRes.data as unknown as typeof returns);

    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const today = new Date();
  const thirtyDaysFromNow = new Date(today.getTime() + 30 * 86400000);

  const vencendo = useMemo(
    () => orders.filter((o) => {
      if (!o.warranty_expires_at) return false;
      const d = new Date(o.warranty_expires_at);
      return d > today && d < thirtyDaysFromNow;
    }),
    [orders, today, thirtyDaysFromNow]
  );

  const vencidas = useMemo(
    () => orders.filter((o) => {
      if (!o.warranty_expires_at) return false;
      return new Date(o.warranty_expires_at) < today;
    }),
    [orders, today]
  );

  const ativas = useMemo(
    () => orders.filter((o) => {
      if (!o.warranty_expires_at) return false;
      return new Date(o.warranty_expires_at) > thirtyDaysFromNow;
    }),
    [orders, thirtyDaysFromNow]
  );

  const filtered = useMemo(() => {
    if (!search.trim()) return { vencendo, vencidas, ativas };
    const q = search.toLowerCase();
    const match = (o: WarrantyOrder) =>
      o.number.toLowerCase().includes(q) ||
      o.client?.name?.toLowerCase().includes(q) ||
      o.client?.phone?.toLowerCase().includes(q) ||
      o.imei?.toLowerCase().includes(q) ||
      o.device?.brand?.toLowerCase().includes(q) ||
      o.device?.model?.toLowerCase().includes(q);

    return {
      vencendo: vencendo.filter(match),
      vencidas: vencidas.filter(match),
      ativas: ativas.filter(match),
    };
  }, [search, vencendo, vencidas, ativas]);

  async function handleCreateReturn() {
    if (!returnOrder || !returnReason.trim()) return;
    setSaving(true);
    const { error } = await supabase.from('warranty_returns').insert({
      service_order_id: returnOrder.id,
      return_reason: returnReason.trim(),
    });
    if (error) {
      toast.error('Erro ao registrar retorno', { description: error.message });
    } else {
      toast.success('Retorno registrado');
      logAudit({
        action: 'warranty_return_create',
        module: 'garantias',
        entity_type: 'service_order',
        entity_id: returnOrder.id,
        description: `Retorno de garantia registrado: OS ${returnOrder.number}`,
        user_id: user?.id,
        user_email: user?.email,
      });
      setReturnDialogOpen(false);
      setReturnOrder(null);
      setReturnReason('');
      load();
    }
    setSaving(false);
  }

  const avgReturnTime = useMemo(() => {
    const resolved = returns.filter((r) => r.resolved_at);
    if (resolved.length === 0) return '—';
    const totalDays = resolved.reduce((sum, r) => {
      const diff = new Date(r.resolved_at!).getTime() - new Date(r.return_date).getTime();
      return sum + diff / 86400000;
    }, 0);
    return `${(totalDays / resolved.length).toFixed(1)} dias`;
  }, [returns]);

  if (error) return <ErrorState message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Painel de Garantias"
        description="Acompanhe garantias vencendo, vencidas e retornos"
      />

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-success" />
            <p className="text-xs text-muted-foreground">Ativas</p>
          </div>
          <p className="mt-1 text-lg font-semibold">{ativas.length}</p>
        </Card>
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-warning" />
            <p className="text-xs text-muted-foreground">Vencendo</p>
          </div>
          <p className="mt-1 text-lg font-semibold">{vencendo.length}</p>
        </Card>
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <ShieldX className="h-4 w-4 text-destructive" />
            <p className="text-xs text-muted-foreground">Vencidas</p>
          </div>
          <p className="mt-1 text-lg font-semibold">{vencidas.length}</p>
        </Card>
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-info" />
            <p className="text-xs text-muted-foreground">Retornos</p>
          </div>
          <p className="mt-1 text-lg font-semibold">{returns.length}</p>
        </Card>
      </div>

      {/* Search */}
      <div className="flex items-center gap-2">
        <Search className="h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Buscar por cliente, telefone, IMEI, número OS..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-9 max-w-md"
        />
      </div>

      {loading ? (
        <LoadingState />
      ) : (
        <Tabs defaultValue="vencendo">
          <TabsList>
            <TabsTrigger value="vencendo">Vencendo ({filtered.vencendo.length})</TabsTrigger>
            <TabsTrigger value="vencidas">Vencidas ({filtered.vencidas.length})</TabsTrigger>
            <TabsTrigger value="ativas">Ativas ({filtered.ativas.length})</TabsTrigger>
            <TabsTrigger value="retornos">Retornos ({returns.length})</TabsTrigger>
          </TabsList>

          {(['vencendo', 'vencidas', 'ativas'] as const).map((tab) => (
            <TabsContent key={tab} value={tab} className="mt-4">
              <Card className="border-border/60 bg-card/40 p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>OS</TableHead>
                        <TableHead>Cliente</TableHead>
                        <TableHead className="hidden sm:table-cell">Aparelho</TableHead>
                        <TableHead>Garantia</TableHead>
                        <TableHead className="hidden sm:table-cell">Entrega</TableHead>
                        <TableHead className="w-[80px]"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered[tab].length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                            Nenhuma garantia nesta categoria
                          </TableCell>
                        </TableRow>
                      ) : (
                        filtered[tab].map((order) => {
                          const isExpired = order.warranty_expires_at && new Date(order.warranty_expires_at) < today;
                          const isExpiring = order.warranty_expires_at && new Date(order.warranty_expires_at) > today && new Date(order.warranty_expires_at) < thirtyDaysFromNow;
                          return (
                            <TableRow key={order.id}>
                              <TableCell className="text-sm font-medium">{order.number}</TableCell>
                              <TableCell className="text-sm">{order.client?.name ?? '—'}</TableCell>
                              <TableCell className="hidden sm:table-cell text-sm text-muted-foreground">
                                {order.device?.brand} {order.device?.model}
                              </TableCell>
                              <TableCell>
                                <Badge
                                  className={cn(
                                    isExpired && 'border-destructive/30 bg-destructive/15 text-destructive',
                                    isExpiring && 'border-warning/30 bg-warning/15 text-warning',
                                    !isExpired && !isExpiring && 'border-success/30 bg-success/15 text-success'
                                  )}
                                >
                                  {formatDate(order.warranty_expires_at)}
                                </Badge>
                              </TableCell>
                              <TableCell className="hidden sm:table-cell text-sm text-muted-foreground">
                                {order.delivered_at ? formatDate(order.delivered_at) : '—'}
                              </TableCell>
                              <TableCell>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="gap-1 text-xs"
                                  onClick={() => {
                                    setReturnOrder(order);
                                    setReturnDialogOpen(true);
                                  }}
                                >
                                  <RotateCcw className="h-3 w-3" /> Retorno
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>
              </Card>
            </TabsContent>
          ))}

          {/* Returns tab */}
          <TabsContent value="retornos" className="mt-4">
            <Card className="border-border/60 bg-card/40 p-4">
              <div className="mb-4 flex items-center gap-4">
                <div className="flex items-center gap-2 text-sm">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <span className="text-muted-foreground">Tempo médio de resolução:</span>
                  <span className="font-medium">{avgReturnTime}</span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>OS</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead>Motivo</TableHead>
                      <TableHead>Data Retorno</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {returns.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                          Nenhum retorno registrado
                        </TableCell>
                      </TableRow>
                    ) : (
                      returns.map((r) => (
                        <TableRow key={r.id}>
                          <TableCell className="text-sm font-medium">
                            {r.service_order?.number ?? '—'}
                          </TableCell>
                          <TableCell className="text-sm">
                            {r.service_order?.client?.name ?? '—'}
                          </TableCell>
                          <TableCell className="text-sm">{r.return_reason}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {formatDate(r.return_date)}
                          </TableCell>
                          <TableCell>
                            {r.resolved_at ? (
                              <Badge className="border-success/30 bg-success/15 text-success">Resolvido</Badge>
                            ) : (
                              <Badge className="border-warning/30 bg-warning/15 text-warning">Pendente</Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      {/* Return dialog */}
      <Dialog open={returnDialogOpen} onOpenChange={setReturnDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar Retorno de Garantia</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs text-muted-foreground">OS</Label>
              <p className="text-sm font-medium">{returnOrder?.number}</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Cliente</Label>
              <p className="text-sm">{returnOrder?.client?.name ?? '—'}</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="return-reason">Motivo do retorno</Label>
              <Textarea
                id="return-reason"
                placeholder="Descreva o motivo do retorno..."
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                rows={4}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReturnDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreateReturn} disabled={saving || !returnReason.trim()} className="gap-2">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Registrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
