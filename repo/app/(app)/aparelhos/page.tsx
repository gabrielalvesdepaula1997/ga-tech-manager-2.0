'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { Smartphone, Plus, Search, Pencil, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import type { Device, DeviceWithClient, Client } from '@/lib/types';
import { formatDate } from '@/lib/format';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { EmptyState } from '@/components/shared/empty-state';
import { LoadingState, ErrorState } from '@/components/shared/states';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface FormState {
  type: string;
  brand: string;
  model: string;
  serial: string;
  description: string;
  client_id: string;
}

const emptyForm: FormState = {
  type: '',
  brand: '',
  model: '',
  serial: '',
  description: '',
  client_id: '',
};

export default function AparelhosPage() {
  const [devices, setDevices] = useState<DeviceWithClient[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Device | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [devicesRes, clientsRes] = await Promise.all([
      supabase
        .from('devices')
        .select('*, client:clients(id,name)')
        .order('created_at', { ascending: false }),
      supabase.from('clients').select('id,name').order('name'),
    ]);
    if (devicesRes.error) setError(devicesRes.error.message);
    else setDevices((devicesRes.data ?? []) as DeviceWithClient[]);
    setClients((clientsRes.data ?? []) as Client[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () =>
      devices.filter((d) => {
        const q = search.toLowerCase();
        return (
          d.type.toLowerCase().includes(q) ||
          (d.brand?.toLowerCase().includes(q) ?? false) ||
          (d.model?.toLowerCase().includes(q) ?? false) ||
          (d.serial?.toLowerCase().includes(q) ?? false)
        );
      }),
    [devices, search]
  );

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setDialogOpen(true);
  }

  function openEdit(device: Device) {
    setEditing(device);
    setForm({
      type: device.type,
      brand: device.brand ?? '',
      model: device.model ?? '',
      serial: device.serial ?? '',
      description: device.description ?? '',
      client_id: device.client_id ?? '',
    });
    setDialogOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.type.trim()) return;
    setSaving(true);
    const payload = {
      type: form.type.trim(),
      brand: form.brand.trim() || null,
      model: form.model.trim() || null,
      serial: form.serial.trim() || null,
      description: form.description.trim() || null,
      client_id: form.client_id || null,
    };
    if (editing) {
      const { error } = await supabase
        .from('devices')
        .update(payload)
        .eq('id', editing.id);
      if (error) toast.error('Erro ao atualizar', { description: error.message });
      else toast.success('Aparelho atualizado');
    } else {
      const { error } = await supabase.from('devices').insert(payload);
      if (error) toast.error('Erro ao criar', { description: error.message });
      else toast.success('Aparelho criado');
    }
    setSaving(false);
    setDialogOpen(false);
    load();
  }

  async function handleDelete() {
    if (!deleteId) return;
    const { error } = await supabase
      .from('devices')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', deleteId);
    if (error) toast.error('Erro ao excluir', { description: error.message });
    else toast.success('Aparelho excluído');
    setDeleteId(null);
    load();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Aparelhos"
        description="Cadastre e gerencie os aparelhos dos clientes"
        actions={
          <Button onClick={openCreate} className="gap-2">
            <Plus className="h-4 w-4" /> Novo Aparelho
          </Button>
        }
      />

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar por tipo, marca, modelo, serial..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-10"
        />
      </div>

      {error ? (
        <ErrorState message={error} />
      ) : loading ? (
        <LoadingState />
      ) : filtered.length === 0 ? (
        <Card className="border-border/60 bg-card/40">
          <EmptyState
            icon={Smartphone}
            title={search ? 'Nenhum aparelho encontrado' : 'Nenhum aparelho ainda'}
            description={
              search
                ? 'Tente outro termo de busca.'
                : 'Cadastre seu primeiro aparelho para começar.'
            }
            action={
              !search && (
                <Button onClick={openCreate} className="gap-2">
                  <Plus className="h-4 w-4" /> Adicionar aparelho
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <Card className="border-border/60 bg-card/40 p-0">
          <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-border/60 hover:bg-transparent">
                <TableHead className="text-muted-foreground">Aparelho</TableHead>
                <TableHead className="hidden text-muted-foreground sm:table-cell">
                  Serial
                </TableHead>
                <TableHead className="text-muted-foreground">Cliente</TableHead>
                <TableHead className="hidden text-muted-foreground md:table-cell">
                  Cadastrado em
                </TableHead>
                <TableHead className="w-[80px] text-right text-muted-foreground">
                  Ações
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((device) => (
                <TableRow key={device.id} className="border-border/40">
                  <TableCell className="font-medium">
                    {[device.type, device.brand, device.model]
                      .filter(Boolean)
                      .join(' ')}
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs text-muted-foreground sm:table-cell">
                    {device.serial ?? '—'}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {device.client?.name ?? '—'}
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                    {formatDate(device.created_at)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => openEdit(device)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive"
                        onClick={() => setDeleteId(device.id)}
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

      {/* Create/Edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Editar Aparelho' : 'Novo Aparelho'}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? 'Atualize as informações do aparelho.'
                : 'Preencha os dados para cadastrar um novo aparelho.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="type">Tipo *</Label>
                <Input
                  id="type"
                  required
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                  placeholder="Smartphone, Notebook, Tablet..."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="brand">Marca</Label>
                <Input
                  id="brand"
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  placeholder="Samsung, Apple, Xiaomi..."
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="model">Modelo</Label>
                <Input
                  id="model"
                  value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                  placeholder="Galaxy S22, iPhone 13..."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="serial">Serial / IMEI</Label>
                <Input
                  id="serial"
                  value={form.serial}
                  onChange={(e) => setForm({ ...form, serial: e.target.value })}
                  placeholder="Número de série"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Cliente</Label>
              <Select
                value={form.client_id}
                onValueChange={(v) => setForm({ ...form, client_id: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um cliente (opcional)" />
                </SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Descrição</Label>
              <Textarea
                id="description"
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                rows={2}
                placeholder="Observações sobre o aparelho, acessórios, estado..."
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Salvando...' : editing ? 'Salvar' : 'Criar aparelho'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <AlertDialog
        open={!!deleteId}
        onOpenChange={(o) => !o && setDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir aparelho?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O aparelho será removido
              permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
