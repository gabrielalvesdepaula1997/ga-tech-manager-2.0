'use client';

import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase/client';
import type {
  ServiceOrderWithRelations,
  Transaction,
  InventoryItem,
  Client,
} from '@/lib/types';

export interface DashboardStats {
  openOrders: number;
  inRepair: number;
  awaitingApproval: number;
  ready: number;
  monthlyRevenue: number;
  monthlyProfit: number;
  totalClients: number;
  lowStockCount: number;
  partsReserved: number;
  partsConsumed: number;
  activeWarranties: number;
  awaitingParts: number;
  avgTicket: number;
  inTests: number;
  deliveredToday: number;
  avgRepairDays: number;
  stockValue: number;
  stockAvailable: number;
  stockReserved: number;
  stockSold: number;
  potentialProfit: number;
  monthlySales: number;
  salesAvgTicket: number;
  revenueToday: number;
  warrantiesExpiring: number;
  topProducts: { name: string; quantity: number; revenue: number }[];
}

export interface MonthlyFinance {
  month: string;
  receita: number;
  despesa: number;
  lucro: number;
}

export interface DashboardAlert {
  id: string;
  type: 'stale_os' | 'unused_reservation' | 'warranty_expiring' | 'awaiting_pickup';
  title: string;
  description: string;
  severity: 'warning' | 'info' | 'destructive';
  orderId?: string;
  orderNumber?: string;
}

