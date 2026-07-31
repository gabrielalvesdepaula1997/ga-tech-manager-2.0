'use client';

import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import {
  Database,
  Download,
  Upload,
  Trash2,
  Loader2,
  FileJson,
  ShieldCheck,
  Calendar,
  HardDrive,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/lib/context/auth-context';
import type { BackupRecord } from '@/lib/types';
import { formatDateTime } from '@/lib/format';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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

const backupTables = [
  'clients',
  'devices',
  'service_orders',
  'service_order_photos',
  'service_order_checklists',
  'service_order_history',
  'os_parts_reservations',
  'os_signatures',
  'inventory_items',
  'inventory_movements',
  'transactions',
  'suppliers',
  'devices_for_sale',
  'device_checklist',
  'device_photos',
  'sales',
  'sale_items',
  'purchases',
  'purchase_items',
  'checklist_templates',
];

function formatBytesLocal(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function BackupPage() {
  const { user } = useAuth();
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [importData, setImportData] = useState<string>('');
  const [importDialogOpen, setImportDialogOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('backup_history')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) setError(error.message);
    else setBackups((data ?? []) as BackupRecord[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleBackup() {
    setCreating(true);
    try {
      const allData: Record<string, unknown[]> = {};
      let totalRecords = 0;

      for (const table of backupTables) {
        const { data, error } = await supabase.from(table).select('*');
        if (error) {
          console.error(`Erro ao exportar ${table}:`, error.message);
          continue;
        }
        if (data && data.length > 0) {
          allData[table] = data;
          totalRecords += data.length;
        }
      }

      const jsonStr = JSON.stringify(
        {
          metadata: {
            app: 'G.A Tech Manager',
            version: '1.0',
            exported_at: new Date().toISOString(),
            exported_by: user?.email ?? 'unknown',
            table_count: Object.keys(allData).length,
            record_count: totalRecords,
          },
          data: allData,
        },
        null,
        2
      );

      const blob = new Blob([jsonStr], { type: 'application/json' });
      const fileName = `ga-tech-backup-${new Date().toISOString().slice(0, 19).replace(/[:.]/g, '-')}.json`;
      const fileSize = blob.size;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      const { error: logErr } = await supabase.from('backup_history').insert({
        backup_type: 'manual',
        format: 'json',
        file_name: fileName,
        file_size: fileSize,
        record_count: totalRecords,
        status: 'sucesso',
        notes: `Backup manual — ${Object.keys(allData).length} tabelas`,
      });

      if (logErr) console.error('Erro ao registrar backup:', logErr.message);

      toast.success('Backup criado', {
        description: `${totalRecords} registros · ${formatBytesLocal(fileSize)}`,
      });
      logAudit({
        action: 'backup_create',
        module: 'backup',
        entity_type: 'backup',
        description: `Backup manual: ${totalRecords} registros`,
        user_id: user?.id,
        user_email: user?.email,
      });
      load();
    } catch (err) {
      toast.error('Erro ao criar backup', {
        description: err instanceof Error ? err.message : 'Erro desconhecido',
      });
      await supabase.from('backup_history').insert({
        backup_type: 'manual',
        format: 'json',
        status: 'falha',
        notes: 'Erro durante exportação',
      });
      load();
    }
    setCreating(false);
  }

  async function handleImport() {
    if (!importData.trim()) {
      toast.error('Cole o conteúdo do backup JSON');
      return;
    }
    setImporting(true);
    try {
      const parsed = JSON.parse(importData);
      const data = parsed.data ?? parsed;
      let totalImported = 0;

      for (const table of backupTables) {
        if (data[table] && Array.isArray(data[table])) {
          const { error } = await supabase.from(table).upsert(data[table], {
            onConflict: 'id',
            ignoreDuplicates: false,
          });
          if (error) {
            console.error(`Erro ao importar ${table}:`, error.message);
          } else {
            totalImported += data[table].length;
          }
        }
      }

      toast.success('Importação concluída', {
        description: `${totalImported} registros processados`,
      });
      logAudit({
        action: 'backup_import',
        module: 'backup',
        entity_type: 'backup',
        description: `Importação: ${totalImported} registros`,
        user_id: user?.id,
        user_email: user?.email,
      });

      await supabase.from('backup_history').insert({
        backup_type: 'manual',
        format: 'json',
        status: 'sucesso',
        record_count: totalImported,
        notes: 'Importação de backup JSON',
      });

      setImportData('');
      setImportDialogOpen(false);
      load();
    } catch (err) {
      toast.error('Erro ao importar', {
        description: 'Verifique se o JSON é válido',
      });
    }
    setImporting(false);
  }

  async function handleDelete() {
    if (!deleteId) return;
    const { error } = await supabase.from('backup_history').delete().eq('id', deleteId);
    if (error) toast.error('Erro ao excluir', { description: error.message });
    else toast.success('Registro excluído');
    setDeleteId(null);
    load();
  }

  const totalSize = backups.reduce((sum, b) => sum + (b.file_size ?? 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Backup & Restauração"
        description="Gerencie backups do sistema e importe dados"
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setImportDialogOpen(true)}
              className="gap-2"
            >
              <Upload className="h-4 w-4" /> Importar
            </Button>
            <Button onClick={handleBackup} disabled={creating} className="gap-2">
              {creating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {creating ? 'Criando...' : 'Backup Manual'}
            </Button>
          </div>
        }
      />

      {/* Info cards */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-success" />
            <p className="text-xs text-muted-foreground">Total de Backups</p>
          </div>
          <p className="mt-1 text-lg font-semibold">{backups.length}</p>
        </Card>
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-info" />
            <p className="text-xs text-muted-foreground">Tamanho Total</p>
          </div>
          <p className="mt-1 text-lg font-semibold">{formatBytesLocal(totalSize)}</p>
        </Card>
        <Card className="border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" />
            <p className="text-xs text-muted-foreground">Último Backup</p>
          </div>
          <p className="mt-1 text-sm font-medium">
            {backups[0] ? formatDateTime(backups[0].created_at) : '—'}
          </p>
        </Card>
      </div>

      {/* History table */}
      {error ? (
        <ErrorState message={error} />
      ) : loading ? (
        <LoadingState />
      ) : backups.length === 0 ? (
        <Card className="border-border/60 bg-card/40">
          <EmptyState
            icon={Database}
            title="Nenhum backup registrado"
            description="Crie seu primeiro backup para proteger seus dados."
            action={
              <Button onClick={handleBackup} className="gap-2">
                <Download className="h-4 w-4" /> Criar Backup
              </Button>
            }
          />
        </Card>
      ) : (
        <Card className="border-border/60 bg-card/40 p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data/Hora</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead className="hidden sm:table-cell">Arquivo</TableHead>
                  <TableHead className="text-right">Registros</TableHead>
                  <TableHead className="text-right">Tamanho</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[40px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {backups.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="text-sm">{formatDateTime(b.created_at)}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-normal">
                        {b.backup_type === 'manual' ? 'Manual' : 'Automático'}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell text-sm text-muted-foreground">
                      <div className="flex items-center gap-1.5">
                        <FileJson className="h-3.5 w-3.5" />
                        {b.file_name ?? '—'}
                      </div>
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {b.record_count ?? '—'}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {b.file_size ? formatBytesLocal(b.file_size) : '—'}
                    </TableCell>
                    <TableCell>
                      {b.status === 'sucesso' ? (
                        <Badge className="border-success/30 bg-success/15 text-success">
                          <CheckCircle2 className="mr-1 h-3 w-3" /> Sucesso
                        </Badge>
                      ) : (
                        <Badge className="border-destructive/30 bg-destructive/15 text-destructive">
                          <XCircle className="mr-1 h-3 w-3" /> Falha
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => setDeleteId(b.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {/* Import Dialog */}
      <AlertDialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
        <AlertDialogContent className="max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Importar Backup JSON</AlertDialogTitle>
            <AlertDialogDescription>
              Cole o conteúdo do arquivo de backup JSON para restaurar os dados.
              Os registros existentes com o mesmo ID serão atualizados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <textarea
            className="h-40 w-full rounded-lg border border-border/60 bg-background/40 p-3 text-sm font-mono"
            placeholder='{"data": {"clients": [...]}}'
            value={importData}
            onChange={(e) => setImportData(e.target.value)}
          />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleImport();
              }}
              disabled={importing || !importData.trim()}
            >
              {importing ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Upload className="mr-2 h-4 w-4" />
              )}
              {importing ? 'Importando...' : 'Importar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir registro de backup?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove o registro do histórico. O arquivo exportado não é afetado.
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
