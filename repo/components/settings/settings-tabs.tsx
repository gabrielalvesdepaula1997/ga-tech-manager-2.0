'use client';

import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { Landmark, ShieldCheck, Printer, DollarSign, MessageCircle, Settings2, Database, ScrollText } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import type {
  CompanySettings,
  BankData,
  WarrantySettings,
  OsTexts,
  PrintSettings,
  FinanceSettings,
  WhatsappSettings,
  PreferencesSettings,
} from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface TabProps {
  settings: CompanySettings;
  onSave: (
    updates: Partial<CompanySettings>,
    tab: string
  ) => Promise<{ error: string | null }>;
}

/* ========================= Bank Tab ========================= */
export function BankTab({ settings, onSave }: TabProps) {
  const [form, setForm] = useState<BankData>(settings.bank_data ?? {});

  useEffect(() => {
    setForm(settings.bank_data ?? {});
  }, [settings.bank_data]);

  async function handleSave() {
    const { error } = await onSave({ bank_data: form }, 'bancario');
    if (error) toast.error('Erro ao salvar', { description: error });
    else toast.success('Dados bancários salvos');
  }

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Landmark className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">Dados Bancários</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Banco" value={form.bank ?? ''} onChange={(v) => setForm({ ...form, bank: v })} />
          <FormField label="Favorecido" value={form.beneficiary ?? ''} onChange={(v) => setForm({ ...form, beneficiary: v })} />
          <FormField label="Agência" value={form.agency ?? ''} onChange={(v) => setForm({ ...form, agency: v })} />
          <FormField label="Conta" value={form.account ?? ''} onChange={(v) => setForm({ ...form, account: v })} />
        </div>
        <FormField label="Chave PIX" value={form.pix_key ?? ''} onChange={(v) => setForm({ ...form, pix_key: v })} placeholder="E-mail, telefone, CPF/CNPJ ou aleatória" />
        <p className="text-xs text-muted-foreground">
          Estrutura preparada para futuras integrações financeiras e cobrança automática.
        </p>
        <SaveButton onClick={handleSave} />
      </CardContent>
    </Card>
  );
}

/* ========================= Warranty Tab ========================= */
export function WarrantyTab({ settings, onSave }: TabProps) {
  const [form, setForm] = useState<WarrantySettings>(settings.warranty ?? {});

  useEffect(() => {
    setForm(settings.warranty ?? {});
  }, [settings.warranty]);

  async function handleSave() {
    const { error } = await onSave({ warranty: form }, 'garantias');
    if (error) toast.error('Erro ao salvar', { description: error });
    else toast.success('Configurações de garantia salvas');
  }

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader>
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">Garantias Padrão</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <NumberField label="Serviço (meses)" value={form.service_months ?? 3} onChange={(v) => setForm({ ...form, service_months: v })} />
          <NumberField label="Venda de Aparelhos (dias)" value={form.device_months ?? 90} onChange={(v) => setForm({ ...form, device_months: v })} />
          <NumberField label="Acessórios (dias)" value={form.accessory_months ?? 30} onChange={(v) => setForm({ ...form, accessory_months: v })} />
        </div>
        <p className="text-xs text-muted-foreground">
          Ao finalizar uma Ordem de Serviço ou Venda, o sistema utiliza automaticamente estas configurações.
        </p>
        <SaveButton onClick={handleSave} />
      </CardContent>
    </Card>
  );
}

