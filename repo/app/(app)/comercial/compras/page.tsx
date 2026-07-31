'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import {
  PackagePlus,
  Plus,
  Search,
  Trash2,
  Eye,
  FileText,
  Truck,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/lib/context/auth-context';
import type { Purchase, Supplier, InventoryItem } from '@/lib/types';
import { formatCurrency, formatDateTime } from '@/lib/format';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ScrollArea } from '@/components/ui/scroll-area';
import { EmptyState } from '@/components/shared/empty-state';
import { LoadingState, ErrorState } from '@/components/shared/states';

interface PurchaseItemForm {
  inventory_item_id: string;
  description: string;
  quantity: string;
  unit_cost: string;
}

interface FormState {
  supplier_id: string;
  invoice_number: string;
  freight: string;
  observations: string;
  items: PurchaseItemForm[];
}

const emptyForm: FormState = {
  supplier_id: '',
  invoice_number: '',
  freight: '0',
  observations: '',
  items: [{ inventory_item_id: '', description: '', quantity: '1', unit_cost: '0' }],
};

export default function ComprasPage() {
  const { user, isOwner } = useAuth();
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [viewPurchase, setViewPurchase] = useState<Purchase | null>(null);
  const [viewItems, setViewItems] = useState<
    { description: string; quantity: number; unit_cost: number; total_price: number }[]
  >([]);
  const [viewLoading, setViewLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [pRes, sRes, iRes] = await Promise.all([
      supabase
        .from('purchases')
        .select('*')
        .is('deleted_at', null)
        .order('purchased_at', { ascending: false }),
      supabase
        .from('suppliers')
        .select('id, name')
        .is('deleted_at', null)
        .order('name'),
      supabase
        .from('inventory_items')
        .select('id, name, sku, unit_cost')
        .is('deleted_at', null)
        .order('name'),
    ]);
    if (pRes.error) setError(pRes.error.message);
    else {
      setPurchases((pRes.data ?? []) as Purchase[]);
      setError(null);
    }
    if (sRes.error) console.error('Erro ao carregar fornecedores:', sRes.error.message);
    setSuppliers((sRes.data ?? []) as Supplier[]);
    if (iRes.error) console.error('Erro ao carregar estoque:', iRes.error.message);
    setInventory((iRes.data ?? []) as InventoryItem[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () =>
      purchases.filter((p) => {
        const q = search.toLowerCase();
        return (
          (p.invoice_number?.toLowerCase().includes(q) ?? false) ||
          p.purchased_at.toLowerCase().includes(q)
        );
      }),
    [purchases, search]
  );

  const itemsTotal = useMemo(
    () =>
      form.items.reduce(
        (sum, it) => sum + (Number(it.quantity) || 0) * (Number(it.unit_cost) || 0),
        0
      ),
    [form.items]
  );

  const grandTotal = itemsTotal + (Number(form.freight) || 0);

  function addItem() {
    setForm({
      ...form,
      items: [
        ...form.items,
        { inventory_item_id: '', description: '', quantity: '1', unit_cost: '0' },
      ],
    });
  }

  function removeItem(idx: number) {
    setForm({
      ...form,
      items: form.items.filter((_, i) => i !== idx),
    });
  }

  function updateItem(idx: number, field: keyof PurchaseItemForm, value: string) {
    const newItems = [...form.items];
    newItems[idx] = { ...newItems[idx], [field]: value };
    if (field === 'inventory_item_id' && value) {
      const item = inventory.find((i) => i.id === value);
      if (item) {
        newItems[idx].description = item.name;
        newItems[idx].unit_cost = String(item.unit_cost ?? 0);
      }
    }
    setForm({ ...form, items: newItems });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (form.items.length === 0) return;
    setSaving(true);

    const supplierId = form.supplier_id || null;

    const { data: purchase, error: pErr } = await supabase
      .from('purchases')
      .insert({
        supplier_id: supplierId,
        invoice_number: form.invoice_number.trim() || null,
        freight: Number(form.freight) || 0,
        total: grandTotal,
        observations: form.observations.trim() || null,
        status: 'concluida',
        purchased_by: user?.email ?? null,
      })
      .select('*')
      .single();

    if (pErr) {
      setSaving(false);
      toast.error('Erro ao registrar compra', { description: pErr.message });
      return;
    }

    const purchaseId = (purchase as Purchase).id;

    const itemInserts = form.items.map((it) => ({
      purchase_id: purchaseId,
      inventory_item_id: it.inventory_item_id || null,
      description: it.description.trim(),
      quantity: Number(it.quantity) || 1,
      unit_cost: Number(it.unit_cost) || 0,
      total_price: (Number(it.quantity) || 0) * (Number(it.unit_cost) || 0),
    }));

    const { error: itemsErr } = await supabase
      .from('purchase_items')
      .insert(itemInserts);

    if (itemsErr) {
      console.error('Erro ao salvar itens:', itemsErr.message);
    }

    for (const it of form.items) {
      if (!it.inventory_item_id) continue;
      const qty = Number(it.quantity) || 0;
      const cost = Number(it.unit_cost) || 0;

      const { data: inv } = await supabase
        .from('inventory_items')
        .select('quantity, unit_cost')
        .eq('id', it.inventory_item_id)
        .maybeSingle();

      if (inv) {
        const newQty = (inv.quantity ?? 0) + qty;
        await supabase
          .from('inventory_items')
          .update({ quantity: newQty, unit_cost: cost })
          .eq('id', it.inventory_item_id);
      }

      await supabase.from('inventory_movements').insert({
        inventory_item_id: it.inventory_item_id,
        movement_type: 'entrada',
        entry_reason: 'compra',
        quantity: qty,
        unit_cost: cost,
        observation: `Compra ${form.invoice_number || 'sem nota'}`,
        supplier_id: supplierId,
        user_id: user?.email ?? null,
      });
    }

    await supabase.from('transactions').insert({
      type: 'despesa',
      description: `Compra ${form.invoice_number || 'sem nota'}`,
      amount: grandTotal,
      category: 'compra',
      transaction_date: new Date().toISOString().slice(0, 10),
      purchase_id: purchaseId,
    });

    setSaving(false);
    toast.success('Compra registrada', {
      description: `${formatCurrency(grandTotal)} — estoque atualizado`,
    });
    logAudit({
      action: 'purchase_create',
      module: 'comercial',
      entity_type: 'purchase',
      description: `Compra ${form.invoice_number || 'sem nota'}: ${formatCurrency(grandTotal)}`,
    });

    setDialogOpen(false);
    setForm(emptyForm);
    load();
  }

  async function handleDelete() {
    if (!deleteId) return;
    const { error } = await supabase
      .from('purchases')
      .update({ deleted_at: new Date().toISOString(), status: 'cancelada' })
      .eq('id', deleteId);
    if (error) toast.error('Erro ao excluir', { description: error.message });
    else {
      toast.success('Compra cancelada');
      logAudit({
        action: 'purchase_delete',
        module: 'comercial',
        entity_type: 'purchase',
        description: `Compra cancelada: ${deleteId}`,
      });
    }
    setDeleteId(null);
    load();
  }

  async function openView(p: Purchase) {
    setViewPurchase(p);
    setViewLoading(true);
    const { data, error } = await supabase
      .from('purchase_items')
      .select('description, quantity, unit_cost, total_price')
      .eq('purchase_id', p.id)
      .order('created_at');
    if (error) console.error('Erro ao carregar itens:', error.message);
    setViewItems((data ?? []) as typeof viewItems);
    setViewLoading(false);
  }

  function supplierName(id: string | null): string {
    if (!id) return '—';
    return suppliers.find((s) => s.id === id)?.name ?? '—';
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Compras"
        description="Cadastro de compras e entrada automática no estoque"
        actions={
          <Button
            onClick={() => {
              setForm(emptyForm);
              setDialogOpen(true);
            }}
            className="gap-2"
          >
            <Plus className="h-4 w-4" /> Nova Compra
          </Button>
        }
      />

      <div className="flex justify-end">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar compra..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {error ? (
        <ErrorState message={error} />
      ) : loading ? (
        <LoadingState />
      ) : filtered.length === 0 ? (
        <Card className="border-border/60 bg-card/40">
          <EmptyState
            icon={PackagePlus}
            title="Nenhuma compra encontrada"
            description="Registre sua primeira compra."
            action={
              <Button onClick={() => setDialogOpen(true)} className="gap-2">
                <Plus className="h-4 w-4" /> Nova compra
              </Button>
            }
          />
        </Card>
      ) : (
        <Card className="border-border/60 bg-card/40 p-0">
          <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead className="hidden sm:table-cell">Nota</TableHead>
                <TableHead className="hidden md:table-cell">Fornecedor</TableHead>
                <TableHead className="hidden lg:table-cell">Frete</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="w-[100px] text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="text-sm text-muted-foreground">
                    {formatDateTime(p.purchased_at)}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    {p.invoice_number ? (
                      <span className="flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                        {p.invoice_number}
                      </span>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {p.supplier_id ? (
                      <span className="flex items-center gap-1.5">
                        <Truck className="h-3.5 w-3.5 text-muted-foreground" />
                        {supplierName(p.supplier_id)}
                      </span>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell text-sm tabular-nums">
                    {formatCurrency(p.freight)}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatCurrency(p.total)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => openView(p)}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      {isOwner && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteId(p.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
        </Card>
      )}

      {/* Create dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh]">
          <DialogHeader>
            <DialogTitle>Nova Compra</DialogTitle>
            <DialogDescription>
              Registre uma compra. O estoque e o financeiro serão atualizados
              automaticamente.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Fornecedor</Label>
                <Select
                  value={form.supplier_id}
                  onValueChange={(v) => setForm({ ...form, supplier_id: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecionar fornecedor" />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliers.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Número da Nota</Label>
                <Input
                  value={form.invoice_number}
                  onChange={(e) =>
                    setForm({ ...form, invoice_number: e.target.value })
                  }
                  placeholder="Nº da nota fiscal"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Frete (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.freight}
                  onChange={(e) => setForm({ ...form, freight: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Itens da Compra</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addItem}
                  className="gap-1"
                >
                  <Plus className="h-3.5 w-3.5" /> Adicionar item
                </Button>
              </div>
              <div className="space-y-2 max-h-[300px] overflow-y-auto">
                {form.items.map((it, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 rounded-lg border border-border/60 p-2"
                  >
                    <div className="col-span-12 sm:col-span-4">
                      <Select
                        value={it.inventory_item_id}
                        onValueChange={(v) =>
                          updateItem(idx, 'inventory_item_id', v)
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue placeholder="Produto do estoque" />
                        </SelectTrigger>
                        <SelectContent>
                          {inventory.map((inv) => (
                            <SelectItem key={inv.id} value={inv.id}>
                              {inv.name} ({inv.sku})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-12 sm:col-span-3">
                      <Input
                        placeholder="Descrição"
                        value={it.description}
                        onChange={(e) =>
                          updateItem(idx, 'description', e.target.value)
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <Input
                        type="number"
                        placeholder="Qtd"
                        value={it.quantity}
                        onChange={(e) =>
                          updateItem(idx, 'quantity', e.target.value)
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="col-span-6 sm:col-span-2">
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="Valor unit."
                        value={it.unit_cost}
                        onChange={(e) =>
                          updateItem(idx, 'unit_cost', e.target.value)
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="col-span-2 flex items-center justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive"
                        onClick={() => removeItem(idx)}
                        disabled={form.items.length === 1}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Observações</Label>
              <Textarea
                value={form.observations}
                onChange={(e) =>
                  setForm({ ...form, observations: e.target.value })
                }
                rows={2}
                placeholder="Observações sobre a compra"
              />
            </div>

            <div className="flex justify-end gap-4 text-sm">
              <div className="text-muted-foreground">
                Itens: {formatCurrency(itemsTotal)}
              </div>
              <div className="text-muted-foreground">
                Frete: {formatCurrency(Number(form.freight) || 0)}
              </div>
              <div className="font-semibold">
                Total: {formatCurrency(grandTotal)}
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
                {saving ? 'Salvando...' : 'Confirmar Compra'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* View dialog */}
      <Dialog
        open={!!viewPurchase}
        onOpenChange={(o) => !o && setViewPurchase(null)}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Detalhes da Compra</DialogTitle>
            <DialogDescription>
              {viewPurchase && formatDateTime(viewPurchase.purchased_at)}
            </DialogDescription>
          </DialogHeader>
          {viewLoading ? (
            <LoadingState />
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-muted-foreground">Nota:</span>{' '}
                  {viewPurchase?.invoice_number ?? '—'}
                </div>
                <div>
                  <span className="text-muted-foreground">Fornecedor:</span>{' '}
                  {viewPurchase ? supplierName(viewPurchase.supplier_id) : '—'}
                </div>
                <div>
                  <span className="text-muted-foreground">Frete:</span>{' '}
                  {viewPurchase && formatCurrency(viewPurchase.freight)}
                </div>
                <div>
                  <span className="text-muted-foreground">Total:</span>{' '}
                  <span className="font-semibold">
                    {viewPurchase && formatCurrency(viewPurchase.total)}
                  </span>
                </div>
              </div>
              <div className="rounded-lg border border-border/60">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Descrição</TableHead>
                      <TableHead className="text-right">Qtd</TableHead>
                      <TableHead className="text-right">Unit.</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {viewItems.map((it, i) => (
                      <TableRow key={i}>
                        <TableCell>{it.description}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {it.quantity}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatCurrency(it.unit_cost)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatCurrency(it.total_price)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {viewPurchase?.observations && (
                <div className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">
                    Observações:
                  </span>{' '}
                  {viewPurchase.observations}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar compra?</AlertDialogTitle>
            <AlertDialogDescription>
              A compra será cancelada. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
