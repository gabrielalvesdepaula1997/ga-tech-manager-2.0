'use client';

import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode, Download, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

interface QrCodeCardProps {
  orderNumber: string;
  orderUrl: string;
  orderId?: string;
}

export function QrCodeCard({ orderNumber, orderUrl, orderId }: QrCodeCardProps) {
  const photoUploadUrl = orderId
    ? (typeof window !== 'undefined'
        ? `${window.location.origin}/acompanhar/fotos/${orderId}`
        : `/acompanhar/fotos/${orderId}`)
    : orderUrl;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!canvasRef.current) return;
    QRCode.toCanvas(
      canvasRef.current,
      photoUploadUrl,
      {
        width: 180,
        margin: 2,
        color: { dark: '#0B1220', light: '#FFFFFF' },
        errorCorrectionLevel: 'M',
      },
      (err) => {
        if (err) {
          setLoading(false);
          return;
        }
        if (canvasRef.current) {
          setDataUrl(canvasRef.current.toDataURL('image/png'));
        }
        setLoading(false);
      }
    );
  }, [photoUploadUrl]);

  function handleDownload() {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `qrcode-${orderNumber}.png`;
    link.click();
  }

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader>
        <div className="flex items-center gap-2">
          <QrCode className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">QR Code da OS</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col items-center gap-4">
        <div className="rounded-xl border border-border/60 bg-white p-3">
          {loading ? (
            <div className="flex h-[180px] w-[180px] items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
            </div>
          ) : (
            <canvas ref={canvasRef} className="h-[180px] w-[180px]" />
          )}
        </div>
        <p className="text-center text-xs text-muted-foreground">
          Escaneie com o celular para enviar fotos diretamente para esta OS
        </p>
        <Button
          variant="outline"
          size="sm"
          className="w-full gap-2"
          onClick={handleDownload}
          disabled={!dataUrl}
        >
          <Download className="h-4 w-4" />
          Baixar QR Code
        </Button>
      </CardContent>
    </Card>
  );
}
