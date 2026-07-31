'use client';

import { useState, useCallback, useEffect } from 'react';
import {
  MessageCircle,
  Send,
  Search,
  Loader2,
  ClipboardList,
  Wrench,
  DollarSign,
  CheckCircle2,
  Package,
  Cog,
  Bell,
  ShieldCheck,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/lib/context/auth-context';
import { serviceOrderStatusMeta } from '@/lib/status';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface OrderWithClient {
  id: string;
  number: string;
  status: string;
  total_cost: number;
  warranty_months: number;
  received_at: string;
  warranty_expires_at: string | null;
  client: { id: string; name: string; phone: string | null } | null;
  device: { type: string; brand: string; model: string } | null;
}

type TemplateKey =
  | 'recebida'
  | 'diagnostico'
  | 'orcamento'
  | 'orcamento_aprovado'
  | 'peca_chegou'
  | 'em_manutencao'
  | 'pronto'
  | 'garantia_vencendo';

const templateMeta: Record<TemplateKey, { label: string; icon: typeof MessageCircle; description: string }> = {
  recebida: { label: 'OS Recebida', icon: ClipboardList, description: 'Confirmação de recebimento do aparelho' },
  diagnostico: { label: 'Diagnóstico Concluído', icon: Wrench, description: 'Aviso de diagnóstico disponível' },
  orcamento: { label: 'Orçamento Disponível', icon: DollarSign, description: 'Aviso de orçamento para aprovação' },
  orcamento_aprovado: { label: 'Orçamento Aprovado', icon: CheckCircle2, description: 'Confirmação de aprovação' },
  peca_chegou: { label: 'Peça Chegou', icon: Package, description: 'Aviso de chegada de peça' },
  em_manutencao: { label: 'Em Manutenção', icon: Cog, description: 'Aviso de início de reparo' },
  pronto: { label: 'Pronto para Retirada', icon: Bell, description: 'Aviso de conclusão' },
  garantia_vencendo: { label: 'Garantia Vencendo', icon: ShieldCheck, description: 'Aviso de vencimento de garantia' },
};

function generateTemplate(key: TemplateKey, order: OrderWithClient): string {
  const clientName = order.client?.name ?? 'Cliente';
  const osNumber = order.number;
  const device = order.device ? `${order.device.brand} ${order.device.model}`.trim() : 'seu aparelho';
  const total = formatCurrency(order.total_cost);
  const warranty = `${order.warranty_months} meses`;
  const expiry = order.warranty_expires_at ? formatDate(order.warranty_expires_at) : '';

  const templates: Record<TemplateKey, string> = {
    recebida: `Olá ${clientName}! Recebemos seu ${device} para análise. OS: ${osNumber}. Acompanhe pelo portal. Obrigado!`,
    diagnostico: `Olá ${clientName}! O diagnóstico do seu ${device} (OS: ${osNumber}) foi concluído. Em breve enviaremos o orçamento.`,
    orcamento: `Olá ${clientName}! O orçamento do seu ${device} (OS: ${osNumber}) está disponível. Valor: ${total}. Você pode aprovar pelo portal. Dúvidas? Estamos à disposição!`,
    orcamento_aprovado: `Olá ${clientName}! Seu orçamento da OS ${osNumber} foi aprovado. Iniciaremos o reparo do seu ${device} em breve.`,
    peca_chegou: `Olá ${clientName}! A peça para o reparo do seu ${device} (OS: ${osNumber}) chegou! Iniciaremos o serviço em breve.`,
    em_manutencao: `Olá ${clientName}! Seu ${device} (OS: ${osNumber}) entrou em manutenção. Avisaremos quando estiver pronto!`,
    pronto: `Olá ${clientName}! Seu ${device} (OS: ${osNumber}) está pronto para retirada! Valor total: ${total}. Aguardamos sua visita.`,
    garantia_vencendo: `Olá ${clientName}! A garantia do reparo do seu ${device} (OS: ${osNumber}) vence em ${expiry}. Caso note algum problema, entre em contato!`,
  };

  return templates[key];
}

export default function WhatsAppMessagesPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<OrderWithClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<OrderWithClient | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<TemplateKey>('recebida');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('service_orders')
      .select(`
        id, number, status, total_cost, warranty_months, received_at, warranty_expires_at,
        client:clients(id, name, phone),
        device:devices(type, brand, model)
      `)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) console.error('Erro ao carregar OS:', error.message);
    if (data) setOrders(data as unknown as OrderWithClient[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (selectedOrder) {
      setMessage(generateTemplate(selectedTemplate, selectedOrder));
    }
  }, [selectedOrder, selectedTemplate]);

  function handleSend() {
    if (!selectedOrder?.client?.phone) return;
    const phoneDigits = selectedOrder.client.phone.replace(/\D/g, '');
    const brazilPhone = phoneDigits.length >= 10 ? `55${phoneDigits}` : phoneDigits;
    const encoded = encodeURIComponent(message);
    window.open(`https://wa.me/${brazilPhone}?text=${encoded}`, '_blank');

    logAudit({
      action: 'whatsapp_send',
      module: 'mensagens',
      entity_type: 'service_order',
      entity_id: selectedOrder.id,
      description: `Mensagem WhatsApp enviada: ${templateMeta[selectedTemplate].label} — OS ${selectedOrder.number}`,
      user_id: user?.id,
      user_email: user?.email,
    });
  }

  const filtered = orders.filter((o) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      o.number.toLowerCase().includes(q) ||
      o.client?.name?.toLowerCase().includes(q) ||
      o.device?.brand?.toLowerCase().includes(q) ||
      o.device?.model?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mensagens WhatsApp"
        description="Gere e envie mensagens prontas para seus clientes"
      />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Order list */}
        <div className="lg:col-span-1">
          <Card className="border-border/60 bg-card/40">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar OS..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-9"
                />
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="max-h-[500px] space-y-1 overflow-y-auto p-2">
                {loading ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Carregando...
                  </div>
                ) : filtered.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Nenhuma OS encontrada
                  </p>
                ) : (
                  filtered.map((order) => {
                    const meta = serviceOrderStatusMeta[order.status as keyof typeof serviceOrderStatusMeta];
                    return (
                      <button
                        key={order.id}
                        onClick={() => setSelectedOrder(order)}
                        className={cn(
                          'w-full rounded-lg border p-3 text-left transition-all',
                          selectedOrder?.id === order.id
                            ? 'border-primary bg-primary/10'
                            : 'border-transparent hover:bg-accent/40'
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">{order.number}</span>
                          {meta && <Badge variant="outline" className={cn('text-xs', meta.color)}>{meta.label}</Badge>}
                        </div>
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {order.client?.name ?? '—'} · {order.device?.brand} {order.device?.model}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {order.client?.phone ?? 'Sem telefone'}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Message composer */}
        <div className="lg:col-span-2">
          <Card className="border-border/60 bg-card/40">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <MessageCircle className="h-5 w-5 text-[#25D366]" />
                Compor Mensagem
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {!selectedOrder ? (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  Selecione uma ordem de serviço para compor uma mensagem
                </p>
              ) : (
                <>
                  <div className="rounded-lg border border-border/40 bg-background/30 p-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">{selectedOrder.number}</p>
                        <p className="text-xs text-muted-foreground">
                          {selectedOrder.client?.name ?? '—'} · {selectedOrder.client?.phone ?? 'Sem telefone'}
                        </p>
                      </div>
                      <Badge variant="outline" className="text-xs">
                        {selectedOrder.device?.brand} {selectedOrder.device?.model}
                      </Badge>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Modelo de mensagem</Label>
                    <Select
                      value={selectedTemplate}
                      onValueChange={(v) => setSelectedTemplate(v as TemplateKey)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(templateMeta) as TemplateKey[]).map((key) => {
                          const meta = templateMeta[key];
                          const Icon = meta.icon;
                          return (
                            <SelectItem key={key} value={key}>
                              <div className="flex items-center gap-2">
                                <Icon className="h-3.5 w-3.5" />
                                {meta.label}
                              </div>
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      {templateMeta[selectedTemplate].description}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Mensagem</Label>
                    <Textarea
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      rows={5}
                      className="resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted-foreground">
                      {message.length} caracteres
                    </p>
                    <Button
                      onClick={handleSend}
                      disabled={!selectedOrder.client?.phone || !message.trim()}
                      className="gap-2 bg-[#25D366] text-white hover:bg-[#20bd5a]"
                    >
                      <Send className="h-4 w-4" />
                      Enviar no WhatsApp
                    </Button>
                  </div>

                  {!selectedOrder.client?.phone && (
                    <p className="text-center text-xs text-destructive">
                      Este cliente não possui telefone cadastrado
                    </p>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
