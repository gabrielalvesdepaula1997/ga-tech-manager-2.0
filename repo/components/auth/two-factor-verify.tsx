'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { ShieldCheck, Loader2, KeyRound } from 'lucide-react';
import { useAuth } from '@/lib/context/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';

export function TwoFactorVerify() {
  const { verifyTwoFactor, signOut } = useAuth();
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (code.length !== 6) {
      toast.error('Digite o código de 6 dígitos');
      return;
    }
    setVerifying(true);
    const { error } = await verifyTwoFactor(code);
    setVerifying(false);
    if (error) {
      toast.error('Código inválido', { description: error });
      return;
    }
    toast.success('Acesso liberado');
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[680px] -translate-x-1/2 rounded-full bg-primary/20 blur-[120px]"
      />
      <div className="relative z-10 w-full max-w-[400px] animate-fade-in-up">
        <Card className="border-border/80 bg-card/60 shadow-2xl backdrop-blur-xl">
          <CardContent className="p-8">
            <div className="mb-6 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
                <ShieldCheck className="h-7 w-7 text-primary" />
              </div>
              <h1 className="text-xl font-semibold text-foreground">
                Autenticação em Duas Etapas
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Digite o código de 6 dígitos do seu aplicativo de autenticação
              </p>
            </div>

            <form onSubmit={handleVerify} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="totp-code">Código de verificação</Label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="totp-code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    placeholder="000000"
                    className="h-11 pl-10 text-center font-mono text-2xl tracking-widest"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                    autoFocus
                    autoComplete="one-time-code"
                  />
                </div>
              </div>

              <Button
                type="submit"
                className="h-11 w-full"
                disabled={verifying || code.length !== 6}
              >
                {verifying ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                Verificar
              </Button>

              <button
                type="button"
                onClick={() => signOut()}
                className="w-full text-center text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                Cancelar e sair
              </button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
