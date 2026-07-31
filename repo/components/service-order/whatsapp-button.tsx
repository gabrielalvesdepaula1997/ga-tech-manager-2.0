'use client';

import { useState } from 'react';
import {
  MessageCircle,
  ChevronDown,
  Send,
  Loader2,
} from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import { serviceOrderStatusMeta } from '@/lib/status';
import { cn } from '@/lib/utils';
import type { ServiceOrder, Client } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';

interface WhatsAppButtonProps {
  order: ServiceOrder;
  client: Pick<Client, 'name' | 'phone'> | null;
}

type TemplateKey =
  | 'status'
  | 'orcamento'
  | 'pronto'
  | 'entrega'
  | 'garantia'
  | 'custom';

export function WhatsAppButton({ order, client }: WhatsAppButtonProps) {
  const [open, setOpen] = useState(false);
  const [template, setTemplate] = useState<TemplateKey>('status');
  const [message, setMessage] = useState('');

  const phone = client?.phone?.replace(/\D/g, '');
  const hasPhone = !!phone && phone.length >= 10;
  const meta = serviceOrderStatusMeta[order.status];

  const templates: Record<TemplateKey, string> = {
    status: `Olá ${client?.name ?? ''}, aqui é da assistência técnica. Sua ordem de serviço *${order.number}* está com status: *${meta.label}*. Qualquer dúvida estamos à disposição!`,
    orcamento: `Olá ${client?.name ?? ''}, o orçamento da sua OS *${order.number}* está pronto. Valor total: *${formatCurrency(order.total_cost)}*. Aguardamos sua aprovação para prosseguir com o reparo.`,
    pronto: `Olá ${client?.name ?? ''}, boas notícias! O reparo da sua OS *${order.number}* foi concluído e o aparelho está pronto para retirada.`,
    entrega: `Olá ${client?.name ?? ''}, seu aparelho da OS *${order.number}* está pronto! Venha retirar na loja. O valor total é ${formatCurrency(order.total_cost)}.`,
    garantia: `Olá ${client?.name ?? ''}, sua OS *${order.number}* possui garantia de ${order.warranty_months} meses. Em caso de qualquer problema, entre em contato conosco.`,
    custom: '',
  };

  function selectTemplate(key: TemplateKey) {
    setTemplate(key);
    setMessage(templates[key]);
  }

  function handleSend() {
    if (!hasPhone || !message.trim()) return;
    const brazilPhone = phone!.length === 10 ? `55${phone}` : phone!.startsWith('55') ? phone! : `55${phone}`;
    const encoded = encodeURIComponent(message);
    window.open(`https://wa.me/${brazilPhone}?text=${encoded}`, '_blank');
  }

  if (!hasPhone) {
    return (
      <Card className="border-border/60 bg-card/40">
        <CardHeader>
          <div className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">WhatsApp</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <p className="py-4 text-center text-sm text-muted-foreground">
            Cliente não possui telefone cadastrado
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader>
        <div className="flex items-center gap-2">
          <MessageCircle className="h-5 w-5 text-[#25D366]" />
          <CardTitle className="text-base">WhatsApp</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {!open ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Envie atualizações sobre a OS para {client?.name}
            </p>
            <Button
              onClick={() => {
                setOpen(true);
                selectTemplate('status');
              }}
              className="w-full gap-2 bg-[#25D366] text-white hover:bg-[#20bd5a]"
            >
              <MessageCircle className="h-4 w-4" />
              Enviar mensagem
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Modelo de mensagem</Label>
              <Select
                value={template}
                onValueChange={(v) => selectTemplate(v as TemplateKey)}
              >
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="status">Atualização de status</SelectItem>
                  <SelectItem value="orcamento">Orçamento</SelectItem>
                  <SelectItem value="pronto">Aparelho pronto</SelectItem>
                  <SelectItem value="entrega">Pronto para entrega</SelectItem>
                  <SelectItem value="garantia">Garantia</SelectItem>
                  <SelectItem value="custom">Mensagem personalizada</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={5}
              placeholder="Digite sua mensagem..."
              className="resize-none text-sm"
            />
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => setOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                size="sm"
                className="flex-1 gap-2 bg-[#25D366] text-white hover:bg-[#20bd5a]"
                onClick={handleSend}
                disabled={!message.trim()}
              >
                <Send className="h-4 w-4" />
                Enviar
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
