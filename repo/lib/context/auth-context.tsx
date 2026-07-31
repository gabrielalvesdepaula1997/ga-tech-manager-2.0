'use client';

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase/client';
import { toast } from 'sonner';
import type { Role, UserProfile } from '@/lib/types';

interface TwoFactorInfo {
  configured: boolean;
  paused: boolean;
  pausedUntil: string | null;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  role: Role | null;
  loading: boolean;
  isOwner: boolean;
  twoFactorRequired: boolean;
  twoFactorPending: boolean;
  twoFactorConfigured: boolean;
  twoFactorPaused: boolean;
  twoFactorPausedUntil: string | null;
  mustChangePassword: boolean;
  can: (pathname: string) => boolean;
  signIn: (
    email: string,
    password: string
  ) => Promise<{ error: string | null }>;
  signInWithLogin: (
    login: string,
    password: string
  ) => Promise<{ error: string | null; requiresTwoFactor?: boolean }>;
  signUp: (
    email: string,
    password: string
  ) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  verifyTwoFactor: (code: string) => Promise<{ error: string | null }>;
  completeTwoFactorOnboarding: () => void;
  setTwoFactorConfigured: (configured: boolean) => void;
  clearMustChangePassword: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [twoFactorRequired, setTwoFactorRequired] = useState(false);
  const [twoFactorPending, setTwoFactorPending] = useState(false);
  const [twoFactorConfigured, setTwoFactorConfigured] = useState(false);
  const [twoFactorPaused, setTwoFactorPaused] = useState(false);
  const [twoFactorPausedUntil, setTwoFactorPausedUntil] = useState<string | null>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);

  async function loadProfile(userId: string) {
    const { data, error } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) {
      console.error('Erro ao carregar perfil:', error.message);
      return;
    }
    if (data) {
      if (data.active === false) {
        toast.error('Conta inativa', {
          description: 'Entre em contato com o administrador.',
        });
        await supabase.auth.signOut();
        return;
      }
      setProfile(data as UserProfile);
      setMustChangePassword(data.must_change_password === true);
      const { error: updateErr } = await supabase
        .from('user_profiles')
        .update({ last_login_at: new Date().toISOString() })
        .eq('user_id', userId);
      if (updateErr) console.error('Erro ao atualizar last_login_at:', updateErr.message);
    } else {
      const { data: newProfile, error: insertErr } = await supabase
        .from('user_profiles')
        .insert({ user_id: userId })
        .select('*')
        .maybeSingle();
      if (insertErr) console.error('Erro ao criar perfil:', insertErr.message);
      if (newProfile) setProfile(newProfile as UserProfile);
    }
  }

  async function checkTwoFactorStatus(userId: string): Promise<TwoFactorInfo> {
    const { data, error } = await supabase
      .from('user_2fa')
      .select('enabled, paused, paused_until')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) {
      setTwoFactorConfigured(false);
      setTwoFactorPaused(false);
      setTwoFactorPausedUntil(null);
      return { configured: false, paused: false, pausedUntil: null };
    }

    const configured = data.enabled === true;
    let paused = data.paused === true;
    const now = new Date();
    const pausedUntil = data.paused_until as string | null;

    // Auto-resume: if pause has expired, treat as not paused
    if (paused && pausedUntil) {
      const expiry = new Date(pausedUntil);
      if (expiry.getTime() <= now.getTime()) {
        paused = false;
        // Clear the pause in the database
        await supabase
          .from('user_2fa')
          .update({
            paused: false,
            paused_until: null,
            paused_by: null,
            paused_reason: null,
            paused_at: null,
          })
          .eq('user_id', userId);
        // Mark audit as auto-resumed
        await supabase
          .from('twofa_pause_audit')
          .update({ auto_resumed: true, resumed_at: new Date().toISOString() })
          .eq('target_user_id', userId)
          .is('resumed_at', null)
          .order('paused_at', { ascending: false })
          .limit(1);
      }
    }

    setTwoFactorConfigured(configured);
    setTwoFactorPaused(paused);
    setTwoFactorPausedUntil(paused ? pausedUntil : null);
    return { configured, paused, pausedUntil: paused ? pausedUntil : null };
  }

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      if (data.session?.user) {
        Promise.all([
          loadProfile(data.session.user.id),
          checkTwoFactorStatus(data.session.user.id),
        ]).finally(() => {
          if (mounted) setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, sess) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      if (sess?.user) {
        setLoading(true);
        (async () => {
          await loadProfile(sess.user.id);
          await checkTwoFactorStatus(sess.user.id);
          if (mounted) setLoading(false);
        })();
      } else {
        setProfile(null);
        setTwoFactorConfigured(false);
        setTwoFactorRequired(false);
        setTwoFactorPending(false);
        setTwoFactorPaused(false);
        setTwoFactorPausedUntil(null);
        setMustChangePassword(false);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const role = profile?.role ?? null;
  const isOwner = role === 'owner';

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile,
      role,
      loading,
      isOwner,
      twoFactorRequired,
      twoFactorPending,
      twoFactorConfigured,
      twoFactorPaused,
      twoFactorPausedUntil,
      mustChangePassword,
      can: (pathname: string) => {
        if (!role) return false;
        if (role === 'owner') return true;
        const ownerRoutes = ['/financeiro', '/relatorios', '/configuracoes', '/usuarios'];
        return !ownerRoutes.some(
          (r) => pathname === r || pathname.startsWith(r + '/')
        );
      },
      signIn: async (email, password) => {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        return { error: error?.message ?? null };
      },
      signInWithLogin: async (login, password) => {
        const { data: email, error: rpcError } = await supabase.rpc(
          'get_email_by_login',
          { p_login: login }
        );
        if (rpcError || !email) {
          return { error: 'Login não encontrado' };
        }

        const { data: signInData, error } = await supabase.auth.signInWithPassword({
          email: email as string,
          password,
        });
        if (error) {
          return { error: error.message };
        }

        if (signInData.user) {
          const tf = await checkTwoFactorStatus(signInData.user.id);
          if (tf.configured && !tf.paused) {
            setTwoFactorRequired(true);
            setTwoFactorPending(true);
            return { error: null, requiresTwoFactor: true };
          }
          // If paused, show a discreet notice
          if (tf.configured && tf.paused && tf.pausedUntil) {
            const until = new Date(tf.pausedUntil);
            const formatted = until.toLocaleString('pt-BR', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });
            toast.info('Autenticação em duas etapas pausada', {
              description: `Sua autenticação em duas etapas está temporariamente suspensa até ${formatted}.`,
              duration: 8000,
            });
          }
        }

        return { error: null, requiresTwoFactor: false };
      },
      signUp: async (email, password) => {
        const { error } = await supabase.auth.signUp({ email, password });
        return { error: error?.message ?? null };
      },
      signOut: async () => {
        await supabase.auth.signOut();
        setProfile(null);
        setTwoFactorConfigured(false);
        setTwoFactorRequired(false);
        setTwoFactorPending(false);
        setTwoFactorPaused(false);
        setTwoFactorPausedUntil(null);
        setMustChangePassword(false);
      },
      verifyTwoFactor: async (code: string) => {
        const { verifySync } = await import('otplib');
        const { data, error } = await supabase
          .from('user_2fa')
          .select('secret')
          .eq('user_id', user?.id ?? '')
          .maybeSingle();
        if (error || !data) {
          return { error: 'Configuração 2FA não encontrada' };
        }
        const valid = verifySync({
          token: code,
          secret: data.secret,
        });
        if (!valid) {
          return { error: 'Código inválido' };
        }
        setTwoFactorRequired(false);
        setTwoFactorPending(false);
        return { error: null };
      },
      completeTwoFactorOnboarding: () => {
        setTwoFactorConfigured(true);
        setTwoFactorRequired(false);
        setTwoFactorPending(false);
      },
      setTwoFactorConfigured: (configured: boolean) => {
        setTwoFactorConfigured(configured);
      },
      clearMustChangePassword: () => {
        setMustChangePassword(false);
      },
    }),
    [session, user, profile, role, loading, isOwner, twoFactorRequired, twoFactorPending, twoFactorConfigured, twoFactorPaused, twoFactorPausedUntil, mustChangePassword]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