/* ========================= OS Texts Tab ========================= */
export function OsTextsTab({ settings, onSave }: TabProps) {
  const [form, setForm] = useState<OsTexts>(settings.os_texts ?? {});

  useEffect(() => {
    setForm(settings.os_texts ?? {});
  }, [settings.os_texts]);

  async function handleSave() {
    const { error } = await onSave({ os_texts: form }, 'ordem_servico');
    if (error) toast.error('Erro ao salvar', { description: error });
    else toast.success('Textos da OS salvos');
  }

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader>
        <CardTitle className="text-base">Textos da Ordem de Serviço</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <TextAreaField label="Texto padrão da garantia" value={form.warranty_text ?? ''} onChange={(v) => setForm({ ...form, warranty_text: v })} />
        <TextAreaField label="Observações padrão" value={form.default_observations ?? ''} onChange={(v) => setForm({ ...form, default_observations: v })} />
        <TextAreaField label="Termo de responsabilidade" value={form.responsibility_term ?? ''} onChange={(v) => setForm({ ...form, responsibility_term: v })} />
        <TextAreaField label="Política LGPD" value={form.lgpd_policy ?? ''} onChange={(v) => setForm({ ...form, lgpd_policy: v })} />
        <Separator />
        <TextAreaField label="Mensagem: Aparelho recebido" value={form.received_message ?? ''} onChange={(v) => setForm({ ...form, received_message: v })} />
        <TextAreaField label="Mensagem: Orçamento" value={form.budget_message ?? ''} onChange={(v) => setForm({ ...form, budget_message: v })} />
        <TextAreaField label="Mensagem: Aparelho pronto" value={form.ready_message ?? ''} onChange={(v) => setForm({ ...form, ready_message: v })} />
        <TextAreaField label="Mensagem: Entrega" value={form.delivery_message ?? ''} onChange={(v) => setForm({ ...form, delivery_message: v })} />
        <p className="text-xs text-muted-foreground">
          Estes textos são utilizados automaticamente na impressão da OS e nas mensagens enviadas ao cliente.
        </p>
        <SaveButton onClick={handleSave} />
      </CardContent>
    </Card>
  );
}

/* ========================= Print Tab ========================= */
export function PrintTab({ settings, onSave }: TabProps) {
  const [form, setForm] = useState<PrintSettings>(settings.print ?? {});

  useEffect(() => {
    setForm(settings.print ?? {});
  }, [settings.print]);

  async function handleSave() {
    const { error } = await onSave({ print: form }, 'impressao');
    if (error) toast.error('Erro ao salvar', { description: error });
    else toast.success('Configurações de impressão salvas');
  }

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Printer className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">Impressão</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <ToggleRow label="Mostrar logo" checked={form.show_logo ?? true} onChange={(v) => setForm({ ...form, show_logo: v })} />
          <ToggleRow label="Mostrar QR Code" checked={form.show_qrcode ?? true} onChange={(v) => setForm({ ...form, show_qrcode: v })} />
          <ToggleRow label="Mostrar CNPJ" checked={form.show_cnpj ?? true} onChange={(v) => setForm({ ...form, show_cnpj: v })} />
          <ToggleRow label="Mostrar endereço" checked={form.show_address ?? true} onChange={(v) => setForm({ ...form, show_address: v })} />
          <ToggleRow label="Mostrar telefone" checked={form.show_phone ?? true} onChange={(v) => setForm({ ...form, show_phone: v })} />
        </div>
        <Separator />
        <div className="space-y-2">
          <Label className="text-xs">Formato de impressão</Label>
          <Select
            value={form.paper_size ?? 'a4'}
            onValueChange={(v) => setForm({ ...form, paper_size: v as PrintSettings['paper_size'] })}
          >
            <SelectTrigger className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="a4">Impressora A4</SelectItem>
              <SelectItem value="termica">Impressora Térmica</SelectItem>
              <SelectItem value="etiqueta">Etiquetas</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <TextAreaField label="Cabeçalho personalizado" value={form.custom_header ?? ''} onChange={(v) => setForm({ ...form, custom_header: v })} />
        <TextAreaField label="Rodapé personalizado" value={form.custom_footer ?? ''} onChange={(v) => setForm({ ...form, custom_footer: v })} />
        <SaveButton onClick={handleSave} />
      </CardContent>
    </Card>
  );
}

