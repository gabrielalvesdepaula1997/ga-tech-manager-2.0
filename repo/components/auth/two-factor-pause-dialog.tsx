'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { ShieldOff, Loader2, Clock } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface PauseTarget {
  user_id: string;
  full_name: string | null;
  login: string;
}

const DURATION_OPTIONS = [
  { label: '30 minutos', value: 30 },
  { label: '1 hora', value: 60 },
  { label: '2 horas', value: 120 },
  { label: '4 horas', value: 240 },
  { label: '8 horas', value: 480 },
  { label: '24 horas', value: 1440 },
];

export function TwoFactorPauseDialog({
  target,
  open,
  onOpenChange,
  onSuccess,
}: {
  target: PauseTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}) {
  const [reason, setReason] = useState('');
  const [duration, setDuration] = useState(60);
  const [saving, setSaving] = useState(false);

  async function handlePause(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    if (!reason.trim()) {
      toast.error('Motivo é obrigatório');
      return;
    }
    setSaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const apiUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/user-management?action=pause_2fa`;
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          target_user_id: target.user_id,
          reason: reason.trim(),
          duration_minutes: duration,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        toast.error('Erro ao pausar 2FA', { description: body.error });
        setSaving(false);
        return;
      }

      const resumesAt = new Date(body.resumes_at);
      const formatted = resumesAt.toLocaleString('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      });

      toast.success('2FA pausado', {
        description: `Autenticação suspensa até ${formatted}.`,
      });

      await logAudit({
        action: 'pause_2fa',
        module: 'seguranca',
        description: `Pausou 2FA do usuário ${target.login} por ${duration} min. Motivo: ${reason.trim()}`,
        entity_id: target.user_id,
        user_id: session.user.id,
        user_email: session.user.email ?? undefined,
        metadata: { duration_minutes: duration, reason: reason.trim(), resumes_at: body.resumes_at },
      });

      setReason('');
      setDuration(60);
      onOpenChange(false);
      onSuccess?.();
    } catch {
      toast.error('Erro ao pausar 2FA');
    }
    setSaving(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldOff className="h-5 w-5 text-warning" />
            Pausar Autenticação em Duas Etapas
          </DialogTitle>
          <DialogDescription>
            Libere temporariamente o acesso de um usuário sem exigir o código TOTP.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handlePause} className="space-y-4">
          <div className="space-y-1 rounded-lg border border-border/40 bg-muted/20 p-3">
            <div className="text-sm font-medium">{target?.full_name ?? target?.login}</div>
            <div className="text-xs text-muted-foreground">Login: {target?.login}</div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="pause-reason">Motivo da liberação *</Label>
            <Input
              id="pause-reason"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex: Usuário perdeu o celular, acesso emergencial..."
            />
          </div>

          <div className="space-y-2">
            <Label>Tempo da liberação</Label>
            <Select
              value={String(duration)}
              onValueChange={(v) => setDuration(Number(v))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DURATION_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={String(opt.value)}>
                    <span className="flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5" />
                      {opt.label}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-lg border border-warning/30 bg-warning/5 p-3 text-xs text-muted-foreground">
            Durante esse período, o usuário fará login apenas com Login e Senha.
            O 2FA será reativado automaticamente ao expirar. A chave secreta e
            os códigos de recuperação não serão excluídos.
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Confirmar pausa
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
