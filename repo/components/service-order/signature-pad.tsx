'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { Pen, Eraser, Check, Loader2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import type { OsSignature, SignatureType } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDateTime } from '@/lib/format';

interface SignaturePadProps {
  orderId: string;
  type: SignatureType;
  label: string;
}

export function SignaturePad({ orderId, type, label }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [drawing, setDrawing] = useState(false);
  const [hasContent, setHasContent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [existing, setExisting] = useState<OsSignature | null>(null);
  const [signedBy, setSignedBy] = useState('');

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('os_signatures')
      .select('*')
      .eq('service_order_id', orderId)
      .eq('signature_type', type)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) setExisting(data as OsSignature);
  }, [orderId, type]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1a1a1a';
  }, []);

  function getPos(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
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
    setHasContent(true);
  }

  function stopDraw() {
    setDrawing(false);
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasContent(false);
  }

  async function handleSave() {
    const canvas = canvasRef.current;
    if (!canvas || !hasContent) return;
    setSaving(true);
    const dataUrl = canvas.toDataURL('image/png');
    const { error } = await supabase.from('os_signatures').insert({
      service_order_id: orderId,
      signature_type: type,
      signature_data: dataUrl,
      signed_by: signedBy.trim() || null,
    });
    if (error) {
      toast.error('Erro ao salvar assinatura', { description: error.message });
    } else {
      toast.success('Assinatura salva');
      logAudit({
        action: 'signature_save',
        module: 'ordens',
        entity_type: 'os_signature',
        description: `Assinatura (${type}) salva para OS`,
      });
      clearCanvas();
      setSignedBy('');
      load();
    }
    setSaving(false);
  }

  if (existing) {
    return (
      <Card className="border-border/60 bg-card/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Pen className="h-4 w-4 text-muted-foreground" />
            {label}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-lg border border-border/60 bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={existing.signature_data}
              alt={`Assinatura ${label}`}
              className="h-24 w-full object-contain"
            />
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {existing.signed_by ? `Por: ${existing.signed_by}` : 'Não identificado'}
            </span>
            <span>{formatDateTime(existing.signed_at)}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full gap-2"
            onClick={() => {
              setExisting(null);
              clearCanvas();
            }}
          >
            <X className="h-3.5 w-3.5" /> Refazer assinatura
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Pen className="h-4 w-4 text-muted-foreground" />
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-lg border-2 border-dashed border-border/60 bg-white">
          <canvas
            ref={canvasRef}
            width={400}
            height={150}
            className="h-[150px] w-full touch-none"
            onPointerDown={startDraw}
            onPointerMove={draw}
            onPointerUp={stopDraw}
            onPointerLeave={stopDraw}
          />
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="gap-2"
            onClick={clearCanvas}
            disabled={!hasContent}
          >
            <Eraser className="h-3.5 w-3.5" /> Limpar
          </Button>
          <div className="flex-1">
            <Input
              placeholder="Nome de quem assina (opcional)"
              value={signedBy}
              onChange={(e) => setSignedBy(e.target.value)}
              className="h-9"
            />
          </div>
          <Button
            size="sm"
            className="gap-2"
            onClick={handleSave}
            disabled={!hasContent || saving}
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            Salvar
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
