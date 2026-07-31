'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import {
  ShieldCheck,
  ShieldAlert,
  Clock,
  Loader2,
  Calendar,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import type { ServiceOrder } from '@/lib/types';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

interface WarrantyCardProps {
  order: ServiceOrder;
  onRefresh: () => void;
  isOwner: boolean;
}

export function WarrantyCard({ order, onRefresh, isOwner }: WarrantyCardProps) {
  const [months, setMonths] = useState(String(order.warranty_months));
  const [saving, setSaving] = useState(false);

  const isDelivered = order.status === 'entregue';
  const today = new Date();
  const expiresAt = order.warranty_expires_at
    ? new Date(order.warranty_expires_at)
    : null;
  const isExpired = expiresAt ? expiresAt < today : false;
  const isActive = isDelivered && expiresAt && !isExpired;
  const isFuture = expiresAt ? expiresAt > today : false;

  async function handleSave() {
    setSaving(true);
    const m = Number(months) || 0;
    const baseDate = order.delivered_at ?? order.completed_at ?? new Date();
    const expires = new Date(baseDate);
    expires.setMonth(expires.getMonth() + m);
    const { error } = await supabase
      .from('service_orders')
      .update({
        warranty_months: m,
        warranty_expires_at: m > 0 ? expires.toISOString() : null,
      })
      .eq('id', order.id);
    setSaving(false);
    if (error) {
      toast.error('Erro ao salvar garantia', { description: error.message });
      return;
    }
    toast.success('Garantia atualizada');
    onRefresh();
  }

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">Garantia</CardTitle>
          </div>
          {isActive && (
            <Badge className="gap-1.5 border border-success/30 bg-success/15 text-success">
              <ShieldCheck className="h-3.5 w-3.5" />
              Ativa
            </Badge>
          )}
          {isExpired && (
            <Badge className="gap-1.5 border border-destructive/30 bg-destructive/15 text-destructive">
              <ShieldAlert className="h-3.5 w-3.5" />
              Expirada
            </Badge>
          )}
          {!isDelivered && (
            <Badge variant="outline" className="gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              Pendente
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Status */}
        {order.warranty_expires_at && (
          <div
            className={cn(
              'flex items-center gap-3 rounded-lg border px-3 py-2.5',
              isExpired
                ? 'border-destructive/20 bg-destructive/5'
                : 'border-success/20 bg-success/5'
            )}
          >
            <Calendar
              className={cn(
                'h-4 w-4',
                isExpired ? 'text-destructive' : 'text-success'
              )}
            />
            <div>
              <p className="text-xs text-muted-foreground">Expira em</p>
              <p
                className={cn(
                  'text-sm font-medium',
                  isExpired ? 'text-destructive' : 'text-foreground'
                )}
              >
                {formatDate(order.warranty_expires_at)}
              </p>
            </div>
          </div>
        )}

        {/* Edit */}
        {isOwner ? (
          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="warranty-months" className="text-xs">
                Meses de garantia
              </Label>
              <Input
                id="warranty-months"
                type="number"
                min="0"
                max="60"
                value={months}
                onChange={(e) => setMonths(e.target.value)}
                className="h-9"
              />
            </div>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={saving}
              className="gap-2"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              Salvar
            </Button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            A edição de garantia é restrita ao proprietário.
          </p>
        )}

        {!isDelivered && (
          <p className="text-xs text-muted-foreground">
            A garantia passa a valer após a entrega do aparelho.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
