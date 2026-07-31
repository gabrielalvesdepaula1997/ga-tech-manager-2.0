'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Lock, User, ShieldCheck, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/context/auth-context';
import { supabase } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { GATechLogo } from '@/components/ga-logo';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

export default function LoginPage() {
  const router = useRouter();
  const { signIn, signInWithLogin, signUp, session, loading, twoFactorConfigured, twoFactorPending } = useAuth();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [recoverOpen, setRecoverOpen] = useState(false);
  const [recoverEmail, setRecoverEmail] = useState('');
  const [recovering, setRecovering] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [registering, setRegistering] = useState(false);
  const [signupEnabled, setSignupEnabled] = useState(true);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.rpc('owner_exists');
      if (!error && data === true) {
        setSignupEnabled(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!loading && session && twoFactorConfigured && !twoFactorPending) router.replace('/dashboard');
  }, [loading, session, router, twoFactorConfigured, twoFactorPending]);

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    if (!login || !password) return;
    setSubmitting(true);
    const { error, requiresTwoFactor } = await signInWithLogin(login, password);
    setSubmitting(false);
    if (error) {
      toast.error('Credenciais inválidas', { description: error });
      return;
    }
    if (requiresTwoFactor) {
      toast.info('Código 2FA necessário', {
        description: 'Digite o código do seu aplicativo de autenticação.',
      });
      router.replace('/dashboard');
      return;
    }
    toast.success('Bem-vindo de volta!');
  }

  async function handleRecover(e: React.FormEvent) {
    e.preventDefault();
    if (!recoverEmail) return;
    setRecovering(true);
    const { error } = await supabaseRecover(recoverEmail);
    setRecovering(false);
    if (error) {
      toast.error('Não foi possível enviar o e-mail', { description: error });
      return;
    }
    toast.success('Link de recuperação enviado', {
      description: 'Verifique sua caixa de entrada.',
    });
    setRecoverOpen(false);
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!regEmail || !regPassword) return;
    setRegistering(true);
    const { error } = await signUp(regEmail, regPassword);
    setRegistering(false);
    if (error) {
      toast.error('Erro ao criar conta', { description: error });
      return;
    }
    const { data: { session: newSession } } = await supabase.auth.getSession();
    if (newSession?.user) {
      const { error: profileError } = await supabase
        .from('user_profiles')
        .insert({
          user_id: newSession.user.id,
          full_name: regName.trim() || null,
        });
      if (profileError) {
        toast.error('Erro ao criar perfil', { description: profileError.message });
        return;
      }
    }
    toast.success('Conta criada com sucesso!', {
      description: 'Você já pode fazer login.',
    });
    setRegisterOpen(false);
    setLogin(regEmail);
    setRegName('');
    setRegEmail('');
    setRegPassword('');
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4">
      {/* Ambient background */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-grid-pattern bg-[size:48px_48px] opacity-[0.04]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[680px] -translate-x-1/2 rounded-full bg-primary/20 blur-[120px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-40 right-0 h-[420px] w-[420px] rounded-full bg-chart-2/10 blur-[120px]"
      />

      <div className="relative z-10 w-full max-w-[420px] animate-fade-in-up">
        {/* Logo */}
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl gradient-primary glow-primary">
            <GATechLogo className="h-8 w-8 text-white" />
          </div>
          <div className="text-center">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              G.A Tech Manager
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Gestão completa para assistência técnica
            </p>
          </div>
        </div>

        {/* Card */}
        <div className="rounded-2xl border border-border/80 bg-card/60 p-8 shadow-2xl backdrop-blur-xl">
          <form onSubmit={handleSignIn} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="login">Login</Label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="login"
                  type="text"
                  placeholder="seu.login"
                  autoComplete="username"
                  required
                  value={login}
                  onChange={(e) => setLogin(e.target.value)}
                  className="h-11 bg-background/60 pl-10"
                  autoCapitalize="none"
                  autoCorrect="off"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Senha</Label>
                <Dialog open={recoverOpen} onOpenChange={setRecoverOpen}>
                  <DialogTrigger asChild>
                    <button
                      type="button"
                      className="text-xs font-medium text-primary transition-colors hover:text-primary-hover"
                    >
                      Esqueceu a senha?
                    </button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Recuperar senha</DialogTitle>
                      <DialogDescription>
                        Informe seu e-mail e enviaremos um link para redefinir
                        sua senha.
                      </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleRecover} className="space-y-4">
                      <Input
                        type="email"
                        placeholder="voce@empresa.com"
                        required
                        value={recoverEmail}
                        onChange={(e) => setRecoverEmail(e.target.value)}
                      />
                      <DialogFooter>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setRecoverOpen(false)}
                        >
                          Cancelar
                        </Button>
                        <Button type="submit" disabled={recovering}>
                          {recovering ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          ) : null}
                          Enviar link
                        </Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 bg-background/60 pl-10 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="remember"
                checked={remember}
                onCheckedChange={(v) => setRemember(v === true)}
              />
              <Label
                htmlFor="remember"
                className="text-sm font-normal text-muted-foreground"
              >
                Lembrar meu acesso
              </Label>
            </div>

            <Button
              type="submit"
              className="h-11 w-full"
              disabled={submitting || loading}
            >
              {submitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Entrar
            </Button>
          </form>

          <div className="mt-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs text-muted-foreground">ou</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <Dialog open={registerOpen} onOpenChange={setRegisterOpen}>
            <DialogTrigger asChild>
              <Button
                variant="outline"
                className="mt-6 h-11 w-full"
                disabled={!signupEnabled}
              >
                Criar nova conta
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Criar conta</DialogTitle>
                <DialogDescription>
                  {signupEnabled
                    ? 'Cadastre-se como proprietário para começar a gerenciar sua assistência técnica.'
                    : 'O cadastro público está desativado. Solicite acesso ao administrador.'}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleRegister} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="reg-name">Nome completo</Label>
                  <Input
                    id="reg-name"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Seu nome"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reg-email">E-mail</Label>
                  <Input
                    id="reg-email"
                    type="email"
                    placeholder="voce@empresa.com"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reg-password">Senha</Label>
                  <Input
                    id="reg-password"
                    type="password"
                    placeholder="Mínimo 6 caracteres"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                  />
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setRegisterOpen(false)}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={registering}>
                    {registering ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : null}
                    Criar conta
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5" />
          Conexão segura · Dados protegidos com RLS
        </p>
      </div>
    </div>
  );
}

async function supabaseRecover(email: string) {
  const { supabase } = await import('@/lib/supabase/client');
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  return { error: error?.message ?? null };
}
