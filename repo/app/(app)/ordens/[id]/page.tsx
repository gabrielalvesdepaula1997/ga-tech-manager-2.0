'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Save,
  User,
  Smartphone,
  Wrench,
  Calendar,
  DollarSign,
  Image as ImageIcon,
  ListChecks,
  History,
  ShieldCheck,
  FileText,
  Package,
  TrendingUp,
  Percent,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { useAuth } from '@/lib/context/auth-context';
import { logAudit } from '@/lib/audit';
import type {
  ServiceOrderDetail,
  ServiceOrderPhoto,
  ServiceOrderStatus,
  Priority,
} from '@/lib/types';
import { serviceOrderStatusMeta, priorityMeta } from '@/lib/status';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LoadingState, ErrorState } from '@/components/shared/states';
import { MediaUpload } from '@/components/service-order/media-upload';
import { Timeline } from '@/components/service-order/timeline';
import { Checklist } from '@/components/service-order/checklist';
import { QrCodeCard } from '@/components/service-order/qr-code';
import { WhatsAppButton } from '@/components/service-order/whatsapp-button';
import { BudgetApproval } from '@/components/service-order/budget-approval';
import { WarrantyCard } from '@/components/service-order/warranty-card';
import { PrintButton } from '@/components/service-order/print-button';
import { LabelPrinter } from '@/components/service-order/label-printer';
import { PartsReservation } from '@/components/service-order/parts-reservation';
import { KnowledgeSidebar } from '@/components/service-order/knowledge-sidebar';
import { SignaturePad } from '@/components/service-order/signature-pad';

interface EditState {
  status: ServiceOrderStatus;
  priority: Priority;
  problem_reported: string;
  diagnosis: string;
  service_description: string;
  labor_cost: string;
  parts_cost: string;
  accessories_received: string;
  device_password: string;
  imei: string;
  serial_number: string;
  device_location: string;
}

