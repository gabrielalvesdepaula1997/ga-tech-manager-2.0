'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Plus,
  Trash2,
  ListChecks,
  Loader2,
  CheckCircle2,
  XCircle,
  HelpCircle,
  FileText,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import type { ServiceOrderChecklist, ChecklistItemStatus, ChecklistTemplate } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface ChecklistProps {
  orderId: string;
}

const defaultItems = [
  'Tela', 'Touch', 'Display', 'True Tone', 'Face ID', 'Touch ID', 'Biometria',
  'Wi-Fi', 'Bluetooth', 'Rede', '4G/5G', 'GPS', 'NFC', 'Microfone', 'Alto Falante',
  'Auricular', 'Câmera Frontal', 'Câmera Traseira', 'Flash', 'Sensor Proximidade',
  'Sensor Luminosidade', 'Vibração', 'Botões Laterais', 'Power', 'Volume',
  'Carregamento', 'Carga Rápida', 'Alto consumo', 'Bateria', 'Leitor SIM', 'Cartão SD',
];

const statusConfig: Record<ChecklistItemStatus, { label: string; icon: typeof CheckCircle2; color: string; dot: string }> = {
  funcionando: { label: 'Funcionando', icon: CheckCircle2, color: 'text-success', dot: 'bg-success' },
  nao_funcionando: { label: 'Não Funcionando', icon: XCircle, color: 'text-destructive', dot: 'bg-destructive' },
  nao_testado: { label: 'Não Testado', icon: HelpCircle, color: 'text-muted-foreground', dot: 'bg-muted-foreground' },
};

