'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/context/auth-context';
import { canAccessRoute } from '@/lib/permissions';
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { Forbidden } from '@/components/shared/forbidden';
import { TwoFactorOnboarding } from '@/components/auth/two-factor-onboarding';
import { TwoFactorVerify } from '@/components/auth/two-factor-verify';
import { ForcePasswordChange } from '@/components/auth/force-password-change';
import { cn } from '@/lib/utils';

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    session,
    loading,
    role,
    twoFactorConfigured,
    twoFactorPending,
    twoFactorPaused,
    mustChangePassword,
  } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!loading && !session) router.replace('/');
  }, [loading, session, router]);

  const routeForbidden =
    !loading && session && role !== null && !canAccessRoute(role, pathname);

  if (loading || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  // Force password change (admin first login)
  if (mustChangePassword) {
    return <ForcePasswordChange />;
  }

  // 2FA pending verification (subsequent logins with 2FA configured and NOT paused)
  if (twoFactorPending && twoFactorConfigured && !twoFactorPaused) {
    return <TwoFactorVerify />;
  }

  // 2FA onboarding (first login, 2FA not yet configured)
  if (session && !twoFactorConfigured) {
    return <TwoFactorOnboarding />;
  }

  return (
    <div className="min-h-screen bg-background">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div
        className={cn(
          'flex min-h-screen flex-col transition-[padding] duration-300',
          collapsed
            ? 'lg:pl-[var(--sidebar-collapsed)]'
            : 'lg:pl-[var(--sidebar-width)]'
        )}
      >
        <Topbar onOpenMobileSidebar={() => setMobileOpen(true)} />
        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8">
          {routeForbidden ? <Forbidden /> : children}
        </main>
      </div>
    </div>
  );
}
