'use client';

import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import {
  Tag,
  Plus,
  Pencil,
  Trash2,
  GripVertical,
  Loader2,
  Eye,
  EyeOff,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState } from '@/components/shared/empty-state';
import { LoadingState, ErrorState } from '@/components/shared/states';

interface ServiceCategory {
  id: string;
  name: string;
  sort_order: number;
  active: boolean;
  created_at: string;
}

export default function CategoriasPage() {
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceCategory | null>(null);
  const [deleteCat, setDeleteCat] = useState<ServiceCategory | null>(null);
  const [saving, setSaving] = useState(false);

  const [createForm, setCreateForm] = useState({ name: '', sort_order: 0 });
  const [editForm, setEditForm] = useState({
    name: '',
    sort_order: 0,
    active: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error } = await supabase
      .from('service_categories')
      .select('*')
      .order('sort_order', { ascending: true });
    if (error) setError(error.message);
    else setCategories((data ?? []) as ServiceCategory[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!createForm.name.trim()) return;
    setSaving(true);
    const { error } = await supabase.from('service_categories').insert({
      name: createForm.name.trim(),
      sort_order: createForm.sort_order,
    });
    setSaving(false);
    if (error) {
      toast.error('Erro ao criar categoria', { description: error.message });
      return;
    }
    toast.success('Categoria criada');
    setCreateOpen(false);
    setCreateForm({ name: '', sort_order: 0 });
    load();
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    const { error } = await supabase
      .from('service_categories')
      .update({
        name: editForm.name.trim(),
        sort_order: editForm.sort_order,
        active: editForm.active,
      })
      .eq('id', editing.id);
    setSaving(false);
    if (error) {
      toast.error('Erro ao atualizar', { description: error.message });
      return;
    }
    toast.success('Categoria atualizada');
    setEditing(null);
    load();
  }

  async function handleDelete() {
    if (!deleteCat) return;
    setSaving(true);
    const { error } = await supabase
      .from('service_categories')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', deleteCat.id);
    setSaving(false);
    if (error) {
      toast.error('Erro ao excluir', { description: error.message });
      return;
    }
    toast.success('Categoria excluída');
    setDeleteCat(null);
    load();
  }

  function openEdit(c: ServiceCategory) {
    setEditing(c);
    setEditForm({
      name: c.name,
      sort_order: c.sort_order,
      active: c.active,
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categorias de Serviço"
        description="Gerencie as categorias utilizadas nas Ordens de Serviço"
        actions={
          <Button onClick={() => setCreateOpen(true)} className="gap-2">
            <Plus className="h-4 w-4" /> Nova Categoria
          </Button>
        }
      />

      {error ? (
        <ErrorState message={error} />
      ) : loading ? (
        <LoadingState />
      ) : categories.length === 0 ? (
        <Card className="border-border/60 bg-card/40">
          <EmptyState
            icon={Tag}
            title="Nenhuma categoria encontrada"
            description="Adicione categorias para classificar os serviços."
          />
        </Card>
      ) : (
        <Card className="border-border/60 bg-card/40 p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border/60 hover:bg-transparent">
                  <TableHead className="w-10" />
                  <TableHead className="text-muted-foreground">Nome</TableHead>
                  <TableHead className="text-muted-foreground">Ordem</TableHead>
                  <TableHead className="text-muted-foreground">Status</TableHead>
                  <TableHead className="w-20" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.map((c) => (
                  <TableRow key={c.id} className="group border-border/40">
                    <TableCell className="text-muted-foreground">
                      <GripVertical className="h-4 w-4" />
                    </TableCell>
                    <TableCell className="text-sm font-medium">
                      {c.name}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {c.sort_order}
                    </TableCell>
                    <TableCell>
                      {c.active ? (
                        <Badge className="border-success/30 bg-success/10 text-success">
                          <Eye className="mr-1 h-3 w-3" />
                          Ativa
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-muted-foreground">
                          <EyeOff className="mr-1 h-3 w-3" />
                          Inativa
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => openEdit(c)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive hover:text-destructive"
                          onClick={() => setDeleteCat(c)}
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
            <DialogTitle>Nova Categoria</DialogTitle>
            <DialogDescription>
              Adicione uma nova categoria de serviço.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="create-name">Nome *</Label>
              <Input
                id="create-name"
                required
                value={createForm.name}
                onChange={(e) =>
                  setCreateForm({ ...createForm, name: e.target.value })
                }
                placeholder="Ex: Troca de Display"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-order">Ordem</Label>
              <Input
                id="create-order"
                type="number"
                value={createForm.sort_order}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    sort_order: parseInt(e.target.value) || 0,
                  })
                }
              />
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
                Criar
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
            <DialogTitle>Editar Categoria</DialogTitle>
            <DialogDescription>{editing?.name}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Nome *</Label>
              <Input
                id="edit-name"
                required
                value={editForm.name}
                onChange={(e) =>
                  setEditForm({ ...editForm, name: e.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-order">Ordem</Label>
              <Input
                id="edit-order"
                type="number"
                value={editForm.sort_order}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    sort_order: parseInt(e.target.value) || 0,
                  })
                }
              />
            </div>
            <div className="flex items-center gap-3">
              <Label>Ativa</Label>
              <Switch
                checked={editForm.active}
                onCheckedChange={(v) =>
                  setEditForm({ ...editForm, active: v })
                }
              />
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
        open={!!deleteCat}
        onOpenChange={(o) => !o && setDeleteCat(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir categoria?</AlertDialogTitle>
            <AlertDialogDescription>
              A categoria <strong>{deleteCat?.name}</strong> será removida.
              Ordens de Serviço existentes não serão afetadas.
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
    </div>
  );
}
