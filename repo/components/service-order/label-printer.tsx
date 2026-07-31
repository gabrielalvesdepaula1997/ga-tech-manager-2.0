'use client';

import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import { Printer, Loader2, Tag, Receipt } from 'lucide-react';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/lib/context/auth-context';
import { formatDate } from '@/lib/format';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { ServiceOrderDetail } from '@/lib/types';

interface LabelPrinterProps {
  order: ServiceOrderDetail;
}

type LabelSize = '50x30' | '80mm';

export function LabelPrinter({ order }: LabelPrinterProps) {
  const { user } = useAuth();
  const [generating, setGenerating] = useState(false);

  const generateLabel = useCallback(
    async (size: LabelSize) => {
      setGenerating(true);
      try {
        const { default: jsPDF } = await import('jspdf');
        const { default: QRCode } = await import('qrcode');

        const is50x30 = size === '50x30';
        const pageWidth = is50x30 ? 50 : 80;
        const pageHeight = is50x30 ? 30 : 50;
        const margin = is50x30 ? 2 : 3;
        const fontSize = is50x30 ? 4 : 6;
        const smallFontSize = is50x30 ? 3 : 5;

        const doc = new jsPDF({
          unit: 'mm',
          format: [pageWidth, pageHeight],
          orientation: 'portrait',
        });

        const qrSize = is50x30 ? 10 : 16;
        const qrDataUrl = await QRCode.toDataURL(
          `${window.location.origin}/acompanhar?os=${order.number}`,
          { width: 200, margin: 1, color: { dark: '#000000', light: '#FFFFFF' } }
        );
        doc.addImage(qrDataUrl, 'PNG', pageWidth - qrSize - margin, margin, qrSize, qrSize);

        doc.setFontSize(is50x30 ? 6 : 9);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(37, 99, 235);
        doc.text('G.A Tech', margin, margin + 4);
        let y = margin + (is50x30 ? 5 : 8);

        doc.setFontSize(fontSize);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0, 0, 0);
        doc.text(`OS: ${order.number}`, margin, y);
        y += is50x30 ? 3 : 4;

        doc.setFontSize(smallFontSize);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(80, 80, 80);
        const client = `Cliente: ${order.client?.name ?? '—'}`;
        doc.text(doc.splitTextToSize(client, pageWidth - qrSize - margin * 2 - 2)[0] ?? client, margin, y);
        y += is50x30 ? 3 : 4;

        const device = `Aparelho: ${[order.device?.brand, order.device?.model].filter(Boolean).join(' ') || '—'}`;
        doc.text(doc.splitTextToSize(device, pageWidth - margin * 2)[0] ?? device, margin, y);
        y += is50x30 ? 3 : 4;

        if (order.imei) {
          doc.text(`IMEI: ${order.imei}`, margin, y);
          y += is50x30 ? 3 : 4;
        }

        doc.text(`Entrada: ${formatDate(order.received_at)}`, margin, y);
        y += is50x30 ? 3 : 4;

        if (order.device_password) {
          doc.text(`Senha: ${order.device_password}`, margin, y);
          y += is50x30 ? 3 : 4;
        }

        if (order.device_location) {
          doc.text(`Bancada: ${order.device_location}`, margin, y);
          y += is50x30 ? 3 : 4;
        }

        if (!is50x30) {
          y += 2;
          const barcodeWidth = pageWidth - margin * 2;
          const seed = order.number.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
          let x = margin;
          for (let i = 0; i < 40; i++) {
            const w = ((seed + i * 7) % 3) + 0.5;
            if (i % 2 === 0) {
              doc.setFillColor(0, 0, 0);
              doc.rect(x, y, w, 5, 'F');
            }
            x += w + 0.5;
            if (x > margin + barcodeWidth) break;
          }
          doc.setFontSize(smallFontSize);
          doc.text(order.number, margin, y + 7);
        }

        doc.save(`etiqueta-${order.number}-${size}.pdf`);

        toast.success('Etiqueta gerada');
        logAudit({
          action: 'label_print',
          module: 'ordens',
          entity_type: 'label',
          description: `Etiqueta ${size} impressa: OS ${order.number}`,
          user_id: user?.id,
          user_email: user?.email,
        });
      } catch (err) {
        toast.error('Erro ao gerar etiqueta', {
          description: err instanceof Error ? err.message : 'Erro desconhecido',
        });
      }
      setGenerating(false);
    },
    [order, user]
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2" disabled={generating}>
          {generating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Tag className="h-4 w-4" />
          )}
          Etiqueta
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => generateLabel('50x30')} className="gap-2">
          <Tag className="h-4 w-4" /> Etiqueta 50x30mm
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => generateLabel('80mm')} className="gap-2">
          <Receipt className="h-4 w-4" /> Etiqueta 80mm
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
