'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import {
  BarChart3,
  Download,
  FileText,
  TrendingUp,
  TrendingDown,
  ClipboardList,
  Users,
  Wallet,
  Boxes,
  MoveRight,
  Smartphone,
  ShoppingCart,
  ShieldCheck,
  Truck,
  Store,
  Loader2,
  Calendar,
  DollarSign,
  Target,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/lib/context/auth-context';
import { formatCurrency, formatDate, formatNumber } from '@/lib/format';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { LoadingState, ErrorState } from '@/components/shared/states';

type ReportType =
  | 'financeiro'
  | 'fluxo_caixa'
  | 'os'
  | 'estoque'
  | 'movimentacoes'
  | 'venda_aparelhos'
  | 'venda_rapida'
  | 'garantias'
  | 'clientes'
  | 'fornecedores'
  | 'compras'
  | 'caixa'
  | 'comissoes'
  | 'metas'
  | 'despesas'
  | 'receitas';

interface ReportMeta {
  value: ReportType;
  label: string;
  icon: typeof BarChart3;
}

const reportTypes: ReportMeta[] = [
  { value: 'financeiro', label: 'Financeiro', icon: Wallet },
  { value: 'fluxo_caixa', label: 'Fluxo de Caixa', icon: TrendingUp },
  { value: 'caixa', label: 'Caixa', icon: DollarSign },
  { value: 'receitas', label: 'Receitas', icon: TrendingUp },
  { value: 'despesas', label: 'Despesas', icon: TrendingDown },
  { value: 'comissoes', label: 'Comissões', icon: Target },
  { value: 'metas', label: 'Metas', icon: Target },
  { value: 'os', label: 'Ordens de Serviço', icon: ClipboardList },
  { value: 'estoque', label: 'Estoque', icon: Boxes },
  { value: 'movimentacoes', label: 'Movimentações', icon: MoveRight },
  { value: 'venda_aparelhos', label: 'Venda de Aparelhos', icon: Smartphone },
  { value: 'venda_rapida', label: 'Venda Rápida', icon: ShoppingCart },
  { value: 'garantias', label: 'Garantias', icon: ShieldCheck },
  { value: 'clientes', label: 'Clientes', icon: Users },
  { value: 'fornecedores', label: 'Fornecedores', icon: Truck },
  { value: 'compras', label: 'Compras', icon: Store },
];

interface Filters {
  dateFrom: string;
  dateTo: string;
  clientId: string;
  supplierId: string;
  status: string;
  paymentMethod: string;
  category: string;
  responsible: string;
}

const emptyFilters: Filters = {
  dateFrom: '',
  dateTo: '',
  clientId: '',
  supplierId: '',
  status: '',
  paymentMethod: '',
  category: '',
  responsible: '',
};

