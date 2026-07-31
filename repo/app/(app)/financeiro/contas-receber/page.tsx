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
  TrendingUp,
  AlertTriangle,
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
import type { Revenue, PaymentStatus } from '@/lib/types';

const statusConfig: Record<PaymentStatus, { label: string; icon: typeof CheckCircle2; color: string; badge: string }> = {
  pago: { label: 'Recebido', icon: CheckCircle2, color: 'text-success', badge: 'border-success/30 bg-success/15 text-success' },
  pendente: { label: 'Em Aberto', icon: Clock, color: 'text-warning', badge: 'border-warning/30 bg-warning/15 text-warning' },
  cancelado: { label: 'Cancelado', icon: XCircle, color: 'text-destructive', badge: 'border-destructive/30 bg-destructive/15 text-destructive' },
};

interface FormState {
  client_id: string;
  description: string;
  amount: string;
  due_date: string;
  payment_method: string;
  installments: string;
  notes: string;
}

const emptyForm: FormState = {
  client_id: '',
  description: '',
  amount: '0',
  due_date: '',
  payment_method: '',
  installments: '1',
  notes: '',
};

export default function ContasReceberPage() {
  const { user } = useAuth();
  const [revenues, setRevenues] = useState<Revenue[]>([]);
  const [clients, setClients] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [revRes, cliRes] = await Promise.all([
      supabase.from('revenues').select('*').is('deleted_at', null).order('due_date', { ascending: false }),
      supabase.from('clients').select('id, name').is('deleted_at', null).order('name'),
    ]);
    if (revRes.error) setError(revRes.error.message);
    else setRevenues((revRes.data ?? []) as Revenue[]);
    if (cliRes.data) setClients(cliRes.data as { id: string; name: string }[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    let result = revenues;
    if (statusFilter !== 'all') result = result.filter((r) => r.payment_status === statusFilter);
    if (search.trim()) {
      const term = search.trim().toLowerCase();
      result = result.filter(
        (r) =>
          r.description?.toLowerCase().includes(term) ||
          r.document_number?.toLowerCase().includes(term)
      );
    }
    return result;
  }, [revenues, search, statusFilter]);

  const stats = useMemo(() => {
    const now = new Date();
    return {
      total: revenues.reduce((s, r) => s + Number(r.amount), 0),
      received: revenues.filter((r) => r.payment_status === 'pago').reduce((s, r) => s + Number(r.amount), 0),
      pending: revenues.filter((r) => r.payment_status === 'pendente').reduce((s, r) => s + Number(r.amount), 0),
      overdue: revenues.filter(
        (r) => r.payment_status === 'pendente' && r.due_date && new Date(r.due_date) < now
      ).reduce((s, r) => s + Number(r.amount), 0),
    };
  }, [revenues]);

  async function handleSave() {
    if (!form.description.trim() || !form.amount) return;
    setSaving(true);
    const { error: err } = await supabase.from('revenues').insert({
      description: form.description.trim(),
      amount: Number(form.amount),
      client_id: form.client_id || null,
      due_date: form.due_date || null,
      payment_method: form.payment_method || null,
      installments: Number(form.installments) || 1,
      notes: form.notes.trim() || null,
      payment_status: 'pendente',
    });
    if (err) {
      toast.error('Erro ao cadastrar', { description: err.message });
    } else {
      toast.success('Conta a receber cadastrada');
      logAudit({
        action: 'revenue_create',
        module: 'financeiro',
        entity_type: 'revenue',
        description: `Conta a receber: ${form.description} — ${formatCurrency(Number(form.amount))}`,
        user_id: user?.id,
        user_email: user?.email,
      });
      setForm(emptyForm);
      setDialogOpen(false);
      load();
    }
    setSaving(false);
  }

  async function handleStatusChange(rev: Revenue, status: PaymentStatus) {
    const updates: Partial<Revenue> = { payment_status: status };
    if (status === 'pago') updates.paid_at = new Date().toISOString();
    else updates.paid_at = null;

    const { error: err } = await supabase.from('revenues').update(updates).eq('id', rev.id);
    if (err) {
      toast.error('Erro ao atualizar', { description: err.message });
      return;
    }

    // If paid, create a transaction
    if (status === 'pago') {
      await supabase.from('transactions').insert({
        type: 'receita',
        description: rev.description,
        amount: Number(rev.amount),
        category: 'conta_receber',
        transaction_date: new Date().toISOString().slice(0, 10),
        revenue_id: rev.id,
      });
    }

    toast.success(status === 'pago' ? 'Recebimento registrado' : 'Status atualizado');
    logAudit({
      action: 'revenue_status_change',
      module: 'financeiro',
      entity_type: 'revenue',
      entity_id: rev.id,
      description: `Conta a receber ${status}: ${rev.description}`,
      user_id: user?.id,
      user_email: user?.email,
    });
    load();
  }

  async function handleDelete() {
    if (!deleteId) return;
    const { error: err } = await supabase
      .from('revenues')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', deleteId);
    if (err) {
      toast.error('Erro ao excluir', { description: err.message });
    } else {
      toast.success('Conta excluída');
      logAudit({
        action: 'revenue_delete',
        module: 'financeiro',
        entity_type: 'revenue',
        entity_id: deleteId,
        description: 'Conta a receber excluída',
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
        title="Contas a Receber"
        description="Gerencie recebimentos e parcelas de clientes"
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
            <TrendingUp className="h-4 w-4 text-success" />
            <p className="text-xs text-muted-foreground">Recebido</p>
          </div>
          <p className="mt-1 text-lg font-semibold text-success">{formatCurrency(stats.received)}</p>
        </Card>
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-warning" />
            <p className="text-xs text-muted-foreground">Em Aberto</p>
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

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por descrição..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 w-[140px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="pendente">Em Aberto</SelectItem>
            <SelectItem value="pago">Recebido</SelectItem>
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
            icon={DollarSign}
            title="Nenhuma conta a receber"
            description="Cadastre contas a receber para acompanhar recebimentos."
          />
        </Card>
      ) : (
        <Card className="border-border/60 bg-card/40 p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Descrição</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead>Vencimento</TableHead>
                  <TableHead>Parcelas</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((rev) => {
                  const cfg = statusConfig[rev.payment_status];
                  const Icon = cfg.icon;
                  const isOverdue = rev.payment_status === 'pendente' && rev.due_date && new Date(rev.due_date) < new Date();
                  return (
                    <TableRow key={rev.id}>
                      <TableCell className="text-sm font-medium">{rev.description}</TableCell>
                      <TableCell className="text-right text-sm font-semibold tabular-nums">{formatCurrency(Number(rev.amount))}</TableCell>
                      <TableCell className={cn('text-sm', isOverdue && 'text-destructive font-medium')}>
                        {rev.due_date ? formatDate(rev.due_date) : '—'}
                        {isOverdue && <span className="ml-1 text-xs">(atrasado)</span>}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{rev.installments || 1}x</TableCell>
                      <TableCell>
                        <Badge className={cn('border', cfg.badge)}>
                          <Icon className="mr-1 h-3 w-3" /> {cfg.label}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          {rev.payment_status === 'pendente' && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="gap-1 text-success hover:bg-success/10"
                                onClick={() => handleStatusChange(rev, 'pago')}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Receber
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:bg-destructive/10"
                                onClick={() => handleStatusChange(rev, 'cancelado')}
                              >
                                <XCircle className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            onClick={() => setDeleteId(rev.id)}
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
            <DialogTitle>Nova Conta a Receber</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Descrição *</Label>
              <Input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Ex: Venda de aparelho, Serviço prestado..."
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
                <Label>Vencimento</Label>
                <Input
                  type="date"
                  value={form.due_date}
                  onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Cliente</Label>
                <Select value={form.client_id} onValueChange={(v) => setForm({ ...form, client_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>
                    {clients.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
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
              <Label>Parcelas</Label>
              <Input
                type="number"
                min="1"
                value={form.installments}
                onChange={(e) => setForm({ ...form, installments: e.target.value })}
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