export default function OrdemDetailPage() {
  const params = useParams<{ id: string }>();
  const { user, isOwner } = useAuth();
  const [order, setOrder] = useState<ServiceOrderDetail | null>(null);
  const [photos, setPhotos] = useState<ServiceOrderPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [partsAutoCost, setPartsAutoCost] = useState(0);
  const [edit, setEdit] = useState<EditState>({
    status: 'recebido',
    priority: 'normal',
    problem_reported: '',
    diagnosis: '',
    service_description: '',
    labor_cost: '0',
    parts_cost: '0',
    accessories_received: '',
    device_password: '',
    imei: '',
    serial_number: '',
    device_location: '',
  });

  const load = useCallback(async () => {
    if (!params?.id) return;
    setLoading(true);
    const [orderRes, photosRes] = await Promise.all([
      supabase
        .from('service_orders')
        .select(
          '*, client:clients(id,name,email,phone), device:devices(id,type,brand,model,serial)'
        )
        .eq('id', params.id)
        .maybeSingle(),
      supabase
        .from('service_order_photos')
        .select('*')
        .eq('service_order_id', params.id)
        .order('created_at', { ascending: true }),
    ]);

    if (orderRes.error) {
      setError(orderRes.error.message);
      setLoading(false);
      return;
    }
    if (!orderRes.data) {
      setError('Ordem de serviço não encontrada');
      setLoading(false);
      return;
    }

    const o = orderRes.data as ServiceOrderDetail;
    setOrder(o);
    setEdit({
      status: o.status,
      priority: o.priority,
      problem_reported: o.problem_reported ?? '',
      diagnosis: o.diagnosis ?? '',
      service_description: o.service_description ?? '',
      labor_cost: String(o.labor_cost),
      parts_cost: String(o.parts_cost),
      accessories_received: o.accessories_received ?? '',
      device_password: o.device_password ?? '',
      imei: o.imei ?? '',
      serial_number: o.serial_number ?? '',
      device_location: o.device_location ?? '',
    });
    setPartsAutoCost(Number(o.parts_auto_cost) || 0);

    if (photosRes.data) {
      setPhotos(photosRes.data as ServiceOrderPhoto[]);
    }
    setLoading(false);
  }, [params?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const laborNum = Number(edit.labor_cost) || 0;
  const partsNum = Number(edit.parts_cost) || 0;
  const totalCost = laborNum + partsNum;
  const profit = totalCost - partsAutoCost - laborNum;
  const margin = totalCost > 0 ? (profit / totalCost) * 100 : 0;

  async function handleSave() {
    if (!order) return;
    setSaving(true);
    const labor = Number(edit.labor_cost) || 0;
    const parts = Number(edit.parts_cost) || 0;
    const total = labor + parts;
    const calculatedProfit = total - partsAutoCost - labor;
    const calculatedMargin = total > 0 ? (calculatedProfit / total) * 100 : 0;

    const prevStatus = order.status;
    const newStatus = edit.status;

    const { error } = await supabase
      .from('service_orders')
      .update({
        status: newStatus,
        priority: edit.priority,
        problem_reported: edit.problem_reported || null,
        diagnosis: edit.diagnosis || null,
        service_description: edit.service_description || null,
        labor_cost: labor,
        parts_cost: parts,
        total_cost: total,
        parts_auto_cost: partsAutoCost,
        profit_margin: calculatedMargin,
        accessories_received: edit.accessories_received || null,
        device_password: edit.device_password || null,
        imei: edit.imei || null,
        serial_number: edit.serial_number || null,
        device_location: edit.device_location || null,
        completed_at:
          newStatus === 'pronto' && !order.completed_at
            ? new Date().toISOString()
            : order.completed_at,
        delivered_at:
          newStatus === 'entregue' && !order.delivered_at
            ? new Date().toISOString()
            : order.delivered_at,
      })
      .eq('id', order.id);
    setSaving(false);
    if (error) {
      toast.error('Erro ao salvar', { description: error.message });
      return;
    }

    // Auto-generate warranty when delivered (if not already set)
    if (
      newStatus === 'entregue' &&
      prevStatus !== 'entregue' &&
      order.warranty_months === 0
    ) {
      const defaultWarranty = 3;
      const baseDate = new Date();
      const expires = new Date(baseDate);
      expires.setMonth(expires.getMonth() + defaultWarranty);
      const { error: warrantyError } = await supabase
        .from('service_orders')
        .update({
          warranty_months: defaultWarranty,
          warranty_expires_at: expires.toISOString(),
        })
        .eq('id', order.id);
      if (warrantyError) {
        toast.error('Erro ao gerar garantia', { description: warrantyError.message });
      } else {
        toast.success('Garantia gerada automaticamente', {
          description: `${defaultWarranty} meses a partir da entrega.`,
        });
      }
    }

    // Auto-generate financial revenue when OS is completed (pronto)
    if (
      newStatus === 'pronto' &&
      prevStatus !== 'pronto' &&
      total > 0
    ) {
      const { data: existingRev, error: revCheckError } = await supabase
        .from('revenues')
        .select('id')
        .eq('service_order_id', order.id)
        .maybeSingle();

      if (revCheckError) {
        toast.error('Erro ao verificar receita existente', { description: revCheckError.message });
      } else if (!existingRev) {
        const { data: revInsertData, error: revError } = await supabase
          .from('revenues')
          .insert({
            description: `Receita OS ${order.number}`,
            amount: total,
            category: 'servico',
            service_order_id: order.id,
            client_id: order.client?.id ?? null,
            payment_status: 'pendente',
          })
          .select('id')
          .maybeSingle();

        if (revError) {
          toast.error('Erro ao gerar receita', { description: revError.message });
        } else if (revInsertData) {
          const { error: txError } = await supabase.from('transactions').insert({
            type: 'receita',
            description: `Receita OS ${order.number}`,
            amount: total,
            transaction_date: new Date().toISOString().slice(0, 10),
            category: 'servico',
            revenue_id: revInsertData.id,
          });

          if (txError) {
            toast.error('Erro ao registrar transação', { description: txError.message });
          }

          await logAudit({
            action: 'receita_auto',
            module: 'financeiro',
            description: `Receita automática gerada para OS ${order.number}`,
            entity_type: 'service_orders',
            entity_id: order.id,
            metadata: { amount: total },
            user_id: user?.id,
            user_email: user?.email,
          });

          toast.success('Receita financeira gerada', {
            description: formatCurrency(total),
          });
        }
      }
    }

    await logAudit({
      action: 'edicao',
      module: 'ordens',
      description: `OS ${order.number} atualizada`,
      entity_type: 'service_orders',
      entity_id: order.id,
      user_id: user?.id,
      user_email: user?.email,
    });

    toast.success('Ordem atualizada');
    load();
  }

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;
  if (!order) return null;

  const meta = serviceOrderStatusMeta[order.status];
  const orderUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/ordens/${order.id}`
      : `/ordens/${order.id}`;

  const deviceBrand = order.device?.brand ?? null;
  const deviceModel = order.device?.model ?? null;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/ordens"
          className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar para ordens
        </Link>
        <PageHeader
          title={order.number}
          description={`Recebida em ${formatDateTime(order.received_at)}`}
          actions={
            <div className="flex items-center gap-2">
              <div className="flex flex-wrap gap-2">
                <PrintButton order={order} />
                <LabelPrinter order={order} />
              </div>
              <Button onClick={handleSave} disabled={saving} className="gap-2">
                <Save className="h-4 w-4" />
                {saving ? 'Salvando...' : 'Salvar alterações'}
              </Button>
            </div>
          }
        />
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="bg-card/40">
          <TabsTrigger value="overview" className="gap-1.5">
            <FileText className="h-4 w-4" /> Visão Geral
          </TabsTrigger>
          <TabsTrigger value="parts" className="gap-1.5">
            <Package className="h-4 w-4" /> Peças
          </TabsTrigger>
          <TabsTrigger value="media" className="gap-1.5">
            <ImageIcon className="h-4 w-4" /> Mídias
            {photos.length > 0 && (
              <Badge variant="secondary" className="ml-1 h-4 px-1 text-[10px]">
                {photos.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="checklist" className="gap-1.5">
            <ListChecks className="h-4 w-4" /> Checklist
          </TabsTrigger>
          <TabsTrigger value="timeline" className="gap-1.5">
            <History className="h-4 w-4" /> Histórico
          </TabsTrigger>
        </TabsList>

        {/* Overview tab */}
        <TabsContent value="overview" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <Card className="border-border/60 bg-card/40">
                <CardHeader>
                  <CardTitle className="text-base">Detalhes do Serviço</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Status</Label>
                      <Select
                        value={edit.status}
                        onValueChange={(v) =>
                          setEdit({ ...edit, status: v as ServiceOrderStatus })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(serviceOrderStatusMeta).map(
                            ([value, m]) => (
                              <SelectItem key={value} value={value}>
                                {m.label}
                              </SelectItem>
                            )
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Prioridade</Label>
                      <Select
                        value={edit.priority}
                        onValueChange={(v) =>
                          setEdit({ ...edit, priority: v as Priority })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(priorityMeta).map(([value, m]) => (
                            <SelectItem key={value} value={value}>
                              {m.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Problema relatado</Label>
                    <Textarea
                      value={edit.problem_reported}
                      onChange={(e) =>
                        setEdit({ ...edit, problem_reported: e.target.value })
                      }
                      rows={2}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Diagnóstico</Label>
                    <Textarea
                      value={edit.diagnosis}
                      onChange={(e) =>
                        setEdit({ ...edit, diagnosis: e.target.value })
                      }
                      rows={3}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Serviço realizado</Label>
                    <Textarea
                      value={edit.service_description}
                      onChange={(e) =>
                        setEdit({ ...edit, service_description: e.target.value })
                      }
                      rows={3}
                    />
                  </div>

                  {/* Cost section — owner can edit, employees see read-only */}
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-2">
                      <Label>Mão de obra {isOwner ? '' : '(somente leitura)'}</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={edit.labor_cost}
                        onChange={(e) =>
                          setEdit({ ...edit, labor_cost: e.target.value })
                        }
                        disabled={!isOwner}
                        className={cn(!isOwner && 'cursor-not-allowed opacity-60')}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Peças (manual) {isOwner ? '' : '(somente leitura)'}</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={edit.parts_cost}
                        onChange={(e) =>
                          setEdit({ ...edit, parts_cost: e.target.value })
                        }
                        disabled={!isOwner}
                        className={cn(!isOwner && 'cursor-not-allowed opacity-60')}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Total</Label>
                      <div className="flex h-10 items-center rounded-md border border-border/60 bg-muted/30 px-3 text-sm font-semibold tabular-nums">
                        {formatCurrency(totalCost)}
                      </div>
                    </div>
                  </div>

                  {/* Auto-calc financial summary */}
                  <div className="grid gap-3 rounded-lg border border-border/60 bg-muted/20 p-4">
                    <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                      <TrendingUp className="h-4 w-4 text-primary" />
                      Resumo Financeiro Automático
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div>
                        <p className="text-xs text-muted-foreground">Peças (auto)</p>
                        <p className="text-sm font-semibold tabular-nums">
                          {formatCurrency(partsAutoCost)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Custo total</p>
                        <p className="text-sm font-semibold tabular-nums">
                          {formatCurrency(totalCost)}
                        </p>
                      </div>
                      {isOwner && (
                        <>
                          <div>
                            <p className="text-xs text-muted-foreground">Lucro</p>
                            <p
                              className={cn(
                                'text-sm font-semibold tabular-nums',
                                profit >= 0 ? 'text-success' : 'text-destructive'
                              )}
                            >
                              {formatCurrency(profit)}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground">Margem</p>
                            <p
                              className={cn(
                                'flex items-center gap-1 text-sm font-semibold tabular-nums',
                                margin >= 0 ? 'text-success' : 'text-destructive'
                              )}
                            >
                              <Percent className="h-3 w-3" />
                              {margin.toFixed(1)}%
                            </p>
                          </div>
                        </>
                      )}
                    </div>
                    {!isOwner && (
                      <p className="text-xs text-muted-foreground">
                        Custos e informações financeiras são restritos ao proprietário.
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Device info card */}
              <Card className="border-border/60 bg-card/40">
                <CardHeader>
                  <CardTitle className="text-base">
                    Informações do Aparelho
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="serial_number">Número de série</Label>
                      <Input
                        id="serial_number"
                        value={edit.serial_number}
                        onChange={(e) =>
                          setEdit({ ...edit, serial_number: e.target.value })
                        }
                        placeholder="SN do aparelho"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="imei">IMEI</Label>
                      <Input
                        id="imei"
                        value={edit.imei}
                        onChange={(e) =>
                          setEdit({ ...edit, imei: e.target.value })
                        }
                        placeholder="IMEI (15 dígitos)"
                        maxLength={15}
                      />
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="device_password">Senha do aparelho</Label>
                      <Input
                        id="device_password"
                        value={edit.device_password}
                        onChange={(e) =>
                          setEdit({ ...edit, device_password: e.target.value })
                        }
                        placeholder="PIN / senha / padrão"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="accessories_received">Acessórios recebidos</Label>
                      <Input
                        id="accessories_received"
                        value={edit.accessories_received}
                        onChange={(e) =>
                          setEdit({ ...edit, accessories_received: e.target.value })
                        }
                        placeholder="Carregador, capa, fone..."
                      />
                    </div>
                  </div>

                  {/* Device physical location */}
                  <div className="space-y-2">
                    <Label htmlFor="device_location">Localização atual do aparelho</Label>
                    <Select
                      value={edit.device_location || 'none'}
                      onValueChange={(v) =>
                        setEdit({
                          ...edit,
                          device_location: v === 'none' ? '' : v,
                        })
                      }
                    >
                      <SelectTrigger id="device_location">
                        <SelectValue placeholder="Selecione a localização" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">— Não definida —</SelectItem>
                        <SelectItem value="Recepção">Recepção</SelectItem>
                        <SelectItem value="Bancada 1">Bancada 1</SelectItem>
                        <SelectItem value="Bancada 2">Bancada 2</SelectItem>
                        <SelectItem value="Bancada 3">Bancada 3</SelectItem>
                        <SelectItem value="Laboratório">Laboratório</SelectItem>
                        <SelectItem value="Aguardando Peça">Aguardando Peça</SelectItem>
                        <SelectItem value="Prateleira">Prateleira</SelectItem>
                        <SelectItem value="Pronto para retirada">Pronto para retirada</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {order.device && (
                    <div className="rounded-lg border border-border/40 bg-background/30 px-3 py-2.5 text-sm">
                      <p className="flex items-center gap-2 text-muted-foreground">
                        <Smartphone className="h-3.5 w-3.5" />
                        Aparelho vinculado:{' '}
                        <span className="text-foreground">
                          {[
                            order.device.type,
                            order.device.brand,
                            order.device.model,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>

              <BudgetApproval order={order} onRefresh={load} isOwner={isOwner} />
            </div>

            {/* Sidebar */}
            <div className="space-y-4">
              <Card className="border-border/60 bg-card/40">
                <CardHeader>
                  <CardTitle className="text-base">Cliente</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
                      {order.client?.name?.[0]?.toUpperCase() ?? '?'}
                    </div>
                    <div>
                      <p className="text-sm font-medium">
                        {order.client?.name ?? '—'}
                      </p>
                      {order.client?.email && (
                        <p className="text-xs text-muted-foreground">
                          {order.client.email}
                        </p>
                      )}
                    </div>
                  </div>
                  {order.client?.phone && (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      <User className="h-3.5 w-3.5" /> {order.client.phone}
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card className="border-border/60 bg-card/40">
                <CardHeader>
                  <CardTitle className="text-base">Timeline</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <Calendar className="h-3.5 w-3.5" /> Recebida
                    </span>
                    <span>{formatDateTime(order.received_at)}</span>
                  </div>
                  {order.approved_at && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Aprovada</span>
                      <span>{formatDateTime(order.approved_at)}</span>
                    </div>
                  )}
                  {order.completed_at && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Concluída</span>
                      <span>{formatDateTime(order.completed_at)}</span>
                    </div>
                  )}
                  {order.delivered_at && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Entregue</span>
                      <span>{formatDateTime(order.delivered_at)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between border-t border-border/60 pt-3">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <DollarSign className="h-3.5 w-3.5" /> Total
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(order.total_cost)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <Wrench className="h-3.5 w-3.5" /> Status atual
                    </span>
                    <Badge
                      variant="outline"
                      className={cn('gap-1.5 border font-medium', meta.color)}
                    >
                      <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} />
                      {meta.label}
                    </Badge>
                  </div>
                </CardContent>
              </Card>

              <WarrantyCard order={order} onRefresh={load} isOwner={isOwner} />
              <KnowledgeSidebar
                deviceBrand={deviceBrand}
                deviceModel={deviceModel}
                problemReported={order.problem_reported}
              />
              <WhatsAppButton order={order} client={order.client ?? null} />
              <QrCodeCard orderNumber={order.number} orderUrl={orderUrl} orderId={order.id} />
            </div>
          </div>
        </TabsContent>

        {/* Parts tab */}
        <TabsContent value="parts" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <PartsReservation
                orderId={order.id}
                order={order}
                deviceBrand={deviceBrand}
                deviceModel={deviceModel}
                onCostsChange={(cost) => setPartsAutoCost(cost)}
                onRefresh={load}
              />
            </div>
            <div className="space-y-4">
              <KnowledgeSidebar
                deviceBrand={deviceBrand}
                deviceModel={deviceModel}
                problemReported={order.problem_reported}
              />
              <Card className="border-border/60 bg-card/40">
                <CardHeader>
                  <CardTitle className="text-base">Resumo de Peças</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Custo automático</span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(partsAutoCost)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Mão de obra</span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(laborNum)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-border/60 pt-2">
                    <span className="text-muted-foreground">Total</span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(totalCost)}
                    </span>
                  </div>
                  {isOwner && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Lucro</span>
                      <span
                        className={cn(
                          'font-semibold tabular-nums',
                          profit >= 0 ? 'text-success' : 'text-destructive'
                        )}
                      >
                        {formatCurrency(profit)}
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* Media tab */}
        <TabsContent value="media" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <MediaUpload
                orderId={order.id}
                photos={photos}
                onRefresh={load}
              />
            </div>
            <div className="space-y-4">
              <QrCodeCard orderNumber={order.number} orderUrl={orderUrl} orderId={order.id} />
              <WhatsAppButton order={order} client={order.client ?? null} />
            </div>
          </div>
        </TabsContent>

        {/* Checklist tab */}
        <TabsContent value="checklist" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Checklist orderId={order.id} />
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <SignaturePad
                  orderId={order.id}
                  type="tecnico"
                  label="Assinatura do Técnico"
                />
                <SignaturePad
                  orderId={order.id}
                  type="cliente"
                  label="Assinatura do Cliente"
                />
              </div>
            </div>
            <div className="space-y-4">
              <BudgetApproval order={order} onRefresh={load} isOwner={isOwner} />
              <WarrantyCard order={order} onRefresh={load} isOwner={isOwner} />
            </div>
          </div>
        </TabsContent>

        {/* Timeline tab */}
        <TabsContent value="timeline" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Timeline orderId={order.id} order={order} />
            </div>
            <div className="space-y-4">
              <Card className="border-border/60 bg-card/40">
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-muted-foreground" />
                    <CardTitle className="text-base">Resumo da OS</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Número</span>
                    <span className="font-mono font-medium">{order.number}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Status</span>
                    <Badge
                      variant="outline"
                      className={cn('gap-1.5 border font-medium', meta.color)}
                    >
                      <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} />
                      {meta.label}
                    </Badge>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Total</span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(order.total_cost)}
                    </span>
                  </div>
                  {order.imei && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">IMEI</span>
                      <span className="font-mono text-xs">{order.imei}</span>
                    </div>
                  )}
                  {order.warranty_months > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Garantia</span>
                      <span>{order.warranty_months} meses</span>
                    </div>
                  )}
                </CardContent>
              </Card>
              <WhatsAppButton order={order} client={order.client ?? null} />
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
