'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import {
  ShoppingCart,
  Plus,
  Trash2,
  Search,
  Package,
  DollarSign,
  Receipt,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/lib/context/auth-context';
import type { InventoryItem, Client, PaymentMethod } from '@/lib/types';
import { formatCurrency } from '@/lib/format';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { EmptyState } from '@/components/shared/empty-state';
import { LoadingState, ErrorState } from '@/components/shared/states';

interface CartItem {
  inventory_item_id: string;
  name: string;
  sku: string;
  unit_price: number;
  quantity: number;
  stock: number;
}

interface SaleForm {
  client_id: string;
  payment_method: PaymentMethod;
  discount: string;
  amount_received: string;
  observations: string;
}

const emptySaleForm: SaleForm = {
  client_id: '',
  payment_method: 'dinheiro',
  discount: '0',
  amount_received: '0',
  observations: '',
};

const paymentMethods: { value: PaymentMethod; label: string }[] = [
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'pix', label: 'PIX' },
  { value: 'debito', label: 'Débito' },
  { value: 'credito', label: 'Crédito' },
  { value: 'transferencia', label: 'Transferência' },
  { value: 'boleto', label: 'Boleto' },
];

export default function PDVPage() {
  const { user } = useAuth();
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [cart, setCart] = useState<CartItem[]>([]);
  const [saleForm, setSaleForm] = useState<SaleForm>(emptySaleForm);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [iRes, cRes] = await Promise.all([
      supabase
        .from('inventory_items')
        .select('id, name, sku, unit_cost, quantity, part_condition')
        .is('deleted_at', null)
        .order('name'),
      supabase.from('clients').select('id, name').order('name'),
    ]);
    if (iRes.error) setError(iRes.error.message);
    else {
      setInventory((iRes.data ?? []) as InventoryItem[]);
      setError(null);
    }
    if (cRes.error) console.error('Erro ao carregar clientes:', cRes.error.message);
    setClients((cRes.data ?? []) as Client[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filteredInventory = useMemo(
    () =>
      inventory.filter((i) => {
        const q = search.toLowerCase();
        return (
          i.name.toLowerCase().includes(q) ||
          i.sku.toLowerCase().includes(q)
        );
      }),
    [inventory, search]
  );

  const cartTotal = useMemo(
    () => cart.reduce((sum, it) => sum + it.unit_price * it.quantity, 0),
    [cart]
  );

  const discount = Number(saleForm.discount) || 0;
  const grandTotal = Math.max(0, cartTotal - discount);
  const amountReceived = Number(saleForm.amount_received) || 0;
  const change = Math.max(0, amountReceived - grandTotal);

  function addToCart(item: InventoryItem) {
    const existing = cart.find((c) => c.inventory_item_id === item.id);
    if (existing) {
      if (existing.quantity >= existing.stock) {
        toast.error('Quantidade máxima atingida', {
          description: `Estoque disponível: ${existing.stock}`,
        });
        return;
      }
      setCart(
        cart.map((c) =>
          c.inventory_item_id === item.id
            ? { ...c, quantity: c.quantity + 1 }
            : c
        )
      );
    } else {
      setCart([
        ...cart,
        {
          inventory_item_id: item.id,
          name: item.name,
          sku: item.sku,
          unit_price: Number(item.unit_cost) || 0,
          quantity: 1,
          stock: item.quantity ?? 0,
        },
      ]);
    }
  }

  function updateCartQty(itemId: string, qty: number) {
    const item = cart.find((c) => c.inventory_item_id === itemId);
    if (!item) return;
    if (qty < 1) return;
    if (qty > item.stock) {
      toast.error('Quantidade maior que estoque', {
        description: `Disponível: ${item.stock}`,
      });
      return;
    }
    setCart(
      cart.map((c) =>
        c.inventory_item_id === itemId ? { ...c, quantity: qty } : c
      )
    );
  }

  function updateCartPrice(itemId: string, price: number) {
    setCart(
      cart.map((c) =>
        c.inventory_item_id === itemId ? { ...c, unit_price: price } : c
      )
    );
  }

  function removeFromCart(itemId: string) {
    setCart(cart.filter((c) => c.inventory_item_id !== itemId));
  }

  function clearCart() {
    setCart([]);
    setSaleForm(emptySaleForm);
  }

  async function handleSale(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) return;
    setSaving(true);

    const saleNumber = `PDV-${Date.now().toString().slice(-6)}`;

    const { data: sale, error: saleErr } = await supabase
      .from('sales')
      .insert({
        number: saleNumber,
        client_id: saleForm.client_id || null,
        sale_type: 'pdv',
        payment_method: saleForm.payment_method,
        installments: 1,
        discount,
        total: grandTotal,
        amount_received: amountReceived,
        change,
        observations: saleForm.observations.trim() || null,
        status: 'concluida',
        sold_by: user?.email ?? null,
      })
      .select('*')
      .single();

    if (saleErr) {
      setSaving(false);
      toast.error('Erro ao registrar venda', { description: saleErr.message });
      return;
    }

    const saleId = (sale as { id: string }).id;

    const saleItems = cart.map((c) => ({
      sale_id: saleId,
      inventory_item_id: c.inventory_item_id,
      description: c.name,
      quantity: c.quantity,
      unit_price: c.unit_price,
      total_price: c.unit_price * c.quantity,
    }));

    const { error: itemsErr } = await supabase
      .from('sale_items')
      .insert(saleItems);

    if (itemsErr) console.error('Erro ao salvar itens:', itemsErr.message);

    for (const c of cart) {
      const { data: inv } = await supabase
        .from('inventory_items')
        .select('quantity')
        .eq('id', c.inventory_item_id)
        .maybeSingle();

      if (inv) {
        const newQty = Math.max(0, (inv.quantity ?? 0) - c.quantity);
        await supabase
          .from('inventory_items')
          .update({ quantity: newQty })
          .eq('id', c.inventory_item_id);
      }

      await supabase.from('inventory_movements').insert({
        inventory_item_id: c.inventory_item_id,
        movement_type: 'saida',
        exit_reason: 'venda_rapida',
        quantity: c.quantity,
        unit_cost: c.unit_price,
        observation: `PDV ${saleNumber}`,
        sale_id: saleId,
        user_id: user?.email ?? null,
      });
    }

    await supabase.from('transactions').insert({
      type: 'receita',
      description: `Venda PDV ${saleNumber}`,
      amount: grandTotal,
      category: 'venda_pdv',
      transaction_date: new Date().toISOString().slice(0, 10),
      sale_id: saleId,
    });

    logAudit({
      action: 'pdv_sale',
      module: 'comercial',
      entity_type: 'sale',
      description: `PDV ${saleNumber}: ${cart.length} itens — ${formatCurrency(grandTotal)}`,
    });

    setSaving(false);
    toast.success('Venda concluída', {
      description: `${saleNumber} — ${formatCurrency(grandTotal)}`,
    });
    setConfirmOpen(false);
    clearCart();
    load();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Venda Rápida (PDV)"
        description="Ponto de venda para venda rápida de produtos"
        actions={
          <Button
            onClick={() => setConfirmOpen(true)}
            disabled={cart.length === 0}
            className="gap-2"
          >
            <Receipt className="h-4 w-4" /> Finalizar Venda
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Product search */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar produto por nome ou SKU..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>

          {error ? (
            <ErrorState message={error} />
          ) : loading ? (
            <LoadingState />
          ) : (
            <Card className="border-border/60 bg-card/40 p-0">
              <div className="max-h-[500px] overflow-y-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produto</TableHead>
                      <TableHead className="hidden sm:table-cell">SKU</TableHead>
                      <TableHead className="text-right">Estoque</TableHead>
                      <TableHead className="text-right">Preço</TableHead>
                      <TableHead className="w-[60px]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredInventory.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium text-sm">
                          {item.name}
                        </TableCell>
                        <TableCell className="hidden sm:table-cell text-xs text-muted-foreground">
                          {item.sku}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-sm">
                          {item.quantity ?? 0}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-sm">
                          {formatCurrency(Number(item.unit_cost) || 0)}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => addToCart(item)}
                            disabled={(item.quantity ?? 0) <= 0}
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          )}
        </div>

        {/* Cart */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Carrinho</h3>
            {cart.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearCart}
                className="gap-1 text-xs text-destructive hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" /> Limpar
              </Button>
            )}
          </div>

          {cart.length === 0 ? (
            <Card className="border-border/60 bg-card/40">
              <EmptyState
                icon={ShoppingCart}
                title="Carrinho vazio"
                description="Adicione produtos para iniciar uma venda."
              />
            </Card>
          ) : (
            <Card className="border-border/60 bg-card/40 p-0">
              <div className="max-h-[400px] overflow-y-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produto</TableHead>
                      <TableHead className="w-[70px] text-center">Qtd</TableHead>
                      <TableHead className="text-right">Preço</TableHead>
                      <TableHead className="w-[40px]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cart.map((c) => (
                      <TableRow key={c.inventory_item_id}>
                        <TableCell className="text-sm font-medium">
                          {c.name}
                          <div className="text-xs text-muted-foreground">
                            {c.sku}
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          <Input
                            type="number"
                            min="1"
                            max={c.stock}
                            value={c.quantity}
                            onChange={(e) =>
                              updateCartQty(
                                c.inventory_item_id,
                                Number(e.target.value) || 1
                              )
                            }
                            className="h-8 w-16 text-center text-xs"
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          <Input
                            type="number"
                            step="0.01"
                            value={c.unit_price}
                            onChange={(e) =>
                              updateCartPrice(
                                c.inventory_item_id,
                                Number(e.target.value) || 0
                              )
                            }
                            className="h-8 w-24 text-right text-xs"
                          />
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive"
                            onClick={() => removeFromCart(c.inventory_item_id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="border-t border-border/60 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="tabular-nums">{formatCurrency(cartTotal)}</span>
                </div>
                <div className="mt-1 flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Desconto</span>
                  <span className="tabular-nums text-destructive">
                    -{formatCurrency(discount)}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-border/60 pt-2">
                  <span className="font-semibold">Total</span>
                  <span className="text-lg font-semibold tabular-nums text-primary">
                    {formatCurrency(grandTotal)}
                  </span>
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Confirm sale dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Finalizar Venda</DialogTitle>
            <DialogDescription>
              Confirme os dados da venda rápida.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSale} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Cliente (opcional)</Label>
              <Select
                value={saleForm.client_id}
                onValueChange={(v) =>
                  setSaleForm({ ...saleForm, client_id: v })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecionar cliente" />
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
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Forma de Pagamento</Label>
                <Select
                  value={saleForm.payment_method}
                  onValueChange={(v: PaymentMethod) =>
                    setSaleForm({ ...saleForm, payment_method: v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {paymentMethods.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Desconto (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={saleForm.discount}
                  onChange={(e) =>
                    setSaleForm({ ...saleForm, discount: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Valor Recebido (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={saleForm.amount_received}
                  onChange={(e) =>
                    setSaleForm({ ...saleForm, amount_received: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Troco</Label>
                <div className="flex h-9 items-center rounded-md border border-border/60 bg-muted/30 px-3 text-sm tabular-nums">
                  {formatCurrency(change)}
                </div>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Observações</Label>
              <Input
                value={saleForm.observations}
                onChange={(e) =>
                  setSaleForm({ ...saleForm, observations: e.target.value })
                }
                placeholder="Observações sobre a venda"
              />
            </div>
            <div className="flex justify-end text-sm">
              <div className="font-semibold">
                Total: {formatCurrency(grandTotal)}
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Processando...' : 'Confirmar Venda'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
