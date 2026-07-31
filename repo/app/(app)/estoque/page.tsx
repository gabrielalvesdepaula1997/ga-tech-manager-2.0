'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import {
  Boxes,
  Plus,
  Search,
  Pencil,
  Trash2,
  AlertTriangle,
  Package,
  History,
  MapPin,
  ClipboardList,
  Loader2,
  ArrowDownToLine,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/lib/context/auth-context';
import type {
  InventoryItem,
  InventoryHistoryEntry,
  PartCondition,
  TestStatus,
} from '@/lib/types';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { EmptyState } from '@/components/shared/empty-state';
import { LoadingState, ErrorState } from '@/components/shared/states';

interface FormState {
  sku: string;
  name: string;
  category: string;
  quantity: string;
  min_stock: string;
  unit_cost: string;
  location: string;
  part_condition: PartCondition;
  test_status: TestStatus;
  test_date: string;
  tested_by: string;
  test_notes: string;
  loc_deposito: string;
  loc_armario: string;
  loc_gaveta: string;
  loc_prateleira: string;
  loc_posicao: string;
  technical_notes: string;
  compatibility: string;
}

const emptyForm: FormState = {
  sku: '',
  name: '',
  category: '',
  quantity: '',
  min_stock: '',
  unit_cost: '',
  location: '',
  part_condition: 'nova',
  test_status: 'nao_testada',
  test_date: '',
  tested_by: '',
  test_notes: '',
  loc_deposito: '',
  loc_armario: '',
  loc_gaveta: '',
  loc_prateleira: '',
  loc_posicao: '',
  technical_notes: '',
  compatibility: '',
};

const conditionLabels: Record<PartCondition, string> = {
  nova: 'Nova',
  seminova: 'Seminova',
  usada: 'Usada',
  recondicionada: 'Recondicionada',
};

const conditionStyles: Record<PartCondition, string> = {
  nova: 'border-success/30 bg-success/10 text-success',
  seminova: 'border-chart-2/30 bg-chart-2/10 text-chart-2',
  usada: 'border-muted-foreground/30 bg-muted/30 text-muted-foreground',
  recondicionada: 'border-chart-4/30 bg-chart-4/10 text-chart-4',
};

const testStatusLabels: Record<TestStatus, string> = {
  nao_testada: 'Não testada',
  testada: 'Testada',
  aguardando_teste: 'Aguardando teste',
  defeituosa: 'Defeituosa',
};

const testStatusStyles: Record<TestStatus, string> = {
  nao_testada: 'border-muted-foreground/30 bg-muted/30 text-muted-foreground',
  testada: 'border-success/30 bg-success/10 text-success',
  aguardando_teste: 'border-warning/30 bg-warning/10 text-warning',
  defeituosa: 'border-destructive/30 bg-destructive/10 text-destructive',
};

const historyActionLabels: Record<string, string> = {
  cadastro: 'Cadastro',
  edicao: 'Edição',
  entrada: 'Entrada',
  saida: 'Saída',
  uso_os: 'Uso em OS',
  descarte: 'Descarte',
};

const historyActionStyles: Record<string, string> = {
  cadastro: 'border-primary/30 bg-primary/10 text-primary',
  edicao: 'border-chart-4/30 bg-chart-4/10 text-chart-4',
  entrada: 'border-success/30 bg-success/10 text-success',
  saida: 'border-warning/30 bg-warning/10 text-warning',
  uso_os: 'border-chart-2/30 bg-chart-2/10 text-chart-2',
  descarte: 'border-destructive/30 bg-destructive/10 text-destructive',
};