/* ========================= Finance Tab ========================= */
export function FinanceTab({ settings, onSave }: TabProps) {
  const [form, setForm] = useState<FinanceSettings>(settings.finance ?? {});

  useEffect(() => {
    setForm(settings.finance ?? {});
  }, [settings.finance]);

  async function handleSave() {
    const { error } = await onSave({ finance: form }, 'financeiro');
    if (error) toast.error('Erro ao salvar', { description: error });
    else toast.success('Configurações financeiras salvas');
  }

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader>
        <div className="flex items-center gap-2">
          <DollarSign className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">Configurações Financeiras</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="Meta mensal (R$)" value={form.monthly_goal ?? 0} onChange={(v) => setForm({ ...form, monthly_goal: v })} />
          <NumberField label="Meta anual (R$)" value={form.yearly_goal ?? 0} onChange={(v) => setForm({ ...form, yearly_goal: v })} />
          <NumberField label="Comissão padrão (%)" value={form.default_commission ?? 0} onChange={(v) => setForm({ ...form, default_commission: v })} />
          <NumberField label="Juros parcelamento (%)" value={form.installment_interest ?? 0} onChange={(v) => setForm({ ...form, installment_interest: v })} />
        </div>
        <Separator />
        <div className="grid gap-4 sm:grid-cols-3">
          <NumberField label="Taxa PIX (%)" value={form.pix_fee ?? 0} onChange={(v) => setForm({ ...form, pix_fee: v })} />
          <NumberField label="Taxa débito (%)" value={form.debit_fee ?? 0} onChange={(v) => setForm({ ...form, debit_fee: v })} />
          <NumberField label="Taxa crédito (%)" value={form.credit_fee ?? 0} onChange={(v) => setForm({ ...form, credit_fee: v })} />
        </div>
        <Separator />
        <div className="grid gap-3 sm:grid-cols-2">
          <ToggleRow label="PIX" checked={form.enable_pix ?? true} onChange={(v) => setForm({ ...form, enable_pix: v })} />
          <ToggleRow label="Dinheiro" checked={form.enable_cash ?? true} onChange={(v) => setForm({ ...form, enable_cash: v })} />
          <ToggleRow label="Cartão" checked={form.enable_card ?? true} onChange={(v) => setForm({ ...form, enable_card: v })} />
          <ToggleRow label="Transferência" checked={form.enable_transfer ?? true} onChange={(v) => setForm({ ...form, enable_transfer: v })} />
          <ToggleRow label="Boleto" checked={form.enable_boleto ?? false} onChange={(v) => setForm({ ...form, enable_boleto: v })} />
        </div>
        <SaveButton onClick={handleSave} />
      </CardContent>
    </Card>
  );
}

/* ========================= WhatsApp Tab ========================= */
export function WhatsappTab({ settings, onSave }: TabProps) {
  const [form, setForm] = useState<WhatsappSettings>(settings.whatsapp ?? {});

  useEffect(() => {
    setForm(settings.whatsapp ?? {});
  }, [settings.whatsapp]);

  async function handleSave() {
    const { error } = await onSave({ whatsapp: form }, 'whatsapp');
    if (error) toast.error('Erro ao salvar', { description: error });
    else toast.success('Configurações do WhatsApp salvas');
  }

  const templateFields: { key: keyof NonNullable<WhatsappSettings['templates']>; label: string }[] = [
    { key: 'received', label: 'Recebimento' },
    { key: 'diagnosis', label: 'Diagnóstico' },
    { key: 'approval', label: 'Aprovação' },
    { key: 'awaiting_part', label: 'Aguardando peça' },
    { key: 'service_started', label: 'Serviço iniciado' },
    { key: 'service_completed', label: 'Serviço concluído' },
    { key: 'ready', label: 'Aparelho pronto' },
    { key: 'delivery', label: 'Entrega' },
    { key: 'warranty', label: 'Garantia' },
  ];

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader>
        <div className="flex items-center gap-2">
          <MessageCircle className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">WhatsApp</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <FormField label="Número principal" value={form.primary_number ?? ''} onChange={(v) => setForm({ ...form, primary_number: v })} placeholder="(00) 00000-0000" />
        <Separator />
        <p className="text-sm font-medium text-foreground">Mensagens automáticas</p>
        <div className="space-y-3">
          {templateFields.map(({ key, label }) => (
            <div key={key} className="space-y-1.5">
              <Label className="text-xs">{label}</Label>
              <Textarea
                value={form.templates?.[key] ?? ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    templates: { ...form.templates, [key]: e.target.value },
                  })
                }
                rows={2}
                className="text-sm"
                placeholder={`Mensagem de ${label.toLowerCase()}...`}
              />
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Estrutura preparada para integração futura com WhatsApp Business API.
        </p>
        <SaveButton onClick={handleSave} />
      </CardContent>
    </Card>
  );
}