export interface DashboardData {
  stats: DashboardStats;
  recentOrders: ServiceOrderWithRelations[];
  financeChart: MonthlyFinance[];
  lowStock: InventoryItem[];
  alerts: DashboardAlert[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

const emptyStats: DashboardStats = {
  openOrders: 0,
  inRepair: 0,
  awaitingApproval: 0,
  ready: 0,
  monthlyRevenue: 0,
  monthlyProfit: 0,
  totalClients: 0,
  lowStockCount: 0,
  partsReserved: 0,
  partsConsumed: 0,
  activeWarranties: 0,
  awaitingParts: 0,
  avgTicket: 0,
  inTests: 0,
  deliveredToday: 0,
  avgRepairDays: 0,
  stockValue: 0,
  stockAvailable: 0,
  stockReserved: 0,
  stockSold: 0,
  potentialProfit: 0,
  monthlySales: 0,
  salesAvgTicket: 0,
  revenueToday: 0,
  warrantiesExpiring: 0,
  topProducts: [],
};

export function useDashboardData(): DashboardData {
  const [stats, setStats] = useState<DashboardStats>(emptyStats);
  const [recentOrders, setRecentOrders] = useState<
    ServiceOrderWithRelations[]
  >([]);
  const [financeChart, setFinanceChart] = useState<MonthlyFinance[]>([]);
  const [lowStock, setLowStock] = useState<InventoryItem[]>([]);
  const [alerts, setAlerts] = useState<DashboardAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);

    const now = new Date();
    const yearStart = new Date(now.getFullYear(), 0, 1);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    const [
      ordersRes,
      clientsRes,
      inventoryRes,
      transactionsRes,
      reservationsRes,
      devicesRes,
      salesRes,
    ] = await Promise.all([
      supabase
        .from('service_orders')
        .select('*, client:clients(id,name), device:devices(id,type,brand,model)')
        .order('created_at', { ascending: false }),
      supabase.from('clients').select('id', { count: 'exact', head: true }),
      supabase.from('inventory_items').select('*'),
      supabase
        .from('transactions')
        .select('*')
        .gte('transaction_date', yearStart.toISOString().slice(0, 10)),
      supabase.from('os_parts_reservations').select('status'),
      supabase
        .from('devices_for_sale')
        .select('id, status, profit, sale_price')
        .is('deleted_at', null),
      supabase
        .from('sales')
        .select('id, total, sold_at')
        .is('deleted_at', null),
    ]);

    if (ordersRes.error) {
      setError(ordersRes.error.message);
      setLoading(false);
      return;
    }

    const orders = (ordersRes.data ?? []) as ServiceOrderWithRelations[];
    const inventory = (inventoryRes.data ?? []) as InventoryItem[];
    const transactions = (transactionsRes.data ?? []) as Transaction[];
    const reservations = (reservationsRes.data ?? []) as { status: string }[];
    const devicesForSale = (devicesRes.data ?? []) as {
      id: string;
      status: string;
      profit: number;
      sale_price: number;
    }[];
    const allSales = (salesRes.data ?? []) as {
      id: string;
      total: number;
      sold_at: string;
    }[];

    const partsReserved = reservations.filter((r) => r.status === 'reservada').length;
    const partsConsumed = reservations.filter((r) => r.status === 'consumida').length;
    const awaitingParts = orders.filter((o) => o.status === 'aguardando_peca').length;
    const inTests = orders.filter((o) => o.status === 'em_testes').length;

    const todayDate = new Date();
    const todayStr = todayDate.toISOString().slice(0, 10);
    const deliveredToday = orders.filter(
      (o) => o.delivered_at && o.delivered_at.slice(0, 10) === todayStr
    ).length;

    // Average repair time: from received_at to completed_at (in days)
    const repairDurations: number[] = [];
    for (const o of orders) {
      if (o.received_at && o.completed_at) {
        const diff =
          (new Date(o.completed_at).getTime() -
            new Date(o.received_at).getTime()) /
          (1000 * 60 * 60 * 24);
        if (diff >= 0) repairDurations.push(diff);
      }
    }
    const avgRepairDays =
      repairDurations.length > 0
        ? Math.round(
            (repairDurations.reduce((s, d) => s + d, 0) /
              repairDurations.length) *
              10
          ) / 10
        : 0;

    const today = new Date();
    const activeWarranties = orders.filter(
      (o) =>
        o.warranty_expires_at &&
        new Date(o.warranty_expires_at) > today &&
        o.status === 'entregue'
    ).length;

    const completedOrders = orders.filter(
      (o) => o.status === 'pronto' || o.status === 'entregue'
    );
    const avgTicket =
      completedOrders.length > 0
        ? completedOrders.reduce((s, o) => s + Number(o.total_cost), 0) /
          completedOrders.length
        : 0;

    // Stats
    const openStatuses = [
      'recebido',
      'diagnostico',
      'aguardando_aprovacao',
      'aguardando_peca',
      'em_reparo',
      'em_testes',
    ];
    const openOrders = orders.filter((o) => openStatuses.includes(o.status));
    const monthlyTx = transactions.filter((t) => {
      const d = new Date(t.transaction_date);
      return d >= monthStart && d <= monthEnd;
    });
    const monthlyRevenue = monthlyTx
      .filter((t) => t.type === 'receita')
      .reduce((s, t) => s + Number(t.amount), 0);
    const monthlyExpense = monthlyTx
      .filter((t) => t.type === 'despesa')
      .reduce((s, t) => s + Number(t.amount), 0);
    const lowStockItems = inventory.filter(
      (i) => i.quantity <= i.min_stock
    );

    // Commercial stats
    const stockValue = inventory.reduce(
      (s, i) => s + (Number(i.unit_cost) || 0) * (i.quantity ?? 0),
      0
    );
    const stockAvailable = inventory.filter(
      (i) => (i.quantity ?? 0) > 0 && !i.discard_status
    ).length;
    const stockReserved = devicesForSale.filter(
      (d) => d.status === 'reservado'
    ).length;
    const stockSold = devicesForSale.filter(
      (d) => d.status === 'vendido'
    ).length;
    const potentialProfit = devicesForSale
      .filter((d) => d.status === 'disponivel')
      .reduce((s, d) => s + (d.profit || 0), 0);
    const monthlySales = allSales.filter((s) => {
      const d = new Date(s.sold_at);
      return d >= monthStart && d <= monthEnd;
    });
    const salesAvgTicket =
      monthlySales.length > 0
        ? monthlySales.reduce((s, t) => s + Number(t.total), 0) /
          monthlySales.length
        : 0;

    // Sprint 7: new indicators
    const revenueToday = transactions
      .filter((t) => t.type === 'receita' && t.transaction_date?.slice(0, 10) === todayStr)
      .reduce((s, t) => s + Number(t.amount), 0);

    const warrantiesExpiring = orders.filter(
      (o) =>
        o.warranty_expires_at &&
        o.status === 'entregue' &&
        new Date(o.warranty_expires_at) > todayDate &&
        new Date(o.warranty_expires_at) < warrantyThreshold
    ).length;

    // Top products from sale_items (PDV) — fetch separately
    let topProducts: { name: string; quantity: number; revenue: number }[] = [];
    const { data: saleItemsData } = await supabase
      .from('sale_items')
      .select('description, quantity, total')
      .gte('created_at', monthStart.toISOString());
    if (saleItemsData) {
      const productMap: Record<string, { quantity: number; revenue: number }> = {};
      for (const si of saleItemsData as { description: string; quantity: number; total: number }[]) {
        if (!productMap[si.description]) {
          productMap[si.description] = { quantity: 0, revenue: 0 };
        }
        productMap[si.description].quantity += si.quantity;
        productMap[si.description].revenue += Number(si.total);
      }
      topProducts = Object.entries(productMap)
        .map(([name, v]) => ({ name, ...v }))
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 5);
    }

