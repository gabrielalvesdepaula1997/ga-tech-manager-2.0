'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { ClipboardList, Plus, Search, KanbanSquare, List } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import type {
  ServiceOrderWithRelations,
  Client,
  Device,
  ServiceOrderStatus,
  Priority,
} from '@/lib/types';
import { serviceOrderStatusMeta, priorityMeta } from '@/lib/status';
import { formatCurrency, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState } from '@/components/shared/empty-state';
import { LoadingState, ErrorState } from '@/components/shared/states';
import { KanbanBoard } from '@/components/dashboard/kanban-board';

interface FormState {
  client_id: string;
  device_id: string;
  service_category_id: string;
  status: ServiceOrderStatus;
  priority: Priority;
  problem_reported: string;
  diagnosis: string;
  service_description: string;
  labor_cost: string;
  parts_cost: string;
}

const emptyForm: FormState = {
  client_id: '',
  device_id: '',
  service_category_id: '',
  status: 'recebido',
  priority: 'normal',
  problem_reported: '',
  diagnosis: '',
  service_description: '',
  labor_cost: '0',
  parts_cost: '0',
};

interface ServiceCategory {
  id: string;
  name: string;
  sort_order: number;
}

export default function OrdensPage() {
  const [orders, setOrders] = useState<ServiceOrderWithRelations[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [ordersRes, clientsRes, devicesRes, categoriesRes] = await Promise.all([
      supabase
        .from('service_orders')
        .select(
          '*, client:clients(id,name,phone), device:devices(id,type,brand,model)'
        )
        .order('created_at', { ascending: false }),
      supabase.from('clients').select('*').order('name'),
      supabase.from('devices').select('*').order('created_at', { ascending: false }),
      supabase
        .from('service_categories')
        .select('id,name,sort_order')
        .eq('active', true)
        .order('sort_order', { ascending: true }),
    ]);
    if (ordersRes.error) setError(ordersRes.error.message);
    else setOrders((ordersRes.data ?? []) as ServiceOrderWithRelations[]);
    setClients((clientsRes.data ?? []) as Client[]);
    setDevices((devicesRes.data ?? []) as Device[]);
    setCategories((categoriesRes.data ?? []) as ServiceCategory[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () =>
      orders.filter((o) => {
        const q = search.toLowerCase();
        const matchesSearch =
          o.number.toLowerCase().includes(q) ||
          o.client?.name?.toLowerCase().includes(q) ||
          o.client?.phone?.toLowerCase().includes(q) ||
          o.problem_reported?.toLowerCase().includes(q) ||
          o.imei?.toLowerCase().includes(q) ||
          o.device?.brand?.toLowerCase().includes(q) ||
          o.device?.model?.toLowerCase().includes(q) ||
          o.device?.type?.toLowerCase().includes(q) ||
          o.device_location?.toLowerCase().includes(q) ||
          o.status.toLowerCase().includes(q);
        const matchesStatus = statusFilter === 'all' || o.status === statusFilter;
        return matchesSearch && matchesStatus;
      }),
    [orders, search, statusFilter]
  );

  const filteredDevices = useMemo(
    () =>
      devices.filter(
        (d) => !form.client_id || d.client_id === form.client_id
      ),
    [devices, form.client_id]
  );

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!form.client_id) {
      toast.error('Selecione um cliente');
      return;
    }
    setSaving(true);
    const number = `OS-${new Date().getFullYear()}-${String(
      Date.now().toString().slice(-5)
    ).padStart(5, '0')}`;
    const labor = Number(form.labor_cost) || 0;
    const parts = Number(form.parts_cost) || 0;
    const { error } = await supabase.from('service_orders').insert({
      number,
      client_id: form.client_id || null,
      device_id: form.device_id || null,
      service_category_id: form.service_category_id || null,
      status: form.status,
      priority: form.priority,
      problem_reported: form.problem_reported || null,
      diagnosis: form.diagnosis || null,
      service_description: form.service_description || null,
      labor_cost: labor,
      parts_cost: parts,
      total_cost: labor + parts,
    });
    setSaving(false);
    if (error) {
      toast.error('Erro ao criar OS', { description: error.message });
      return;
    }
    toast.success('Ordem de serviço criada', { description: number });
    logAudit({
      action: 'os_create',
      module: 'ordens',
      entity_type: 'service_order',
      description: `OS ${number} criada`,
    });
    setDialogOpen(false);
    setForm(emptyForm);
    load();
  }

  function handleKanbanStatusChange(id: string, status: ServiceOrderStatus) {
    setOrders((prev) =>
      prev.map((o) => (o.id === id ? { ...o, status } : o))
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ordens de Serviço"
        description="Gerencie e acompanhe todas as ordens de serviço"
        actions={
          <Button
            onClick={() => {
              setForm(emptyForm);
              setDialogOpen(true);
            }}
            className="gap-2"
          >
            <Plus className="h-4 w-4" /> Nova OS
          </Button>
        }
      />

      <Tabs defaultValue="list">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <TabsList className="bg-card/40">
            <TabsTrigger value="list" className="gap-1.5">
              <List className="h-4 w-4" /> Lista
            </TabsTrigger>
            <TabsTrigger value="kanban" className="gap-1.5">
              <KanbanSquare className="h-4 w-4" /> Kanban
            </TabsTrigger>
          </TabsList>

          <div className="flex flex-1 gap-2 sm:justify-end">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os status</SelectItem>
                {Object.entries(serviceOrderStatusMeta).map(([value, meta]) => (
                  <SelectItem key={value} value={value}>
                    {meta.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar por OS, IMEI, cliente, telefone, modelo..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>
        </div>

        <TabsContent value="list" className="mt-4">
          {error ? (
            <ErrorState message={error} />
          ) : loading ? (
            <LoadingState />
          ) : filtered.length === 0 ? (
            <Card className="border-border/60 bg-card/40">
              <EmptyState
                icon={ClipboardList}
                title="Nenhuma ordem encontrada"
                description="Crie uma nova ordem de serviço para começar."
              />
            </Card>
          ) : (
            <Card className="border-border/60 bg-card/40 p-0">
              <Table>
                <TableHeader>
                  <TableRow className="border-border/60 hover:bg-transparent">
                    <TableHead className="text-muted-foreground">OS</TableHead>
                    <TableHead className="text-muted-foreground">Cliente</TableHead>
                    <TableHead className="hidden text-muted-foreground md:table-cell">
                      Aparelho
                    </TableHead>
                    <TableHead className="text-muted-foreground">Status</TableHead>
                    <TableHead className="hidden text-muted-foreground sm:table-cell">
                      Prioridade
                    </TableHead>
                    <TableHead className="hidden text-right text-muted-foreground sm:table-cell">
                      Valor
                    </TableHead>
                    <TableHead className="hidden text-muted-foreground lg:table-cell">
                      Recebida
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((order) => {
                    const meta = serviceOrderStatusMeta[order.status];
                    const priority = priorityMeta[order.priority];
                    return (
                      <TableRow key={order.id} className="border-border/40">
                        <TableCell>
                          <a
                            href={`/ordens/${order.id}`}
                            className="font-mono text-xs font-medium text-primary hover:underline"
                          >
                            {order.number}
                          </a>
                        </TableCell>
                        <TableCell className="text-sm font-medium">
                          {order.client?.name ?? '—'}
                        </TableCell>
                        <TableCell className="hidden max-w-[180px] truncate text-sm text-muted-foreground md:table-cell">
                          {order.device
                            ? [order.device.type, order.device.brand, order.device.model]
                                .filter(Boolean)
                                .join(' ')
                            : '—'}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn('gap-1.5 border font-medium', meta.color)}
                          >
                            <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} />
                            {meta.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden text-sm sm:table-cell">
                          <span className={cn('text-xs font-medium', priority.color)}>
                            {priority.label}
                          </span>
                        </TableCell>
                        <TableCell className="hidden text-right text-sm font-medium tabular-nums sm:table-cell">
                          {order.total_cost > 0 ? formatCurrency(order.total_cost) : '—'}
                        </TableCell>
                        <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                          {formatDate(order.received_at)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="kanban" className="mt-4">
          <Card className="border-border/60 bg-card/40 p-4">
            {loading ? (
              <LoadingState />
            ) : (
              <KanbanBoard
                orders={filtered}
                onStatusChange={handleKanbanStatusChange}
              />
            )}
          </Card>
        </TabsContent>
      </Tabs>

      {/* Create dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Nova Ordem de Serviço</DialogTitle>
            <DialogDescription>
              Registre uma nova ordem de serviço no sistema.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Cliente *</Label>
                <Select
                  value={form.client_id}
                  onValueChange={(v) =>
                    setForm({ ...form, client_id: v, device_id: '' })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {clients.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Aparelho</Label>
                <Select
                  value={form.device_id}
                  onValueChange={(v) => setForm({ ...form, device_id: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredDevices.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {[d.type, d.brand, d.model].filter(Boolean).join(' ')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Categoria de Serviço</Label>
                <Select
                  value={form.service_category_id}
                  onValueChange={(v) =>
                    setForm({ ...form, service_category_id: v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(v) =>
                    setForm({ ...form, status: v as ServiceOrderStatus })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(serviceOrderStatusMeta).map(([value, meta]) => (
                      <SelectItem key={value} value={value}>
                        {meta.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Prioridade</Label>
                <Select
                  value={form.priority}
                  onValueChange={(v) =>
                    setForm({ ...form, priority: v as Priority })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(priorityMeta).map(([value, meta]) => (
                      <SelectItem key={value} value={value}>
                        {meta.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Problema relatado</Label>
              <Textarea
                value={form.problem_reported}
                onChange={(e) =>
                  setForm({ ...form, problem_reported: e.target.value })
                }
                rows={2}
                placeholder="Descreva o problema relatado pelo cliente..."
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Custo de mão de obra</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.labor_cost}
                  onChange={(e) =>
                    setForm({ ...form, labor_cost: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Custo de peças</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.parts_cost}
                  onChange={(e) =>
                    setForm({ ...form, parts_cost: e.target.value })
                  }
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Criando...' : 'Criar OS'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
