'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Lock, Loader2, KeyRound } from 'lucide-react';
import { useAuth } from '@/lib/context/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';

export function ForcePasswordChange() {
  const { user, clearMustChangePassword } = useAuth();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleChange(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error('Senha muito curta', { description: 'Mínimo de 6 caracteres.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('As senhas não coincidem');
      return;
    }
    setSaving(true);
    try {
      const { data: { session } } = await import('@/lib/supabase/client').then(m => m.supabase.auth.getSession());
      const apiUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/user-management?action=change_password`;
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session!.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ new_password: newPassword }),
      });
      const body = await res.json();
      if (!res.ok) {
        toast.error('Erro ao alterar senha', { description: body.error });
        setSaving(false);
        return;
      }
      toast.success('Senha alterada com sucesso!');
      clearMustChangePassword();
    } catch {
      toast.error('Erro ao alterar senha');
    }
    setSaving(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 p-4 backdrop-blur-md">
      <div className="w-full max-w-md">
        <Card className="border-border/60 bg-card/80 shadow-2xl">
          <CardContent className="p-8">
            <div className="mb-6 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
                <KeyRound className="h-7 w-7 text-primary" />
              </div>
              <h1 className="text-xl font-semibold text-foreground">
                Alteração de Senha Obrigatória
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Por segurança, você deve definir uma nova senha antes de continuar.
              </p>
            </div>

            <form onSubmit={handleChange} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="new-password">Nova senha</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="new-password"
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="pl-10"
                    placeholder="Mínimo 6 caracteres"
                    autoFocus
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirmar senha</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="confirm-password"
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="pl-10"
                    placeholder="Repita a nova senha"
                  />
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={saving}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Alterar senha e continuar
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
