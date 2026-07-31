'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import {
  Smartphone,
  Plus,
  Search,
  Pencil,
  Trash2,
  Eye,
  ShoppingCart,
  Package,
  TrendingUp,
  Percent,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/lib/context/auth-context';
import type {
  DeviceForSale,
  DeviceSaleStatus,
  DeviceState,
  ConditionGrade,
  DeviceChecklistItem,
  DevicePhoto,
  DevicePhotoCategory,
  Supplier,
  Client,
  PaymentMethod,
} from '@/lib/types';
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

interface FormState {
  brand: string;
  model: string;
  color: string;
  imei: string;
  serial_number: string;
  storage: string;
  ram: string;
  processor: string;
  device_state: DeviceState;
  condition_grade: ConditionGrade;
  supplier_id: string;
  purchase_cost: string;
  additional_costs: string;
  suggested_price: string;
  sale_price: string;
  warranty_months: string;
  observations: string;
}

const emptyForm: FormState = {
  brand: '',
  model: '',
  color: '',
  imei: '',
  serial_number: '',
  storage: '',
  ram: '',
  processor: '',
  device_state: 'novo',
  condition_grade: 'excelente',
  supplier_id: '',
  purchase_cost: '0',
  additional_costs: '0',
  suggested_price: '0',
  sale_price: '0',
  warranty_months: '0',
  observations: '',
};

const stateLabels: Record<DeviceState, string> = {
  novo: 'Novo',
  seminovo: 'Seminovo',
  usado: 'Usado',
  recondicionado: 'Recondicionado',
};

const stateStyles: Record<DeviceState, string> = {
  novo: 'border-success/30 bg-success/10 text-success',
  seminovo: 'border-chart-2/30 bg-chart-2/10 text-chart-2',
  usado: 'border-muted-foreground/30 bg-muted/30 text-muted-foreground',
  recondicionado: 'border-chart-4/30 bg-chart-4/10 text-chart-4',
};

const gradeLabels: Record<ConditionGrade, string> = {
  excelente: 'Excelente',
  muito_bom: 'Muito Bom',
  bom: 'Bom',
  regular: 'Regular',
};

const statusLabels: Record<DeviceSaleStatus, string> = {
  disponivel: 'Disponível',
  reservado: 'Reservado',
  vendido: 'Vendido',
};

const statusStyles: Record<DeviceSaleStatus, string> = {
  disponivel: 'border-success/30 bg-success/10 text-success',
  reservado: 'border-warning/30 bg-warning/10 text-warning',
  vendido: 'border-primary/30 bg-primary/10 text-primary',
};

const checklistLabels = [
  'Tela Original',
  'Face ID',
  'Touch ID',
  'Biometria',
  'Wi-Fi',
  'Bluetooth',
  'Rede',
  'Microfone',
  'Alto Falante',
  'Câmeras',
  'Flash',
  'NFC',
  'Carregamento',
];

const photoCategories: { value: DevicePhotoCategory; label: string }[] = [
  { value: 'frente', label: 'Frente' },
  { value: 'traseira', label: 'Traseira' },
  { value: 'laterais', label: 'Laterais' },
  { value: 'tela_ligada', label: 'Tela Ligada' },
  { value: 'imei', label: 'IMEI' },
  { value: 'outros', label: 'Outros' },
];

const paymentMethods: { value: PaymentMethod; label: string }[] = [
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'pix', label: 'PIX' },
  { value: 'debito', label: 'Débito' },
  { value: 'credito', label: 'Crédito' },
  { value: 'transferencia', label: 'Transferência' },
  { value: 'boleto', label: 'Boleto' },
];

