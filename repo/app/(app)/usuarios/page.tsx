'use client';

import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import {
  UserCog,
  Plus,
  Pencil,
  Trash2,
  Shield,
  ShieldCheck,
  ShieldOff,
  ShieldAlert,
  User as UserIcon,
  Ban,
  CheckCircle2,
  Loader2,
  Clock,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import type { Role } from '@/lib/types';
import { formatDate, formatDateTime, initials } from '@/lib/format';
import { logAudit } from '@/lib/audit';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState } from '@/components/shared/empty-state';
import { LoadingState, ErrorState } from '@/components/shared/states';
import { TwoFactorPauseDialog } from '@/components/auth/two-factor-pause-dialog';

interface UserRow {
  id: string;
  user_id: string;
  role: Role;
  full_name: string | null;
  active: boolean;
  last_login_at: string | null;
  created_at: string;
  login: string;
  email: string;
  last_sign_in_at: string | null;
  two_factor_enabled: boolean;
  two_factor_paused: boolean;
  two_factor_paused_until: string | null;
  two_factor_paused_reason: string | null;
}

export default function UsuariosPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [deleteUser, setDeleteUser] = useState<UserRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [pauseTarget, setPauseTarget] = useState<UserRow | null>(null);

  const [createForm, setCreateForm] = useState({
    login: '',
    email: '',
    password: '',
    full_name: '',
    role: 'funcionario' as Role,
  });
  const [editForm, setEditForm] = useState({
    full_name: '',
    role: 'funcionario' as Role,
    active: true,
    login: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      setLoading(false);
      return;
    }
    const apiUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/user-management`;
    const res = await fetch(apiUrl, {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? `Erro ${res.status}`);
      setLoading(false);
      return;
    }
    const data = await res.json();
    setUsers(data.users ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const { data: { session } } = await supabase.auth.getSession();
    const apiUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/user-management`;
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session!.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(createForm),
    });
    setSaving(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      toast.error('Erro ao criar usuário', { description: body.error });
      return;
    }
    toast.success('Usuário criado com sucesso');
    await logAudit({
      action: 'create_user',
      module: 'usuarios',
      description: `Criou usuário ${createForm.login}`,
      user_id: session!.user.id,
      user_email: session!.user.email ?? undefined,
    });
    setCreateOpen(false);
    setCreateForm({ login: '', email: '', password: '', full_name: '', role: 'funcionario' });
    load();
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    const { data: { session } } = await supabase.auth.getSession();
    const apiUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/user-management`;
    const res = await fetch(apiUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${session!.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        user_id: editing.user_id,
        login: editForm.login,
        full_name: editForm.full_name || null,
        role: editForm.role,
        active: editForm.active,
      }),
    });
    setSaving(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      toast.error('Erro ao atualizar', { description: body.error });
      return;
    }
    toast.success('Usuário atualizado');
    await logAudit({
      action: 'update_user',
      module: 'usuarios',
      description: `Atualizou usuário ${editing.login}`,
      entity_id: editing.user_id,
      user_id: session!.user.id,
      user_email: session!.user.email ?? undefined,
    });
    setEditing(null);
    load();
  }

  async function handleDelete() {
    if (!deleteUser) return;
    setSaving(true);
    const { data: { session } } = await supabase.auth.getSession();
    const apiUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/user-management`;
    const res = await fetch(apiUrl, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${session!.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ user_id: deleteUser.user_id }),
    });
    setSaving(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      toast.error('Erro ao excluir', { description: body.error });
      return;
    }
    toast.success('Usuário excluído');
    await logAudit({
      action: 'delete_user',
      module: 'usuarios',
      description: `Excluiu usuário ${deleteUser.login}`,
      entity_id: deleteUser.user_id,
      user_id: session!.user.id,
      user_email: session!.user.email ?? undefined,
    });
    setDeleteUser(null);
    load();
  }

  async function handleResume2FA(user: UserRow) {
    setSaving(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const apiUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/user-management?action=resume_2fa`;
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ target_user_id: user.user_id }),
    });
    const body = await res.json();
    setSaving(false);
    if (!res.ok) {
      toast.error('Erro ao reativar 2FA', { description: body.error });
      return;
    }
    toast.success('2FA reativado', {
      description: `Autenticação reativada para ${user.login}.`,
    });
    await logAudit({
      action: 'resume_2fa',
      module: 'seguranca',
      description: `Reativou 2FA do usuário ${user.login} manualmente`,
      entity_id: user.user_id,
      user_id: session.user.id,
      user_email: session.user.email ?? undefined,
    });
    load();
  }

  function openEdit(u: UserRow) {
    setEditing(u);
    setEditForm({
      full_name: u.full_name ?? '',
      role: u.role,
      active: u.active,
      login: u.login,
    });
  }

  function render2FABadge(u: UserRow) {
    if (!u.two_factor_enabled) {
      return (
        <Badge variant="outline" className="gap-1 text-muted-foreground">
          <ShieldOff className="h-3 w-3" />
          2FA Desativado
        </Badge>
      );
    }
    if (u.two_factor_paused && u.two_factor_paused_until) {
      const until = new Date(u.two_factor_paused_until);
      const now = new Date();
      if (until.getTime() <= now.getTime()) {
        return (
          <Badge className="gap-1 border-success/30 bg-success/10 text-success">
            <ShieldCheck className="h-3 w-3" />
            2FA Ativo
          </Badge>
        );
      }
      return (
        <Badge className="gap-1 border-warning/30 bg-warning/10 text-warning">
          <ShieldAlert className="h-3 w-3" />
          2FA Pausado até {formatDateTime(u.two_factor_paused_until)}
        </Badge>
      );
    }
    return (
      <Badge className="gap-1 border-success/30 bg-success/10 text-success">
        <ShieldCheck className="h-3 w-3" />
        2FA Ativo
      </Badge>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Usuários"
        description="Gerencie usuários, permissões e segurança do sistema"
        actions={
          <Button
            onClick={() => setCreateOpen(true)}
            className="gap-2"
          >
            <Plus className="h-4 w-4" /> Novo Usuário
          </Button>
        }
      />

      {error ? (
        <ErrorState message={error} />
      ) : loading ? (
        <LoadingState />
      ) : users.length === 0 ? (
        <Card className="border-border/60 bg-card/40">
          <EmptyState
            icon={UserCog}
            title="Nenhum usuário encontrado"
            description="Adicione usuários para gerenciar o acesso ao sistema."
          />
        </Card>
      ) : (
        <Card className="border-border/60 bg-card/40 p-0">
          <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-border/60 hover:bg-transparent">
                <TableHead className="text-muted-foreground">Nome</TableHead>
                <TableHead className="text-muted-foreground">Login</TableHead>
                <TableHead className="text-muted-foreground">E-mail</TableHead>
                <TableHead className="text-muted-foreground">Perfil</TableHead>
                <TableHead className="text-muted-foreground">Status</TableHead>
                <TableHead className="text-muted-foreground">2FA</TableHead>
                <TableHead className="hidden text-muted-foreground md:table-cell">
                  Último acesso
                </TableHead>
                <TableHead className="w-28" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.user_id} className="group border-border/40">
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <Avatar className="h-8 w-8 border border-border">
                        <AvatarFallback className="bg-primary/15 text-[10px] font-semibold text-primary">
                          {initials(u.full_name ?? u.login)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm font-medium">
                        {u.full_name ?? u.login}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm font-medium text-foreground">
                    {u.login}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {u.email && !u.email.endsWith('@local.tech') ? u.email : '—'}
                  </TableCell>
                  <TableCell>
                    {u.role === 'owner' ? (
                      <Badge className="gap-1 border-primary/30 bg-primary/10 text-primary">
                        <Shield className="h-3 w-3" />
                        Proprietário
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="gap-1">
                        <UserIcon className="h-3 w-3" />
                        Funcionário
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {u.active ? (
                      <Badge className="border-success/30 bg-success/10 text-success">
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        Ativo
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-muted-foreground">
                        <Ban className="mr-1 h-3 w-3" />
                        Inativo
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>{render2FABadge(u)}</TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                    {u.last_sign_in_at
                      ? formatDateTime(u.last_sign_in_at)
                      : '—'}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                      {u.two_factor_enabled && !u.two_factor_paused && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          title="Pausar 2FA"
                          onClick={() => setPauseTarget(u)}
                        >
                          <ShieldAlert className="h-3.5 w-3.5 text-warning" />
                        </Button>
                      )}
                      {u.two_factor_enabled && u.two_factor_paused && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          title="Reativar 2FA"
                          onClick={() => handleResume2FA(u)}
                          disabled={saving}
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-success" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => openEdit(u)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive"
                        onClick={() => setDeleteUser(u)}
                        disabled={u.role === 'owner'}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
        </Card>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Novo Usuário</DialogTitle>
            <DialogDescription>
              Crie uma conta para um novo funcionário do sistema.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="create-name">Nome completo</Label>
              <Input
                id="create-name"
                value={createForm.full_name}
                onChange={(e) =>
                  setCreateForm({ ...createForm, full_name: e.target.value })
                }
                placeholder="Nome do funcionário"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-login">Login *</Label>
              <Input
                id="create-login"
                required
                value={createForm.login}
                onChange={(e) =>
                  setCreateForm({ ...createForm, login: e.target.value })
                }
                placeholder="usuario.sistema"
                autoCapitalize="none"
                autoCorrect="off"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-email">E-mail (contato)</Label>
              <Input
                id="create-email"
                type="email"
                value={createForm.email}
                onChange={(e) =>
                  setCreateForm({ ...createForm, email: e.target.value })
                }
                placeholder="funcionario@empresa.com (opcional)"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-password">Senha *</Label>
              <Input
                id="create-password"
                type="password"
                required
                minLength={6}
                value={createForm.password}
                onChange={(e) =>
                  setCreateForm({ ...createForm, password: e.target.value })
                }
                placeholder="Mínimo 6 caracteres"
              />
            </div>
            <div className="space-y-2">
              <Label>Perfil</Label>
              <Select
                value={createForm.role}
                onValueChange={(v) =>
                  setCreateForm({ ...createForm, role: v as Role })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="funcionario">Funcionário</SelectItem>
                  <SelectItem value="owner">Proprietário</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                Criar usuário
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Editar Usuário</DialogTitle>
            <DialogDescription>
              {editing?.login}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Nome completo</Label>
              <Input
                id="edit-name"
                value={editForm.full_name}
                onChange={(e) =>
                  setEditForm({ ...editForm, full_name: e.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-login">Login</Label>
              <Input
                id="edit-login"
                value={editForm.login}
                onChange={(e) =>
                  setEditForm({ ...editForm, login: e.target.value })
                }
                autoCapitalize="none"
                autoCorrect="off"
              />
            </div>
            <div className="space-y-2">
              <Label>Perfil</Label>
              <Select
                value={editForm.role}
                onValueChange={(v) =>
                  setEditForm({ ...editForm, role: v as Role })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="funcionario">Funcionário</SelectItem>
                  <SelectItem value="owner">Proprietário</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-3">
              <Label>Status</Label>
              <Select
                value={editForm.active ? 'active' : 'inactive'}
                onValueChange={(v) =>
                  setEditForm({ ...editForm, active: v === 'active' })
                }
              >
                <SelectTrigger className="w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Ativo</SelectItem>
                  <SelectItem value="inactive">Inativo</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditing(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!deleteUser}
        onOpenChange={(o) => !o && setDeleteUser(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir usuário?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação removerá permanentemente o usuário{' '}
              <strong>{deleteUser?.login}</strong>. Todos os dados de acesso
              serão perdidos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={saving}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <TwoFactorPauseDialog
        target={pauseTarget}
        open={!!pauseTarget}
        onOpenChange={(o) => !o && setPauseTarget(null)}
        onSuccess={load}
      />
    </div>
  );
}