export function Checklist({ orderId }: ChecklistProps) {
  const [items, setItems] = useState<ServiceOrderChecklist[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [newLabel, setNewLabel] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [adding, setAdding] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [itemsRes, templatesRes] = await Promise.all([
      supabase
        .from('service_order_checklists')
        .select('*')
        .eq('service_order_id', orderId)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('checklist_templates')
        .select('*')
        .order('name'),
    ]);
    if (itemsRes.data) setItems(itemsRes.data as ServiceOrderChecklist[]);
    if (templatesRes.data) setTemplates(templatesRes.data as ChecklistTemplate[]);
    setLoading(false);
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  async function updateStatus(item: ServiceOrderChecklist, status: ChecklistItemStatus) {
    setItems((prev) =>
      prev.map((i) =>
        i.id === item.id ? { ...i, item_status: status, done: status === 'funcionando' } : i
      )
    );
    const { error } = await supabase
      .from('service_order_checklists')
      .update({ item_status: status, done: status === 'funcionando' })
      .eq('id', item.id);
    if (error) {
      toast.error('Erro ao atualizar item', { description: error.message });
      load();
    }
  }

  async function updateObservation(item: ServiceOrderChecklist, observation: string) {
    const { error } = await supabase
      .from('service_order_checklists')
      .update({ observation })
      .eq('id', item.id);
    if (error) toast.error('Erro ao salvar observação', { description: error.message });
  }

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    if (!newLabel.trim()) return;
    setAdding(true);
    const { error } = await supabase
      .from('service_order_checklists')
      .insert({
        service_order_id: orderId,
        label: newLabel.trim(),
        category: newCategory.trim() || null,
        sort_order: items.length,
        item_status: 'nao_testado',
      });
    setAdding(false);
    if (error) {
      toast.error('Erro ao adicionar item', { description: error.message });
      return;
    }
    setNewLabel('');
    setNewCategory('');
    load();
    toast.success('Item adicionado');
  }

  async function deleteItem(id: string) {
    const { error } = await supabase
      .from('service_order_checklists')
      .delete()
      .eq('id', id);
    if (error) {
      toast.error('Erro ao remover', { description: error.message });
      return;
    }
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  async function applyTemplate(template: ChecklistTemplate) {
    const rows = template.items.map((label, idx) => ({
      service_order_id: orderId,
      label,
      category: template.manufacturer ?? null,
      sort_order: items.length + idx,
      item_status: 'nao_testado' as ChecklistItemStatus,
    }));
    const { error } = await supabase.from('service_order_checklists').insert(rows);
    if (error) {
      toast.error('Erro ao aplicar template', { description: error.message });
      return;
    }
    toast.success(`Template "${template.name}" aplicado`);
    logAudit({
      action: 'checklist_template_apply',
      module: 'ordens',
      description: `Template "${template.name}" aplicado à OS`,
    });
    load();
  }

  async function applyDefaultItems() {
    const rows = defaultItems.map((label, idx) => ({
      service_order_id: orderId,
      label,
      sort_order: items.length + idx,
      item_status: 'nao_testado' as ChecklistItemStatus,
    }));
    const { error } = await supabase.from('service_order_checklists').insert(rows);
    if (error) {
      toast.error('Erro ao adicionar itens', { description: error.message });
      return;
    }
    toast.success('Checklist padrão aplicado');
    logAudit({
      action: 'checklist_default_apply',
      module: 'ordens',
      description: 'Checklist padrão aplicado à OS',
    });
    load();
  }

  const doneCount = items.filter((i) => i.item_status === 'funcionando').length;
  const notWorkingCount = items.filter((i) => i.item_status === 'nao_funcionando').length;
  const progress = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

  const grouped = items.reduce(
    (acc, item) => {
      const key = item.category ?? 'Geral';
      if (!acc[key]) acc[key] = [];
      acc[key].push(item);
      return acc;
    },
    {} as Record<string, ServiceOrderChecklist[]>
  );

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div className="flex items-center gap-2">
          <ListChecks className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">Checklist Técnico</CardTitle>
        </div>
        {items.length > 0 && (
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="font-mono text-xs">
              {doneCount}/{items.length} · {progress}%
            </Badge>
            {notWorkingCount > 0 && (
              <Badge variant="outline" className="text-xs text-destructive">
                {notWorkingCount} com defeito
              </Badge>
            )}
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Template actions */}
        {items.length === 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={applyDefaultItems} className="gap-2">
                <FileText className="h-3.5 w-3.5" /> Checklist Padrão
              </Button>
              {templates.map((t) => (
                <Button
                  key={t.id}
                  variant="outline"
                  size="sm"
                  onClick={() => applyTemplate(t)}
                  className="gap-2"
                >
                  <FileText className="h-3.5 w-3.5" /> {t.name}
                </Button>
              ))}
            </div>
          </div>
        )}

        {/* Add form */}
        <form onSubmit={addItem} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1.5">
            <Input
              placeholder="Novo item de checklist..."
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              className="h-9"
            />
          </div>
          <div className="w-full sm:w-40">
            <Input
              placeholder="Categoria (opcional)"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="h-9"
            />
          </div>
          <Button type="submit" size="sm" disabled={adding || !newLabel.trim()} className="gap-2">
            {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Adicionar
          </Button>
        </form>

        {/* Progress bar */}
        {items.length > 0 && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-success transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {/* Items */}
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Carregando...
          </div>
        ) : items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhum item no checklist. Aplique um template ou adicione itens manualmente.
          </p>
        ) : (
          <div className="space-y-4">
            {Object.entries(grouped).map(([category, catItems]) => (
              <div key={category} className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {category}
                </p>
                <div className="space-y-1">
                  {catItems.map((item) => {
                    const cfg = statusConfig[item.item_status ?? 'nao_testado'];
                    const Icon = cfg.icon;
                    const isExpanded = expandedId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="group rounded-lg border border-border/40 bg-background/30 transition-colors hover:border-border/80"
                      >
                        <div className="flex items-center gap-2 px-3 py-2.5">
                          <button
                            onClick={() => setExpandedId(isExpanded ? null : item.id)}
                            className="flex-1 text-left text-sm text-foreground"
                          >
                            {item.label}
                          </button>
                          <Icon className={cn('h-4 w-4 shrink-0', cfg.color)} />
                          <Select
                            value={item.item_status ?? 'nao_testado'}
                            onValueChange={(v) => updateStatus(item, v as ChecklistItemStatus)}
                          >
                            <SelectTrigger className="h-8 w-[140px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="funcionando">Funcionando</SelectItem>
                              <SelectItem value="nao_funcionando">Não Funcionando</SelectItem>
                              <SelectItem value="nao_testado">Não Testado</SelectItem>
                            </SelectContent>
                          </Select>
                          <button
                            onClick={() => deleteItem(item.id)}
                            className="text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {isExpanded && (
                          <div className="border-t border-border/40 px-3 py-2">
                            <Textarea
                              placeholder="Observação sobre este item..."
                              defaultValue={item.observation ?? ''}
                              onBlur={(e) => updateObservation(item, e.target.value)}
                              rows={2}
                              className="text-sm"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