    setStats({
      openOrders: openOrders.length,
      inRepair: orders.filter((o) => o.status === 'em_reparo').length,
      awaitingApproval: orders.filter(
        (o) => o.status === 'aguardando_aprovacao'
      ).length,
      ready: orders.filter((o) => o.status === 'pronto').length,
      monthlyRevenue,
      monthlyProfit: monthlyRevenue - monthlyExpense,
      totalClients: clientsRes.count ?? 0,
      lowStockCount: lowStockItems.length,
      partsReserved,
      partsConsumed,
      activeWarranties,
      awaitingParts,
      avgTicket,
      inTests,
      deliveredToday,
      avgRepairDays,
      stockValue,
      stockAvailable,
      stockReserved,
      stockSold,
      potentialProfit,
      monthlySales: monthlySales.length,
      salesAvgTicket,
      revenueToday,
      warrantiesExpiring,
      topProducts,
    });

    setRecentOrders(orders.slice(0, 8));
    setLowStock(lowStockItems);

    // =========================
    // Alerts
    // =========================
    const newAlerts: DashboardAlert[] = [];
    const staleThreshold = new Date();
    staleThreshold.setDate(staleThreshold.getDate() - 7);

    // OS parada ha muitos dias (open > 7 days without status change)
    for (const o of openOrders) {
      const received = new Date(o.received_at);
      if (received < staleThreshold) {
        const days = Math.floor((todayDate.getTime() - received.getTime()) / (1000 * 60 * 60 * 24));
        newAlerts.push({
          id: `stale-${o.id}`,
          type: 'stale_os',
          title: 'OS parada',
          description: `OS ${o.number} sem movimentação há ${days} dias`,
          severity: days > 14 ? 'destructive' : 'warning',
          orderId: o.id,
          orderNumber: o.number,
        });
      }
    }

    // OS aguardando retirada (pronto ha mais de 3 dias)
    const pickupThreshold = new Date();
    pickupThreshold.setDate(pickupThreshold.getDate() - 3);
    for (const o of orders) {
      if (o.status === 'pronto' && o.completed_at) {
        const completed = new Date(o.completed_at);
        if (completed < pickupThreshold) {
          newAlerts.push({
            id: `pickup-${o.id}`,
            type: 'awaiting_pickup',
            title: 'Cliente aguardando retirada',
            description: `OS ${o.number} pronta há mais de 3 dias`,
            severity: 'warning',
            orderId: o.id,
            orderNumber: o.number,
          });
        }
      }
    }

    // Garantia próxima do vencimento (proximos 30 dias)
    const warrantyThreshold = new Date();
    warrantyThreshold.setDate(warrantyThreshold.getDate() + 30);
    for (const o of orders) {
      if (o.warranty_expires_at && o.status === 'entregue') {
        const expires = new Date(o.warranty_expires_at);
        if (expires > todayDate && expires < warrantyThreshold) {
          const days = Math.ceil((expires.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24));
          newAlerts.push({
            id: `warranty-${o.id}`,
            type: 'warranty_expiring',
            title: 'Garantia vencendo',
            description: `OS ${o.number}: garantia expira em ${days} dias`,
            severity: 'info',
            orderId: o.id,
            orderNumber: o.number,
          });
        }
      }
    }

    // Peca reservada sem utilizacao (reservada ha mais de 5 dias)
    const resThreshold = new Date();
    resThreshold.setDate(resThreshold.getDate() - 5);
    // Already counted via partsReserved stat; for alert we need reservation dates
    // We check orders in aguardando_peca that are stale
    for (const o of orders) {
      if (o.status === 'aguardando_peca') {
        const received = new Date(o.received_at);
        if (received < resThreshold) {
          newAlerts.push({
            id: `unusedres-${o.id}`,
            type: 'unused_reservation',
            title: 'Peça reservada sem uso',
            description: `OS ${o.number} aguardando peça por mais de 5 dias`,
            severity: 'warning',
            orderId: o.id,
            orderNumber: o.number,
          });
        }
      }
    }

    setAlerts(newAlerts);

    // Build monthly finance chart (last 6 months)
    const months: MonthlyFinance[] = [];
    const monthLabels = [
      'Jan',
      'Fev',
      'Mar',
      'Abr',
      'Mai',
      'Jun',
      'Jul',
      'Ago',
      'Set',
      'Out',
      'Nov',
      'Dez',
    ];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const label = monthLabels[d.getMonth()];
      const mTx = transactions.filter((t) => {
        const td = new Date(t.transaction_date);
        return (
          td.getFullYear() === d.getFullYear() &&
          td.getMonth() === d.getMonth()
        );
      });
      const receita = mTx
        .filter((t) => t.type === 'receita')
        .reduce((s, t) => s + Number(t.amount), 0);
      const despesa = mTx
        .filter((t) => t.type === 'despesa')
        .reduce((s, t) => s + Number(t.amount), 0);
      months.push({ month: label, receita, despesa, lucro: receita - despesa });
    }
    setFinanceChart(months);

    setLoading(false);
  }, []);

  useEffect(() => {
    fetch();
  }, [fetch]);

  return {
    stats,
    recentOrders,
    financeChart,
    lowStock,
    alerts,
    loading,
    error,
    refetch: fetch,
  };
}
