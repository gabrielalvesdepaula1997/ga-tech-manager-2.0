'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import {
  TrendingUp,
  DollarSign,
  ClipboardList,
  Clock,
  ShieldCheck,
  Users,
  Trophy,
  Package,
  Smartphone,
  Award,
  Loader2,
  Calendar,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  Area,
  AreaChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
} from 'recharts';
import { supabase } from '@/lib/supabase/client';
import { useAuth } from '@/lib/context/auth-context';
import { formatCurrency, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LoadingState, ErrorState } from '@/components/shared/states';

type PeriodKey = 'hoje' | '7dias' | '30dias' | '90dias' | 'ano' | 'personalizado';

interface ExecStats {
  monthlyRevenue: number;
  grossProfit: number;
  netProfit: number;
  avgTicket: number;
  openOrders: number;
  closedOrders: number;
  overdueOrders: number;
  avgRepairDays: number;
  activeWarranties: number;
  returns: number;
  recurringClients: number;
}

interface ChartPoint {
  label: string;
  receita: number;
  despesa: number;
  lucro: number;
}

interface TopItem {
  name: string;
  count: number;
  revenue?: number;
}

const periodDays: Record<PeriodKey, number> = {
  hoje: 1,
  '7dias': 7,
  '30dias': 30,
  '90dias': 90,
  ano: 365,
  personalizado: 30,
};