/* ========================= Preferences Tab ========================= */
export function PreferencesTab({ settings, onSave }: TabProps) {
  const [form, setForm] = useState<PreferencesSettings>(settings.preferences ?? {});

  useEffect(() => {
    setForm(settings.preferences ?? {});
  }, [settings.preferences]);

  async function handleSave() {
    const { error } = await onSave({ preferences: form }, 'preferencias');
    if (error) toast.error('Erro ao salvar', { description: error });
    else toast.success('Preferências do sistema salvas');
  }

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Settings2 className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">Preferências do Sistema</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label className="text-xs">Tema</Label>
            <Select value={form.theme ?? 'dark'} onValueChange={(v) => setForm({ ...form, theme: v as PreferencesSettings['theme'] })}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="dark">Escuro</SelectItem>
                <SelectItem value="light">Claro</SelectItem>
                <SelectItem value="system">Sistema</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <FormField label="Idioma" value={form.language ?? 'pt-BR'} onChange={(v) => setForm({ ...form, language: v })} />
          <FormField label="Fuso horário" value={form.timezone ?? 'America/Sao_Paulo'} onChange={(v) => setForm({ ...form, timezone: v })} />
          <FormField label="Formato da moeda" value={form.currency_format ?? 'BRL'} onChange={(v) => setForm({ ...form, currency_format: v })} />
          <FormField label="Formato da data" value={form.date_format ?? 'dd/MM/yyyy'} onChange={(v) => setForm({ ...form, date_format: v })} />
        </div>
        <Separator />
        <div className="grid gap-4 sm:grid-cols-3">
          <NumberField label="Nº inicial da OS" value={form.os_start_number ?? 1} onChange={(v) => setForm({ ...form, os_start_number: v })} />
          <NumberField label="Nº inicial das vendas" value={form.sale_start_number ?? 1} onChange={(v) => setForm({ ...form, sale_start_number: v })} />
          <NumberField label="Nº inicial das etiquetas" value={form.label_start_number ?? 1} onChange={(v) => setForm({ ...form, label_start_number: v })} />
        </div>
        <Separator />
        <div className="grid gap-4 sm:grid-cols-3">
          <NumberField label="Garantia padrão (dias)" value={form.default_warranty_days ?? 90} onChange={(v) => setForm({ ...form, default_warranty_days: v })} />
          <NumberField label="Prazo de orçamento (dias)" value={form.default_budget_days ?? 7} onChange={(v) => setForm({ ...form, default_budget_days: v })} />
          <NumberField label="Prazo de entrega (dias)" value={form.default_delivery_days ?? 3} onChange={(v) => setForm({ ...form, default_delivery_days: v })} />
        </div>
        <NumberField label="Máx. tentativas de contato" value={form.max_contact_attempts ?? 3} onChange={(v) => setForm({ ...form, max_contact_attempts: v })} />
        <SaveButton onClick={handleSave} />
      </CardContent>
    </Card>
  );
}