function buildLocationString(item: InventoryItem): string | null {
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

export default function EstoquePage() {
  const { user } = useAuth();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [conditionFilter, setConditionFilter] = useState<string>('all');
  const [testFilter, setTestFilter] = useState<string>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [historyItem, setHistoryItem] = useState<InventoryItem | null>(null);
  const [history, setHistory] = useState<InventoryHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [exitItem, setExitItem] = useState<InventoryItem | null>(null);
  const [exitForm, setExitForm] = useState({
    reason: '' as '' | 'venda' | 'uso_os' | 'garantia' | 'descarte' | 'uso_interno',
    quantity: 1,
    service_order_id: '',
    notes: '',
  });
  const [exitOrders, setExitOrders] = useState<{ id: string; number: string }[]>([]);
  const [exiting, setExiting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('inventory_items')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) setError(error.message);
    else {
      setItems((data ?? []) as InventoryItem[]);
      setError(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () =>
      items.filter((i) => {
        const q = search.toLowerCase();
        const matchesSearch =
          i.name.toLowerCase().includes(q) ||
          i.sku.toLowerCase().includes(q) ||
          (i.category?.toLowerCase().includes(q) ?? false) ||
          (i.compatibility?.toLowerCase().includes(q) ?? false);
        const matchesCondition =
          conditionFilter === 'all' || i.part_condition === conditionFilter;
        const matchesTest =
          testFilter === 'all' || i.test_status === testFilter;
        return matchesSearch && matchesCondition && matchesTest;
      }),
    [items, search, conditionFilter, testFilter]
  );

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setDialogOpen(true);
  }

  function openEdit(item: InventoryItem) {
    setEditing(item);
    setForm({
      sku: item.sku,
      name: item.name,
      category: item.category ?? '',
      quantity: String(item.quantity ?? 0),
      min_stock: String(item.min_stock ?? 0),
      unit_cost: String(item.unit_cost ?? 0),
      location: item.location ?? '',
      part_condition: item.part_condition ?? 'nova',
      test_status: item.test_status ?? 'nao_testada',
      test_date: item.test_date
        ? new Date(item.test_date).toISOString().slice(0, 16)
        : '',
      tested_by: item.tested_by ?? '',
      test_notes: item.test_notes ?? '',
      loc_deposito: item.loc_deposito ?? '',
      loc_armario: item.loc_armario ?? '',
      loc_gaveta: item.loc_gaveta ?? '',
      loc_prateleira: item.loc_prateleira ?? '',
      loc_posicao: item.loc_posicao ?? '',
      technical_notes: item.technical_notes ?? '',
      compatibility: item.compatibility ?? '',
    });
    setDialogOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.sku.trim() || !form.name.trim()) return;
    setSaving(true);

    const isTested = form.test_status === 'testada';

    const payload = {
      sku: form.sku.trim(),
      name: form.name.trim(),
      category: form.category.trim() || null,
      quantity: Number(form.quantity) || 0,
      min_stock: Number(form.min_stock) || 0,
      unit_cost: Number(form.unit_cost) || 0,
      location: form.location.trim() || null,
      part_condition: form.part_condition,
      test_status: form.test_status,
      test_date: isTested && form.test_date
        ? new Date(form.test_date).toISOString()
        : null,
      tested_by: isTested ? (form.tested_by.trim() || null) : null,
      test_notes: isTested ? (form.test_notes.trim() || null) : null,
      loc_deposito: form.loc_deposito.trim() || null,
      loc_armario: form.loc_armario.trim() || null,
      loc_gaveta: form.loc_gaveta.trim() || null,
      loc_prateleira: form.loc_prateleira.trim() || null,
      loc_posicao: form.loc_posicao.trim() || null,
      technical_notes: form.technical_notes.trim() || null,
      compatibility: form.compatibility.trim() || null,
    };

    if (editing) {
      const { error } = await supabase
        .from('inventory_items')
        .update(payload)
        .eq('id', editing.id);
      if (error) {
        toast.error('Erro ao atualizar', { description: error.message });
      } else {
        toast.success('Item atualizado');
        logAudit({
          action: 'inventory_update',
          module: 'estoque',
          entity_type: 'inventory_item',
          description: `Item atualizado: ${form.name}`,
        });
      }
    } else {
      const { error } = await supabase.from('inventory_items').insert(payload);
      if (error) {
        toast.error('Erro ao criar', { description: error.message });
      } else {
        toast.success('Item criado');
        logAudit({
          action: 'inventory_create',
          module: 'estoque',
          entity_type: 'inventory_item',
          description: `Item criado: ${form.name}`,
        });
      }
    }
    setSaving(false);
    setDialogOpen(false);
    load();
  }

  async function handleDelete() {
    if (!deleteId) return;
    const deletedItem = items.find((i) => i.id === deleteId);
    const { error } = await supabase
      .from('inventory_items')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', deleteId);
    if (error) {
      toast.error('Erro ao excluir', { description: error.message });
    } else {
      const { error: histError } = await supabase.from('inventory_history').insert({
        inventory_item_id: deleteId,
        action: 'descarte',
        user_id: user?.id ?? null,
        user_email: user?.email ?? null,
        description: 'Peça descartada do estoque',
      });
      if (histError) console.error('Erro ao registrar histórico:', histError.message);
      toast.success('Item excluído');
      logAudit({
          action: 'inventory_delete',
          module: 'estoque',
          entity_type: 'inventory_item',
          description: `Item excluído: ${deletedItem?.name ?? deleteId}`,
        });
    }
    setDeleteId(null);
    load();
  }

  async function openHistory(item: InventoryItem) {
    setHistoryItem(item);
    setHistoryLoading(true);
    const { data, error } = await supabase
      .from('inventory_history')
      .select('*')
      .eq('inventory_item_id', item.id)
      .order('created_at', { ascending: false });
    if (error) console.error('Erro ao carregar histórico:', error.message);
    setHistory((data ?? []) as InventoryHistoryEntry[]);
    setHistoryLoading(false);
  }

  async function openExit(item: InventoryItem) {
    setExitItem(item);
    setExitForm({ reason: '', quantity: 1, service_order_id: '', notes: '' });
    const { data } = await supabase
      .from('service_orders')
      .select('id, number')
      .neq('status', 'cancelada')
      .neq('status', 'entregue')
      .order('created_at', { ascending: false })
      .limit(50);
    setExitOrders((data ?? []) as { id: string; number: string }[]);
  }

  async function handleExit(e: React.FormEvent) {
    e.preventDefault();
    if (!exitItem) return;
    if (!exitForm.reason) {
      toast.error('Selecione um motivo');
      return;
    }
    if (exitForm.reason === 'uso_os' && !exitForm.service_order_id) {
      toast.error('Selecione a Ordem de Serviço');
      return;
    }
    if (exitForm.quantity < 1 || exitForm.quantity > exitItem.quantity) {
      toast.error('Quantidade inválida');
      return;
    }
    setExiting(true);
    const reasonLabels: Record<string, string> = {
      venda: 'Venda',
      uso_os: 'Utilizado na Ordem de Serviço',
      garantia: 'Garantia',
      descarte: 'Descarte',
      uso_interno: 'Uso interno',
    };
    const { error: movErr } = await supabase.from('inventory_movements').insert({
      inventory_item_id: exitItem.id,
      movement_type: 'saida',
      quantity: exitForm.quantity,
      unit_cost: exitItem.unit_cost ?? 0,
      reason: reasonLabels[exitForm.reason],
      service_order_id: exitForm.reason === 'uso_os' ? exitForm.service_order_id : null,
    });
    if (movErr) {
      toast.error('Erro ao dar baixa', { description: movErr.message });
      setExiting(false);
      return;
    }
    const actionMap: Record<string, string> = {
      venda: 'saida',
      uso_os: 'uso_os',
      garantia: 'saida',
      descarte: 'descarte',
      uso_interno: 'saida',
    };
    const soNumber = exitOrders.find((o) => o.id === exitForm.service_order_id)?.number;
    await supabase.from('inventory_history').insert({
      inventory_item_id: exitItem.id,
      action: actionMap[exitForm.reason] ?? 'saida',
      user_id: user?.id ?? null,
      user_email: user?.email ?? null,
      description: `${reasonLabels[exitForm.reason]}${soNumber ? ` — OS ${soNumber}` : ''}${exitForm.notes ? ` — ${exitForm.notes}` : ''}`,
      metadata: { reason: exitForm.reason, quantity: exitForm.quantity, service_order_id: exitForm.service_order_id || null },
    });
    toast.success('Baixa de estoque registrada');
    logAudit({
      action: 'inventory_exit',
      module: 'estoque',
      entity_type: 'inventory_item',
      description: `Baixa: ${exitItem.name} (${exitForm.quantity}x — ${reasonLabels[exitForm.reason]})`,
    });
    setExiting(false);
    setExitItem(null);
    load();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Estoque"
        description="Controle de peças e insumos em estoque"
        actions={
          <Button onClick={openCreate} className="gap-2">
            <Plus className="h-4 w-4" /> Novo Item
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome, SKU, compatibilidade..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={conditionFilter} onValueChange={setConditionFilter}>
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="Estado" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os estados</SelectItem>
            <SelectItem value="nova">Nova</SelectItem>
            <SelectItem value="seminova">Seminova</SelectItem>
            <SelectItem value="usada">Usada</SelectItem>
            <SelectItem value="recondicionada">Recondicionada</SelectItem>
          </SelectContent>
        </Select>
        <Select value={testFilter} onValueChange={setTestFilter}>
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="Teste" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os testes</SelectItem>
            <SelectItem value="nao_testada">Não testada</SelectItem>
            <SelectItem value="testada">Testada</SelectItem>
            <SelectItem value="aguardando_teste">Aguardando teste</SelectItem>
            <SelectItem value="defeituosa">Defeituosa</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {error ? (
        <ErrorState message={error} />
      ) : loading ? (
        <LoadingState />
      ) : filtered.length === 0 ? (
        <Card className="border-border/60 bg-card/40">
          <EmptyState
            icon={Boxes}
            title={search || conditionFilter !== 'all' || testFilter !== 'all' ? 'Nenhum item encontrado' : 'Nenhum item em estoque'}
            description={
              search || conditionFilter !== 'all' || testFilter !== 'all'
                ? 'Tente outros filtros de busca.'
                : 'Cadastre seu primeiro item de estoque para começar.'
            }
            action={
              !search && conditionFilter === 'all' && testFilter === 'all' && (
                <Button onClick={openCreate} className="gap-2">
                  <Plus className="h-4 w-4" /> Adicionar item
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <Card className="border-border/60 bg-card/40 p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border/60 hover:bg-transparent">
                  <TableHead>Item</TableHead>
                  <TableHead>Localização</TableHead>
                  <TableHead className="hidden sm:table-cell">Estado</TableHead>
                  <TableHead className="hidden md:table-cell">Teste</TableHead>
                  <TableHead className="text-right">Qtd.</TableHead>
                  <TableHead className="hidden lg:table-cell">Compatibilidade</TableHead>
                  <TableHead className="w-[100px] text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((item) => {
                  const lowStock = item.quantity <= item.min_stock;
                  const locString = buildLocationString(item);
                  return (
                    <TableRow
                      key={item.id}
                      className="group border-border/60"
                    >
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted/50">
                            <Package className="h-4 w-4 text-muted-foreground" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">
                              {item.name}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {item.sku}
                              {item.category ? ` · ${item.category}` : ''}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {locString ? (
                          <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                            <MapPin className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{locString}</span>
                          </span>
                        ) : (
                          <span className="text-sm text-muted-foreground/50">—</span>
                        )}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <Badge
                          variant="outline"
                          className={cn(
                            'border font-normal',
                            conditionStyles[item.part_condition ?? 'nova']
                          )}
                        >
                          {conditionLabels[item.part_condition ?? 'nova']}
                        </Badge>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <Badge
                          variant="outline"
                          className={cn(
                            'border font-normal',
                            testStatusStyles[item.test_status ?? 'nao_testada']
                          )}
                        >
                          {testStatusLabels[item.test_status ?? 'nao_testada']}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {lowStock ? (
                          <Badge
                            variant="destructive"
                            className="gap-1 font-normal"
                          >
                            <AlertTriangle className="h-3 w-3" />
                            {item.quantity}
                          </Badge>
                        ) : (
                          <span className="tabular-nums text-sm">
                            {item.quantity}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">
                        {item.compatibility ? (
                          <span className="text-sm text-muted-foreground">
                            {item.compatibility}
                          </span>
                        ) : (
                          <span className="text-sm text-muted-foreground/50">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => openExit(item)}
                            title="Dar baixa"
                          >
                            <ArrowDownToLine className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => openHistory(item)}
                            title="Histórico"
                          >
                            <History className="h-3.5 w-3.5" />
                          </Button>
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
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Card>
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
                ? 'Atualize as informações do item de estoque.'
                : 'Preencha os dados para cadastrar um novo item de estoque.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-5">
            <Tabs defaultValue="basic">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="basic">Dados gerais</TabsTrigger>
                <TabsTrigger value="condition">Estado & Teste</TabsTrigger>
                <TabsTrigger value="location">Localização</TabsTrigger>
              </TabsList>

              {/* Tab: Dados gerais */}
              <TabsContent value="basic" className="space-y-4 pt-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="sku">SKU *</Label>
                    <Input
                      id="sku"
                      required
                      value={form.sku}
                      onChange={(e) => setForm({ ...form, sku: e.target.value })}
                      placeholder="Ex: CAP-001"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="name">Nome *</Label>
                    <Input
                      id="name"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Ex: Tela OLED iPhone 13"
                    />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="category">Categoria</Label>
                    <Input
                      id="category"
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      placeholder="Ex: Telas"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="compatibility">Compatibilidade</Label>
                    <Input
                      id="compatibility"
                      value={form.compatibility}
                      onChange={(e) => setForm({ ...form, compatibility: e.target.value })}
                      placeholder="Ex: iPhone 13 / 13 Pro"
                    />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="quantity">Quantidade</Label>
                    <Input
                      id="quantity"
                      type="number"
                      min="0"
                      value={form.quantity}
                      onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                      placeholder="0"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="min_stock">Estoque Mín.</Label>
                    <Input
                      id="min_stock"
                      type="number"
                      min="0"
                      value={form.min_stock}
                      onChange={(e) => setForm({ ...form, min_stock: e.target.value })}
                      placeholder="0"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="unit_cost">Custo Unit.</Label>
                    <Input
                      id="unit_cost"
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.unit_cost}
                      onChange={(e) => setForm({ ...form, unit_cost: e.target.value })}
                      placeholder="0,00"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="technical_notes">Observações técnicas</Label>
                  <Textarea
                    id="technical_notes"
                    value={form.technical_notes}
                    onChange={(e) => setForm({ ...form, technical_notes: e.target.value })}
                    placeholder="Ex: Retirada de aparelho, OLED Premium, LCD Original, Face ID testado, pequena marca, fornecedor..."
                    rows={3}
                  />
                  <p className="text-xs text-muted-foreground">
                    Registre informações técnicas como origem da peça, qualidade, detalhes do fornecedor, etc.
                  </p>
                </div>
              </TabsContent>

              {/* Tab: Estado & Teste */}
              <TabsContent value="condition" className="space-y-4 pt-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Estado da peça</Label>
                    <Select
                      value={form.part_condition}
                      onValueChange={(v) =>
                        setForm({ ...form, part_condition: v as PartCondition })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="nova">Nova</SelectItem>
                        <SelectItem value="seminova">Seminova</SelectItem>
                        <SelectItem value="usada">Usada</SelectItem>
                        <SelectItem value="recondicionada">Recondicionada</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Situação do teste</Label>
                    <Select
                      value={form.test_status}
                      onValueChange={(v) =>
                        setForm({ ...form, test_status: v as TestStatus })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="nao_testada">Não testada</SelectItem>
                        <SelectItem value="testada">Testada</SelectItem>
                        <SelectItem value="aguardando_teste">Aguardando teste</SelectItem>
                        <SelectItem value="defeituosa">Defeituosa</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {form.test_status === 'testada' && (
                  <div className="space-y-4 rounded-lg border border-border/60 bg-muted/20 p-4">
                    <p className="text-sm font-medium text-foreground">
                      Informações do teste
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="test_date">Data do teste</Label>
                        <Input
                          id="test_date"
                          type="datetime-local"
                          value={form.test_date}
                          onChange={(e) =>
                            setForm({ ...form, test_date: e.target.value })
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="tested_by">Técnico responsável</Label>
                        <Input
                          id="tested_by"
                          value={form.tested_by}
                          onChange={(e) =>
                            setForm({ ...form, tested_by: e.target.value })
                          }
                          placeholder="Nome do técnico"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="test_notes">Observações do teste</Label>
                      <Textarea
                        id="test_notes"
                        value={form.test_notes}
                        onChange={(e) =>
                          setForm({ ...form, test_notes: e.target.value })
                        }
                        placeholder="Resultado do teste, detalhes, condições..."
                        rows={2}
                      />
                    </div>
                  </div>
                )}
              </TabsContent>

              {/* Tab: Localização */}
              <TabsContent value="location" className="space-y-4 pt-4">
                <p className="text-sm text-muted-foreground">
                  Defina a localização física estruturada da peça no estoque.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="loc_deposito">Depósito</Label>
                    <Input
                      id="loc_deposito"
                      value={form.loc_deposito}
                      onChange={(e) =>
                        setForm({ ...form, loc_deposito: e.target.value })
                      }
                      placeholder="Ex: Matriz"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="loc_armario">Armário</Label>
                    <Input
                      id="loc_armario"
                      value={form.loc_armario}
                      onChange={(e) =>
                        setForm({ ...form, loc_armario: e.target.value })
                      }
                      placeholder="Ex: Armário A"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="loc_gaveta">Gaveta</Label>
                    <Input
                      id="loc_gaveta"
                      value={form.loc_gaveta}
                      onChange={(e) =>
                        setForm({ ...form, loc_gaveta: e.target.value })
                      }
                      placeholder="Ex: Gaveta 3"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="loc_prateleira">Prateleira</Label>
                    <Input
                      id="loc_prateleira"
                      value={form.loc_prateleira}
                      onChange={(e) =>
                        setForm({ ...form, loc_prateleira: e.target.value })
                      }
                      placeholder="Ex: Prateleira 2"
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="loc_posicao">Posição</Label>
                    <Input
                      id="loc_posicao"
                      value={form.loc_posicao}
                      onChange={(e) =>
                        setForm({ ...form, loc_posicao: e.target.value })
                      }
                      placeholder="Ex: Posição 15"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="location">Localização livre (opcional)</Label>
                  <Input
                    id="location"
                    value={form.location}
                    onChange={(e) =>
                      setForm({ ...form, location: e.target.value })
                    }
                    placeholder="Ex: Prateleira A3"
                  />
                  <p className="text-xs text-muted-foreground">
                    Campo livre mantido para compatibilidade. A localização
                    estruturada acima tem prioridade na exibição.
                  </p>
                </div>
              </TabsContent>
            </Tabs>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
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
              permanentemente do estoque.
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

      {/* History dialog */}
      <Dialog
        open={!!historyItem}
        onOpenChange={(o) => {
          if (!o) {
            setHistoryItem(null);
            setHistory([]);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5 text-primary" />
              Histórico da peça
            </DialogTitle>
            <DialogDescription>
              {historyItem?.name} · {historyItem?.sku}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {/* Item details summary */}
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border/60 bg-muted/20 p-4 text-sm sm:grid-cols-4">
              <div>
                <p className="text-xs text-muted-foreground">Estado</p>
                <Badge
                  variant="outline"
                  className={cn(
                    'mt-1 border font-normal',
                    conditionStyles[historyItem?.part_condition ?? 'nova']
                  )}
                >
                  {conditionLabels[historyItem?.part_condition ?? 'nova']}
                </Badge>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Teste</p>
                <Badge
                  variant="outline"
                  className={cn(
                    'mt-1 border font-normal',
                    testStatusStyles[historyItem?.test_status ?? 'nao_testada']
                  )}
                >
                  {testStatusLabels[historyItem?.test_status ?? 'nao_testada']}
                </Badge>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Quantidade</p>
                <p className="mt-1 font-medium tabular-nums">
                  {historyItem?.quantity}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Localização</p>
                <p className="mt-1 text-sm">
                  {historyItem ? buildLocationString(historyItem) : '—'}
                </p>
              </div>
            </div>

            {historyItem?.technical_notes && (
              <div className="rounded-lg border border-border/60 bg-muted/20 p-4">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ClipboardList className="h-3.5 w-3.5" />
                  Observações técnicas
                </p>
                <p className="mt-1 text-sm text-foreground">
                  {historyItem.technical_notes}
                </p>
              </div>
            )}

            {/* History timeline */}
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">
                Linha do tempo
              </p>
              {historyLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : history.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  Nenhum registro de histórico encontrado.
                </div>
              ) : (
                <ScrollArea className="max-h-[300px] pr-4">
                  <div className="space-y-2">
                    {history.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-start gap-3 rounded-lg border border-border/40 p-3"
                      >
                        <Badge
                          variant="outline"
                          className={cn(
                            'shrink-0 border font-normal',
                            historyActionStyles[entry.action] ??
                              'border-muted-foreground/30 bg-muted/30 text-muted-foreground'
                          )}
                        >
                          {historyActionLabels[entry.action] ?? entry.action}
                        </Badge>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-foreground">
                            {entry.description ?? '—'}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <span>{formatDateTime(entry.created_at)}</span>
                            {entry.user_email && (
                              <span>por {entry.user_email}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Stock exit dialog */}
      <Dialog
        open={!!exitItem}
        onOpenChange={(o) => !o && setExitItem(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowDownToLine className="h-5 w-5 text-warning" />
              Baixa de Estoque
            </DialogTitle>
            <DialogDescription>
              {exitItem?.name} · Estoque atual: {exitItem?.quantity}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleExit} className="space-y-4">
            <div className="space-y-2">
              <Label>Motivo *</Label>
              <Select
                value={exitForm.reason}
                onValueChange={(v) =>
                  setExitForm({ ...exitForm, reason: v as typeof exitForm.reason })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o motivo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="venda">Venda</SelectItem>
                  <SelectItem value="uso_os">Utilizado na Ordem de Serviço</SelectItem>
                  <SelectItem value="garantia">Garantia</SelectItem>
                  <SelectItem value="descarte">Descarte</SelectItem>
                  <SelectItem value="uso_interno">Uso interno</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {exitForm.reason === 'uso_os' && (
              <div className="space-y-2">
                <Label>Ordem de Serviço *</Label>
                <Select
                  value={exitForm.service_order_id}
                  onValueChange={(v) =>
                    setExitForm({ ...exitForm, service_order_id: v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione a OS" />
                  </SelectTrigger>
                  <SelectContent>
                    {exitOrders.map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        OS {o.number}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="exit-qty">Quantidade *</Label>
              <Input
                id="exit-qty"
                type="number"
                min={1}
                max={exitItem?.quantity ?? 1}
                value={exitForm.quantity}
                onChange={(e) =>
                  setExitForm({ ...exitForm, quantity: parseInt(e.target.value) || 1 })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="exit-notes">Observações</Label>
              <Input
                id="exit-notes"
                value={exitForm.notes}
                onChange={(e) =>
                  setExitForm({ ...exitForm, notes: e.target.value })
                }
                placeholder="Opcional"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setExitItem(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={exiting}>
                {exiting ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                Confirmar Baixa
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
