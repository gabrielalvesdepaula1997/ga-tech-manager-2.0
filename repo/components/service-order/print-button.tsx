'use client';

import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import { Printer, Loader2, FileText, Receipt } from 'lucide-react';
import QRCode from 'qrcode';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/lib/context/auth-context';
import type { ServiceOrderDetail, ServiceOrderPhoto, OsSignature } from '@/lib/types';
import { serviceOrderStatusMeta, priorityMeta } from '@/lib/status';
import { formatCurrency, formatDateTime, formatDate } from '@/lib/format';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface PrintButtonProps {
  order: ServiceOrderDetail;
}

type PaperSize = 'a4' | 'termica80';

export function PrintButton({ order }: PrintButtonProps) {
  const { user } = useAuth();
  const [generating, setGenerating] = useState(false);

  const generatePDF = useCallback(
    async (paperSize: PaperSize) => {
      setGenerating(true);
      try {
        const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
          import('jspdf'),
          import('jspdf-autotable'),
        ]);

        // Fetch photos, signatures, company settings, and parts reservations
        const [photosRes, sigsRes, companyRes, partsRes] = await Promise.all([
          supabase
            .from('service_order_photos')
            .select('*')
            .eq('service_order_id', order.id)
            .order('created_at', { ascending: true }),
          supabase
            .from('os_signatures')
            .select('*')
            .eq('service_order_id', order.id)
            .order('created_at', { ascending: true }),
          supabase
            .from('company_settings')
            .select('*')
            .maybeSingle(),
          supabase
            .from('os_parts_reservations')
            .select('*, inventory_item:inventory_items(name,sku)')
            .eq('service_order_id', order.id)
            .neq('status', 'cancelada')
            .order('created_at', { ascending: true }),
        ]);

        const photos = (photosRes.data ?? []) as ServiceOrderPhoto[];
        const signatures = (sigsRes.data ?? []) as OsSignature[];
        const company = companyRes.data as {
          company_name?: string;
          phone?: string;
          whatsapp_number?: string;
          address?: string;
          address_number?: string;
          city?: string;
          state?: string;
          zip_code?: string;
          cnpj?: string;
          logo_url?: string | null;
          email?: string;
        } | null;
        const parts = (partsRes.data ?? []) as {
          id: string;
          quantity: number;
          unit_cost: number;
          status: string;
          inventory_item: { name: string; sku: string } | null;
        }[];

        const isThermal = paperSize === 'termica80';
        const pageWidth = isThermal ? 80 : 210;
        const pageHeight = isThermal ? 297 : 297;
        const margin = isThermal ? 4 : 15;
        const contentWidth = pageWidth - margin * 2;
        const fontSize = isThermal ? 7 : 10;
        const smallFontSize = isThermal ? 6 : 8;
        const labelFontSize = isThermal ? 5 : 8;

        const doc = new jsPDF({
          unit: 'mm',
          format: [pageWidth, pageHeight],
          orientation: 'portrait',
        });

        let y = margin;

        // Header — Logo + Company data
        if (company?.logo_url) {
          try {
            const logoImg = await fetchImageAsBase64(company.logo_url);
            if (logoImg) {
              const logoW = isThermal ? 20 : 35;
              const logoH = isThermal ? 12 : 20;
              doc.addImage(logoImg.data, logoImg.format, margin, y, logoW, logoH);
              y += logoH + (isThermal ? 2 : 4);
            }
          } catch { /* skip logo on error */ }
        }

        // Company name
        doc.setFontSize(isThermal ? 9 : 16);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(37, 99, 235);
        doc.text(company?.company_name || 'G.A Tech Manager', margin, y + 5);
        y += isThermal ? 8 : 12;

        // Company contact info
        if (!isThermal) {
          doc.setFontSize(smallFontSize);
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(100, 100, 100);
          const companyLines: string[] = [];
          if (company?.phone) companyLines.push(`Tel: ${company.phone}`);
          if (company?.whatsapp_number) companyLines.push(`WhatsApp: ${company.whatsapp_number}`);
          if (company?.email) companyLines.push(`E-mail: ${company.email}`);
          if (company?.cnpj) companyLines.push(`CNPJ: ${company.cnpj}`);
          if (company?.address) {
            const addrParts = [
              company.address,
              company.address_number,
              company.city,
              company.state,
            ].filter(Boolean);
            companyLines.push(addrParts.join(', '));
          }
          if (companyLines.length > 0) {
            doc.text(companyLines.join(' · '), margin, y);
            y += 4;
          }
        }

        doc.setFontSize(smallFontSize);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100, 100, 100);
        doc.text('Ordem de Serviço', margin, y);
        y += isThermal ? 4 : 6;

        // OS number + date
        doc.setFontSize(isThermal ? 8 : 12);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0, 0, 0);
        doc.text(`OS ${order.number}`, margin, y);
        y += isThermal ? 4 : 5;

        doc.setFontSize(smallFontSize);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100, 100, 100);
        doc.text(`Emitida em ${formatDateTime(order.received_at)}`, margin, y);
        y += isThermal ? 5 : 8;

        // Divider
        doc.setDrawColor(220, 220, 220);
        doc.line(margin, y, pageWidth - margin, y);
        y += isThermal ? 3 : 5;

        // Status + Priority
        const meta = serviceOrderStatusMeta[order.status];
        const priority = priorityMeta[order.priority];
        doc.setFontSize(labelFontSize);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(100, 100, 100);
        doc.text('STATUS', margin, y);
        if (!isThermal) doc.text('PRIORIDADE', pageWidth / 2, y);
        y += isThermal ? 3 : 4;
        doc.setFontSize(fontSize);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(0, 0, 0);
        doc.text(meta.label, margin, y);
        if (!isThermal) doc.text(priority.label, pageWidth / 2, y);
        y += isThermal ? 5 : 8;

        // Client
        doc.setFontSize(labelFontSize);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(100, 100, 100);
        doc.text('CLIENTE', margin, y);
        y += isThermal ? 3 : 4;
        doc.setFontSize(fontSize);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(0, 0, 0);
        doc.text(order.client?.name ?? '—', margin, y);
        y += isThermal ? 3 : 5;
        if (!isThermal) {
          doc.setFontSize(smallFontSize);
          doc.setTextColor(100, 100, 100);
          if (order.client?.phone) {
            doc.text(`Telefone: ${order.client.phone}`, margin, y);
            y += 4;
          }
          if (order.client?.email) {
            doc.text(`E-mail: ${order.client.email}`, margin, y);
            y += 4;
          }
        }
        y += isThermal ? 2 : 4;

        // Device
        doc.setFontSize(labelFontSize);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(100, 100, 100);
        doc.text('EQUIPAMENTO', margin, y);
        y += isThermal ? 3 : 4;
        doc.setFontSize(fontSize);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(0, 0, 0);
        const deviceInfo = order.device
          ? [order.device.type, order.device.brand, order.device.model].filter(Boolean).join(' · ')
          : '—';
        doc.text(deviceInfo, margin, y);
        y += isThermal ? 3 : 5;
        doc.setFontSize(smallFontSize);
        doc.setTextColor(100, 100, 100);
        const serial = order.serial_number ?? order.device?.serial ?? '—';
        doc.text(`Série: ${serial}`, margin, y);
        if (!isThermal && order.imei) {
          doc.text(`IMEI: ${order.imei}`, pageWidth / 2, y);
        }
        y += isThermal ? 3 : 5;
        if (order.accessories_received) {
          doc.text(`Acessórios: ${order.accessories_received}`, margin, y);
          y += isThermal ? 3 : 5;
        }
        y += isThermal ? 2 : 4;

        // Problem
        doc.setFontSize(labelFontSize);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(100, 100, 100);
        doc.text('DEFEITO', margin, y);
        y += isThermal ? 3 : 4;
        doc.setFontSize(smallFontSize);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(50, 50, 50);
        const problemLines = doc.splitTextToSize(
          order.problem_reported ?? '—',
          contentWidth
        );
        doc.text(problemLines, margin, y);
        y += problemLines.length * (isThermal ? 3 : 4) + (isThermal ? 2 : 4);

        // Diagnosis
        if (order.diagnosis) {
          doc.setFontSize(labelFontSize);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(100, 100, 100);
          doc.text('DIAGNÓSTICO', margin, y);
          y += isThermal ? 3 : 4;
          doc.setFontSize(smallFontSize);
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(50, 50, 50);
          const diagLines = doc.splitTextToSize(order.diagnosis, contentWidth);
          doc.text(diagLines, margin, y);
          y += diagLines.length * (isThermal ? 3 : 4) + (isThermal ? 2 : 4);
        }

        // Service
        if (order.service_description) {
          doc.setFontSize(labelFontSize);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(100, 100, 100);
          doc.text('SERVIÇOS', margin, y);
          y += isThermal ? 3 : 4;
          doc.setFontSize(smallFontSize);
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(50, 50, 50);
          const svcLines = doc.splitTextToSize(order.service_description, contentWidth);
          doc.text(svcLines, margin, y);
          y += svcLines.length * (isThermal ? 3 : 4) + (isThermal ? 2 : 4);
        }

        // Parts table
        if (parts.length > 0) {
          if (y > pageHeight - 40) { doc.addPage(); y = margin; }
          doc.setFontSize(labelFontSize);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(100, 100, 100);
          doc.text('PEÇAS UTILIZADAS', margin, y);
          y += isThermal ? 3 : 5;

          if (!isThermal) {
            autoTable(doc, {
              startY: y,
              head: [['Peça', 'Qtd', 'Custo Unit.', 'Subtotal']],
              body: parts.map((p) => [
                p.inventory_item?.name ?? '—',
                String(p.quantity),
                formatCurrency(p.unit_cost),
                formatCurrency(p.unit_cost * p.quantity),
              ]),
              theme: 'grid',
              headStyles: { fillColor: [37, 99, 235], fontSize: 9 },
              bodyStyles: { fontSize: 9 },
              columnStyles: {
                1: { halign: 'center' },
                2: { halign: 'right' },
                3: { halign: 'right' },
              },
              margin: { left: margin, right: margin },
            });
            y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
          } else {
            for (const p of parts) {
              doc.setFontSize(smallFontSize);
              doc.text(
                `${p.inventory_item?.name ?? '—'} x${p.quantity} — ${formatCurrency(p.unit_cost * p.quantity)}`,
                margin,
                y
              );
              y += 3;
            }
            y += 2;
          }
        }

        // Costs table
        if (!isThermal) {
          autoTable(doc, {
            startY: y,
            head: [['Descrição', 'Valor']],
            body: [
              ['Mão de Obra', formatCurrency(order.labor_cost)],
              ['Peças', formatCurrency(order.parts_cost)],
              ['Total', formatCurrency(order.total_cost)],
            ],
            theme: 'grid',
            headStyles: { fillColor: [37, 99, 235], fontSize: 9 },
            bodyStyles: { fontSize: 9 },
            columnStyles: { 1: { halign: 'right' } },
            margin: { left: margin, right: margin },
          });
          y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
        } else {
          doc.setFontSize(labelFontSize);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(100, 100, 100);
          doc.text('VALORES', margin, y);
          y += 3;
          doc.setFontSize(smallFontSize);
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(0, 0, 0);
          doc.text(`Mão de Obra: ${formatCurrency(order.labor_cost)}`, margin, y);
          y += 3;
          doc.text(`Peças: ${formatCurrency(order.parts_cost)}`, margin, y);
          y += 3;
          doc.setFont('helvetica', 'bold');
          doc.text(`Total: ${formatCurrency(order.total_cost)}`, margin, y);
          y += 5;
        }

        // Warranty
        if (order.warranty_months > 0 && order.warranty_expires_at) {
          doc.setFontSize(smallFontSize);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(21, 128, 61);
          doc.text(
            `Garantia: ${order.warranty_months} meses — válida até ${formatDate(order.warranty_expires_at)}`,
            margin,
            y
          );
          y += isThermal ? 5 : 8;
        }

        // Photos — Entrada / Saída
        const entradaFotos = photos.filter(
          (p) => p.media_type === 'foto' && (p.photo_type === 'antes' || p.photo_type === 'recebimento')
        );
        const saidaFotos = photos.filter(
          (p) => p.media_type === 'foto' && (p.photo_type === 'depois' || p.photo_type === 'entrega')
        );

        if (entradaFotos.length > 0 || saidaFotos.length > 0) {
          if (y > pageHeight - 60) { doc.addPage(); y = margin; }
          doc.setFontSize(labelFontSize);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(100, 100, 100);
          doc.text('FOTOS', margin, y);
          y += isThermal ? 4 : 6;

          const photoSize = isThermal ? 30 : 50;
          const photoGap = isThermal ? 2 : 5;
          const photosPerRow = isThermal ? 2 : 3;

          if (entradaFotos.length > 0) {
            doc.setFontSize(smallFontSize);
            doc.text('Fotos de Entrada:', margin, y);
            y += isThermal ? 3 : 5;
            y = await addPhotosToPdf(doc, entradaFotos, margin, y, photoSize, photoGap, photosPerRow, pageWidth, margin, pageHeight);
          }

          if (saidaFotos.length > 0) {
            if (y > pageHeight - 40) { doc.addPage(); y = margin; }
            doc.setFontSize(smallFontSize);
            doc.text('Fotos de Saída:', margin, y);
            y += isThermal ? 3 : 5;
            y = await addPhotosToPdf(doc, saidaFotos, margin, y, photoSize, photoGap, photosPerRow, pageWidth, margin, pageHeight);
          }
        }

        // Signatures
        if (y > pageHeight - 50) { doc.addPage(); y = margin; }
        y += isThermal ? 5 : 10;
        doc.setDrawColor(180, 180, 180);
        doc.line(margin, y + 25, margin + (isThermal ? 30 : 70), y + 25);
        if (!isThermal) {
          doc.line(pageWidth / 2, y + 25, pageWidth / 2 + 70, y + 25);
        }
        doc.setFontSize(smallFontSize);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100, 100, 100);
        doc.text('Assinatura do Técnico', margin, y + 30);
        if (!isThermal) doc.text('Assinatura do Cliente', pageWidth / 2, y + 30);

        const techSig = signatures.find((s) => s.signature_type === 'tecnico');
        const clientSig = signatures.find((s) => s.signature_type === 'cliente');
        if (techSig) {
          try {
            const sigImg = await fetchImageAsBase64(techSig.signature_data);
            if (sigImg) doc.addImage(sigImg.data, 'PNG', margin, y, isThermal ? 30 : 65, 22);
          } catch { /* ignore */ }
        }
        if (clientSig && !isThermal) {
          try {
            const sigImg = await fetchImageAsBase64(clientSig.signature_data);
            if (sigImg) doc.addImage(sigImg.data, 'PNG', pageWidth / 2, y, 65, 22);
          } catch { /* ignore */ }
        }

        // QR Code — real QR pointing to photo upload page
        y += isThermal ? 35 : 40;
        const photoUploadUrl = typeof window !== 'undefined'
          ? `${window.location.origin}/acompanhar/fotos/${order.id}`
          : `/acompanhar/fotos/${order.id}`;
        try {
          const qrDataUrl = await QRCode.toDataURL(photoUploadUrl, {
            width: 200,
            margin: 1,
            color: { dark: '#0B1220', light: '#FFFFFF' },
            errorCorrectionLevel: 'M',
          });
          const qrImg = await fetchImageAsBase64(qrDataUrl);
          if (qrImg) {
            const qrSize = isThermal ? 25 : 35;
            doc.addImage(qrImg.data, 'PNG', margin, y, qrSize, qrSize);
            doc.setFontSize(smallFontSize);
            doc.setTextColor(100, 100, 100);
            doc.text('Escaneie para enviar fotos', margin + qrSize + 3, y + qrSize / 2);
          }
        } catch { /* skip QR on error */ }

        // Footer
        const pageCount = doc.getNumberOfPages();
        for (let i = 1; i <= pageCount; i++) {
          doc.setPage(i);
          doc.setFontSize(5);
          doc.setTextColor(150, 150, 150);
          doc.text(
            `${company?.company_name ?? 'G.A Tech Manager'} · OS ${order.number} · Página ${i}/${pageCount}`,
            margin,
            pageHeight - 5
          );
        }

        doc.save(`OS-${order.number}.pdf`);

        toast.success('PDF gerado');
        logAudit({
          action: 'os_pdf_generate',
          module: 'ordens',
          entity_type: 'service_order',
          description: `PDF gerado: OS ${order.number} (${isThermal ? '80mm' : 'A4'})`,
          user_id: user?.id,
          user_email: user?.email,
        });
      } catch (err) {
        toast.error('Erro ao gerar PDF', {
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
            <Printer className="h-4 w-4" />
          )}
          {generating ? 'Gerando...' : 'Imprimir OS'}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => generatePDF('a4')} className="gap-2">
          <FileText className="h-4 w-4" /> PDF — A4
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => generatePDF('termica80')} className="gap-2">
          <Receipt className="h-4 w-4" /> PDF — Bobina 80mm
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

async function addPhotosToPdf(
  doc: unknown,
  photos: ServiceOrderPhoto[],
  x: number,
  y: number,
  size: number,
  gap: number,
  perRow: number,
  pageWidth: number,
  margin: number,
  pageHeight: number
): Promise<number> {
  let curX = x;
  let curY = y;
  for (let i = 0; i < photos.length; i++) {
    const photo = photos[i];
    if (!photo.file_url) continue;
    try {
      const img = await fetchImageAsBase64(photo.file_url);
      if (img) {
        (doc as { addImage: (...args: unknown[]) => void }).addImage(img.data, img.format, curX, curY, size, size);
      }
    } catch { /* skip failed images */ }
    curX += size + gap;
    if ((i + 1) % perRow === 0) {
      curX = x;
      curY += size + gap;
      if (curY > pageHeight - 30) {
        (doc as { addPage: () => void }).addPage();
        curY = margin;
      }
    }
  }
  return curY + size + gap;
}

async function fetchImageAsBase64(
  url: string
): Promise<{ data: string; format: string } | null> {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    const dataUrl: string = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    const format = blob.type.includes('png') ? 'PNG' : 'JPEG';
    return { data: dataUrl, format };
  } catch {
    return null;
  }
}
