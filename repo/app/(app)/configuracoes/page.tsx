'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import {
  Building2,
  Landmark,
  ShieldCheck,
  FileText,
  Printer,
  DollarSign,
  MessageCircle,
  Settings2,
  Database,
  ScrollText,
  Save,
  CheckCircle2,
  XCircle,
  Clock,
  Mail,
  Bell,
  Shield,
  LogOut,
} from 'lucide-react';
import { useAuth } from '@/lib/context/auth-context';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LoadingState, ErrorState } from '@/components/shared/states';
import { Forbidden } from '@/components/shared/forbidden';
import { initials } from '@/lib/format';
import { useSettings } from '@/hooks/use-settings';
import type { CompanySettings } from '@/lib/types';
import { CompanyTab } from '@/components/settings/company-tab';
import {
  BankTab,
  WarrantyTab,
  OsTextsTab,
  PrintTab,
  FinanceTab,
  WhatsappTab,
  PreferencesTab,
  BackupTab,
  AuditTab,
} from '@/components/settings/settings-tabs';

export default function ConfiguracoesPage() {
  const { user, isOwner, signOut } = useAuth();
  const router = useRouter();
  const { settings, loading, save } = useSettings();
  const [notifEmail, setNotifEmail] = useState(true);
  const [notifPush, setNotifPush] = useState(false);
  const [notifLowStock, setNotifLowStock] = useState(true);

  const userName = user?.email?.split('@')[0] ?? 'Usuario';
  const displayName =
    userName.charAt(0).toUpperCase() + userName.slice(1).replace(/[._]/g, ' ');

  async function handleSignOut() {
    await signOut();
    router.replace('/');
  }

  if (!isOwner) {
    return <Forbidden />;
  }

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Configurações Gerais"
        description="Centralize todas as configuracoes do sistema"
      />

      {settings && <SettingsSummary settings={settings} />}

      {settings ? (
        <Tabs defaultValue="empresa">
          <TabsList className="bg-card/40">
            <TabsTrigger value="empresa" className="gap-1.5">
              <Building2 className="h-4 w-4" /> Empresa
            </TabsTrigger>
            <TabsTrigger value="bancario" className="gap-1.5">
              <Landmark className="h-4 w-4" /> Bancario
            </TabsTrigger>
            <TabsTrigger value="garantias" className="gap-1.5">
              <ShieldCheck className="h-4 w-4" /> Garantias
            </TabsTrigger>
            <TabsTrigger value="os" className="gap-1.5">
              <FileText className="h-4 w-4" /> Ordem de Servico
            </TabsTrigger>
            <TabsTrigger value="impressao" className="gap-1.5">
              <Printer className="h-4 w-4" /> Impressao
            </TabsTrigger>
            <TabsTrigger value="financeiro" className="gap-1.5">
              <DollarSign className="h-4 w-4" /> Financeiro
            </TabsTrigger>
            <TabsTrigger value="whatsapp" className="gap-1.5">
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </TabsTrigger>
            <TabsTrigger value="preferencias" className="gap-1.5">
              <Settings2 className="h-4 w-4" /> Preferencias
            </TabsTrigger>
            <TabsTrigger value="backup" className="gap-1.5">
              <Database className="h-4 w-4" /> Backup
            </TabsTrigger>
            <TabsTrigger value="auditoria" className="gap-1.5">
              <ScrollText className="h-4 w-4" /> Auditoria
            </TabsTrigger>
          </TabsList>

          <TabsContent value="empresa" className="mt-4">
            <CompanyTab settings={settings} onSave={save} />
          </TabsContent>

          <TabsContent value="bancario" className="mt-4">
            <BankTab settings={settings} onSave={save} />
          </TabsContent>

          <TabsContent value="garantias" className="mt-4">
            <WarrantyTab settings={settings} onSave={save} />
          </TabsContent>

          <TabsContent value="os" className="mt-4">
            <OsTextsTab settings={settings} onSave={save} />
          </TabsContent>

          <TabsContent value="impressao" className="mt-4">
            <PrintTab settings={settings} onSave={save} />
          </TabsContent>

          <TabsContent value="financeiro" className="mt-4">
            <FinanceTab settings={settings} onSave={save} />
          </TabsContent>

          <TabsContent value="whatsapp" className="mt-4">
            <WhatsappTab settings={settings} onSave={save} />
          </TabsContent>

          <TabsContent value="preferencias" className="mt-4">
            <PreferencesTab settings={settings} onSave={save} />
          </TabsContent>

          <TabsContent value="backup" className="mt-4">
            <BackupTab settings={settings} onSave={save} />
          </TabsContent>

          <TabsContent value="auditoria" className="mt-4">
            <AuditTab ownerId={settings.owner_id} />
          </TabsContent>
        </Tabs>
      ) : (
        <ErrorState message="Nao foi possivel carregar as configuracoes." />
      )}

      {/* Profile section */}
      <Card className="border-border/60 bg-card/40">
        <CardHeader>
          <CardTitle className="text-base">Informacoes do Perfil</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16 border border-border">
              <AvatarFallback className="bg-primary/15 text-lg font-semibold text-primary">
                {initials(displayName)}
              </AvatarFallback>
            </Avatar>
            <div>
              <p className="font-medium">{displayName}</p>
              <p className="text-sm text-muted-foreground">{user?.email}</p>
            </div>
          </div>
          <Separator />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">Nome</Label>
              <Input id="name" defaultValue={displayName} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <Input id="email" defaultValue={user?.email ?? ''} disabled />
            </div>
          </div>
          <Button className="gap-2">
            <Save className="h-4 w-4" /> Salvar alteracoes
          </Button>
        </CardContent>
      </Card>

      {/* Notifications */}
      <Card className="border-border/60 bg-card/40">
        <CardHeader>
          <CardTitle className="text-base">Preferencias de Notificacao</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1">
          <NotifRow
            icon={Mail}
            title="Notificacoes por e-mail"
            description="Receba atualizacoes importantes por e-mail"
            checked={notifEmail}
            onChange={setNotifEmail}
          />
          <Separator />
          <NotifRow
            icon={Bell}
            title="Notificacoes no sistema"
            description="Exibir notificacoes em tempo real no painel"
            checked={notifPush}
            onChange={setNotifPush}
          />
          <Separator />
          <NotifRow
            icon={Shield}
            title="Alertas de estoque baixo"
            description="Avisar quando itens atingirem o estoque minimo"
            checked={notifLowStock}
            onChange={setNotifLowStock}
          />
        </CardContent>
      </Card>

      {/* Account / Security */}
      <Card className="border-border/60 bg-card/40">
        <CardHeader>
          <CardTitle className="text-base">Conta e Seguranca</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border border-border/60 bg-background/40 p-4">
            <p className="text-sm font-medium">Sessao ativa</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Voce esta conectado como {user?.email}
            </p>
          </div>
          <Button
            variant="outline"
            onClick={handleSignOut}
            className="gap-2 text-destructive hover:text-destructive"
          >
            <LogOut className="h-4 w-4" /> Encerrar sessao
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function SettingsSummary({ settings }: { settings: CompanySettings }) {
  const companyConfigured = settings.company_name.trim().length > 0;
  const logoConfigured = Boolean(settings.logo_url);
  const warrantyDefault = settings.warranty?.service_months ?? 0;
  const monthlyGoal = settings.finance?.monthly_goal ?? 0;
  const whatsappNumber = settings.whatsapp_number || settings.whatsapp?.primary_number || '';
  const lastUpdate = settings.updated_at;

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <SummaryItem
        icon={companyConfigured ? CheckCircle2 : XCircle}
        label="Empresa"
        value={companyConfigured ? settings.company_name : 'Nao cadastrada'}
        positive={companyConfigured}
      />
      <SummaryItem
        icon={logoConfigured ? CheckCircle2 : XCircle}
        label="Logo"
        value={logoConfigured ? 'Cadastrada' : 'Nao cadastrada'}
        positive={logoConfigured}
      />
      <SummaryItem
        icon={ShieldCheck}
        label="Garantia padrao"
        value={warrantyDefault > 0 ? `${warrantyDefault} meses` : 'Nao configurada'}
        positive={warrantyDefault > 0}
      />
      <SummaryItem
        icon={DollarSign}
        label="Meta mensal"
        value={monthlyGoal > 0 ? formatBRL(monthlyGoal) : 'Nao definida'}
        positive={monthlyGoal > 0}
      />
      <SummaryItem
        icon={MessageCircle}
        label="WhatsApp"
        value={whatsappNumber || 'Nao cadastrado'}
        positive={Boolean(whatsappNumber)}
      />
      <SummaryItem
        icon={Clock}
        label="Ultima alteracao"
        value={new Date(lastUpdate).toLocaleDateString('pt-BR')}
        positive
      />
    </div>
  );
}

function SummaryItem({
  icon: Icon,
  label,
  value,
  positive,
}: {
  icon: typeof CheckCircle2;
  label: string;
  value: string;
  positive: boolean;
}) {
  return (
    <Card className="border-border/60 bg-card/40 p-4">
      <div className="flex items-start gap-3">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
            positive ? 'bg-success/10 text-success' : 'bg-muted/50 text-muted-foreground'
          }`}
        >
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="truncate text-sm font-medium">{value}</p>
        </div>
      </div>
    </Card>
  );
}

function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function NotifRow({
  icon: Icon,
  title,
  description,
  checked,
  onChange,
}: {
  icon: typeof Bell;
  title: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted/50">
          <Icon className="h-4 w-4 text-muted-foreground" />
        </div>
        <div>
          <p className="text-sm font-medium">{title}</p>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
