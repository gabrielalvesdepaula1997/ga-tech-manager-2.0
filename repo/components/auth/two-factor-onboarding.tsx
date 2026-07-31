'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import {
  ShieldCheck,
  Smartphone,
  KeyRound,
  Copy,
  Check,
  Loader2,
  Download,
  AlertTriangle,
} from 'lucide-react';
import QRCode from 'qrcode';
import { generateSecret, generateURI, verifySync } from 'otplib';
import { supabase } from '@/lib/supabase/client';
import { useAuth } from '@/lib/context/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';

const APP_NAME = 'G.A Tech Manager';

function generateRecoveryCodes(count = 10): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const part1 = Math.random().toString(36).slice(2, 7).toUpperCase();
    const part2 = Math.random().toString(36).slice(2, 7).toUpperCase();
    codes.push(`${part1}-${part2}`);
  }
  return codes;
}

async function hashCode(code: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(code);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function TwoFactorOnboarding() {
  const { user, completeTwoFactorOnboarding } = useAuth();
  const [step, setStep] = useState<'setup' | 'verify' | 'recovery' | 'done'>('setup');
  const [secret, setSecret] = useState('');
  const [qrUrl, setQrUrl] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [saved, setSaved] = useState(false);

  const generateNewSecret = useCallback(async () => {
    const newSecret = generateSecret();
    setSecret(newSecret);
    const otpauth = generateURI({
      label: user?.email ?? 'user',
      issuer: APP_NAME,
      secret: newSecret,
    });
    setQrUrl(otpauth);
    QRCode.toDataURL(otpauth, { width: 200, margin: 1 }).then(setQrDataUrl).catch(() => {});
    const { error } = await supabase.from('user_2fa').upsert({
      user_id: user?.id,
      secret: newSecret,
      enabled: false,
    }, { onConflict: 'user_id' });
    if (error) {
      toast.error('Erro ao salvar configuração 2FA', { description: error.message });
    }
  }, [user?.id, user?.email]);

  useEffect(() => {
    generateNewSecret();
  }, [generateNewSecret]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (verifyCode.length !== 6) {
      toast.error('Digite o código de 6 dígitos');
      return;
    }
    setVerifying(true);
    try {
      const valid = verifySync({
        token: verifyCode,
        secret,
      });
      if (!valid) {
        toast.error('Código inválido', {
          description: 'Verifique se o código está correto e tente novamente.',
        });
        setVerifying(false);
        return;
      }

      const codes = generateRecoveryCodes();
      const hashedCodes = await Promise.all(codes.map((c) => hashCode(c)));
      setRecoveryCodes(codes);

      const { error } = await supabase
        .from('user_2fa')
        .update({
          enabled: true,
          recovery_codes: hashedCodes,
          configured_at: new Date().toISOString(),
        })
        .eq('user_id', user?.id ?? '');

      if (error) {
        toast.error('Erro ao ativar 2FA', { description: error.message });
        setVerifying(false);
        return;
      }

      setStep('recovery');
      toast.success('Autenticação ativada!');
    } catch {
      toast.error('Erro ao verificar código');
    }
    setVerifying(false);
  }

  function handleCopy(text: string, label: string) {
    navigator.clipboard.writeText(text);
    setCopiedCode(label);
    setTimeout(() => setCopiedCode(null), 2000);
  }

  function handleCopySecret() {
    navigator.clipboard.writeText(secret);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 2000);
  }

  function downloadRecoveryCodes() {
    const text = `G.A Tech Manager — Códigos de Recuperação\n\n${recoveryCodes.join('\n')}\n\nGuarde estes códigos em local seguro. Cada código pode ser usado uma única vez.`;
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'codigos-recuperacao.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleFinish() {
    if (!saved) {
      toast.error('Confirme que salvou os códigos', {
        description: 'Marque a caixa confirmando que guardou os códigos.',
      });
      return;
    }
    completeTwoFactorOnboarding();
    toast.success('Configuração concluída!');
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 p-4 backdrop-blur-md">
      <div className="w-full max-w-lg">
        <Card className="border-border/60 bg-card/80 shadow-2xl">
          <CardContent className="p-8">
            {/* Header */}
            <div className="mb-6 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
                <ShieldCheck className="h-7 w-7 text-primary" />
              </div>
              <h1 className="text-xl font-semibold text-foreground">
                Autenticação em Duas Etapas
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {step === 'setup' && 'Configure o 2FA para proteger sua conta'}
                {step === 'verify' && 'Valide a configuração com o primeiro código'}
                {step === 'recovery' && 'Salve seus códigos de recuperação'}
              </p>
            </div>

            {/* Step indicator */}
            <div className="mb-6 flex items-center justify-center gap-2">
              {['setup', 'verify', 'recovery'].map((s, i) => (
                <div
                  key={s}
                  className={`h-2 w-12 rounded-full transition-colors ${
                    (['setup', 'verify', 'recovery'].indexOf(step) >= i)
                      ? 'bg-primary'
                      : 'bg-muted'
                  }`}
                />
              ))}
            </div>

            {/* Step 1: Setup */}
            {step === 'setup' && (
              <div className="space-y-5">
                <div className="flex flex-col items-center gap-4">
                  {qrDataUrl && (
                    <div className="rounded-xl border-2 border-border/60 bg-white p-4">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={qrDataUrl}
                        alt="QR Code 2FA"
                        className="h-48 w-48"
                      />
                    </div>
                  )}
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground">
                      Escaneie o QR Code com seu aplicativo de autenticação
                    </p>
                    <div className="mt-1 flex flex-wrap justify-center gap-1 text-xs text-muted-foreground/70">
                      <span className="rounded bg-muted px-2 py-0.5">Duo Mobile</span>
                      <span className="rounded bg-muted px-2 py-0.5">Google Authenticator</span>
                      <span className="rounded bg-muted px-2 py-0.5">Microsoft Authenticator</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">
                    Ou digite a chave manualmente:
                  </Label>
                  <div className="flex items-center gap-2">
                    <Input
                      value={secret}
                      readOnly
                      className="font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={handleCopySecret}
                    >
                      {copiedSecret ? (
                        <Check className="h-4 w-4 text-green-500" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>

                <div className="rounded-lg border border-border/40 bg-muted/20 p-4">
                  <div className="flex gap-3">
                    <Smartphone className="h-5 w-5 shrink-0 text-primary" />
                    <div className="text-xs text-muted-foreground">
                      <p className="font-medium text-foreground">Como configurar:</p>
                      <ol className="mt-1 space-y-0.5">
                        <li>1. Abra o aplicativo de autenticação no celular</li>
                        <li>2. Escaneie o QR Code ou digite a chave</li>
                        <li>3. O app mostrará um código de 6 dígitos</li>
                        <li>4. Clique em &quot;Avançar&quot; para validar</li>
                      </ol>
                    </div>
                  </div>
                </div>

                <Button
                  className="w-full"
                  onClick={() => setStep('verify')}
                >
                  Avançar
                </Button>
              </div>
            )}

            {/* Step 2: Verify */}
            {step === 'verify' && (
              <form onSubmit={handleVerify} className="space-y-5">
                <div className="flex flex-col items-center gap-4">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
                    <KeyRound className="h-7 w-7 text-primary" />
                  </div>
                  <p className="text-center text-sm text-muted-foreground">
                    Digite o código de 6 dígitos exibido no seu aplicativo de autenticação
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="verify-code">Código de verificação</Label>
                  <Input
                    id="verify-code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    placeholder="000000"
                    className="text-center font-mono text-2xl tracking-widest"
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))}
                    autoFocus
                  />
                </div>

                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={() => setStep('setup')}
                  >
                    Voltar
                  </Button>
                  <Button
                    type="submit"
                    className="flex-1"
                    disabled={verifying || verifyCode.length !== 6}
                  >
                    {verifying ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : null}
                    Validar
                  </Button>
                </div>
              </form>
            )}

            {/* Step 3: Recovery codes */}
            {step === 'recovery' && (
              <div className="space-y-5">
                <div className="flex flex-col items-center gap-2">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-warning/10">
                    <AlertTriangle className="h-7 w-7 text-warning" />
                  </div>
                  <p className="text-center text-sm text-muted-foreground">
                    Guarde estes códigos em local seguro. Cada código pode ser usado
                    uma única vez se você perder acesso ao celular.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-lg border border-border/40 bg-muted/20 p-4">
                  {recoveryCodes.map((code) => (
                    <div
                      key={code}
                      className="flex items-center justify-between rounded bg-background/60 px-3 py-1.5 font-mono text-xs"
                    >
                      <span>{code}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(code, code)}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        {copiedCode === code ? (
                          <Check className="h-3 w-3 text-green-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full gap-2"
                  onClick={downloadRecoveryCodes}
                >
                  <Download className="h-4 w-4" />
                  Baixar códigos
                </Button>

                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={saved}
                    onChange={(e) => setSaved(e.target.checked)}
                    className="h-4 w-4 rounded border-border"
                  />
                  <span className="text-muted-foreground">
                    Confirmo que salvei os códigos em local seguro
                  </span>
                </label>

                <Button
                  className="w-full"
                  onClick={handleFinish}
                  disabled={!saved}
                >
                  Concluir configuração
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
