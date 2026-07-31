'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { Headphones, Plus, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import type { TechTicket, TechTicketStatus, Priority } from '@/lib/types';
import { techTicketStatusMeta, priorityMeta } from '@/lib/status';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState } from '@/components/shared/empty-state';
import { LoadingState, ErrorState } from '@/components/shared/states';

interface FormState {
  subject: string;
  description: string;
  status: TechTicketStatus;
  priority: Priority;
  category: string;
  assigned_to: string;
}

const emptyForm: FormState = {
  subject: '',
  description: '',
  status: 'aberto',
  priority: 'normal',
  category: '',
  assigned_to: '',
};

export default function CentralTecnicaPage() {
  const [tickets, setTickets] = useState<TechTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('tech_tickets')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) setError(error.message);
    else setTickets((data ?? []) as TechTicket[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () =>
      tickets.filter((t) => {
        const q = search.toLowerCase();
        return (
          t.number.toLowerCase().includes(q) ||
          t.subject.toLowerCase().includes(q) ||
          t.category?.toLowerCase().includes(q) ||
          t.assigned_to?.toLowerCase().includes(q)
        );
      }),
    [tickets, search]
  );

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!form.subject.trim()) return;
    setSaving(true);
    const number = `CT-${Date.now().toString().slice(-6)}`;
    const { error } = await supabase.from('tech_tickets').insert({
      number,
      subject: form.subject.trim(),
      description: form.description.trim() || null,
      status: form.status,
      priority: form.priority,
      category: form.category.trim() || null,
      assigned_to: form.assigned_to.trim() || null,
    });
    setSaving(false);
    if (error) {
      toast.error('Erro ao criar chamado', { description: error.message });
      return;
    }
    toast.success('Chamado criado', { description: number });
    setDialogOpen(false);
    setForm(emptyForm);
    load();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Central Técnica"
        description="Chamados e suporte técnico interno"
        actions={
          <Button
            onClick={() => {
              setForm(emptyForm);
              setDialogOpen(true);
            }}
            className="gap-2"
          >
            <Plus className="h-4 w-4" /> Novo Chamado
          </Button>
        }
      />

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar chamados..."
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
            icon={Headphones}
            title={
              search ? 'Nenhum chamado encontrado' : 'Nenhum chamado aberto'
            }
            description={
              search
                ? 'Tente outro termo de busca.'
                : 'Abra um novo chamado técnico para começar.'
            }
            action={
              !search && (
                <Button
                  onClick={() => setDialogOpen(true)}
                  className="gap-2"
                >
                  <Plus className="h-4 w-4" /> Abrir chamado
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
                <TableHead className="text-muted-foreground">Chamado</TableHead>
                <TableHead className="text-muted-foreground">Assunto</TableHead>
                <TableHead className="hidden text-muted-foreground md:table-cell">
                  Categoria
                </TableHead>
                <TableHead className="text-muted-foreground">Status</TableHead>
                <TableHead className="hidden text-muted-foreground sm:table-cell">
                  Prioridade
                </TableHead>
                <TableHead className="hidden text-muted-foreground lg:table-cell">
                  Responsável
                </TableHead>
                <TableHead className="hidden text-muted-foreground lg:table-cell">
                  Aberto em
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((ticket) => {
                const sMeta = techTicketStatusMeta[ticket.status];
                const pMeta = priorityMeta[ticket.priority];
                return (
                  <TableRow key={ticket.id} className="border-border/40">
                    <TableCell>
                      <span className="font-mono text-xs font-medium text-primary">
                        {ticket.number}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm font-medium">
                      {ticket.subject}
                    </TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                      {ticket.category ?? '—'}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn('border font-medium', sMeta.color)}
                      >
                        {sMeta.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden text-sm sm:table-cell">
                      <span className={cn('text-xs font-medium', pMeta.color)}>
                        {pMeta.label}
                      </span>
                    </TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                      {ticket.assigned_to ?? '—'}
                    </TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                      {formatDate(ticket.created_at)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          </div>
        </Card>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Novo Chamado Técnico</DialogTitle>
            <DialogDescription>
              Registre um chamado para a central técnica interna.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="subject">Assunto *</Label>
              <Input
                id="subject"
                required
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                placeholder="Resumo do problema"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Descrição</Label>
              <Textarea
                id="description"
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                rows={3}
                placeholder="Descreva o problema em detalhes..."
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(v) =>
                    setForm({ ...form, status: v as TechTicketStatus })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(techTicketStatusMeta).map(([value, m]) => (
                      <SelectItem key={value} value={value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Prioridade</Label>
                <Select
                  value={form.priority}
                  onValueChange={(v) =>
                    setForm({ ...form, priority: v as Priority })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(priorityMeta).map(([value, m]) => (
                      <SelectItem key={value} value={value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="category">Categoria</Label>
                <Input
                  id="category"
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value })
                  }
                  placeholder="Ex: Hardware, Software..."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="assigned_to">Responsável</Label>
                <Input
                  id="assigned_to"
                  value={form.assigned_to}
                  onChange={(e) =>
                    setForm({ ...form, assigned_to: e.target.value })
                  }
                  placeholder="Técnico responsável"
                />
              </div>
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
                {saving ? 'Criando...' : 'Criar chamado'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
