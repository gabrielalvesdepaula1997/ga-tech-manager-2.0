'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import {
  CheckCircle2,
  Clock,
  Loader2,
  ShieldCheck,
  FileText,
  Lock,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import type { ServiceOrder } from '@/lib/types';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';

interface BudgetApprovalProps {
  order: ServiceOrder;
  onRefresh: () => void;
  isOwner: boolean;
}

export function BudgetApproval({ order, onRefresh, isOwner }: BudgetApprovalProps) {
  const [note, setNote] = useState(order.budget_note ?? '');
  const [saving, setSaving] = useState(false);

  async function handleApprove() {
    setSaving(true);
    const { error } = await supabase
      .from('service_orders')
      .update({
        budget_approved: true,
        budget_approved_at: new Date().toISOString(),
        budget_note: note.trim() || null,
        status: order.status === 'aguardando_aprovacao' ? 'em_reparo' : order.status,
        approved_at: order.approved_at ?? new Date().toISOString(),
      })
      .eq('id', order.id);
    setSaving(false);
    if (error) {
      toast.error('Erro ao aprovar orçamento', { description: error.message });
      return;
    }
    toast.success('Orçamento aprovado');
    onRefresh();
  }

  async function handleRevoke() {
    setSaving(true);
    const { error } = await supabase
      .from('service_orders')
      .update({
        budget_approved: false,
        budget_approved_at: null,
        budget_note: null,
      })
      .eq('id', order.id);
    setSaving(false);
    if (error) {
      toast.error('Erro ao revogar', { description: error.message });
      return;
    }
    toast.success('Aprovação revogada');
    onRefresh();
  }

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">Aprovação de Orçamento</CardTitle>
          </div>
          {order.budget_approved ? (
            <Badge className="gap-1.5 border border-success/30 bg-success/15 text-success">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Aprovado
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1.5 border-warning/30 bg-warning/15 text-warning">
              <Clock className="h-3.5 w-3.5" />
              Pendente
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Budget summary */}
        <div className="grid grid-cols-3 gap-3 rounded-lg border border-border/60 bg-background/40 p-4">
          <div>
            <p className="text-xs text-muted-foreground">Mão de obra</p>
            <p className="text-sm font-medium tabular-nums">
              {formatCurrency(order.labor_cost)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Peças</p>
            <p className="text-sm font-medium tabular-nums">
              {formatCurrency(order.parts_cost)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Total</p>
            <p className="text-sm font-semibold tabular-nums text-primary">
              {formatCurrency(order.total_cost)}
            </p>
          </div>
        </div>

        {order.budget_approved && order.budget_approved_at && (
          <div className="flex items-center gap-2 rounded-lg border border-success/20 bg-success/5 px-3 py-2.5 text-sm">
            <ShieldCheck className="h-4 w-4 text-success" />
            <span className="text-muted-foreground">
              Aprovado em {formatDateTime(order.budget_approved_at)}
            </span>
          </div>
        )}

        {!order.budget_approved && (
          <div className="space-y-2">
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="Observações sobre a aprovação (opcional)..."
              className="resize-none text-sm"
            />
          </div>
        )}

        {order.budget_note && order.budget_approved && (
          <div className="rounded-lg border border-border/40 bg-background/30 px-3 py-2.5">
            <p className="text-xs text-muted-foreground">Observação</p>
            <p className="mt-0.5 text-sm">{order.budget_note}</p>
          </div>
        )}

        <div className="flex gap-2">
          {order.budget_approved ? (
            isOwner ? (
              <Button
                variant="outline"
                size="sm"
                className="flex-1 gap-2"
                onClick={handleRevoke}
                disabled={saving}
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : null}
                Revogar aprovação
              </Button>
            ) : (
              <p className="flex flex-1 items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                <Lock className="h-3.5 w-3.5" />
                Apenas o proprietário pode revogar.
              </p>
            )
          ) : isOwner ? (
            <Button
              size="sm"
              className="flex-1 gap-2"
              onClick={handleApprove}
              disabled={saving}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Aprovar orçamento
            </Button>
          ) : (
            <p className="flex flex-1 items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              <Lock className="h-3.5 w-3.5" />
              Apenas o proprietário pode aprovar.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
