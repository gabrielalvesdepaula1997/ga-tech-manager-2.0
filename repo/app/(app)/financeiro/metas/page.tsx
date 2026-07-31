'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import {
  Plus,
  Trash2,
  Loader2,
  Target,
  TrendingUp,
  Calendar,
  CheckCircle2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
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
import type { Goal, GoalType } from '@/lib/types';

const goalTypeLabels: Record<GoalType, string> = {
  diaria: 'Diária',
  semanal: 'Semanal',
  mensal: 'Mensal',
  anual: 'Anual',
};

interface FormState {
  goal_type: GoalType;
  target_amount: string;
  target_count: string;
  period_start: string;
  period_end: string;
  description: string;
}

function getDefaultDates(type: GoalType): { start: string; end: string } {
  const now = new Date();
  let start = new Date(now);
  let end = new Date(now);
  switch (type) {
    case 'diaria':
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
      break;
    case 'semanal':
      start.setDate(now.getDate() - now.getDay());
      end = new Date(start);
      end.setDate(end.getDate() + 6);
      break;
    case 'mensal':
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      break;
    case 'anual':
      start = new Date(now.getFullYear(), 0, 1);
      end = new Date(now.getFullYear(), 11, 31);
      break;
  }
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

export default function MetasPage() {
  const { user } = useAuth();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>({
    goal_type: 'mensal',
    target_amount: '5000',
    target_count: '',
    period_start: getDefaultDates('mensal').start,
    period_end: getDefaultDates('mensal').end,
    description: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await supabase
      .from('goals')
      .select('*')
      .order('period_start', { ascending: false });
    if (err) setError(err.message);
    else setGoals((data ?? []) as Goal[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Fetch actual revenue for comparison
  const [actualRevenue, setActualRevenue] = useState<Record<string, number>>({});

  useEffect(() => {
    if (goals.length === 0) return;
    (async () => {
      const map: Record<string, number> = {};
      for (const g of goals) {
        const { data } = await supabase
          .from('transactions')
          .select('amount')
          .eq('type', 'receita')
          .is('deleted_at', null)
          .gte('transaction_date', g.period_start)
          .lte('transaction_date', g.period_end);
        map[g.id] = (data ?? []).reduce((s, t) => s + Number(t.amount), 0);
      }
      setActualRevenue(map);
    })();
  }, [goals]);

  async function handleSave() {
    if (!form.target_amount) return;
    setSaving(true);
    const { error: err } = await supabase.from('goals').insert({
      goal_type: form.goal_type,
      target_amount: Number(form.target_amount),
      target_count: form.target_count ? Number(form.target_count) : null,
      period_start: form.period_start,
      period_end: form.period_end,
      description: form.description.trim() || null,
    });
    if (err) {
      toast.error('Erro ao cadastrar', { description: err.message });
    } else {
      toast.success('Meta cadastrada');
      logAudit({
        action: 'goal_create',
        module: 'financeiro',
        entity_type: 'goal',
        description: `Meta ${goalTypeLabels[form.goal_type]}: ${formatCurrency(Number(form.target_amount))}`,
        user_id: user?.id,
        user_email: user?.email,
      });
      setDialogOpen(false);
      load();
    }
    setSaving(false);
  }

  async function handleDelete(id: string) {
    const { error: err } = await supabase.from('goals').delete().eq('id', id);
    if (err) {
      toast.error('Erro ao excluir', { description: err.message });
      return;
    }
    toast.success('Meta excluída');
    load();
  }

  function handleTypeChange(type: GoalType) {
    const dates = getDefaultDates(type);
    setForm({ ...form, goal_type: type, period_start: dates.start, period_end: dates.end });
  }

  const chartData = useMemo(() => {
    return goals.map((g) => ({
      name: goalTypeLabels[g.goal_type],
      Meta: Number(g.target_amount),
      Realizado: actualRevenue[g.id] ?? 0,
    }));
  }, [goals, actualRevenue]);

  if (error) return <ErrorState message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Metas"
        description="Defina metas diárias, semanais, mensais e anuais"
        actions={
          <Button size="sm" className="gap-2" onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" /> Nova Meta
          </Button>
        }
      />

      {/* Chart */}
      {chartData.length > 0 && (
        <Card className="border-border/60 bg-card/40">
          <CardHeader>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-primary" />
              <CardTitle className="text-base">Meta x Realizado</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={(v) => `R$ ${(v / 1000).toFixed(0)}k`} />
                <Tooltip
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }}
                  formatter={(value: number) => formatCurrency(value)}
                />
                <Bar dataKey="Meta" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Realizado" fill="#22C55E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Goals table */}
      {loading ? (
        <LoadingState />
      ) : goals.length === 0 ? (
        <Card className="border-border/60 bg-card/40">
          <EmptyState icon={Target} title="Nenhuma meta" description="Defina metas para acompanhar o desempenho." />
        </Card>
      ) : (
        <Card className="border-border/60 bg-card/40 p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead className="text-right">Meta</TableHead>
                  <TableHead className="text-right">Realizado</TableHead>
                  <TableHead className="text-right">% Atingido</TableHead>
                  <TableHead>Período</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {goals.map((g) => {
                  const actual = actualRevenue[g.id] ?? 0;
                  const pct = Number(g.target_amount) > 0 ? Math.round((actual / Number(g.target_amount)) * 100) : 0;
                  const achieved = pct >= 100;
                  return (
                    <TableRow key={g.id}>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">{goalTypeLabels[g.goal_type]}</Badge>
                      </TableCell>
                      <TableCell className="text-sm">{g.description ?? '—'}</TableCell>
                      <TableCell className="text-right text-sm font-semibold tabular-nums">{formatCurrency(Number(g.target_amount))}</TableCell>
                      <TableCell className="text-right text-sm tabular-nums">{formatCurrency(actual)}</TableCell>
                      <TableCell className="text-right">
                        <span className={cn(
                          'text-sm font-bold tabular-nums',
                          achieved ? 'text-success' : pct >= 75 ? 'text-warning' : 'text-destructive'
                        )}>
                          {pct}%
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDate(g.period_start)} — {formatDate(g.period_end)}
                      </TableCell>
                      <TableCell>
                        {achieved ? (
                          <Badge className="border-success/30 bg-success/15 text-success">
                            <CheckCircle2 className="mr-1 h-3 w-3" /> Atingida
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-xs">Em andamento</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => handleDelete(g.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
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
            <DialogTitle>Nova Meta</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Tipo de Meta</Label>
                <Select value={form.goal_type} onValueChange={(v) => handleTypeChange(v as GoalType)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="diaria">Diária</SelectItem>
                    <SelectItem value="semanal">Semanal</SelectItem>
                    <SelectItem value="mensal">Mensal</SelectItem>
                    <SelectItem value="anual">Anual</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Valor da Meta (R$) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.target_amount}
                  onChange={(e) => setForm({ ...form, target_amount: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Quantidade (OS/Vendas) — opcional</Label>
              <Input
                type="number"
                value={form.target_count}
                onChange={(e) => setForm({ ...form, target_count: e.target.value })}
                placeholder="Ex: 50"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Início</Label>
                <Input type="date" value={form.period_start} onChange={(e) => setForm({ ...form, period_start: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Fim</Label>
                <Input type="date" value={form.period_end} onChange={(e) => setForm({ ...form, period_end: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Descrição</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={saving || !form.target_amount}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Cadastrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
