'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import {
  Wallet,
  Plus,
  Search,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Trash2,
  ArrowUpRight,
  ArrowDownRight,
  Target,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import type { Transaction, TransactionType } from '@/lib/types';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState } from '@/components/shared/empty-state';
import { LoadingState, ErrorState } from '@/components/shared/states';

interface FormState {
  type: TransactionType;
  description: string;
  amount: string;
  category: string;
  transaction_date: string;
}

const emptyForm: FormState = {
  type: 'receita',
  description: '',
  amount: '0',
  category: '',
  transaction_date: new Date().toISOString().slice(0, 10),
};

export default function FinanceiroPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [totals, setTotals] = useState({
    receitas: 0,
    despesas: 0,
    saldo: 0,
  });

  const load = useCallback(async () => {
    setLoading(true);
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
      .toISOString()
      .slice(0, 10);
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .order('transaction_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) setError(error.message);
    else {
      const txs = (data ?? []) as Transaction[];
      setTransactions(txs);
      const monthTxs = txs.filter((t) => t.transaction_date >= monthStart);
      const receitas = monthTxs
        .filter((t) => t.type === 'receita')
        .reduce((s, t) => s + Number(t.amount), 0);
      const despesas = monthTxs
        .filter((t) => t.type === 'despesa')
        .reduce((s, t) => s + Number(t.amount), 0);
      setTotals({ receitas, despesas, saldo: receitas - despesas });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () =>
      transactions.filter((t) => {
        const q = search.toLowerCase();
        const matchesSearch =
          t.description.toLowerCase().includes(q) ||
          t.category?.toLowerCase().includes(q);
        const matchesType = typeFilter === 'all' || t.type === typeFilter;
        return matchesSearch && matchesType;
      }),
    [transactions, search, typeFilter]
  );

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.description.trim()) return;
    setSaving(true);
    const { error } = await supabase.from('transactions').insert({
      type: form.type,
      description: form.description.trim(),
      amount: Number(form.amount) || 0,
      category: form.category.trim() || null,
      transaction_date: form.transaction_date,
    });
    setSaving(false);
    if (error) {
      toast.error('Erro ao registrar', { description: error.message });
      return;
    }
    toast.success(
      form.type === 'receita' ? 'Receita registrada' : 'Despesa registrada'
    );
    logAudit({
      action: 'transaction_create',
      module: 'financeiro',
      entity_type: 'transaction',
      description: `${form.type === 'receita' ? 'Receita' : 'Despesa'}: ${form.description.trim()} (${formatCurrency(Number(form.amount) || 0)})`,
    });
    setDialogOpen(false);
    setForm(emptyForm);
    load();
  }

  async function handleDelete() {
    if (!deleteId) return;
    const deleted = transactions.find((t) => t.id === deleteId);
    const { error } = await supabase
      .from('transactions')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', deleteId);
    if (error) toast.error('Erro ao excluir', { description: error.message });
    else {
      toast.success('Lançamento excluído');
      logAudit({
        action: 'transaction_delete',
        module: 'financeiro',
        entity_type: 'transaction',
        description: `Lançamento excluído: ${deleted?.description ?? deleteId} (${formatCurrency(Number(deleted?.amount ?? 0))})`,
      });
    }
    setDeleteId(null);
    load();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financeiro"
        description="Controle de receitas e despesas"
        actions={
          <Button
            onClick={() => {
              setForm(emptyForm);
              setDialogOpen(true);
            }}
            className="gap-2"
          >
            <Plus className="h-4 w-4" /> Novo Lançamento
          </Button>
        }
      />

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="border-border/60 bg-card/40 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-success/10 text-success">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Receitas (mês)</p>
              <p className="text-xl font-semibold tabular-nums text-success">
                {formatCurrency(totals.receitas)}
              </p>
            </div>
          </div>
        </Card>
        <Card className="border-border/60 bg-card/40 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
              <TrendingDown className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Despesas (mês)</p>
              <p className="text-xl font-semibold tabular-nums text-destructive">
                {formatCurrency(totals.despesas)}
              </p>
            </div>
          </div>
        </Card>
        <Card className="border-border/60 bg-card/40 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <DollarSign className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Saldo (mês)</p>
              <p
                className={cn(
                  'text-xl font-semibold tabular-nums',
                  totals.saldo >= 0 ? 'text-foreground' : 'text-destructive'
                )}
              >
                {formatCurrency(totals.saldo)}
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* ERP Financeiro sub-modules */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Caixa Diário', href: '/financeiro/caixa', icon: Wallet },
          { label: 'Contas a Receber', href: '/financeiro/contas-receber', icon: TrendingUp },
          { label: 'Contas a Pagar', href: '/financeiro/contas-pagar', icon: TrendingDown },
          { label: 'Fluxo de Caixa', href: '/financeiro/fluxo-caixa', icon: DollarSign },
          { label: 'Comissões', href: '/financeiro/comissoes', icon: Target },
          { label: 'Metas', href: '/financeiro/metas', icon: Target },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <a
              key={item.href}
              href={item.href}
              className="group flex flex-col items-center gap-2 rounded-lg border border-border/60 bg-card/40 p-3 text-center transition-all hover:border-primary hover:bg-primary/5"
            >
              <Icon className="h-5 w-5 text-muted-foreground transition-colors group-hover:text-primary" />
              <span className="text-xs font-medium">{item.label}</span>
            </a>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="receita">Receitas</SelectItem>
            <SelectItem value="despesa">Despesas</SelectItem>
          </SelectContent>
        </Select>
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar lançamento..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {/* Table */}
      {error ? (
        <ErrorState message={error} />
      ) : loading ? (
        <LoadingState />
      ) : filtered.length === 0 ? (
        <Card className="border-border/60 bg-card/40">
          <EmptyState
            icon={Wallet}
            title="Nenhum lançamento encontrado"
            description="Registre sua primeira receita ou despesa."
            action={
              <Button onClick={() => setDialogOpen(true)} className="gap-2">
                <Plus className="h-4 w-4" /> Novo lançamento
              </Button>
            }
          />
        </Card>
      ) : (
        <Card className="border-border/60 bg-card/40 p-0">
          <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-border/60 hover:bg-transparent">
                <TableHead className="text-muted-foreground">Tipo</TableHead>
                <TableHead className="text-muted-foreground">Descrição</TableHead>
                <TableHead className="hidden text-muted-foreground sm:table-cell">
                  Categoria
                </TableHead>
                <TableHead className="text-right text-muted-foreground">
                  Valor
                </TableHead>
                <TableHead className="hidden text-muted-foreground md:table-cell">
                  Data
                </TableHead>
                <TableHead className="w-8" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((tx) => (
                <TableRow key={tx.id} className="group border-border/40">
                  <TableCell>
                    <span
                      className={cn(
                        'inline-flex h-7 w-7 items-center justify-center rounded-lg',
                        tx.type === 'receita'
                          ? 'bg-success/10 text-success'
                          : 'bg-destructive/10 text-destructive'
                      )}
                    >
                      {tx.type === 'receita' ? (
                        <ArrowUpRight className="h-4 w-4" />
                      ) : (
                        <ArrowDownRight className="h-4 w-4" />
                      )}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm font-medium">
                    {tx.description}
                    {tx.category && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        · {tx.category}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    {tx.category && (
                      <Badge variant="secondary" className="font-normal">
                        {tx.category}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell
                    className={cn(
                      'text-right text-sm font-semibold tabular-nums',
                      tx.type === 'receita' ? 'text-success' : 'text-destructive'
                    )}
                  >
                    {tx.type === 'receita' ? '+' : '-'}
                    {formatCurrency(Number(tx.amount))}
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                    {formatDate(tx.transaction_date)}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive opacity-0 transition-opacity group-hover:opacity-100 hover:text-destructive"
                      onClick={() => setDeleteId(tx.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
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
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Novo Lançamento</DialogTitle>
            <DialogDescription>
              Registre uma receita ou despesa no financeiro.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select
                value={form.type}
                onValueChange={(v) =>
                  setForm({ ...form, type: v as TransactionType })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="receita">Receita</SelectItem>
                  <SelectItem value="despesa">Despesa</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Descrição *</Label>
              <Input
                id="description"
                required
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Ex: Pagamento de serviço, compra de peça..."
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="amount">Valor *</Label>
                <Input
                  id="amount"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={form.amount}
                  onChange={(e) =>
                    setForm({ ...form, amount: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="category">Categoria</Label>
                <Input
                  id="category"
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value })
                  }
                  placeholder="Ex: Serviços, Peças, Aluguel..."
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="date">Data</Label>
              <Input
                id="date"
                type="date"
                value={form.transaction_date}
                onChange={(e) =>
                  setForm({ ...form, transaction_date: e.target.value })
                }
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
              <Button type="submit" disabled={saving}>
                {saving ? 'Salvando...' : 'Registrar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!deleteId}
        onOpenChange={(o) => !o && setDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir lançamento?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita.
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
