'use client';

import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  Bell,
  Menu,
  Settings,
  LogOut,
  User as UserIcon,
  ChevronDown,
  Check,
  CircleDot,
  Sun,
  Moon,
  Star,
  Clock,
  ClipboardList,
  AlertTriangle,
  Package,
  CalendarClock,
  Database,
  X,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useAuth } from '@/lib/context/auth-context';
import { supabase } from '@/lib/supabase/client';
import type { Notification, ServiceOrderWithRelations } from '@/lib/types';
import { initials, relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';

interface TopbarProps {
  onOpenMobileSidebar: () => void;
}

interface AlertItem {
  id: string;
  type: string;
  title: string;
  description: string;
  icon: typeof AlertTriangle;
  severity: 'warning' | 'destructive' | 'info';
}

export function Topbar({ onOpenMobileSidebar }: TopbarProps) {
  const router = useRouter();
  const { user, signOut, isOwner } = useAuth();
  const { theme, setTheme } = useTheme();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ServiceOrderWithRelations[]>([]);
  const [favorites, setFavorites] = useState<ServiceOrderWithRelations[]>([]);
  const [recent, setRecent] = useState<ServiceOrderWithRelations[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [mounted, setMounted] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!user) return;
    loadNotifications();
    loadAlerts();
    loadFavorites();
    loadRecent();
  }, [user]);

  // Keyboard shortcut for search
  useEffect(() => {
    function handler(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setSearchQuery('');
      }
    }
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  async function loadNotifications() {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20);
    if (error) console.error('Erro ao carregar notificações:', error.message);
    if (data) {
      setNotifications(data as Notification[]);
      setUnread(data.filter((n) => !n.read).length);
    }
  }

  async function loadAlerts() {
    const items: AlertItem[] = [];
    const [ordersRes, invRes, backupsRes] = await Promise.all([
      supabase.from('service_orders').select('id,number,status,received_at,warranty_expires_at').order('created_at', { ascending: false }),
      supabase.from('inventory_items').select('id,name,quantity,min_stock').is('deleted_at', null),
      supabase.from('backup_history').select('created_at').order('created_at', { ascending: false }).limit(1),
    ]);

    if (ordersRes.data) {
      const orders = ordersRes.data as { id: string; number: string; status: string; received_at: string; warranty_expires_at: string | null }[];
      const awaitingParts = orders.filter((o) => o.status === 'aguardando_peca');
      const overdue = orders.filter((o) => {
        const open = ['recebido', 'diagnostico', 'aguardando_aprovacao', 'aguardando_peca', 'em_reparo', 'em_testes'];
        return open.includes(o.status) && new Date(o.received_at) < new Date(Date.now() - 7 * 86400000);
      });
      const warrantyExpiring = orders.filter((o) => {
        if (!o.warranty_expires_at || o.status !== 'entregue') return false;
        const diff = new Date(o.warranty_expires_at).getTime() - Date.now();
        return diff > 0 && diff < 30 * 86400000;
      });

      awaitingParts.forEach((o) =>
        items.push({ id: `ap-${o.id}`, type: 'awaiting_parts', title: 'OS aguardando peça', description: `OS ${o.number}`, icon: Package, severity: 'info' })
      );
      overdue.forEach((o) =>
        items.push({ id: `od-${o.id}`, type: 'overdue', title: 'OS atrasada', description: `OS ${o.number}`, icon: AlertTriangle, severity: 'warning' })
      );
      warrantyExpiring.forEach((o) =>
        items.push({ id: `we-${o.id}`, type: 'warranty_expiring', title: 'Garantia vencendo', description: `OS ${o.number}`, icon: CalendarClock, severity: 'warning' })
      );
    }

    if (invRes.data) {
      const lowStock = (invRes.data as { id: string; name: string; quantity: number; min_stock: number | null }[]).filter(
        (i) => i.min_stock !== null && i.quantity <= (i.min_stock ?? 0)
      );
      lowStock.forEach((i) =>
        items.push({ id: `ls-${i.id}`, type: 'low_stock', title: 'Estoque baixo', description: i.name, icon: Package, severity: 'destructive' })
      );
    }

    if (backupsRes.data && backupsRes.data.length > 0) {
      const lastBackup = new Date(backupsRes.data[0].created_at);
      if (Date.now() - lastBackup.getTime() > 7 * 86400000) {
        items.push({ id: 'bk-pending', type: 'backup_pending', title: 'Backup pendente', description: 'Último backup há mais de 7 dias', icon: Database, severity: 'warning' });
      }
    }

    setAlerts(items.slice(0, 20));
  }

  async function loadFavorites() {
    const { data } = await supabase
      .from('os_favorites')
      .select('service_order_id, service_order:service_orders(id,number,status,client:clients(name),device:devices(type,brand,model))')
      .order('created_at', { ascending: false })
      .limit(5);
    if (data) {
      setFavorites((data as unknown as ServiceOrderWithRelations[]).filter(Boolean));
    }
  }

  async function loadRecent() {
    const { data } = await supabase
      .from('service_orders')
      .select('id,number,status,client:clients(name),device:devices(type,brand,model)')
      .order('updated_at', { ascending: false })
      .limit(5);
    if (data) setRecent(data as unknown as ServiceOrderWithRelations[]);
  }

  async function handleSearch(query: string) {
    setSearchQuery(query);
    if (query.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const { data } = await supabase
      .from('service_orders')
      .select('id,number,status,client:clients(name),device:devices(type,brand,model)')
      .or(`number.ilike.%${query}%,problem_reported.ilike.%${query}%`)
      .order('created_at', { ascending: false })
      .limit(8);
    if (data) setSearchResults(data as unknown as ServiceOrderWithRelations[]);
  }

  async function markAllRead() {
    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('read', false);
    if (error) {
      console.error('Erro ao marcar notificações:', error.message);
      return;
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnread(0);
  }

  async function handleSignOut() {
    await signOut();
    router.replace('/');
  }

  const userName = user?.email?.split('@')[0] ?? 'Usuário';
  const displayName =
    userName.charAt(0).toUpperCase() + userName.slice(1).replace(/[._]/g, ' ');

  const totalAlertCount = unread + alerts.length;

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border/60 bg-background/80 px-4 backdrop-blur-xl lg:px-6">
      {/* Mobile menu */}
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={onOpenMobileSidebar}
        aria-label="Abrir menu"
      >
        <Menu className="h-5 w-5" />
      </Button>

      {/* Global Search */}
      <div className="relative flex-1 max-w-md">
        <div
          className={cn(
            'group flex h-10 items-center gap-2.5 rounded-lg border border-border/60 bg-card/40 px-3 transition-all',
            searchOpen && 'border-primary/50 ring-2 ring-primary/20'
          )}
        >
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            ref={searchRef}
            type="text"
            value={searchQuery}
            placeholder="Buscar OS, cliente, aparelho..."
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => handleSearch(e.target.value)}
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          {searchQuery ? (
            <button
              onClick={() => {
                setSearchQuery('');
                setSearchResults([]);
              }}
              className="shrink-0 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <kbd className="hidden shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground sm:block">
              ⌘K
            </kbd>
          )}
        </div>

        {/* Search results dropdown */}
        {searchOpen && searchQuery.trim().length >= 2 && (
          <div className="absolute left-0 right-0 top-12 z-50 rounded-lg border border-border/60 bg-popover shadow-xl">
            {searchResults.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                Nenhum resultado para &quot;{searchQuery}&quot;
              </p>
            ) : (
              <div className="max-h-80 overflow-y-auto p-1">
                {searchResults.map((order) => (
                  <Link
                    key={order.id}
                    href={`/ordens/${order.id}`}
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery('');
                      setSearchResults([]);
                    }}
                    className="flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors hover:bg-accent"
                  >
                    <ClipboardList className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{order.number}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {order.client?.name ?? '—'} · {order.device?.brand} {order.device?.model}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        {/* Dark mode toggle */}
        {mounted && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label="Alternar tema"
          >
            {theme === 'dark' ? (
              <Sun className="h-5 w-5" />
            ) : (
              <Moon className="h-5 w-5" />
            )}
          </Button>
        )}

        {/* Favorites dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Favoritos">
              <Star className="h-5 w-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72" sideOffset={8}>
            <DropdownMenuLabel className="flex items-center gap-2">
              <Star className="h-4 w-4" /> Favoritos
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {favorites.length === 0 ? (
              <p className="px-3 py-4 text-center text-sm text-muted-foreground">
                Nenhuma OS favorita
              </p>
            ) : (
              favorites.map((order) => (
                <DropdownMenuItem key={order.id} asChild>
                  <Link href={`/ordens/${order.id}`} className="cursor-pointer">
                    <ClipboardList className="mr-2 h-4 w-4" />
                    <div className="flex-1">
                      <p className="text-sm font-medium">{order.number}</p>
                      <p className="text-xs text-muted-foreground">
                        {order.client?.name ?? '—'}
                      </p>
                    </div>
                  </Link>
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Notifications + Alerts */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative"
              aria-label="Notificações"
            >
              <Bell className="h-5 w-5" />
              {totalAlertCount > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-80 p-0"
            sideOffset={8}
          >
            <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
              <span className="text-sm font-semibold">Central de Notificações</span>
              {unread > 0 && (
                <button
                  onClick={markAllRead}
                  className="text-xs font-medium text-primary hover:text-primary-hover"
                >
                  Marcar lidas
                </button>
              )}
            </div>

            {/* System alerts */}
            {alerts.length > 0 && (
              <div className="border-b border-border/40">
                <p className="px-4 py-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Alertas do Sistema
                </p>
                <div className="divide-y divide-border/40">
                  {alerts.slice(0, 6).map((a) => {
                    const Icon = a.icon;
                    return (
                      <div
                        key={a.id}
                        className={cn(
                          'flex gap-3 px-4 py-2.5 transition-colors hover:bg-accent/40',
                          a.severity === 'destructive' && 'bg-destructive/5',
                          a.severity === 'warning' && 'bg-warning/5'
                        )}
                      >
                        <Icon
                          className={cn(
                            'mt-0.5 h-4 w-4 shrink-0',
                            a.severity === 'destructive' && 'text-destructive',
                            a.severity === 'warning' && 'text-warning',
                            a.severity === 'info' && 'text-info'
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium leading-tight">{a.title}</p>
                          <p className="text-xs text-muted-foreground">{a.description}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Notifications */}
            <ScrollArea className="h-[300px]">
              {notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                  <Bell className="h-8 w-8 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">
                    Nenhuma notificação
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border/40">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={cn(
                        'flex gap-3 px-4 py-3 transition-colors hover:bg-accent/40',
                        !n.read && 'bg-primary/5'
                      )}
                    >
                      <CircleDot
                        className={cn(
                          'mt-0.5 h-4 w-4 shrink-0',
                          n.read ? 'text-muted-foreground/40' : 'text-primary'
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium leading-tight">
                          {n.title}
                        </p>
                        {n.body && (
                          <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">
                            {n.body}
                          </p>
                        )}
                        <p className="mt-1 text-[11px] text-muted-foreground/70">
                          {relativeTime(n.created_at)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Settings */}
        <Button
          variant="ghost"
          size="icon"
          className="hidden sm:inline-flex"
          aria-label="Configurações"
          asChild
        >
          <Link href="/configuracoes">
            <Settings className="h-5 w-5" />
          </Link>
        </Button>

        {/* Profile */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-2 rounded-lg p-1 pr-2 transition-colors hover:bg-accent">
              <Avatar className="h-8 w-8 border border-border">
                <AvatarFallback className="bg-primary/15 text-xs font-semibold text-primary">
                  {initials(displayName)}
                </AvatarFallback>
              </Avatar>
              <div className="hidden text-left sm:block">
                <p className="text-sm font-medium leading-tight">
                  {displayName}
                </p>
                <p className="text-xs text-muted-foreground leading-tight">
                  {isOwner ? 'Proprietário' : 'Funcionário'}
                </p>
              </div>
              <ChevronDown className="hidden h-4 w-4 text-muted-foreground sm:block" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={8} className="w-56">
            <DropdownMenuLabel>
              <div className="flex flex-col">
                <span className="text-sm font-medium">{displayName}</span>
                <span className="truncate text-xs font-normal text-muted-foreground">
                  {user?.email}
                </span>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/configuracoes" className="cursor-pointer">
                <UserIcon className="mr-2 h-4 w-4" />
                Meu perfil
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/configuracoes" className="cursor-pointer">
                <Settings className="mr-2 h-4 w-4" />
                Configurações
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={handleSignOut}
              className="cursor-pointer text-destructive focus:text-destructive"
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sair
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
