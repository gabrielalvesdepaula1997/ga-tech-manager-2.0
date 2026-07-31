'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import {
  Plus,
  Search,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  DollarSign,
  TrendingDown,
  AlertTriangle,
  Paperclip,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/lib/context/auth-context';
import { formatCurrency, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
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
import type { Expense, PaymentStatus } from '@/lib/types';

const statusConfig: Record<PaymentStatus, { label: string; icon: typeof CheckCircle2; badge: string }> = {
  pago: { label: 'Pago', icon: CheckCircle2, badge: 'border-success/30 bg-success/15 text-success' },
  pendente: { label: 'Pendente', icon: Clock, badge: 'border-warning/30 bg-warning/15 text-warning' },
  cancelado: { label: 'Cancelado', icon: XCircle, badge: 'border-destructive/30 bg-destructive/15 text-destructive' },
};

const expenseCategories = [
  'Aluguel', 'Energia', 'Internet', 'Água', 'Funcionários',
  'Ferramentas', 'Peças', 'Marketing', 'Impostos', 'Outros',
];

interface FormState {
  description: string;
  category: string;
  amount: string;
  supplier_id: string;
  due_date: string;
  payment_method: string;
  installments: string;
  document_number: string;
  notes: string;
}

const emptyForm: FormState = {
  description: '',
  category: 'Outros',
  amount: '0',
  supplier_id: '',
  due_date: '',
  payment_method: '',
  installments: '1',
  document_number: '',
  notes: '',
};

export default function ContasPagarPage() {
  const { user } = useAuth();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [expRes, supRes] = await Promise.all([
      supabase.from('expenses').select('*').is('deleted_at', null).order('due_date', { ascending: false }),
      supabase.from('suppliers').select('id, name').is('deleted_at', null).order('name'),
    ]);
    if (expRes.error) setError(expRes.error.message);
    else setExpenses((expRes.data ?? []) as Expense[]);
    if (supRes.data) setSuppliers(supRes.data as { id: string; name: string }[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    let result = expenses;
    if (statusFilter !== 'all') result = result.filter((e) => e.payment_status === statusFilter);
    if (categoryFilter !== 'all') result = result.filter((e) => e.category === categoryFilter);
    if (search.trim()) {
      const term = search.trim().toLowerCase();
      result = result.filter(
        (e) =>
          e.description?.toLowerCase().includes(term) ||
          e.document_number?.toLowerCase().includes(term)
      );
    }
    return result;
  }, [expenses, search, statusFilter, categoryFilter]);

  const stats = useMemo(() => {
    const now = new Date();
    return {
      total: expenses.reduce((s, e) => s + Number(e.amount), 0),
      paid: expenses.filter((e) => e.payment_status === 'pago').reduce((s, e) => s + Number(e.amount), 0),
      pending: expenses.filter((e) => e.payment_status === 'pendente').reduce((s, e) => s + Number(e.amount), 0),
      overdue: expenses.filter(
        (e) => e.payment_status === 'pendente' && e.due_date && new Date(e.due_date) < now
      ).reduce((s, e) => s + Number(e.amount), 0),
    };
  }, [expenses]);

  // Category breakdown for chart
  const categoryTotals = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of expenses) {
      if (e.payment_status !== 'cancelado') {
        const cat = e.category ?? 'Outros';
        map[cat] = (map[cat] ?? 0) + Number(e.amount);
      }
    }
    return Object.entries(map)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [expenses]);

  async function handleSave() {
    if (!form.description.trim() || !form.amount) return;
    setSaving(true);
    const { error: err } = await supabase.from('expenses').insert({
      description: form.description.trim(),
      category: form.category || null,
      amount: Number(form.amount),
      supplier_id: form.supplier_id || null,
      due_date: form.due_date || null,
      payment_method: form.payment_method || null,
      installments: Number(form.installments) || 1,
      document_number: form.document_number.trim() || null,
      notes: form.notes.trim() || null,
      payment_status: 'pendente',
    });
    if (err) {
      toast.error('Erro ao cadastrar', { description: err.message });
    } else {
      toast.success('Conta a pagar cadastrada');
      logAudit({
        action: 'expense_create',
        module: 'financeiro',
        entity_type: 'expense',
        description: `Conta a pagar: ${form.description} — ${formatCurrency(Number(form.amount))}`,
        user_id: user?.id,
        user_email: user?.email,
      });
      setForm(emptyForm);
      setDialogOpen(false);
      load();
    }
    setSaving(false);
  }

  async function handleStatusChange(exp: Expense, status: PaymentStatus) {
    const updates: Partial<Expense> = { payment_status: status };
    if (status === 'pago') updates.paid_at = new Date().toISOString();
    else updates.paid_at = null;

    const { error: err } = await supabase.from('expenses').update(updates).eq('id', exp.id);
    if (err) {
      toast.error('Erro ao atualizar', { description: err.message });
      return;
    }

    if (status === 'pago') {
      await supabase.from('transactions').insert({
        type: 'despesa',
        description: exp.description,
        amount: Number(exp.amount),
        category: exp.category,
        transaction_date: new Date().toISOString().slice(0, 10),
        expense_id: exp.id,
      });
    }

    toast.success(status === 'pago' ? 'Pagamento registrado' : 'Status atualizado');
    logAudit({
      action: 'expense_status_change',
      module: 'financeiro',
      entity_type: 'expense',
      entity_id: exp.id,
      description: `Conta a pagar ${status}: ${exp.description}`,
      user_id: user?.id,
      user_email: user?.email,
    });
    load();
  }

  async function handleDelete() {
    if (!deleteId) return;
    const { error: err } = await supabase
      .from('expenses')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', deleteId);
    if (err) {
      toast.error('Erro ao excluir', { description: err.message });
    } else {
      toast.success('Conta excluída');
      logAudit({
        action: 'expense_delete',
        module: 'financeiro',
        entity_type: 'expense',
        entity_id: deleteId,
        description: 'Conta a pagar excluída',
        user_id: user?.id,
        user_email: user?.email,
      });
    }
    setDeleteId(null);
    load();
  }

  if (error) return <ErrorState message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contas a Pagar"
        description="Gerencie pagamentos, parcelas e comprovantes"
        actions={
          <Button size="sm" className="gap-2" onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" /> Nova Conta
          </Button>
        }
      />

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <DollarSign className="h-4 w-4 text-muted-foreground" />
            <p className="text-xs text-muted-foreground">Total</p>
          </div>
          <p className="mt-1 text-lg font-semibold">{formatCurrency(stats.total)}</p>
        </Card>
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-success" />
            <p className="text-xs text-muted-foreground">Pago</p>
          </div>
          <p className="mt-1 text-lg font-semibold text-success">{formatCurrency(stats.paid)}</p>
        </Card>
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-warning" />
            <p className="text-xs text-muted-foreground">Pendente</p>
          </div>
          <p className="mt-1 text-lg font-semibold text-warning">{formatCurrency(stats.pending)}</p>
        </Card>
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-destructive" />
            <p className="text-xs text-muted-foreground">Atrasado</p>
          </div>
          <p className="mt-1 text-lg font-semibold text-destructive">{formatCurrency(stats.overdue)}</p>
        </Card>
      </div>

      {/* Category breakdown */}
      {categoryTotals.length > 0 && (
        <Card className="border-border/60 bg-card/40">
          <CardHeader>
            <CardTitle className="text-sm">Despesas por Categoria</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {categoryTotals.map((cat) => (
                <div key={cat.name} className="flex items-center gap-2 rounded-lg border border-border/40 bg-background/30 px-3 py-1.5">
                  <span className="text-sm font-medium">{cat.name}</span>
                  <Badge variant="secondary" className="font-mono text-xs">{formatCurrency(cat.value)}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por descrição ou documento..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="h-9 w-[140px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas categorias</SelectItem>
            {expenseCategories.map((c) => (
              <SelectItem key={c} value={c}>{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 w-[120px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="pendente">Pendente</SelectItem>
            <SelectItem value="pago">Pago</SelectItem>
            <SelectItem value="cancelado">Cancelado</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      {loading ? (
        <LoadingState />
      ) : filtered.length === 0 ? (
        <Card className="border-border/60 bg-card/40">
          <EmptyState
            icon={TrendingDown}
            title="Nenhuma conta a pagar"
            description="Cadastre contas a pagar para acompanhar vencimentos."
          />
        </Card>
      ) : (
        <Card className="border-border/60 bg-card/40 p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Descrição</TableHead>
                  <TableHead className="hidden sm:table-cell">Categoria</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead>Vencimento</TableHead>
                  <TableHead className="hidden md:table-cell">Parcelas</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((exp) => {
                  const cfg = statusConfig[exp.payment_status];
                  const Icon = cfg.icon;
                  const isOverdue = exp.payment_status === 'pendente' && exp.due_date && new Date(exp.due_date) < new Date();
                  return (
                    <TableRow key={exp.id}>
                      <TableCell className="text-sm font-medium">
                        {exp.description}
                        {exp.document_number && (
                          <span className="ml-2 text-xs text-muted-foreground">({exp.document_number})</span>
                        )}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <Badge variant="outline" className="text-xs">{exp.category ?? '—'}</Badge>
                      </TableCell>
                      <TableCell className="text-right text-sm font-semibold tabular-nums">{formatCurrency(Number(exp.amount))}</TableCell>
                      <TableCell className={cn('text-sm', isOverdue && 'text-destructive font-medium')}>
                        {exp.due_date ? formatDate(exp.due_date) : '—'}
                        {isOverdue && <span className="ml-1 text-xs">(atrasado)</span>}
                      </TableCell>
                      <TableCell className="hidden md:table-cell text-sm text-muted-foreground">{exp.installments || 1}x</TableCell>
                      <TableCell>
                        <Badge className={cn('border', cfg.badge)}>
                          <Icon className="mr-1 h-3 w-3" /> {cfg.label}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          {exp.payment_status === 'pendente' && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="gap-1 text-success hover:bg-success/10"
                                onClick={() => handleStatusChange(exp, 'pago')}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Pagar
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:bg-destructive/10"
                                onClick={() => handleStatusChange(exp, 'cancelado')}
                              >
                                <XCircle className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            onClick={() => setDeleteId(exp.id)}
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

      {/* Create dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova Conta a Pagar</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Descrição *</Label>
              <Input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Ex: Aluguel, Energia, Compra de peças..."
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Valor *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Categoria</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {expenseCategories.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Vencimento</Label>
                <Input
                  type="date"
                  value={form.due_date}
                  onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Parcelas</Label>
                <Input
                  type="number"
                  min="1"
                  value={form.installments}
                  onChange={(e) => setForm({ ...form, installments: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Fornecedor</Label>
                <Select value={form.supplier_id} onValueChange={(v) => setForm({ ...form, supplier_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>
                    {suppliers.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Forma de Pagamento</Label>
                <Select value={form.payment_method} onValueChange={(v) => setForm({ ...form, payment_method: v })}>
                  <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dinheiro">Dinheiro</SelectItem>
                    <SelectItem value="pix">PIX</SelectItem>
                    <SelectItem value="debito">Débito</SelectItem>
                    <SelectItem value="credito">Crédito</SelectItem>
                    <SelectItem value="transferencia">Transferência</SelectItem>
                    <SelectItem value="boleto">Boleto</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Número do Documento</Label>
              <Input
                value={form.document_number}
                onChange={(e) => setForm({ ...form, document_number: e.target.value })}
                placeholder="NF, boleto, fatura..."
              />
            </div>
            <div className="space-y-1.5">
              <Label>Observações</Label>
              <Textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={saving || !form.description.trim()}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Cadastrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <Dialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir conta?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">A conta será marcada como excluída.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={handleDelete}>Excluir</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