/* ========================= Backup Tab ========================= */
export function BackupTab({ settings, onSave }: TabProps) {
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [backupHistory, setBackupHistory] = useState(settings.backup_history ?? []);

  useEffect(() => {
    setBackupHistory(settings.backup_history ?? []);
  }, [settings.backup_history]);

  async function handleExport() {
    setExporting(true);
    const exportData = JSON.stringify(settings, null, 2);
    const blob = new Blob([exportData], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-config-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);

    const entry = {
      timestamp: new Date().toISOString(),
      type: 'export' as const,
      status: 'success' as const,
      size: `${(exportData.length / 1024).toFixed(1)} KB`,
    };
    const newHistory = [entry, ...backupHistory].slice(0, 50);
    setBackupHistory(newHistory);
    await onSave({ backup_history: newHistory }, 'backup');
    setExporting(false);
    toast.success('Configurações exportadas');
  }

  async function handleImport(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setImporting(true);
    const text = await file.text();
    try {
      const imported = JSON.parse(text);
      const { id, owner_id, created_at, updated_at, ...rest } = imported;
      void id; void owner_id; void created_at; void updated_at;
      const entry = {
        timestamp: new Date().toISOString(),
        type: 'import' as const,
        status: 'success' as const,
        size: `${(file.size / 1024).toFixed(1)} KB`,
      };
      const newHistory = [entry, ...backupHistory].slice(0, 50);
      setBackupHistory(newHistory);
      await onSave({ ...rest, backup_history: newHistory }, 'backup');
      toast.success('Configurações importadas');
    } catch {
      toast.error('Arquivo inválido', { description: 'O arquivo não é um backup válido.' });
    }
    setImporting(false);
  }

  async function handleManualBackup() {
    const entry = {
      timestamp: new Date().toISOString(),
      type: 'manual' as const,
      status: 'success' as const,
      size: '—',
    };
    const newHistory = [entry, ...backupHistory].slice(0, 50);
    setBackupHistory(newHistory);
    await onSave({ backup_history: newHistory }, 'backup');
    toast.success('Backup manual registrado');
  }

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">Backup e Restauração</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Button variant="outline" onClick={handleExport} disabled={exporting} className="gap-2">
            {exporting ? 'Exportando...' : 'Exportar configurações'}
          </Button>
          <Button variant="outline" onClick={handleManualBackup} className="gap-2">
            Backup manual
          </Button>
          <div>
            <input
              type="file"
              accept="application/json"
              onChange={handleImport}
              className="hidden"
              id="import-config"
            />
            <Button
              variant="outline"
              disabled={importing}
              className="w-full gap-2"
              onClick={() => document.getElementById('import-config')?.click()}
            >
              {importing ? 'Importando...' : 'Importar configurações'}
            </Button>
          </div>
        </div>
        <Separator />
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Histórico de backups</p>
          {backupHistory.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum backup registrado.</p>
          ) : (
            <div className="space-y-1">
              {backupHistory.map((entry, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-lg border border-border/40 bg-background/30 px-3 py-2 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">
                      {entry.type === 'export' ? 'Exportação' : entry.type === 'import' ? 'Importação' : 'Backup manual'}
                    </span>
                    <span className="text-xs text-muted-foreground/70">
                      {entry.timestamp ? new Date(entry.timestamp).toLocaleString('pt-BR') : ''}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground/70">{entry.size ?? '—'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/* ========================= Audit Tab ========================= */
interface AuditTabProps {
  ownerId: string;
}

export function AuditTab({ ownerId }: AuditTabProps) {
  const [logs, setLogs] = useState<SettingsAuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('settings_audit_log')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      setLogs((data ?? []) as SettingsAuditLogEntry[]);
      setLoading(false);
    }
    load();
  }, [ownerId]);

  return (
    <Card className="border-border/60 bg-card/40">
      <CardHeader>
        <div className="flex items-center gap-2">
          <ScrollText className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">Auditoria de Configurações</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground">Carregando...</p>
        ) : logs.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma alteração registrada.</p>
        ) : (
          <div className="space-y-2">
            {logs.map((log) => (
              <div
                key={log.id}
                className="flex items-start justify-between rounded-lg border border-border/40 bg-background/30 px-3 py-2.5 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px]">{log.tab}</Badge>
                    <span className="font-medium">{log.field}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{log.user_email ?? '—'}</span>
                    <span>·</span>
                    <span>{new Date(log.created_at).toLocaleString('pt-BR')}</span>
                  </div>
                </div>
                <div className="ml-3 max-w-[40%] text-right text-xs">
                  {log.old_value && (
                    <p className="truncate text-muted-foreground/60 line-through">
                      {log.old_value}
                    </p>
                  )}
                  {log.new_value && (
                    <p className="truncate text-foreground">{log.new_value}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* ========================= Shared helpers ========================= */
interface SettingsAuditLogEntry {
  id: string;
  tab: string;
  field: string;
  old_value: string | null;
  new_value: string | null;
  user_email: string | null;
  created_at: string;
}

function FormField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="space-y-2">
      <Label className="text-xs">{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-9" />
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-2">
      <Label className="text-xs">{label}</Label>
      <Input
        type="number"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-9"
      />
    </div>
  );
}

function TextAreaField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-2">
      <Label className="text-xs">{label}</Label>
      <Textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} className="text-sm" />
    </div>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-border/40 bg-background/30 px-3 py-2.5">
      <span className="text-sm">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

function SaveButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="flex justify-end">
      <Button onClick={onClick} size="sm" className="gap-2">
        Salvar
      </Button>
    </div>
  );
}
