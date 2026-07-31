'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Loader2,
  Calendar,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { supabase } from '@/lib/supabase/client';
import { formatCurrency, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LoadingState, ErrorState } from '@/components/shared/states';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

type Period = 'hoje' | 'semana' | 'mes' | 'ano' | 'personalizado';

interface DailyFlow {
  date: string;
  entradas: number;
  saidas: number;
  saldo: number;
}

export default function FluxoCaixaPage() {
  const [period, setPeriod] = useState<Period>('mes');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [flows, setFlows] = useState<DailyFlow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const dateRange = useMemo(() => {
    const now = new Date();
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);

    switch (period) {
      case 'hoje': {
        const start = new Date(now);
        start.setHours(0, 0, 0, 0);
        return { start, end };
      }
      case 'semana': {
        const start = new Date(now);
        start.setDate(start.getDate() - 7);
        return { start, end };
      }
      case 'mes': {
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        return { start, end };
      }
      case 'ano': {
        const start = new Date(now.getFullYear(), 0, 1);
        return { start, end };
      }
      case 'personalizado': {
        const start = dateFrom ? new Date(dateFrom) : new Date(now.getFullYear(), 0, 1);
        const endD = dateTo ? new Date(dateTo) : end;
        endD.setHours(23, 59, 59, 999);
        return { start, end: endD };
      }
    }
  }, [period, dateFrom, dateTo]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { start, end } = dateRange;
      const startStr = start.toISOString().slice(0, 10);
      const endStr = end.toISOString().slice(0, 10);

      const { data, error: err } = await supabase
        .from('transactions')
        .select('type, amount, transaction_date')
        .is('deleted_at', null)
        .gte('transaction_date', startStr)
        .lte('transaction_date', endStr)
        .order('transaction_date', { ascending: true });

      if (err) {
        setError(err.message);
        setLoading(false);
        return;
      }

      // Group by date
      const dayMap: Record<string, { entradas: number; saidas: number }> = {};
      for (const t of (data ?? []) as { type: string; amount: number; transaction_date: string }[]) {
        const date = t.transaction_date?.slice(0, 10) ?? '';
        if (!dayMap[date]) dayMap[date] = { entradas: 0, saidas: 0 };
        if (t.type === 'receita') dayMap[date].entradas += Number(t.amount);
        else dayMap[date].saidas += Number(t.amount);
      }

      // Build daily flow with running balance
      let runningBalance = 0;
      const dailyFlows: DailyFlow[] = Object.entries(dayMap)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, v]) => {
          const saldo = v.entradas - v.saidas;
          runningBalance += saldo;
          return { date, entradas: v.entradas, saidas: v.saidas, saldo: runningBalance };
        });

      setFlows(dailyFlows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar');
    }
    setLoading(false);
  }, [dateRange]);

  useEffect(() => {
    load();
  }, [load]);

  const totals = useMemo(() => {
    const entradas = flows.reduce((s, f) => s + f.entradas, 0);
    const saidas = flows.reduce((s, f) => s + f.saidas, 0);
    return { entradas, saidas, saldo: entradas - saidas };
  }, [flows]);

  if (error) return <ErrorState message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fluxo de Caixa"
        description="Acompanhe entradas, saídas e saldo ao longo do tempo"
        actions={
          <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
            <SelectTrigger className="h-9 w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="hoje">Hoje</SelectItem>
              <SelectItem value="semana">Semana</SelectItem>
              <SelectItem value="mes">Mês</SelectItem>
              <SelectItem value="ano">Ano</SelectItem>
              <SelectItem value="personalizado">Personalizado</SelectItem>
            </SelectContent>
          </Select>
        }
      />

      {period === 'personalizado' && (
        <div className="flex items-end gap-3">
          <div className="space-y-1.5">
            <label className="text-xs text-muted-foreground">De</label>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-9 rounded-lg border border-border/60 bg-card/40 px-3 text-sm" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-muted-foreground">Até</label>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-9 rounded-lg border border-border/60 bg-card/40 px-3 text-sm" />
          </div>
          <Button variant="outline" size="sm" onClick={load}>Atualizar</Button>
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-success" />
            <p className="text-xs text-muted-foreground">Entradas</p>
          </div>
          <p className="mt-1 text-lg font-semibold text-success">{formatCurrency(totals.entradas)}</p>
        </Card>
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <TrendingDown className="h-4 w-4 text-destructive" />
            <p className="text-xs text-muted-foreground">Saídas</p>
          </div>
          <p className="mt-1 text-lg font-semibold text-destructive">{formatCurrency(totals.saidas)}</p>
        </Card>
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-primary" />
            <p className="text-xs text-muted-foreground">Saldo</p>
          </div>
          <p className={cn('mt-1 text-lg font-bold', totals.saldo >= 0 ? 'text-primary' : 'text-destructive')}>
            {formatCurrency(totals.saldo)}
          </p>
        </Card>
      </div>

      {/* Chart */}
      <Card className="border-border/60 bg-card/40">
        <CardHeader>
          <CardTitle className="text-base">Saldo Diário</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
            </div>
          ) : flows.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={flows}>
                <defs>
                  <linearGradient id="colorSaldo" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={(v) => formatDate(v)} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={(v) => `R$ ${(v / 1000).toFixed(0)}k`} />
                <Tooltip
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }}
                  formatter={(value: number) => formatCurrency(value)}
                />
                <Area type="monotone" dataKey="saldo" stroke="#2563EB" fill="url(#colorSaldo)" name="Saldo" />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">Sem dados no período</p>
          )}
        </CardContent>
      </Card>

      {/* Daily breakdown table */}
      {flows.length > 0 && (
        <Card className="border-border/60 bg-card/40 p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead className="text-right">Entradas</TableHead>
                  <TableHead className="text-right">Saídas</TableHead>
                  <TableHead className="text-right">Saldo do Dia</TableHead>
                  <TableHead className="text-right">Saldo Acumulado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {flows.map((f) => (
                  <TableRow key={f.date}>
                    <TableCell className="text-sm font-medium">{formatDate(f.date)}</TableCell>
                    <TableCell className="text-right text-sm text-success tabular-nums">{formatCurrency(f.entradas)}</TableCell>
                    <TableCell className="text-right text-sm text-destructive tabular-nums">{formatCurrency(f.saidas)}</TableCell>
                    <TableCell className={cn('text-right text-sm tabular-nums', f.entradas - f.saidas >= 0 ? 'text-success' : 'text-destructive')}>
                      {formatCurrency(f.entradas - f.saidas)}
                    </TableCell>
                    <TableCell className={cn('text-right text-sm font-semibold tabular-nums', f.saldo >= 0 ? 'text-primary' : 'text-destructive')}>
                      {formatCurrency(f.saldo)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}
    </div>
  );
}
