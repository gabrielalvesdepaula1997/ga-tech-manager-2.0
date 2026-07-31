'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ClipboardList,
  Wrench,
  Clock,
  CheckCircle2,
  DollarSign,
  TrendingUp,
  Users,
  AlertTriangle,
  ArrowUpRight,
  KanbanSquare,
  Package,
  PackageCheck,
  ShieldCheck,
  PackageSearch,
  TestTube,
  Timer,
  BellRing,
  AlertCircle,
  ShoppingCart,
  CalendarClock,
  Trophy,
} from 'lucide-react';
import { useDashboardData } from '@/hooks/use-dashboard-data';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ServiceOrderStatus } from '@/lib/types';
import { useAuth } from '@/lib/context/auth-context';
import { PageHeader } from '@/components/layout/page-header';
import { StatCard } from '@/components/dashboard/stat-card';
import { FinanceChart } from '@/components/dashboard/finance-chart';
import { RecentOrdersTable } from '@/components/dashboard/recent-orders-table';
import { KanbanBoard } from '@/components/dashboard/kanban-board';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';

export default function DashboardPage() {
  const {
    stats,
    recentOrders,
    financeChart,
    lowStock,
    alerts,
    loading,
    error,
    refetch,
  } = useDashboardData();
  const { isOwner } = useAuth();

  // Local state so Kanban moves feel instant before DB write
  const [orders, setOrders] = useState<typeof recentOrders>(recentOrders);
  useEffect(() => {
    setOrders(recentOrders);
  }, [recentOrders]);

  const handleStatusChange = (id: string, status: ServiceOrderStatus) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === id ? { ...o, status } : o))
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Visão geral do desempenho da sua assistência técnica"
        actions={
          <Button onClick={refetch} variant="outline" size="sm">
            Atualizar
          </Button>
        }
      />

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          Erro ao carregar dados: {error}
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <StatCard
          label="OS Abertas"
          value={stats.openOrders}
          icon={ClipboardList}
          accent="primary"
          loading={loading}
        />
        <StatCard
          label="Em Reparo"
          value={stats.inRepair}
          icon={Wrench}
          accent="info"
          loading={loading}
        />
        <StatCard
          label="Aguardando Aprovação"
          value={stats.awaitingApproval}
          icon={Clock}
          accent="warning"
          loading={loading}
        />
        <StatCard
          label="Prontas"
          value={stats.ready}
          icon={CheckCircle2}
          accent="success"
          loading={loading}
        />
        {isOwner && (
          <StatCard
            label="Faturamento do Mês"
            value={formatCurrency(stats.monthlyRevenue)}
            icon={DollarSign}
            accent="success"
            loading={loading}
          />
        )}
        {isOwner && (
          <StatCard
            label="Lucro"
            value={formatCurrency(stats.monthlyProfit)}
            icon={TrendingUp}
            accent="primary"
            loading={loading}
          />
        )}
        <StatCard
          label="Clientes"
          value={stats.totalClients}
          icon={Users}
          accent="info"
          loading={loading}
        />
        <StatCard
          label="Estoque Baixo"
          value={stats.lowStockCount}
          icon={AlertTriangle}
          accent={stats.lowStockCount > 0 ? 'destructive' : 'success'}
          loading={loading}
        />
        <StatCard
          label="Peças Reservadas"
          value={stats.partsReserved}
          icon={Package}
          accent="info"
          loading={loading}
        />
        <StatCard
          label="Peças Consumidas"
          value={stats.partsConsumed}
          icon={PackageCheck}
          accent="success"
          loading={loading}
        />
        <StatCard
          label="Garantias Ativas"
          value={stats.activeWarranties}
          icon={ShieldCheck}
          accent="primary"
          loading={loading}
        />
        <StatCard
          label="Aguardando Peças"
          value={stats.awaitingParts}
          icon={PackageSearch}
          accent={stats.awaitingParts > 0 ? 'warning' : 'success'}
          loading={loading}
        />
        {isOwner && (
          <StatCard
            label="Ticket Médio"
            value={formatCurrency(stats.avgTicket)}
            icon={TrendingUp}
            accent="primary"
            loading={loading}
          />
        )}
        <StatCard
          label="Em Testes"
          value={stats.inTests}
          icon={TestTube}
          accent="info"
          loading={loading}
        />
        <StatCard
          label="Entregues Hoje"
          value={stats.deliveredToday}
          icon={CheckCircle2}
          accent="success"
          loading={loading}
        />
        <StatCard
          label="Tempo Médio Reparo"
          value={`${stats.avgRepairDays}d`}
          icon={Timer}
          accent="primary"
          loading={loading}
        />
      </div>

      {/* Commercial stats */}
      {isOwner && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <StatCard
            label="Valor do Estoque"
            value={formatCurrency(stats.stockValue)}
            icon={Package}
            accent="info"
            loading={loading}
          />
          <StatCard
            label="Disponíveis"
            value={stats.stockAvailable}
            icon={PackageCheck}
            accent="success"
            loading={loading}
          />
          <StatCard
            label="Reservados"
            value={stats.stockReserved}
            icon={Package}
            accent="warning"
            loading={loading}
          />
          <StatCard
            label="Vendidos"
            value={stats.stockSold}
            icon={ShoppingCart}
            accent="primary"
            loading={loading}
          />
          <StatCard
            label="Lucro Potencial"
            value={formatCurrency(stats.potentialProfit)}
            icon={TrendingUp}
            accent="success"
            loading={loading}
          />
          <StatCard
            label="Vendas do Mês"
            value={stats.monthlySales}
            icon={DollarSign}
            accent="primary"
            loading={loading}
          />
        </div>
      )}

      {/* Sprint 7 indicators */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {isOwner && (
          <StatCard
            label="Receita Hoje"
            value={formatCurrency(stats.revenueToday)}
            icon={DollarSign}
            accent="success"
            loading={loading}
          />
        )}
        <StatCard
          label="Garantias Vencendo"
          value={stats.warrantiesExpiring}
          icon={CalendarClock}
          accent={stats.warrantiesExpiring > 0 ? 'warning' : 'success'}
          loading={loading}
        />
      </div>

      {/* Top products */}
      {isOwner && stats.topProducts.length > 0 && (
        <Card className="border-border/60 bg-card/40">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-primary" />
              <CardTitle className="text-base font-semibold">Produtos Mais Vendidos</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {stats.topProducts.map((p, i) => (
                <div key={p.name} className="flex items-center gap-3">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {i + 1}
                  </span>
                  <span className="flex-1 truncate text-sm font-medium">{p.name}</span>
                  <Badge variant="secondary" className="font-mono text-xs">
                    {p.quantity} un.
                  </Badge>
                  <span className="text-sm tabular-nums text-muted-foreground">
                    {formatCurrency(p.revenue)}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Alerts */}
      {alerts.length > 0 && (
        <Card className="border-border/60 bg-card/40">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div className="flex items-center gap-2">
              <BellRing className="h-5 w-5 text-warning" />
              <CardTitle className="text-base font-semibold">Alertas</CardTitle>
            </div>
            <Badge variant="outline" className="border-warning/30 bg-warning/10 text-warning">
              {alerts.length}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-2">
            {alerts.map((alert) => {
              const severityColor =
                alert.severity === 'destructive'
                  ? 'border-destructive/30 bg-destructive/5'
                  : alert.severity === 'warning'
                    ? 'border-warning/30 bg-warning/5'
                    : 'border-info/30 bg-info/5';
              const Icon =
                alert.severity === 'destructive' ? AlertCircle : AlertTriangle;
              return (
                <Link
                  key={alert.id}
                  href={alert.orderId ? `/ordens/${alert.orderId}` : '/ordens'}
                  className={cn(
                    'flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors hover:bg-accent',
                    severityColor
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      alert.severity === 'destructive'
                        ? 'text-destructive'
                        : alert.severity === 'warning'
                          ? 'text-warning'
                          : 'text-info'
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{alert.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {alert.description}
                    </p>
                  </div>
                </Link>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Chart + Low stock */}
      <div className={cn('grid gap-4 lg:grid-cols-3', !isOwner && 'lg:grid-cols-1')}>
        {isOwner && (
          <Card className="border-border/60 bg-card/40 lg:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-base font-semibold">
                Desempenho Financeiro
              </CardTitle>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-chart-1" /> Receita
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-chart-2" /> Lucro
                </span>
              </div>
            </CardHeader>
            <CardContent>
              <FinanceChart data={financeChart} />
            </CardContent>
          </Card>
        )}

        <Card className={cn('border-border/60 bg-card/40', isOwner && 'lg:col-span-1')}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base font-semibold">
              Estoque Baixo
            </CardTitle>
            <Link href="/estoque">
              <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs">
                Ver tudo <ArrowUpRight className="h-3 w-3" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {lowStock.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
                <CheckCircle2 className="h-8 w-8 text-success/40" />
                <p className="text-sm text-muted-foreground">
                  Tudo em ordem no estoque
                </p>
              </div>
            ) : (
              lowStock.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-lg border border-border/50 bg-background/40 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{item.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.sku}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className="border-destructive/30 bg-destructive/10 text-destructive"
                  >
                    {item.quantity} / {item.min_stock}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent orders + Kanban */}
      <Tabs defaultValue="recent" className="space-y-4">
        <TabsList className="bg-card/40">
          <TabsTrigger value="recent" className="gap-1.5">
            <ClipboardList className="h-4 w-4" />
            Últimas Ordens
          </TabsTrigger>
          <TabsTrigger value="kanban" className="gap-1.5">
            <KanbanSquare className="h-4 w-4" />
            Kanban
          </TabsTrigger>
        </TabsList>

        <TabsContent value="recent" className="mt-0">
          <Card className="border-border/60 bg-card/40">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-base font-semibold">
                Últimas Ordens de Serviço
              </CardTitle>
              <Link href="/ordens">
                <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs">
                  Ver todas <ArrowUpRight className="h-3 w-3" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              <RecentOrdersTable orders={recentOrders} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="kanban" className="mt-0">
          <Card className="border-border/60 bg-card/40 p-0">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border/60 pb-3">
              <div>
                <CardTitle className="text-base font-semibold">
                  Quadro Kanban
                </CardTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Arraste os cartões entre as colunas para atualizar o status
                </p>
              </div>
              <Link href="/ordens">
                <Button variant="outline" size="sm" className="h-7 gap-1 text-xs">
                  Gerenciar OS <ArrowUpRight className="h-3 w-3" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-4">
              <KanbanBoard
                orders={orders}
                onStatusChange={handleStatusChange}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