export default function ExecutiveDashboard() {
  const { isOwner } = useAuth();
  const [period, setPeriod] = useState<PeriodKey>('30dias');
  const [stats, setStats] = useState<ExecStats | null>(null);
  const [chartData, setChartData] = useState<ChartPoint[]>([]);
  const [topServices, setTopServices] = useState<TopItem[]>([]);
  const [topParts, setTopParts] = useState<TopItem[]>([]);
  const [topDevices, setTopDevices] = useState<TopItem[]>([]);
  const [topBrands, setTopBrands] = useState<TopItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    const days = periodDays[period];
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    const startISO = startDate.toISOString();

    try {
      const [ordersRes, txnsRes, clientsRes, returnsRes, reservationsRes] = await Promise.all([
        supabase.from('service_orders').select('*'),
        supabase.from('transactions').select('*').gte('transaction_date', startISO.slice(0, 10)),
        supabase.from('clients').select('id,name').is('deleted_at', null),
        supabase.from('warranty_returns').select('id,return_date,resolved_at'),
        supabase.from('os_parts_reservations').select('inventory_item:inventory_items(name),quantity,status'),
      ]);

      const orders = (ordersRes.data ?? []) as Record<string, unknown>[];
      const transactions = (txnsRes.data ?? []) as Record<string, unknown>[];
      const clients = (clientsRes.data ?? []) as { id: string; name: string }[];
      const returns = (returnsRes.data ?? []) as { id: string; return_date: string; resolved_at: string | null }[];
      const reservations = (reservationsRes.data ?? []) as unknown as { inventory_item: { name: string } | null; quantity: number; status: string }[];

      // Stats
      const openStatuses = ['recebido', 'diagnostico', 'aguardando_aprovacao', 'aguardando_peca', 'em_reparo', 'em_testes'];
      const openOrders = orders.filter((o) => openStatuses.includes(o.status as string));
      const closedOrders = orders.filter((o) => o.status === 'entregue' || o.status === 'cancelada');
      const overdue = openOrders.filter((o) => {
        const received = new Date(o.received_at as string);
        return received < new Date(Date.now() - 7 * 86400000);
      });

      const revenue = transactions.filter((t) => t.type === 'receita').reduce((s, t) => s + Number(t.amount), 0);
      const expenses = transactions.filter((t) => t.type === 'despesa').reduce((s, t) => s + Number(t.amount), 0);
      const grossProfit = revenue - expenses;
      const netProfit = grossProfit * 0.85;

      const completedOrders = orders.filter((o) => o.status === 'pronto' || o.status === 'entregue');
      const avgTicket = completedOrders.length > 0
        ? completedOrders.reduce((s, o) => s + Number(o.total_cost), 0) / completedOrders.length
        : 0;

      const repairTimes = completedOrders
        .filter((o) => o.completed_at && o.received_at)
        .map((o) => (new Date(o.completed_at as string).getTime() - new Date(o.received_at as string).getTime()) / 86400000);
      const avgRepairDays = repairTimes.length > 0
        ? (repairTimes.reduce((s, d) => s + d, 0) / repairTimes.length).toFixed(1)
        : '0';

      const activeWarranties = orders.filter((o) =>
        o.warranty_expires_at && o.status === 'entregue' && new Date(o.warranty_expires_at as string) > new Date()
      );

      // Recurring clients (more than 1 order)
      const clientOrderCount: Record<string, number> = {};
      orders.forEach((o) => {
        const cid = o.client_id as string;
        if (cid) clientOrderCount[cid] = (clientOrderCount[cid] ?? 0) + 1;
      });
      const recurringClients = Object.values(clientOrderCount).filter((c) => c > 1).length;

      setStats({
        monthlyRevenue: revenue,
        grossProfit,
        netProfit,
        avgTicket,
        openOrders: openOrders.length,
        closedOrders: closedOrders.length,
        overdueOrders: overdue.length,
        avgRepairDays: Number(avgRepairDays),
        activeWarranties: activeWarranties.length,
        returns: returns.length,
        recurringClients,
      });

      // Chart data — group by day/week/month depending on period
      const chartPoints: ChartPoint[] = [];
      const grouped: Record<string, { receita: number; despesa: number }> = {};

      transactions.forEach((t) => {
        const date = (t.transaction_date as string)?.slice(0, 10);
        if (!date) return;
        if (!grouped[date]) grouped[date] = { receita: 0, despesa: 0 };
        if (t.type === 'receita') grouped[date].receita += Number(t.amount);
        else grouped[date].despesa += Number(t.amount);
      });

      const sortedDates = Object.keys(grouped).sort();
      sortedDates.forEach((date) => {
        const d = new Date(date);
        const label = period === 'hoje' || period === '7dias'
          ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
          : d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
        chartPoints.push({
          label,
          receita: grouped[date].receita,
          despesa: grouped[date].despesa,
          lucro: grouped[date].receita - grouped[date].despesa,
        });
      });

      setChartData(chartPoints.length > 0 ? chartPoints : [
        { label: 'Sem dados', receita: 0, despesa: 0, lucro: 0 },
      ]);

      // Top 10 services
      const serviceCount: Record<string, number> = {};
      completedOrders.forEach((o) => {
        const svc = (o.service_description as string) ?? 'Não especificado';
        serviceCount[svc] = (serviceCount[svc] ?? 0) + 1;
      });
      setTopServices(
        Object.entries(serviceCount)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 10)
      );

      // Top 10 parts
      const partCount: Record<string, number> = {};
      reservations.forEach((r) => {
        if (r.status === 'consumida' && r.inventory_item?.name) {
          partCount[r.inventory_item.name] = (partCount[r.inventory_item.name] ?? 0) + r.quantity;
        }
      });
      setTopParts(
        Object.entries(partCount)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 10)
      );

      // Top 10 devices
      const deviceCount: Record<string, number> = {};
      orders.forEach((o) => {
        const dev = o.device as { brand: string; model: string } | null;
        if (dev) {
          const name = `${dev.brand} ${dev.model}`.trim();
          deviceCount[name] = (deviceCount[name] ?? 0) + 1;
        }
      });
      setTopDevices(
        Object.entries(deviceCount)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 10)
      );

      // Top 10 brands
      const brandCount: Record<string, number> = {};
      orders.forEach((o) => {
        const dev = o.device as { brand: string } | null;
        if (dev?.brand) {
          brandCount[dev.brand] = (brandCount[dev.brand] ?? 0) + 1;
        }
      });
      setTopBrands(
        Object.entries(brandCount)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 10)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dados');
    }
    setLoading(false);
  }, [period]);

  useEffect(() => {
    load();
  }, [load]);

  if (!isOwner) {
    return (
      <div className="flex items-center justify-center py-20 text-center">
        <div>
          <ShieldCheck className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
          <p className="text-sm text-muted-foreground">
            Acesso restrito ao proprietário
          </p>
        </div>
      </div>
    );
  }

  const pieData = stats ? [
    { name: 'Abertas', value: stats.openOrders, color: 'hsl(var(--primary))' },
    { name: 'Fechadas', value: stats.closedOrders, color: 'hsl(var(--success))' },
    { name: 'Atrasadas', value: stats.overdueOrders, color: 'hsl(var(--destructive))' },
  ] : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard Executivo"
        description="Indicadores estratégicos e análise de desempenho"
        actions={
          <Select value={period} onValueChange={(v) => setPeriod(v as PeriodKey)}>
            <SelectTrigger className="h-9 w-[160px]">
              <Calendar className="mr-2 h-4 w-4" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="hoje">Hoje</SelectItem>
              <SelectItem value="7dias">7 dias</SelectItem>
              <SelectItem value="30dias">30 dias</SelectItem>
              <SelectItem value="90dias">90 dias</SelectItem>
              <SelectItem value="ano">Ano</SelectItem>
            </SelectContent>
          </Select>
        }
      />

      {error ? (
        <ErrorState message={error} />
      ) : loading ? (
        <LoadingState />
      ) : (
        <>
          {/* KPI cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <KPICard label="Receita" value={formatCurrency(stats?.monthlyRevenue ?? 0)} icon={DollarSign} accent="success" />
            <KPICard label="Lucro Bruto" value={formatCurrency(stats?.grossProfit ?? 0)} icon={TrendingUp} accent="primary" />
            <KPICard label="Lucro Líquido" value={formatCurrency(stats?.netProfit ?? 0)} icon={TrendingUp} accent="info" />
            <KPICard label="Ticket Médio" value={formatCurrency(stats?.avgTicket ?? 0)} icon={DollarSign} accent="primary" />
            <KPICard label="OS Abertas" value={stats?.openOrders ?? 0} icon={ClipboardList} accent="info" />
            <KPICard label="OS Fechadas" value={stats?.closedOrders ?? 0} icon={ClipboardList} accent="success" />
            <KPICard label="OS Atrasadas" value={stats?.overdueOrders ?? 0} icon={Clock} accent="destructive" />
            <KPICard label="Tempo Médio" value={`${stats?.avgRepairDays ?? 0}d`} icon={Clock} accent="warning" />
            <KPICard label="Garantias Ativas" value={stats?.activeWarranties ?? 0} icon={ShieldCheck} accent="success" />
            <KPICard label="Retornos" value={stats?.returns ?? 0} icon={ClipboardList} accent="warning" />
            <KPICard label="Clientes Recorrentes" value={stats?.recurringClients ?? 0} icon={Users} accent="primary" />
          </div>

          {/* Charts */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Line chart — Revenue over time */}
            <Card className="border-border/60 bg-card/40">
              <CardHeader>
                <CardTitle className="text-base">Receita x Despesa (Linha)</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: 'hsl(var(--popover))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px',
                      }}
                    />
                    <Line type="monotone" dataKey="receita" stroke="hsl(var(--chart-1))" strokeWidth={2} name="Receita" />
                    <Line type="monotone" dataKey="despesa" stroke="hsl(var(--chart-4))" strokeWidth={2} name="Despesa" />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Bar chart — Profit over time */}
            <Card className="border-border/60 bg-card/40">
              <CardHeader>
                <CardTitle className="text-base">Lucro por Período (Barras)</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: 'hsl(var(--popover))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px',
                      }}
                    />
                    <Bar dataKey="lucro" fill="hsl(var(--chart-2))" name="Lucro" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Pie chart — OS distribution */}
            <Card className="border-border/60 bg-card/40">
              <CardHeader>
                <CardTitle className="text-base">Distribuição de OS (Pizza)</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {pieData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Pie>
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: 'hsl(var(--popover))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="mt-2 flex justify-center gap-4">
                  {pieData.map((entry) => (
                    <div key={entry.name} className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
                      <span className="text-xs text-muted-foreground">{entry.name}: {entry.value}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Area chart — Revenue trend */}
            <Card className="border-border/60 bg-card/40">
              <CardHeader>
                <CardTitle className="text-base">Tendência de Receita (Área)</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="receitaGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--chart-1))" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="hsl(var(--chart-1))" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: 'hsl(var(--popover))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px',
                      }}
                    />
                    <Area type="monotone" dataKey="receita" stroke="hsl(var(--chart-1))" strokeWidth={2} fill="url(#receitaGradient)" name="Receita" />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* Top 10 lists */}
          <div className="grid gap-4 lg:grid-cols-2">
            <TopList title="Top 10 Serviços" icon={Trophy} items={topServices} />
            <TopList title="Top 10 Peças" icon={Package} items={topParts} />
            <TopList title="Top 10 Aparelhos" icon={Smartphone} items={topDevices} />
            <TopList title="Top 10 Marcas" icon={Award} items={topBrands} />
          </div>
        </>
      )}
    </div>
  );
}

function KPICard({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string | number;
  icon: typeof DollarSign;
  accent: 'primary' | 'success' | 'info' | 'warning' | 'destructive';
}) {
  const accentMap = {
    primary: 'text-primary',
    success: 'text-success',
    info: 'text-info',
    warning: 'text-warning',
    destructive: 'text-destructive',
  };
  return (
    <Card className="border-border/60 bg-card/40 p-4">
      <div className="flex items-center gap-2">
        <Icon className={cn('h-4 w-4', accentMap[accent])} />
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
    </Card>
  );
}

function TopList({
  title,
  icon: Icon,
  items,
}: {
  title: string;
  icon: typeof Trophy;
  items: TopItem[];
}) {
  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Icon className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">{title}</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Sem dados para o período
          </p>
        ) : (
          <div className="space-y-2">
            {items.map((item, i) => (
              <div key={item.name} className="flex items-center gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                  {i + 1}
                </span>
                <span className="flex-1 truncate text-sm font-medium">{item.name}</span>
                <Badge variant="secondary" className="font-mono text-xs">
                  {item.count}x
                </Badge>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
