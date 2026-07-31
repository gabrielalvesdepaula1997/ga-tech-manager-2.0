'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import {
  Plus,
  Trash2,
  Loader2,
  Trophy,
  DollarSign,
  Users,
  Target,
  CheckCircle2,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState } from '@/components/shared/empty-state';
import { LoadingState, ErrorState } from '@/components/shared/states';
import type { Commission, CommissionType, CommissionStatus } from '@/lib/types';

const typeLabels: Record<CommissionType, string> = {
  fixa: 'Fixa',
  percentual: 'Percentual',
  variavel: 'Variável',
};

const statusLabels: Record<CommissionStatus, string> = {
  pendente: 'Pendente',
  paga: 'Paga',
  cancelada: 'Cancelada',
};

const statusBadges: Record<CommissionStatus, string> = {
  pendente: 'border-warning/30 bg-warning/15 text-warning',
  paga: 'border-success/30 bg-success/15 text-success',
  cancelada: 'border-destructive/30 bg-destructive/15 text-destructive',
};

interface FormState {
  user_email: string;
  commission_type: CommissionType;
  commission_value: string;
  amount: string;
}

const emptyForm: FormState = {
  user_email: '',
  commission_type: 'percentual',
  commission_value: '10',
  amount: '0',
};

export default function ComissoesPage() {
  const { user } = useAuth();
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [users, setUsers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [monthlyGoal, setMonthlyGoal] = useState('5000');

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await supabase
      .from('commissions')
      .select('*')
      .order('created_at', { ascending: false });
    if (err) setError(err.message);
    else {
      setCommissions((data ?? []) as Commission[]);
      const uniqueUsers = Array.from(new Set((data ?? []).map((c) => (c as Commission).user_email)));
      setUsers(uniqueUsers);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Ranking by user
  const ranking = useMemo(() => {
    const map: Record<string, { total: number; paid: number; pending: number; count: number }> = {};
    for (const c of commissions) {
      if (c.status === 'cancelada') continue;
      if (!map[c.user_email]) map[c.user_email] = { total: 0, paid: 0, pending: 0, count: 0 };
      map[c.user_email].total += Number(c.amount);
      map[c.user_email].count += 1;
      if (c.status === 'paga') map[c.user_email].paid += Number(c.amount);
      else map[c.user_email].pending += Number(c.amount);
    }
    return Object.entries(map)
      .map(([email, v]) => ({ email, ...v }))
      .sort((a, b) => b.total - a.total);
  }, [commissions]);

  const stats = useMemo(() => ({
    total: commissions.filter((c) => c.status !== 'cancelada').reduce((s, c) => s + Number(c.amount), 0),
    paid: commissions.filter((c) => c.status === 'paga').reduce((s, c) => s + Number(c.amount), 0),
    pending: commissions.filter((c) => c.status === 'pendente').reduce((s, c) => s + Number(c.amount), 0),
  }), [commissions]);

  async function handleSave() {
    if (!form.user_email.trim()) return;
    setSaving(true);
    const { error: err } = await supabase.from('commissions').insert({
      user_email: form.user_email.trim(),
      commission_type: form.commission_type,
      commission_value: Number(form.commission_value) || 0,
      amount: Number(form.amount) || 0,
      status: 'pendente',
    });
    if (err) {
      toast.error('Erro ao cadastrar', { description: err.message });
    } else {
      toast.success('Comissão cadastrada');
      logAudit({
        action: 'commission_create',
        module: 'financeiro',
        entity_type: 'commission',
        description: `Comissão ${typeLabels[form.commission_type]} para ${form.user_email}: ${formatCurrency(Number(form.amount) || 0)}`,
        user_id: user?.id,
        user_email: user?.email,
      });
      setForm(emptyForm);
      setDialogOpen(false);
      load();
    }
    setSaving(false);
  }

  async function handleStatusChange(comm: Commission, status: CommissionStatus) {
    const updates: Partial<Commission> = { status };
    if (status === 'paga') updates.paid_at = new Date().toISOString();
    const { error: err } = await supabase.from('commissions').update(updates).eq('id', comm.id);
    if (err) {
      toast.error('Erro ao atualizar', { description: err.message });
      return;
    }
    toast.success(status === 'paga' ? 'Comissão paga' : 'Status atualizado');
    logAudit({
      action: 'commission_status_change',
      module: 'financeiro',
      entity_type: 'commission',
      entity_id: comm.id,
      description: `Comissão ${status} para ${comm.user_email}`,
      user_id: user?.id,
      user_email: user?.email,
    });
    load();
  }

  async function handleDelete(id: string) {
    const { error: err } = await supabase.from('commissions').delete().eq('id', id);
    if (err) {
      toast.error('Erro ao excluir', { description: err.message });
      return;
    }
    toast.success('Comissão excluída');
    load();
  }

  if (error) return <ErrorState message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Comissões de Técnicos"
        description="Gerencie comissões fixas, variáveis e percentuais"
        actions={
          <Button size="sm" className="gap-2" onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" /> Nova Comissão
          </Button>
        }
      />

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-3">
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
            <Target className="h-4 w-4 text-warning" />
            <p className="text-xs text-muted-foreground">Pendente</p>
          </div>
          <p className="mt-1 text-lg font-semibold text-warning">{formatCurrency(stats.pending)}</p>
        </Card>
      </div>

      <Tabs defaultValue="list">
        <TabsList>
          <TabsTrigger value="list">Comissões</TabsTrigger>
          <TabsTrigger value="ranking">Ranking</TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="mt-4">
          {loading ? (
            <LoadingState />
          ) : commissions.length === 0 ? (
            <Card className="border-border/60 bg-card/40">
              <EmptyState icon={DollarSign} title="Nenhuma comissão" description="Cadastre comissões para os técnicos." />
            </Card>
          ) : (
            <Card className="border-border/60 bg-card/40 p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Técnico</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead className="text-right">Valor Base</TableHead>
                      <TableHead className="text-right">Comissão</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Data</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {commissions.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="text-sm font-medium">{c.user_email}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">{typeLabels[c.commission_type]}</Badge>
                        </TableCell>
                        <TableCell className="text-right text-sm tabular-nums text-muted-foreground">
                          {c.commission_type === 'percentual' ? `${c.commission_value}%` : formatCurrency(Number(c.commission_value))}
                        </TableCell>
                        <TableCell className="text-right text-sm font-semibold tabular-nums">{formatCurrency(Number(c.amount))}</TableCell>
                        <TableCell>
                          <Badge className={cn('border', statusBadges[c.status])}>{statusLabels[c.status]}</Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{formatDate(c.created_at)}</TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1">
                            {c.status === 'pendente' && (
                              <Button variant="ghost" size="sm" className="text-success hover:bg-success/10" onClick={() => handleStatusChange(c, 'paga')}>
                                Pagar
                              </Button>
                            )}
                            <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => handleDelete(c.id)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="ranking" className="mt-4">
          {ranking.length === 0 ? (
            <Card className="border-border/60 bg-card/40">
              <EmptyState icon={Trophy} title="Sem ranking" description="Cadastre comissões para ver o ranking de técnicos." />
            </Card>
          ) : (
            <Card className="border-border/60 bg-card/40">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-primary" />
                  <CardTitle className="text-base">Ranking de Técnicos</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {ranking.map((r, i) => (
                    <div key={r.email} className="flex items-center gap-3">
                      <span className={cn(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                        i === 0 ? 'bg-yellow-500/20 text-yellow-500' :
                        i === 1 ? 'bg-gray-400/20 text-gray-400' :
                        i === 2 ? 'bg-orange-600/20 text-orange-600' :
                        'bg-primary/10 text-primary'
                      )}>
                        {i + 1}
                      </span>
                      <span className="flex-1 truncate text-sm font-medium">{r.email}</span>
                      <Badge variant="secondary" className="text-xs">{r.count} comissões</Badge>
                      <span className="text-sm text-success tabular-nums">{formatCurrency(r.paid)}</span>
                      {r.pending > 0 && <span className="text-xs text-warning tabular-nums">+{formatCurrency(r.pending)}</span>}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Create dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova Comissão</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Técnico (e-mail) *</Label>
              <Input
                value={form.user_email}
                onChange={(e) => setForm({ ...form, user_email: e.target.value })}
                placeholder="tecnico@email.com"
                list="tech-users"
              />
              <datalist id="tech-users">
                {users.map((u) => <option key={u} value={u} />)}
              </datalist>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Tipo de Comissão</Label>
                <Select value={form.commission_type} onValueChange={(v) => setForm({ ...form, commission_type: v as CommissionType })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fixa">Fixa (R$)</SelectItem>
                    <SelectItem value="percentual">Percentual (%)</SelectItem>
                    <SelectItem value="variavel">Variável (R$)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Valor Base</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.commission_value}
                  onChange={(e) => setForm({ ...form, commission_value: e.target.value })}
                  placeholder={form.commission_type === 'percentual' ? '10' : '50'}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Valor da Comissão (R$)</Label>
              <Input
                type="number"
                step="0.01"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={saving || !form.user_email.trim()}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Cadastrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