export default function VendaAparelhosPage() {
  const { user, isOwner } = useAuth();
  const [devices, setDevices] = useState<DeviceForSale[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<DeviceForSale | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [detailDevice, setDetailDevice] = useState<DeviceForSale | null>(null);
  const [checklist, setChecklist] = useState<DeviceChecklistItem[]>([]);
  const [photos, setPhotos] = useState<DevicePhoto[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [batteryPercent, setBatteryPercent] = useState<string>('');

  const [saleDevice, setSaleDevice] = useState<DeviceForSale | null>(null);
  const [saleForm, setSaleForm] = useState({
    client_id: '',
    payment_method: 'dinheiro' as PaymentMethod,
    installments: '1',
    discount: '0',
    observations: '',
  });
  const [saleSaving, setSaleSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [dRes, sRes, cRes] = await Promise.all([
      supabase
        .from('devices_for_sale')
        .select('*')
        .is('deleted_at', null)
        .order('created_at', { ascending: false }),
      supabase
        .from('suppliers')
        .select('id, name')
        .is('deleted_at', null)
        .order('name'),
      supabase.from('clients').select('id, name').order('name'),
    ]);
    if (dRes.error) setError(dRes.error.message);
    else {
      setDevices((dRes.data ?? []) as DeviceForSale[]);
      setError(null);
    }
    if (sRes.error) console.error('Erro ao carregar fornecedores:', sRes.error.message);
    setSuppliers((sRes.data ?? []) as Supplier[]);
    if (cRes.error) console.error('Erro ao carregar clientes:', cRes.error.message);
    setClients((cRes.data ?? []) as Client[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () =>
      devices.filter((d) => {
        const q = search.toLowerCase();
        const matchesSearch =
          (d.brand?.toLowerCase().includes(q) ?? false) ||
          (d.model?.toLowerCase().includes(q) ?? false) ||
          (d.imei?.toLowerCase().includes(q) ?? false) ||
          (d.serial_number?.toLowerCase().includes(q) ?? false);
        const matchesStatus =
          statusFilter === 'all' || d.status === statusFilter;
        return matchesSearch && matchesStatus;
      }),
    [devices, search, statusFilter]
  );

  const stats = useMemo(
    () => ({
      total: devices.length,
      disponiveis: devices.filter((d) => d.status === 'disponivel').length,
      vendidos: devices.filter((d) => d.status === 'vendido').length,
      lucroPotencial: devices
        .filter((d) => d.status === 'disponivel')
        .reduce((s, d) => s + (d.profit || 0), 0),
    }),
    [devices]
  );

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setDialogOpen(true);
  }

  function openEdit(d: DeviceForSale) {
    setEditing(d);
    setForm({
      brand: d.brand ?? '',
      model: d.model ?? '',
      color: d.color ?? '',
      imei: d.imei ?? '',
      serial_number: d.serial_number ?? '',
      storage: d.storage ?? '',
      ram: d.ram ?? '',
      processor: d.processor ?? '',
      device_state: d.device_state,
      condition_grade: d.condition_grade,
      supplier_id: d.supplier_id ?? '',
      purchase_cost: String(d.purchase_cost ?? 0),
      additional_costs: String(d.additional_costs ?? 0),
      suggested_price: String(d.suggested_price ?? 0),
      sale_price: String(d.sale_price ?? 0),
      warranty_months: String(d.warranty_months ?? 0),
      observations: d.observations ?? '',
    });
    setDialogOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);

    const totalCost =
      (Number(form.purchase_cost) || 0) + (Number(form.additional_costs) || 0);
    const salePrice = Number(form.sale_price) || 0;
    const profit = salePrice - totalCost;
    const margin = salePrice > 0 ? (profit / salePrice) * 100 : 0;

    const payload = {
      brand: form.brand.trim() || null,
      model: form.model.trim() || null,
      color: form.color.trim() || null,
      imei: form.imei.trim() || null,
      serial_number: form.serial_number.trim() || null,
      storage: form.storage.trim() || null,
      ram: form.ram.trim() || null,
      processor: form.processor.trim() || null,
      device_state: form.device_state,
      condition_grade: form.condition_grade,
      supplier_id: form.supplier_id || null,
      purchase_cost: Number(form.purchase_cost) || 0,
      additional_costs: Number(form.additional_costs) || 0,
      suggested_price: Number(form.suggested_price) || 0,
      sale_price: salePrice,
      profit,
      margin,
      warranty_months: Number(form.warranty_months) || 0,
      observations: form.observations.trim() || null,
    };

    if (editing) {
      const { error } = await supabase
        .from('devices_for_sale')
        .update(payload)
        .eq('id', editing.id);
      setSaving(false);
      if (error) {
        toast.error('Erro ao atualizar', { description: error.message });
        return;
      }
      toast.success('Aparelho atualizado');
      logAudit({
        action: 'device_for_sale_update',
        module: 'comercial',
        entity_type: 'device_for_sale',
        description: `Aparelho atualizado: ${form.brand} ${form.model}`,
      });
    } else {
      const { data, error } = await supabase
        .from('devices_for_sale')
        .insert(payload)
        .select('*')
        .single();
      setSaving(false);
      if (error) {
        toast.error('Erro ao cadastrar', { description: error.message });
        return;
      }

      const newDevice = data as DeviceForSale;

      const checklistInserts = checklistLabels.map((label, idx) => ({
        device_for_sale_id: newDevice.id,
        label,
        status: 'sim' as const,
        sort_order: idx,
      }));
      await supabase.from('device_checklist').insert(checklistInserts);

      toast.success('Aparelho cadastrado');
      logAudit({
        action: 'device_for_sale_create',
        module: 'comercial',
        entity_type: 'device_for_sale',
        description: `Aparelho cadastrado: ${form.brand} ${form.model}`,
      });
    }

    setDialogOpen(false);
    load();
  }

  async function handleDelete() {
    if (!deleteId) return;
    const deleted = devices.find((d) => d.id === deleteId);
    const { error } = await supabase
      .from('devices_for_sale')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', deleteId);
    if (error) toast.error('Erro ao excluir', { description: error.message });
    else {
      toast.success('Aparelho excluído');
      logAudit({
        action: 'device_for_sale_delete',
        module: 'comercial',
        entity_type: 'device_for_sale',
        description: `Aparelho excluído: ${deleted?.brand} ${deleted?.model}`,
      });
    }
    setDeleteId(null);
    load();
  }

  async function openDetail(d: DeviceForSale) {
    setDetailDevice(d);
    setDetailLoading(true);
    setBatteryPercent('');

    const [ckRes, phRes] = await Promise.all([
      supabase
        .from('device_checklist')
        .select('*')
        .eq('device_for_sale_id', d.id)
        .order('sort_order'),
      supabase
        .from('device_photos')
        .select('*')
        .eq('device_for_sale_id', d.id)
        .order('created_at', { ascending: false }),
    ]);

    if (ckRes.error) console.error('Erro ao carregar checklist:', ckRes.error.message);
    const ckItems = (ckRes.data ?? []) as DeviceChecklistItem[];

    const batteryItem = ckItems.find((c) => c.label === 'Bateria (%)');
    if (batteryItem) {
      setBatteryPercent(batteryItem.status === 'sim' ? '100' : '0');
      setChecklist(ckItems.filter((c) => c.label !== 'Bateria (%)'));
    } else {
      setChecklist(ckItems);
    }

    if (phRes.error) console.error('Erro ao carregar fotos:', phRes.error.message);
    setPhotos((phRes.data ?? []) as DevicePhoto[]);

    setDetailLoading(false);
  }

  async function toggleChecklistItem(itemId: string, current: 'sim' | 'nao') {
    const newStatus = current === 'sim' ? 'nao' : 'sim';
    const { error } = await supabase
      .from('device_checklist')
      .update({ status: newStatus })
      .eq('id', itemId);
    if (error) {
      toast.error('Erro ao atualizar checklist', { description: error.message });
      return;
    }
    setChecklist((prev) =>
      prev.map((c) => (c.id === itemId ? { ...c, status: newStatus } : c))
    );
  }

  async function uploadPhoto(
    deviceId: string,
    file: File,
    category: DevicePhotoCategory
  ) {
    if (!file) return;
    const ext = file.name.split('.').pop();
    const fileName = `${deviceId}/${category}-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from('device-photos')
      .upload(fileName, file);
    if (upErr) {
      toast.error('Erro ao enviar foto', { description: upErr.message });
      return;
    }
    const { data: urlData } = supabase.storage
      .from('device-photos')
      .getPublicUrl(fileName);

    const { data, error } = await supabase
      .from('device_photos')
      .insert({
        device_for_sale_id: deviceId,
        storage_path: fileName,
        file_url: urlData.publicUrl,
        category,
        file_size: file.size,
        mime_type: file.type,
      })
      .select('*')
      .single();

    if (error) {
      toast.error('Erro ao salvar foto', { description: error.message });
      return;
    }
    setPhotos((prev) => [data as DevicePhoto, ...prev]);
    toast.success('Foto adicionada');
  }

  async function deletePhoto(photoId: string, storagePath: string) {
    await supabase.storage.from('device-photos').remove([storagePath]);
    const { error } = await supabase
      .from('device_photos')
      .delete()
      .eq('id', photoId);
    if (error) {
      toast.error('Erro ao excluir foto', { description: error.message });
      return;
    }
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    toast.success('Foto excluída');
  }

  function openSale(d: DeviceForSale) {
    setSaleDevice(d);
    setSaleForm({
      client_id: '',
      payment_method: 'dinheiro',
      installments: '1',
      discount: '0',
      observations: '',
    });
  }

  async function handleSale(e: React.FormEvent) {
    e.preventDefault();
    if (!saleDevice) return;
    setSaleSaving(true);

    const discount = Number(saleForm.discount) || 0;
    const total = saleDevice.sale_price - discount;
    const saleNumber = `VDA-${Date.now().toString().slice(-6)}`;

    const { data: sale, error: saleErr } = await supabase
      .from('sales')
      .insert({
        number: saleNumber,
        client_id: saleForm.client_id || null,
        device_for_sale_id: saleDevice.id,
        sale_type: 'aparelho',
        payment_method: saleForm.payment_method,
        installments: Number(saleForm.installments) || 1,
        discount,
        total,
        amount_received: total,
        change: 0,
        observations: saleForm.observations.trim() || null,
        status: 'concluida',
        sold_by: user?.email ?? null,
      })
      .select('*')
      .single();

    if (saleErr) {
      setSaleSaving(false);
      toast.error('Erro ao registrar venda', { description: saleErr.message });
      return;
    }

    const saleId = (sale as { id: string }).id;

    await supabase.from('sale_items').insert({
      sale_id: saleId,
      device_for_sale_id: saleDevice.id,
      description: `${saleDevice.brand ?? ''} ${saleDevice.model ?? ''}`.trim(),
      quantity: 1,
      unit_price: saleDevice.sale_price,
      total_price: total,
    });

    await supabase
      .from('devices_for_sale')
      .update({ status: 'vendido' })
      .eq('id', saleDevice.id);

    await supabase.from('transactions').insert({
      type: 'receita',
      description: `Venda de aparelho ${saleNumber}`,
      amount: total,
      category: 'venda_aparelho',
      transaction_date: new Date().toISOString().slice(0, 10),
      sale_id: saleId,
    });

    if (saleDevice.warranty_months > 0) {
      const expiresAt = new Date();
      expiresAt.setMonth(expiresAt.getMonth() + saleDevice.warranty_months);
      await supabase.from('warranties').insert({
        client_id: saleForm.client_id || null,
        sale_id: saleId,
        description: `Garantia ${saleDevice.warranty_months} meses — ${saleDevice.brand} ${saleDevice.model}`,
        expires_at: expiresAt.toISOString(),
      });
    }

    logAudit({
      action: 'device_sale',
      module: 'comercial',
      entity_type: 'sale',
      description: `Venda ${saleNumber}: ${saleDevice.brand} ${saleDevice.model} — ${formatCurrency(total)}`,
    });

    setSaleSaving(false);
    toast.success('Venda concluída', {
      description: `${saleNumber} — ${formatCurrency(total)}`,
    });
    setSaleDevice(null);
    load();
  }

  function supplierName(id: string | null): string {
    if (!id) return '—';
    return suppliers.find((s) => s.id === id)?.name ?? '—';
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Venda de Aparelhos"
        description="Cadastro e venda de aparelhos"
        actions={
          <Button onClick={openCreate} className="gap-2">
            <Plus className="h-4 w-4" /> Novo Aparelho
          </Button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-muted-foreground" />
            <span className="text-xs text-muted-foreground">Total</span>
          </div>
          <p className="mt-1 text-lg font-semibold tabular-nums">{stats.total}</p>
        </Card>
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-success" />
            <span className="text-xs text-muted-foreground">Disponíveis</span>
          </div>
          <p className="mt-1 text-lg font-semibold tabular-nums text-success">
            {stats.disponiveis}
          </p>
        </Card>
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-4 w-4 text-primary" />
            <span className="text-xs text-muted-foreground">Vendidos</span>
          </div>
          <p className="mt-1 text-lg font-semibold tabular-nums text-primary">
            {stats.vendidos}
          </p>
        </Card>
        {isOwner && (
          <Card className="border-border/60 bg-card/40 p-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-chart-2" />
              <span className="text-xs text-muted-foreground">Lucro Potencial</span>
            </div>
            <p className="mt-1 text-lg font-semibold tabular-nums text-chart-2">
              {formatCurrency(stats.lucroPotencial)}
            </p>
          </Card>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="disponivel">Disponíveis</SelectItem>
            <SelectItem value="reservado">Reservados</SelectItem>
            <SelectItem value="vendido">Vendidos</SelectItem>
          </SelectContent>
        </Select>
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar aparelho..."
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
            icon={Smartphone}
            title="Nenhum aparelho encontrado"
            description="Cadastre seu primeiro aparelho para venda."
            action={
              <Button onClick={openCreate} className="gap-2">
                <Plus className="h-4 w-4" /> Novo aparelho
              </Button>
            }
          />
        </Card>
      ) : (
        <Card className="border-border/60 bg-card/40 p-0">
          <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Aparelho</TableHead>
                <TableHead className="hidden sm:table-cell">IMEI</TableHead>
                <TableHead className="hidden md:table-cell">Estado</TableHead>
                <TableHead className="hidden lg:table-cell">Condição</TableHead>
                <TableHead className="text-right">Preço</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-[120px] text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-medium">
                    {[d.brand, d.model].filter(Boolean).join(' ') || '—'}
                    {d.color && (
                      <span className="ml-1 text-xs text-muted-foreground">
                        · {d.color}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell text-xs text-muted-foreground">
                    {d.imei ?? '—'}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <Badge
                      variant="outline"
                      className={cn('font-normal', stateStyles[d.device_state])}
                    >
                      {stateLabels[d.device_state]}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell text-sm">
                    {gradeLabels[d.condition_grade]}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatCurrency(d.sale_price)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={cn('font-normal', statusStyles[d.status])}
                    >
                      {statusLabels[d.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => openDetail(d)}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      {d.status === 'disponivel' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-primary"
                          onClick={() => openSale(d)}
                        >
                          <ShoppingCart className="h-4 w-4" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => openEdit(d)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      {isOwner && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteId(d.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
        </Card>
      )}

      {/* Create/Edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Editar Aparelho' : 'Novo Aparelho'}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? 'Atualize os dados do aparelho.'
                : 'Cadastre um aparelho para venda.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Marca</Label>
                <Input
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  placeholder="Apple, Samsung, Xiaomi..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>Modelo</Label>
                <Input
                  value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                  placeholder="iPhone 13 Pro, Galaxy S22..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>Cor</Label>
                <Input
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                  placeholder="Cor do aparelho"
                />
              </div>
              <div className="space-y-1.5">
                <Label>IMEI</Label>
                <Input
                  value={form.imei}
                  onChange={(e) => setForm({ ...form, imei: e.target.value })}
                  placeholder="IMEI do aparelho"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Serial Number</Label>
                <Input
                  value={form.serial_number}
                  onChange={(e) =>
                    setForm({ ...form, serial_number: e.target.value })
                  }
                  placeholder="Número de série"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Armazenamento</Label>
                <Input
                  value={form.storage}
                  onChange={(e) => setForm({ ...form, storage: e.target.value })}
                  placeholder="128GB, 256GB..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>RAM</Label>
                <Input
                  value={form.ram}
                  onChange={(e) => setForm({ ...form, ram: e.target.value })}
                  placeholder="4GB, 6GB..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>Processador</Label>
                <Input
                  value={form.processor}
                  onChange={(e) =>
                    setForm({ ...form, processor: e.target.value })
                  }
                  placeholder="A15 Bionic, Snapdragon..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>Estado</Label>
                <Select
                  value={form.device_state}
                  onValueChange={(v: DeviceState) =>
                    setForm({ ...form, device_state: v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(stateLabels) as DeviceState[]).map((s) => (
                      <SelectItem key={s} value={s}>
                        {stateLabels[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Condição</Label>
                <Select
                  value={form.condition_grade}
                  onValueChange={(v: ConditionGrade) =>
                    setForm({ ...form, condition_grade: v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(gradeLabels) as ConditionGrade[]).map((g) => (
                      <SelectItem key={g} value={g}>
                        {gradeLabels[g]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Fornecedor</Label>
                <Select
                  value={form.supplier_id}
                  onValueChange={(v) =>
                    setForm({ ...form, supplier_id: v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecionar fornecedor" />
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
              <div className="space-y-1.5">
                <Label>Garantia (meses)</Label>
                <Input
                  type="number"
                  value={form.warranty_months}
                  onChange={(e) =>
                    setForm({ ...form, warranty_months: e.target.value })
                  }
                  placeholder="0"
                />
              </div>
              {isOwner && (
                <>
                  <div className="space-y-1.5">
                    <Label>Valor Compra (R$)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={form.purchase_cost}
                      onChange={(e) =>
                        setForm({ ...form, purchase_cost: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Custos Adicionais (R$)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={form.additional_costs}
                      onChange={(e) =>
                        setForm({ ...form, additional_costs: e.target.value })
                      }
                    />
                  </div>
                </>
              )}
              <div className="space-y-1.5">
                <Label>Preço Sugerido (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.suggested_price}
                  onChange={(e) =>
                    setForm({ ...form, suggested_price: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Preço Venda (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.sale_price}
                  onChange={(e) =>
                    setForm({ ...form, sale_price: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Observações</Label>
              <Textarea
                value={form.observations}
                onChange={(e) =>
                  setForm({ ...form, observations: e.target.value })
                }
                rows={2}
                placeholder="Observações sobre o aparelho"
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
                {saving ? 'Salvando...' : 'Salvar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Detail dialog */}
      <Dialog
        open={!!detailDevice}
        onOpenChange={(o) => !o && setDetailDevice(null)}
      >
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {detailDevice?.brand} {detailDevice?.model}
            </DialogTitle>
            <DialogDescription>
              Detalhes do aparelho
            </DialogDescription>
          </DialogHeader>
          {detailLoading ? (
            <LoadingState />
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                <div>
                  <span className="text-muted-foreground">IMEI:</span>{' '}
                  {detailDevice?.imei ?? '—'}
                </div>
                <div>
                  <span className="text-muted-foreground">Serial:</span>{' '}
                  {detailDevice?.serial_number ?? '—'}
                </div>
                <div>
                  <span className="text-muted-foreground">Cor:</span>{' '}
                  {detailDevice?.color ?? '—'}
                </div>
                <div>
                  <span className="text-muted-foreground">Armazenamento:</span>{' '}
                  {detailDevice?.storage ?? '—'}
                </div>
                <div>
                  <span className="text-muted-foreground">RAM:</span>{' '}
                  {detailDevice?.ram ?? '—'}
                </div>
                <div>
                  <span className="text-muted-foreground">Processador:</span>{' '}
                  {detailDevice?.processor ?? '—'}
                </div>
                <div>
                  <span className="text-muted-foreground">Estado:</span>{' '}
                  {detailDevice && stateLabels[detailDevice.device_state]}
                </div>
                <div>
                  <span className="text-muted-foreground">Condição:</span>{' '}
                  {detailDevice && gradeLabels[detailDevice.condition_grade]}
                </div>
                <div>
                  <span className="text-muted-foreground">Fornecedor:</span>{' '}
                  {detailDevice && supplierName(detailDevice.supplier_id)}
                </div>
                <div>
                  <span className="text-muted-foreground">Garantia:</span>{' '}
                  {detailDevice?.warranty_months ?? 0} meses
                </div>
                <div>
                  <span className="text-muted-foreground">Preço:</span>{' '}
                  <span className="font-semibold">
                    {detailDevice && formatCurrency(detailDevice.sale_price)}
                  </span>
                </div>
                {isOwner && (
                  <div>
                    <span className="text-muted-foreground">Lucro:</span>{' '}
                    <span className="font-semibold text-chart-2">
                      {detailDevice && formatCurrency(detailDevice.profit)}
                    </span>
                  </div>
                )}
              </div>

              {/* Checklist */}
              <div className="space-y-2">
                <Label>Checklist do Aparelho</Label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {checklist.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => toggleChecklistItem(item.id, item.status)}
                      className={cn(
                        'flex items-center gap-2 rounded-lg border px-3 py-2 text-xs transition-colors',
                        item.status === 'sim'
                          ? 'border-success/30 bg-success/10 text-success'
                          : 'border-destructive/30 bg-destructive/10 text-destructive'
                      )}
                    >
                      {item.status === 'sim' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Photos */}
              <div className="space-y-2">
                <Label>Fotos</Label>
                <div className="flex flex-wrap gap-2">
                  {photoCategories.map((cat) => (
                    <label
                      key={cat.value}
                      className="cursor-pointer"
                    >
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file && detailDevice)
                            uploadPhoto(detailDevice.id, file, cat.value);
                          e.target.value = '';
                        }}
                      />
                      <span className="inline-flex items-center gap-1 rounded-lg border border-border/60 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
                        <Plus className="h-3 w-3" /> {cat.label}
                      </span>
                    </label>
                  ))}
                </div>
                {photos.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {photos.map((ph) => (
                      <div
                        key={ph.id}
                        className="group relative overflow-hidden rounded-lg border border-border/60"
                      >
                        {ph.file_url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={ph.file_url}
                            alt={ph.category}
                            className="aspect-square w-full object-cover"
                          />
                        )}
                        <div className="absolute bottom-0 left-0 right-0 flex items-center justify-between bg-black/60 px-2 py-1 text-xs text-white">
                          <span>
                            {photoCategories.find((c) => c.value === ph.category)?.label}
                          </span>
                          <button
                            onClick={() => deletePhoto(ph.id, ph.storage_path)}
                            className="text-destructive hover:text-red-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {detailDevice?.observations && (
                <div className="text-sm">
                  <span className="font-medium">Observações:</span>{' '}
                  {detailDevice.observations}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Sale dialog */}
      <Dialog
        open={!!saleDevice}
        onOpenChange={(o) => !o && setSaleDevice(null)}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Vender Aparelho</DialogTitle>
            <DialogDescription>
              {saleDevice?.brand} {saleDevice?.model} —{' '}
              {saleDevice && formatCurrency(saleDevice.sale_price)}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSale} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Cliente</Label>
              <Select
                value={saleForm.client_id}
                onValueChange={(v) =>
                  setSaleForm({ ...saleForm, client_id: v })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecionar cliente (opcional)" />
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
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Forma de Pagamento</Label>
                <Select
                  value={saleForm.payment_method}
                  onValueChange={(v: PaymentMethod) =>
                    setSaleForm({ ...saleForm, payment_method: v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {paymentMethods.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Parcelamento</Label>
                <Input
                  type="number"
                  min="1"
                  max="12"
                  value={saleForm.installments}
                  onChange={(e) =>
                    setSaleForm({ ...saleForm, installments: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Desconto (R$)</Label>
              <Input
                type="number"
                step="0.01"
                value={saleForm.discount}
                onChange={(e) =>
                  setSaleForm({ ...saleForm, discount: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Observações</Label>
              <Textarea
                value={saleForm.observations}
                onChange={(e) =>
                  setSaleForm({ ...saleForm, observations: e.target.value })
                }
                rows={2}
                placeholder="Observações sobre a venda"
              />
            </div>
            <div className="flex justify-end text-sm">
              <div className="font-semibold">
                Total:{' '}
                {formatCurrency(
                  (saleDevice?.sale_price ?? 0) -
                    (Number(saleForm.discount) || 0)
                )}
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSaleDevice(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saleSaving}>
                {saleSaving ? 'Processando...' : 'Confirmar Venda'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir aparelho?</AlertDialogTitle>
            <AlertDialogDescription>
              O aparelho será marcado como excluído.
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
