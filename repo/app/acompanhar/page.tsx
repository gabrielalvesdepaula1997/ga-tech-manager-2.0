'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import {
  Search,
  Loader2,
  ClipboardList,
  Smartphone,
  User,
  Wrench,
  DollarSign,
  ShieldCheck,
  Image as ImageIcon,
  QrCode,
  CheckCircle2,
  XCircle,
  Pen,
  Eraser,
  Clock,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { serviceOrderStatusMeta } from '@/lib/status';
import { formatCurrency, formatDateTime, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface PortalOrder {
  id: string;
  number: string;
  status: string;
  priority: string;
  problem_reported: string | null;
  diagnosis: string | null;
  service_description: string | null;
  labor_cost: number;
  parts_cost: number;
  total_cost: number;
  received_at: string;
  warranty_months: number;
  warranty_expires_at: string | null;
  budget_approved: boolean;
  budget_note: string | null;
  imei: string | null;
  accessories_received: string | null;
  client: { name: string; phone: string | null } | null;
  device: { type: string; brand: string; model: string; serial: string | null } | null;
}

interface PortalPhoto {
  id: string;
  file_url: string | null;
  photo_type: string;
  media_type: string;
  caption: string | null;
  created_at: string;
}

export default function AcompanharPage() {
  const [lookupMethod, setLookupMethod] = useState<'os_number' | 'cpf_phone'>('os_number');
  const [osNumber, setOsNumber] = useState('');
  const [cpf, setCpf] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<PortalOrder | null>(null);
  const [photos, setPhotos] = useState<PortalPhoto[]>([]);
  const [approval, setApproval] = useState<{ decision: string; approved_by_name: string | null; approved_at: string } | null>(null);
  const [showApproval, setShowApproval] = useState(false);
  const [approving, setApproving] = useState(false);
  const [signatureData, setSignatureData] = useState<string | null>(null);
  const [clientName, setClientName] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setOrder(null);
    setPhotos([]);
    setApproval(null);

    try {
      let query = supabase.from('service_orders').select(`
        id, number, status, priority, problem_reported, diagnosis, service_description,
        labor_cost, parts_cost, total_cost, received_at, warranty_months, warranty_expires_at,
        budget_approved, budget_note, imei, accessories_received,
        client:clients(name, phone),
        device:devices(type, brand, model, serial)
      `);

      if (lookupMethod === 'os_number') {
        if (!osNumber.trim()) {
          setError('Informe o número da OS');
          setLoading(false);
          return;
        }
        query = query.eq('number', osNumber.trim());
      } else {
        if (!cpf.trim() || !phone.trim()) {
          setError('Informe CPF e telefone');
          setLoading(false);
          return;
        }
        const digits = cpf.replace(/\D/g, '');
        const phoneDigits = phone.replace(/\D/g, '');
        query = query
          .eq('document', digits)
          .eq('phone', phoneDigits);
      }

      const { data, error: queryError } = await query.maybeSingle();

      // Log access
      await supabase.from('os_access_logs').insert({
        service_order_id: data?.id ?? null,
        lookup_method: lookupMethod,
        lookup_value: lookupMethod === 'os_number' ? osNumber : `${cpf}/${phone}`,
        success: !!data,
      });

      if (queryError || !data) {
        setError('Ordem de serviço não encontrada. Verifique os dados informados.');
        setLoading(false);
        return;
      }

      setOrder(data as unknown as PortalOrder);

      // Log view
      await supabase.from('os_views').insert({
        service_order_id: data.id,
      });

      // Load photos
      const { data: photosData } = await supabase
        .from('service_order_photos')
        .select('id, file_url, photo_type, media_type, caption, created_at')
        .eq('service_order_id', data.id)
        .order('created_at', { ascending: true });
      if (photosData) setPhotos(photosData as unknown as PortalPhoto[]);

      // Load approval
      const { data: approvalData } = await supabase
        .from('os_approvals')
        .select('decision, approved_by_name, approved_at')
        .eq('service_order_id', data.id)
        .order('approved_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (approvalData) setApproval(approvalData as unknown as { decision: string; approved_by_name: string | null; approved_at: string });
    } catch (err) {
      setError('Erro ao buscar ordem de serviço');
    }
    setLoading(false);
  }

  async function handleApproval(decision: 'aprovado' | 'rejeitado') {
    if (!order) return;
    if (decision === 'aprovado' && !signatureData) {
      setError('Desenhe sua assinatura para aprovar o orçamento');
      return;
    }
    setApproving(true);
    const { error: insertError } = await supabase.from('os_approvals').insert({
      service_order_id: order.id,
      decision,
      approved_by_name: clientName.trim() || order.client?.name || null,
      signature_data: signatureData,
    });
    if (insertError) {
      setError('Erro ao registrar aprovação: ' + insertError.message);
    } else {
      setApproval({ decision, approved_by_name: clientName || order.client?.name || null, approved_at: new Date().toISOString() });
      setShowApproval(false);
      setSignatureData(null);
      setClientName('');
    }
    setApproving(false);
  }

  const recebimentoFotos = photos.filter((p) => p.media_type === 'foto' && (p.photo_type === 'recebimento' || p.photo_type === 'antes'));
  const entregaFotos = photos.filter((p) => p.media_type === 'foto' && (p.photo_type === 'entrega' || p.photo_type === 'depois'));
  const canCompare = recebimentoFotos.length > 0 && entregaFotos.length > 0;
  const isAwaitingApproval = order?.status === 'aguardando_aprovacao' && !approval;

  return (
    <div className="min-h-screen bg-background px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Header */}
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl gradient-primary">
            <ClipboardList className="h-8 w-8 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Acompanhar Ordem de Serviço</h1>
            <p className="text-sm text-muted-foreground">
              Consulte o status do seu aparelho em tempo real
            </p>
          </div>
        </div>

        {/* Search form */}
        <Card className="border-border/60 bg-card/40">
          <CardContent className="p-6">
            <Tabs value={lookupMethod} onValueChange={(v) => setLookupMethod(v as 'os_number' | 'cpf_phone')}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="os_number">Número da OS</TabsTrigger>
                <TabsTrigger value="cpf_phone">CPF + Telefone</TabsTrigger>
              </TabsList>
              <TabsContent value="os_number" className="mt-4">
                <form onSubmit={handleSearch} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="os-number">Número da Ordem de Serviço</Label>
                    <Input
                      id="os-number"
                      placeholder="Ex: OS-2025-12345"
                      value={osNumber}
                      onChange={(e) => setOsNumber(e.target.value)}
                      className="h-11"
                    />
                  </div>
                  <Button type="submit" className="w-full gap-2" disabled={loading}>
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                    {loading ? 'Buscando...' : 'Consultar'}
                  </Button>
                </form>
              </TabsContent>
              <TabsContent value="cpf_phone" className="mt-4">
                <form onSubmit={handleSearch} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="cpf">CPF</Label>
                      <Input
                        id="cpf"
                        placeholder="000.000.000-00"
                        value={cpf}
                        onChange={(e) => setCpf(e.target.value)}
                        className="h-11"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="phone">Telefone</Label>
                      <Input
                        id="phone"
                        placeholder="(00) 00000-0000"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="h-11"
                      />
                    </div>
                  </div>
                  <Button type="submit" className="w-full gap-2" disabled={loading}>
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                    {loading ? 'Buscando...' : 'Consultar'}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {error && (
          <Card className="border-destructive/30 bg-destructive/5">
            <CardContent className="flex items-center gap-3 p-4 text-sm text-destructive">
              <XCircle className="h-5 w-5 shrink-0" />
              {error}
            </CardContent>
          </Card>
        )}

        {/* Order details */}
        {order && (
          <div className="space-y-4">
            {/* Status */}
            <Card className="border-border/60 bg-card/40">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ClipboardList className="h-5 w-5 text-primary" />
                    OS {order.number}
                  </CardTitle>
                  {(() => {
                    const meta = serviceOrderStatusMeta[order.status as keyof typeof serviceOrderStatusMeta];
                    return meta ? (
                      <Badge className={cn('border', meta.color)}>
                        {meta.label}
                      </Badge>
                    ) : null;
                  })()}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <InfoRow icon={User} label="Cliente" value={order.client?.name ?? '—'} />
                  <InfoRow icon={Smartphone} label="Aparelho" value={order.device ? [order.device.type, order.device.brand, order.device.model].filter(Boolean).join(' · ') : '—'} />
                  <InfoRow icon={Clock} label="Recebido em" value={formatDateTime(order.received_at)} />
                  <InfoRow icon={Wrench} label="Defeito informado" value={order.problem_reported ?? '—'} />
                </div>

                {order.diagnosis && (
                  <div className="rounded-lg border border-border/40 bg-background/30 p-3">
                    <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Diagnóstico</p>
                    <p className="text-sm">{order.diagnosis}</p>
                  </div>
                )}

                {order.service_description && (
                  <div className="rounded-lg border border-border/40 bg-background/30 p-3">
                    <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Serviço realizado</p>
                    <p className="text-sm">{order.service_description}</p>
                  </div>
                )}

                {/* Budget */}
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-border/40 bg-background/30 p-3 text-center">
                    <DollarSign className="mx-auto mb-1 h-4 w-4 text-muted-foreground" />
                    <p className="text-xs text-muted-foreground">Mão de Obra</p>
                    <p className="text-sm font-semibold">{formatCurrency(order.labor_cost)}</p>
                  </div>
                  <div className="rounded-lg border border-border/40 bg-background/30 p-3 text-center">
                    <DollarSign className="mx-auto mb-1 h-4 w-4 text-muted-foreground" />
                    <p className="text-xs text-muted-foreground">Peças</p>
                    <p className="text-sm font-semibold">{formatCurrency(order.parts_cost)}</p>
                  </div>
                  <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-center">
                    <DollarSign className="mx-auto mb-1 h-4 w-4 text-primary" />
                    <p className="text-xs text-muted-foreground">Total</p>
                    <p className="text-sm font-semibold text-primary">{formatCurrency(order.total_cost)}</p>
                  </div>
                </div>

                {/* Warranty */}
                {order.warranty_months > 0 && order.warranty_expires_at && (
                  <div className="flex items-center gap-3 rounded-lg border border-success/30 bg-success/5 p-3">
                    <ShieldCheck className="h-5 w-5 text-success" />
                    <div>
                      <p className="text-sm font-medium">Garantia: {order.warranty_months} meses</p>
                      <p className="text-xs text-muted-foreground">Válida até {formatDate(order.warranty_expires_at)}</p>
                    </div>
                  </div>
                )}

                {/* Budget approval status */}
                {approval && (
                  <div className={cn(
                    'flex items-center gap-3 rounded-lg border p-3',
                    approval.decision === 'aprovado' ? 'border-success/30 bg-success/5' : 'border-destructive/30 bg-destructive/5'
                  )}>
                    {approval.decision === 'aprovado' ? (
                      <CheckCircle2 className="h-5 w-5 text-success" />
                    ) : (
                      <XCircle className="h-5 w-5 text-destructive" />
                    )}
                    <div>
                      <p className="text-sm font-medium">
                        Orçamento {approval.decision === 'aprovado' ? 'aprovado' : 'rejeitado'} por {approval.approved_by_name ?? 'cliente'}
                      </p>
                      <p className="text-xs text-muted-foreground">{formatDateTime(approval.approved_at)}</p>
                    </div>
                  </div>
                )}

                {/* Digital approval */}
                {isAwaitingApproval && !showApproval && (
                  <Button onClick={() => setShowApproval(true)} className="w-full gap-2">
                    <CheckCircle2 className="h-4 w-4" /> Aprovar ou Rejeitar Orçamento
                  </Button>
                )}

                {isAwaitingApproval && showApproval && (
                  <ApprovalForm
                    canvasRef={canvasRef}
                    signatureData={signatureData}
                    setSignatureData={setSignatureData}
                    clientName={clientName}
                    setClientName={setClientName}
                    onApprove={() => handleApproval('aprovado')}
                    onReject={() => handleApproval('rejeitado')}
                    onCancel={() => setShowApproval(false)}
                    approving={approving}
                  />
                )}
              </CardContent>
            </Card>

            {/* Photos */}
            {photos.length > 0 && (
              <Card className="border-border/60 bg-card/40">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ImageIcon className="h-5 w-5 text-muted-foreground" />
                    Fotos da OS
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {canCompare && (
                    <div className="space-y-2">
                      <p className="text-sm font-medium">Comparação Antes × Depois</p>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="mb-1 text-xs text-muted-foreground">Recebimento</p>
                          {recebimentoFotos.map((p) => (
                            <PhotoThumb key={p.id} url={p.file_url} />
                          ))}
                        </div>
                        <div>
                          <p className="mb-1 text-xs text-muted-foreground">Entrega</p>
                          {entregaFotos.map((p) => (
                            <PhotoThumb key={p.id} url={p.file_url} />
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {photos.filter((p) => p.media_type === 'foto').map((p) => (
                      <PhotoThumb key={p.id} url={p.file_url} caption={p.caption} />
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* QR Code */}
            <Card className="border-border/60 bg-card/40">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <QrCode className="h-5 w-5 text-muted-foreground" />
                  QR Code da OS
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col items-center gap-3">
                <QRCodeDisplay value={`${typeof window !== 'undefined' ? window.location.origin : ''}/acompanhar?os=${order.number}`} />
                <p className="text-xs text-muted-foreground">Aponte a câmera para acompanhar esta OS</p>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: typeof User; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium break-words">{value}</p>
      </div>
    </div>
  );
}

function PhotoThumb({ url, caption }: { url: string | null; caption?: string | null }) {
  if (!url) return null;
  return (
    <div className="overflow-hidden rounded-lg border border-border/40">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={caption ?? 'Foto da OS'} className="h-32 w-full object-cover" loading="lazy" />
    </div>
  );
}

function QRCodeDisplay({ value }: { value: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!canvasRef.current) return;
    import('qrcode').then(({ default: QRCode }) => {
      QRCode.toCanvas(canvasRef.current!, value, {
        width: 160,
        margin: 2,
        color: { dark: '#0B1220', light: '#FFFFFF' },
        errorCorrectionLevel: 'M',
      });
    });
  }, [value]);
  return <canvas ref={canvasRef as React.RefObject<HTMLCanvasElement>} className="rounded-lg bg-white p-2" />;
}

function ApprovalForm({
  canvasRef,
  signatureData,
  setSignatureData,
  clientName,
  setClientName,
  onApprove,
  onReject,
  onCancel,
  approving,
}: {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  signatureData: string | null;
  setSignatureData: (v: string | null) => void;
  clientName: string;
  setClientName: (v: string) => void;
  onApprove: () => void;
  onReject: () => void;
  onCancel: () => void;
  approving: boolean;
}) {
  const [drawing, setDrawing] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1a1a1a';
  }, [canvasRef]);

  function getPos(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  function startDraw(e: React.PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    setDrawing(true);
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  }

  function draw(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing) return;
    e.preventDefault();
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pos = getPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  }

  function stopDraw() {
    setDrawing(false);
    const canvas = canvasRef.current;
    if (canvas) {
      const dataUrl = canvas.toDataURL('image/png');
      setSignatureData(dataUrl);
    }
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setSignatureData(null);
  }

  return (
    <div className="space-y-3 rounded-lg border border-border/60 bg-background/30 p-4">
      <p className="text-sm font-medium">Aprovação Digital de Orçamento</p>
      <div className="space-y-1.5">
        <Label htmlFor="client-name">Seu nome</Label>
        <Input
          id="client-name"
          placeholder="Digite seu nome completo"
          value={clientName}
          onChange={(e) => setClientName(e.target.value)}
          className="h-10"
        />
      </div>
      <div className="space-y-1.5">
        <Label>Assinatura digital</Label>
        <div className="rounded-lg border-2 border-dashed border-border/60 bg-white">
          <canvas
            ref={canvasRef as React.RefObject<HTMLCanvasElement>}
            width={400}
            height={120}
            className="h-[120px] w-full touch-none"
            onPointerDown={startDraw}
            onPointerMove={draw}
            onPointerUp={stopDraw}
            onPointerLeave={stopDraw}
          />
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={clearCanvas} className="gap-2">
            <Eraser className="h-3.5 w-3.5" /> Limpar
          </Button>
        </div>
      </div>
      <div className="flex gap-2">
        <Button
          onClick={onApprove}
          disabled={approving || !signatureData}
          className="flex-1 gap-2 bg-success text-success-foreground hover:bg-success/90"
        >
          <CheckCircle2 className="h-4 w-4" /> Aprovar
        </Button>
        <Button
          onClick={onReject}
          disabled={approving}
          variant="outline"
          className="flex-1 gap-2 border-destructive text-destructive hover:bg-destructive/10"
        >
          <XCircle className="h-4 w-4" /> Rejeitar
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