export default function RelatoriosPage() {
  const { user } = useAuth();
  const [reportType, setReportType] = useState<ReportType>('financeiro');
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [data, setData] = useState<Record<string, unknown>[]>([]);
  const [columns, setColumns] = useState<{ key: string; label: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [clients, setClients] = useState<{ id: string; name: string }[]>([]);
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    Promise.all([
      supabase.from('clients').select('id,name').is('deleted_at', null).order('name'),
      supabase.from('suppliers').select('id,name').is('deleted_at', null).order('name'),
    ]).then(([cli, sup]) => {
      if (cli.data) setClients(cli.data as { id: string; name: string }[]);
      if (sup.data) setSuppliers(sup.data as { id: string; name: string }[]);
    });
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let rows: Record<string, unknown>[] = [];
      let cols: { key: string; label: string }[] = [];

      const dateFilter = (field: string) => {
        let q = supabase.from(field);
        return q;
      };

      switch (reportType) {
        case 'financeiro': {
          let q = supabase.from('transactions').select('*');
          if (filters.dateFrom) q = q.gte('transaction_date', filters.dateFrom);
          if (filters.dateTo) q = q.lte('transaction_date', filters.dateTo);
          if (filters.category) q = q.eq('category', filters.category);
          if (filters.paymentMethod) q = q.eq('payment_method', filters.paymentMethod);
          const { data: res } = await q.order('transaction_date', { ascending: false });
          rows = (res ?? []) as Record<string, unknown>[];
          cols = [
            { key: 'transaction_date', label: 'Data' },
            { key: 'type', label: 'Tipo' },
            { key: 'description', label: 'Descrição' },
            { key: 'category', label: 'Categoria' },
            { key: 'payment_method', label: 'Pagamento' },
            { key: 'amount', label: 'Valor' },
          ];
          break;
        }
        case 'fluxo_caixa': {
          let q = supabase.from('transactions').select('*');
          if (filters.dateFrom) q = q.gte('transaction_date', filters.dateFrom);
          if (filters.dateTo) q = q.lte('transaction_date', filters.dateTo);
          const { data: res } = await q.order('transaction_date', { ascending: true });
          const txns = (res ?? []) as Record<string, unknown>[];
          let saldo = 0;
          rows = txns.map((t) => {
            const amount = Number(t.amount) || 0;
            const isReceita = t.type === 'receita';
            saldo += isReceita ? amount : -amount;
            return { ...t, saldo };
          });
          cols = [
            { key: 'transaction_date', label: 'Data' },
            { key: 'type', label: 'Tipo' },
            { key: 'description', label: 'Descrição' },
            { key: 'amount', label: 'Valor' },
            { key: 'saldo', label: 'Saldo' },
          ];
          break;
        }
        case 'os': {
          let q = supabase
            .from('service_orders')
            .select('*, client:clients(name), device:devices(type,brand,model)');
          if (filters.dateFrom) q = q.gte('created_at', filters.dateFrom);
          if (filters.dateTo) q = q.lte('created_at', filters.dateTo);
          if (filters.status) q = q.eq('status', filters.status);
          if (filters.clientId) q = q.eq('client_id', filters.clientId);
          const { data: res } = await q.order('created_at', { ascending: false });
          rows = (res ?? []) as Record<string, unknown>[];
          cols = [
            { key: 'number', label: 'OS' },
            { key: 'client', label: 'Cliente' },
            { key: 'device', label: 'Aparelho' },
            { key: 'status', label: 'Status' },
            { key: 'total_cost', label: 'Total' },
            { key: 'created_at', label: 'Data' },
          ];
          break;
        }
        case 'estoque': {
          const { data: res } = await supabase
            .from('inventory_items')
            .select('name,sku,quantity,min_stock,unit_cost,sale_price,category')
            .is('deleted_at', null)
            .order('name');
          rows = (res ?? []) as Record<string, unknown>[];
          cols = [
            { key: 'name', label: 'Produto' },
            { key: 'sku', label: 'SKU' },
            { key: 'category', label: 'Categoria' },
            { key: 'quantity', label: 'Qtd' },
            { key: 'min_stock', label: 'Mínimo' },
            { key: 'unit_cost', label: 'Custo' },
            { key: 'sale_price', label: 'Preço' },
          ];
          break;
        }
        case 'movimentacoes': {
          let q = supabase
            .from('inventory_movements')
            .select('*, inventory_item:inventory_items(name), user_email');
          if (filters.dateFrom) q = q.gte('created_at', filters.dateFrom);
          if (filters.dateTo) q = q.lte('created_at', filters.dateTo);
          if (filters.supplierId) q = q.eq('supplier_id', filters.supplierId);
          const { data: res } = await q.order('created_at', { ascending: false });
          rows = (res ?? []) as Record<string, unknown>[];
          cols = [
            { key: 'created_at', label: 'Data' },
            { key: 'movement_type', label: 'Tipo' },
            { key: 'reason', label: 'Motivo' },
            { key: 'inventory_item', label: 'Item' },
            { key: 'quantity', label: 'Qtd' },
            { key: 'user_email', label: 'Usuário' },
          ];
          break;
        }
        case 'venda_aparelhos': {
          let q = supabase
            .from('devices_for_sale')
            .select('brand,model,imei,sale_price,profit,margin,status,sold_at,created_at')
            .is('deleted_at', null);
          if (filters.status) q = q.eq('status', filters.status);
          if (filters.dateFrom) q = q.gte('created_at', filters.dateFrom);
          if (filters.dateTo) q = q.lte('created_at', filters.dateTo);
          const { data: res } = await q.order('created_at', { ascending: false });
          rows = (res ?? []) as Record<string, unknown>[];
          cols = [
            { key: 'brand', label: 'Marca' },
            { key: 'model', label: 'Modelo' },
            { key: 'imei', label: 'IMEI' },
            { key: 'sale_price', label: 'Preço' },
            { key: 'profit', label: 'Lucro' },
            { key: 'margin', label: 'Margem %' },
            { key: 'status', label: 'Status' },
            { key: 'sold_at', label: 'Vendido em' },
          ];
          break;
        }
        case 'venda_rapida': {
          let q = supabase
            .from('sales')
            .select('number,total,payment_method,discount,created_at')
            .eq('sale_type', 'pdv');
          if (filters.dateFrom) q = q.gte('created_at', filters.dateFrom);
          if (filters.dateTo) q = q.lte('created_at', filters.dateTo);
          if (filters.paymentMethod) q = q.eq('payment_method', filters.paymentMethod);
          const { data: res } = await q.order('created_at', { ascending: false });
          rows = (res ?? []) as Record<string, unknown>[];
          cols = [
            { key: 'number', label: 'Venda' },
            { key: 'total', label: 'Total' },
            { key: 'discount', label: 'Desconto' },
            { key: 'payment_method', label: 'Pagamento' },
            { key: 'created_at', label: 'Data' },
          ];
          break;
        }
        case 'garantias': {
          const { data: res } = await supabase
            .from('service_orders')
            .select('number,client:clients(name),warranty_months,warranty_expires_at,delivered_at')
            .eq('status', 'entregue')
            .not('warranty_expires_at', 'is', null)
            .order('warranty_expires_at', { ascending: true });
          rows = (res ?? []) as Record<string, unknown>[];
          cols = [
            { key: 'number', label: 'OS' },
            { key: 'client', label: 'Cliente' },
            { key: 'warranty_months', label: 'Meses' },
            { key: 'warranty_expires_at', label: 'Vencimento' },
            { key: 'delivered_at', label: 'Entrega' },
          ];
          break;
        }
        case 'clientes': {
          const { data: res } = await supabase
            .from('clients')
            .select('name,email,phone,document,created_at')
            .is('deleted_at', null)
            .order('name');
          rows = (res ?? []) as Record<string, unknown>[];
          cols = [
            { key: 'name', label: 'Nome' },
            { key: 'email', label: 'E-mail' },
            { key: 'phone', label: 'Telefone' },
            { key: 'document', label: 'Documento' },
            { key: 'created_at', label: 'Cadastro' },
          ];
          break;
        }
        case 'fornecedores': {
          const { data: res } = await supabase
            .from('suppliers')
            .select('name,company,cnpj,phone,email,city,state')
            .is('deleted_at', null)
            .order('name');
          rows = (res ?? []) as Record<string, unknown>[];
          cols = [
            { key: 'name', label: 'Nome' },
            { key: 'company', label: 'Empresa' },
            { key: 'cnpj', label: 'CNPJ' },
            { key: 'phone', label: 'Telefone' },
            { key: 'email', label: 'E-mail' },
            { key: 'city', label: 'Cidade' },
          ];
          break;
        }
        case 'compras': {
          let q = supabase
            .from('purchases')
            .select('*, supplier:suppliers(name), invoice_number, freight, total, created_at');
          if (filters.dateFrom) q = q.gte('created_at', filters.dateFrom);
          if (filters.dateTo) q = q.lte('created_at', filters.dateTo);
          if (filters.supplierId) q = q.eq('supplier_id', filters.supplierId);
          const { data: res } = await q.order('created_at', { ascending: false });
          rows = (res ?? []) as Record<string, unknown>[];
          cols = [
            { key: 'created_at', label: 'Data' },
            { key: 'supplier', label: 'Fornecedor' },
            { key: 'invoice_number', label: 'NF' },
            { key: 'freight', label: 'Frete' },
            { key: 'total', label: 'Total' },
          ];
          break;
        }
        case 'caixa': {
          let q = supabase
            .from('cash_register')
            .select('*');
          if (filters.dateFrom) q = q.gte('opened_at', filters.dateFrom);
          if (filters.dateTo) q = q.lte('opened_at', filters.dateTo);
          const { data: res } = await q.order('opened_at', { ascending: false });
          rows = (res ?? []) as Record<string, unknown>[];
          cols = [
            { key: 'opened_at', label: 'Abertura' },
            { key: 'closed_at', label: 'Fechamento' },
            { key: 'opening_balance', label: 'Saldo Inicial' },
            { key: 'total_revenue', label: 'Entradas' },
            { key: 'total_expense', label: 'Saídas' },
            { key: 'closing_balance', label: 'Saldo Final' },
            { key: 'difference', label: 'Diferença' },
            { key: 'status', label: 'Status' },
          ];
          break;
        }
        case 'comissoes': {
          const { data: res } = await supabase
            .from('commissions')
            .select('*')
            .order('created_at', { ascending: false });
          rows = (res ?? []) as Record<string, unknown>[];
          cols = [
            { key: 'user_email', label: 'Técnico' },
            { key: 'commission_type', label: 'Tipo' },
            { key: 'commission_value', label: 'Valor Base' },
            { key: 'amount', label: 'Comissão' },
            { key: 'status', label: 'Status' },
            { key: 'created_at', label: 'Data' },
          ];
          break;
        }
        case 'metas': {
          const { data: res } = await supabase
            .from('goals')
            .select('*')
            .order('period_start', { ascending: false });
          rows = (res ?? []) as Record<string, unknown>[];
          cols = [
            { key: 'goal_type', label: 'Tipo' },
            { key: 'description', label: 'Descrição' },
            { key: 'target_amount', label: 'Meta' },
            { key: 'target_count', label: 'Quantidade' },
            { key: 'period_start', label: 'Início' },
            { key: 'period_end', label: 'Fim' },
          ];
          break;
        }
        case 'despesas': {
          let q = supabase.from('expenses').select('*').is('deleted_at', null);
          if (filters.dateFrom) q = q.gte('due_date', filters.dateFrom);
          if (filters.dateTo) q = q.lte('due_date', filters.dateTo);
          if (filters.category) q = q.eq('category', filters.category);
          const { data: res } = await q.order('due_date', { ascending: false });
          rows = (res ?? []) as Record<string, unknown>[];
          cols = [
            { key: 'description', label: 'Descrição' },
            { key: 'category', label: 'Categoria' },
            { key: 'amount', label: 'Valor' },
            { key: 'due_date', label: 'Vencimento' },
            { key: 'payment_status', label: 'Status' },
            { key: 'installments', label: 'Parcelas' },
          ];
          break;
        }
        case 'receitas': {
          let q = supabase.from('revenues').select('*').is('deleted_at', null);
          if (filters.dateFrom) q = q.gte('due_date', filters.dateFrom);
          if (filters.dateTo) q = q.lte('due_date', filters.dateTo);
          const { data: res } = await q.order('due_date', { ascending: false });
          rows = (res ?? []) as Record<string, unknown>[];
          cols = [
            { key: 'description', label: 'Descrição' },
            { key: 'amount', label: 'Valor' },
            { key: 'due_date', label: 'Vencimento' },
            { key: 'payment_status', label: 'Status' },
            { key: 'installments', label: 'Parcelas' },
          ];
          break;
        }
      }
      setData(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar relatório');
    }
    setLoading(false);
  }, [reportType, filters]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  function formatCell(key: string, value: unknown): string {
    if (value === null || value === undefined) return '—';
    if (typeof value === 'object') {
      const obj = value as Record<string, unknown>;
      return String(obj.name ?? obj.type ?? obj.brand ?? '');
    }
    if (key.includes('amount') || key.includes('cost') || key.includes('price') || key.includes('total') || key.includes('profit') || key.includes('freight') || key.includes('saldo')) {
      return formatCurrency(Number(value) || 0);
    }
    if (key.includes('date') || key.includes('_at')) {
      return formatDate(value as string);
    }
    if (key === 'margin') {
      return `${Number(value).toFixed(1)}%`;
    }
    return String(value);
  }

  async function exportExcel() {
    setExporting(true);
    try {
      const headers = columns.map((c) => c.label).join('\t');
      const rows = data.map((row) =>
        columns.map((c) => formatCell(c.key, row[c.key])).join('\t')
      );
      const csv = [headers, ...rows].join('\n');
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `relatorio-${reportType}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast.success('Exportação concluída');
      logAudit({
        action: 'report_export_excel',
        module: 'relatorios',
        entity_type: 'report',
        description: `Relatório exportado (Excel/CSV): ${reportType}`,
        user_id: user?.id,
        user_email: user?.email,
      });
    } catch (err) {
      toast.error('Erro ao exportar', {
        description: err instanceof Error ? err.message : 'Erro desconhecido',
      });
    }
    setExporting(false);
  }

  async function exportPDF() {
    setExporting(true);
    try {
      const { default: jsPDF } = await import('jspdf');
      const { default: autoTable } = await import('jspdf-autotable');

      const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
      const meta = reportTypes.find((r) => r.value === reportType);

      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(37, 99, 235);
      doc.text('G.A Tech Manager', 14, 15);
      doc.setFontSize(12);
      doc.setTextColor(0, 0, 0);
      doc.text(`Relatório: ${meta?.label ?? reportType}`, 14, 22);
      doc.setFontSize(8);
      doc.setTextColor(100, 100, 100);
      doc.text(`Gerado em ${formatDate(new Date())}`, 14, 27);

      autoTable(doc, {
        startY: 32,
        head: [columns.map((c) => c.label)],
        body: data.map((row) => columns.map((c) => formatCell(c.key, row[c.key]))),
        theme: 'striped',
        headStyles: { fillColor: [37, 99, 235], fontSize: 8 },
        bodyStyles: { fontSize: 7 },
        margin: { left: 14, right: 14 },
      });

      doc.save(`relatorio-${reportType}-${new Date().toISOString().slice(0, 10)}.pdf`);

      toast.success('PDF gerado');
      logAudit({
        action: 'report_export_pdf',
        module: 'relatorios',
        entity_type: 'report',
        description: `Relatório exportado (PDF): ${reportType}`,
        user_id: user?.id,
        user_email: user?.email,
      });
    } catch (err) {
      toast.error('Erro ao gerar PDF', {
        description: err instanceof Error ? err.message : 'Erro desconhecido',
      });
    }
    setExporting(false);
  }

  const showFilter = (key: keyof Filters): boolean => {
    switch (reportType) {
      case 'financeiro':
        return ['dateFrom', 'dateTo', 'category', 'paymentMethod'].includes(key);
      case 'fluxo_caixa':
        return ['dateFrom', 'dateTo'].includes(key);
      case 'os':
        return ['dateFrom', 'dateTo', 'status', 'clientId'].includes(key);
      case 'estoque':
        return false;
      case 'movimentacoes':
        return ['dateFrom', 'dateTo', 'supplierId'].includes(key);
      case 'venda_aparelhos':
        return ['dateFrom', 'dateTo', 'status'].includes(key);
      case 'venda_rapida':
        return ['dateFrom', 'dateTo', 'paymentMethod'].includes(key);
      case 'garantias':
        return false;
      case 'clientes':
        return false;
      case 'fornecedores':
        return false;
      case 'compras':
        return ['dateFrom', 'dateTo', 'supplierId'].includes(key);
      case 'caixa':
        return ['dateFrom', 'dateTo'].includes(key);
      case 'comissoes':
        return false;
      case 'metas':
        return false;
      case 'despesas':
        return ['dateFrom', 'dateTo', 'category'].includes(key);
      case 'receitas':
        return ['dateFrom', 'dateTo'].includes(key);
      default:
        return false;
    }
  };

  const activeMeta = reportTypes.find((r) => r.value === reportType);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Relatórios"
        description="Gere e exporte relatórios de todos os módulos"
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={exportExcel}
              disabled={exporting || data.length === 0}
              className="gap-2"
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Excel
            </Button>
            <Button
              onClick={exportPDF}
              disabled={exporting || data.length === 0}
              className="gap-2"
            >
              <FileText className="h-4 w-4" /> PDF
            </Button>
          </div>
        }
      />

      {/* Report type selector */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {reportTypes.map((r) => {
          const Icon = r.icon;
          const active = reportType === r.value;
          return (
            <button
              key={r.value}
              onClick={() => {
                setReportType(r.value);
                setFilters(emptyFilters);
              }}
              className={`flex flex-col items-center gap-2 rounded-lg border p-3 text-center transition-all ${
                active
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border/60 bg-card/40 text-muted-foreground hover:border-border hover:text-foreground'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-xs font-medium">{r.label}</span>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <Card className="border-border/60 bg-card/40 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {showFilter('dateFrom') && (
            <div className="space-y-1.5">
              <Label className="text-xs">Data Inicial</Label>
              <Input
                type="date"
                value={filters.dateFrom}
                onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })}
                className="h-9"
              />
            </div>
          )}
          {showFilter('dateTo') && (
            <div className="space-y-1.5">
              <Label className="text-xs">Data Final</Label>
              <Input
                type="date"
                value={filters.dateTo}
                onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })}
                className="h-9"
              />
            </div>
          )}
          {showFilter('clientId') && (
            <div className="space-y-1.5">
              <Label className="text-xs">Cliente</Label>
              <Select
                value={filters.clientId}
                onValueChange={(v) => setFilters({ ...filters, clientId: v })}
              >
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Todos" />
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
          )}
          {showFilter('supplierId') && (
            <div className="space-y-1.5">
              <Label className="text-xs">Fornecedor</Label>
              <Select
                value={filters.supplierId}
                onValueChange={(v) => setFilters({ ...filters, supplierId: v })}
              >
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {showFilter('status') && (
            <div className="space-y-1.5">
              <Label className="text-xs">Status</Label>
              <Select
                value={filters.status}
                onValueChange={(v) => setFilters({ ...filters, status: v })}
              >
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="recebido">Recebido</SelectItem>
                  <SelectItem value="diagnostico">Diagnóstico</SelectItem>
                  <SelectItem value="aguardando_aprovacao">Aguardando Aprovação</SelectItem>
                  <SelectItem value="aguardando_peca">Aguardando Peça</SelectItem>
                  <SelectItem value="em_reparo">Em Reparo</SelectItem>
                  <SelectItem value="em_testes">Em Testes</SelectItem>
                  <SelectItem value="pronto">Pronto</SelectItem>
                  <SelectItem value="entregue">Entregue</SelectItem>
                  <SelectItem value="cancelada">Cancelada</SelectItem>
                  <SelectItem value="disponivel">Disponível</SelectItem>
                  <SelectItem value="reservado">Reservado</SelectItem>
                  <SelectItem value="vendido">Vendido</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          {showFilter('paymentMethod') && (
            <div className="space-y-1.5">
              <Label className="text-xs">Forma de Pagamento</Label>
              <Select
                value={filters.paymentMethod}
                onValueChange={(v) => setFilters({ ...filters, paymentMethod: v })}
              >
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Todas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Dinheiro">Dinheiro</SelectItem>
                  <SelectItem value="Pix">Pix</SelectItem>
                  <SelectItem value="Cartão de Crédito">Cartão de Crédito</SelectItem>
                  <SelectItem value="Cartão de Débito">Cartão de Débito</SelectItem>
                  <SelectItem value="Boleto">Boleto</SelectItem>
                  <SelectItem value="Transferência">Transferência</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          {showFilter('category') && (
            <div className="space-y-1.5">
              <Label className="text-xs">Categoria</Label>
              <Input
                placeholder="Ex: venda_aparelho"
                value={filters.category}
                onChange={(e) => setFilters({ ...filters, category: e.target.value })}
                className="h-9"
              />
            </div>
          )}
        </div>
      </Card>

      {/* Summary */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <BarChart3 className="h-4 w-4" />
        <span>
          {activeMeta?.label} — {data.length} registro{data.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Data table */}
      {error ? (
        <ErrorState message={error} />
      ) : loading ? (
        <LoadingState />
      ) : data.length === 0 ? (
        <Card className="border-border/60 bg-card/40">
          <div className="py-12 text-center text-sm text-muted-foreground">
            Nenhum dado encontrado para os filtros selecionados.
          </div>
        </Card>
      ) : (
        <Card className="border-border/60 bg-card/40 p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {columns.map((c) => (
                    <TableHead key={c.key}>{c.label}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.slice(0, 100).map((row, i) => (
                  <TableRow key={i}>
                    {columns.map((c) => (
                      <TableCell key={c.key} className="text-sm">
                        {formatCell(c.key, row[c.key])}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {data.length > 100 && (
            <div className="border-t border-border/40 px-4 py-2 text-center text-xs text-muted-foreground">
              Exibindo 100 de {data.length} registros. Exporte para ver todos.
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
