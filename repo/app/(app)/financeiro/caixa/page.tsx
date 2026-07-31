'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import {
  Wallet,
  Plus,
  Minus,
  ArrowDownToLine,
  ArrowUpFromLine,
  Lock,
  Unlock,
  Loader2,
  Printer,
  TrendingUp,
  TrendingDown,
  DollarSign,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/lib/context/auth-context';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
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
import type { CashRegister, CashMovement, CashMovementType } from '@/lib/types';

const movementLabels: Record<CashMovementType, string> = {
  entrada: 'Entrada',
  saida: 'Saída',
  sangria: 'Sangria',
  suprimento: 'Suprimento',
};

const movementIcons: Record<CashMovementType, typeof Plus> = {
  entrada: ArrowDownToLine,
  saida: ArrowUpFromLine,
  sangria: Minus,
  suprimento: Plus,
};

const movementColors: Record<CashMovementType, string> = {
  entrada: 'text-success',
  saida: 'text-destructive',
  sangria: 'text-warning',
  suprimento: 'text-info',
};

export default function CaixaPage() {
  const { user } = useAuth();
  const [registers, setRegisters] = useState<CashRegister[]>([]);
  const [currentRegister, setCurrentRegister] = useState<CashRegister | null>(null);
  const [movements, setMovements] = useState<CashMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [openDialog, setOpenDialog] = useState(false);
  const [openingBalance, setOpeningBalance] = useState('0');
  const [movementDialog, setMovementDialog] = useState<CashMovementType | null>(null);
  const [movementAmount, setMovementAmount] = useState('');
  const [movementDesc, setMovementDesc] = useState('');
  const [saving, setSaving] = useState(false);
  const [closeDialog, setCloseDialog] = useState(false);
  const [closeBalance, setCloseBalance] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await supabase
      .from('cash_register')
      .select('*')
      .order('opened_at', { ascending: false });
    if (err) setError(err.message);
    else {
      setRegisters((data ?? []) as CashRegister[]);
      const open = (data ?? []).find((r) => r.status === 'aberto');
      if (open) {
        setCurrentRegister(open as CashRegister);
        const { data: movs } = await supabase
          .from('cash_movements')
          .select('*')
          .eq('cash_register_id', open.id)
          .order('created_at', { ascending: false });
        setMovements((movs ?? []) as CashMovement[]);
      } else {
        setCurrentRegister(null);
        setMovements([]);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleOpen() {
    setSaving(true);
    const { data, error: err } = await supabase
      .from('cash_register')
      .insert({
        opening_balance: Number(openingBalance) || 0,
        status: 'aberto',
        opened_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (err) {
      toast.error('Erro ao abrir caixa', { description: err.message });
    } else {
      toast.success('Caixa aberto');
      logAudit({
        action: 'cash_open',
        module: 'financeiro',
        entity_type: 'cash_register',
        entity_id: data.id,
        description: `Caixa aberto com saldo inicial ${formatCurrency(Number(openingBalance) || 0)}`,
        user_id: user?.id,
        user_email: user?.email,
      });
      setOpenDialog(false);
      setOpeningBalance('0');
      load();
    }
    setSaving(false);
  }

  async function handleMovement(type: CashMovementType) {
    if (!currentRegister || !movementAmount) return;
    setSaving(true);
    const amount = Number(movementAmount);
    const { error: err } = await supabase.from('cash_movements').insert({
      cash_register_id: currentRegister.id,
      movement_type: type,
      amount,
      description: movementDesc.trim() || null,
    });
    if (err) {
      toast.error('Erro ao registrar movimentação', { description: err.message });
    } else {
      // Update register totals
      const updates: Record<string, number> = {};
      if (type === 'entrada' || type === 'suprimento') updates.total_revenue = (currentRegister.total_revenue ?? 0) + amount;
      if (type === 'saida' || type === 'sangria') updates.total_expense = (currentRegister.total_expense ?? 0) + amount;
      await supabase.from('cash_register').update(updates).eq('id', currentRegister.id);

      toast.success(`${movementLabels[type]} registrada`);
      logAudit({
        action: `cash_${type}`,
        module: 'financeiro',
        entity_type: 'cash_movement',
        description: `${movementLabels[type]}: ${formatCurrency(amount)}${movementDesc ? ' — ' + movementDesc : ''}`,
        user_id: user?.id,
        user_email: user?.email,
      });
      setMovementDialog(null);
      setMovementAmount('');
      setMovementDesc('');
      load();
    }
    setSaving(false);
  }

  async function handleClose() {
    if (!currentRegister) return;
    setSaving(true);
    const counted = Number(closeBalance) || 0;
    const expected = (currentRegister.opening_balance ?? 0) + (currentRegister.total_revenue ?? 0) - (currentRegister.total_expense ?? 0);
    const diff = counted - expected;

    const { error: err } = await supabase
      .from('cash_register')
      .update({
        status: 'fechado',
        closing_balance: counted,
        difference: diff,
        closed_at: new Date().toISOString(),
      })
      .eq('id', currentRegister.id);

    if (err) {
      toast.error('Erro ao fechar caixa', { description: err.message });
    } else {
      toast.success('Caixa fechado', {
        description: diff !== 0 ? `Diferença: ${formatCurrency(diff)}` : 'Sem diferença',
      });
      logAudit({
        action: 'cash_close',
        module: 'financeiro',
        entity_type: 'cash_register',
        entity_id: currentRegister.id,
        description: `Caixa fechado. Esperado: ${formatCurrency(expected)}, Contado: ${formatCurrency(counted)}, Diferença: ${formatCurrency(diff)}`,
        user_id: user?.id,
        user_email: user?.email,
      });
      setCloseDialog(false);
      setCloseBalance('');
      load();
    }
    setSaving(false);
  }

  async function handlePrint() {
    if (!currentRegister) return;
    try {
      const { default: jsPDF } = await import('jspdf');
      const { default: autoTable } = await import('jspdf-autotable');
      const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });

      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(37, 99, 235);
      doc.text('G.A Tech Manager', 15, 15);
      doc.setFontSize(12);
      doc.setTextColor(0, 0, 0);
      doc.text('Fechamento de Caixa', 15, 22);
      doc.setFontSize(9);
      doc.setTextColor(100, 100, 100);
      doc.text(`Aberto em: ${formatDateTime(currentRegister.opened_at)}`, 15, 28);
      doc.text(`Fechado em: ${currentRegister.closed_at ? formatDateTime(currentRegister.closed_at) : '—'}`, 15, 33);

      const expected = (currentRegister.opening_balance ?? 0) + (currentRegister.total_revenue ?? 0) - (currentRegister.total_expense ?? 0);
      autoTable(doc, {
        startY: 40,
        head: [['Descrição', 'Valor']],
        body: [
          ['Saldo Inicial', formatCurrency(currentRegister.opening_balance ?? 0)],
          ['Total de Entradas', formatCurrency(currentRegister.total_revenue ?? 0)],
          ['Total de Saídas', formatCurrency(currentRegister.total_expense ?? 0)],
          ['Saldo Esperado', formatCurrency(expected)],
          ['Saldo Contado', formatCurrency(currentRegister.closing_balance ?? 0)],
          ['Diferença', formatCurrency(currentRegister.difference ?? 0)],
        ],
        theme: 'grid',
        headStyles: { fillColor: [37, 99, 235], fontSize: 9 },
        bodyStyles: { fontSize: 9 },
        margin: { left: 15, right: 15 },
      });

      autoTable(doc, {
        startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8,
        head: [['Tipo', 'Descrição', 'Valor', 'Data']],
        body: movements.map((m) => [
          movementLabels[m.movement_type],
          m.description ?? '—',
          formatCurrency(m.amount),
          formatDateTime(m.created_at),
        ]),
        theme: 'striped',
        headStyles: { fillColor: [37, 99, 235], fontSize: 8 },
        bodyStyles: { fontSize: 8 },
        margin: { left: 15, right: 15 },
      });

      doc.save(`fechamento-caixa-${currentRegister.id.slice(0, 8)}.pdf`);
      toast.success('PDF gerado');
      logAudit({
        action: 'cash_print',
        module: 'financeiro',
        entity_type: 'cash_register',
        description: 'Fechamento de caixa impresso',
        user_id: user?.id,
        user_email: user?.email,
      });
    } catch (err) {
      toast.error('Erro ao gerar PDF');
    }
  }

  const expectedBalance = currentRegister
    ? (currentRegister.opening_balance ?? 0) + (currentRegister.total_revenue ?? 0) - (currentRegister.total_expense ?? 0)
    : 0;

  if (error) return <ErrorState message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Caixa Diário"
        description="Controle de abertura, fechamento e movimentações de caixa"
        actions={
          currentRegister ? (
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={handlePrint}
            >
              <Printer className="h-4 w-4" /> Imprimir
            </Button>
          ) : (
            <Button size="sm" className="gap-2" onClick={() => setOpenDialog(true)}>
              <Unlock className="h-4 w-4" /> Abrir Caixa
            </Button>
          )
        }
      />

      {loading ? (
        <LoadingState />
      ) : currentRegister ? (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card className="border-border/60 bg-card/40 p-4">
              <div className="flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-muted-foreground" />
                <p className="text-xs text-muted-foreground">Saldo Inicial</p>
              </div>
              <p className="mt-1 text-lg font-semibold">{formatCurrency(currentRegister.opening_balance ?? 0)}</p>
            </Card>
            <Card className="border-border/60 bg-card/40 p-4">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-success" />
                <p className="text-xs text-muted-foreground">Entradas</p>
              </div>
              <p className="mt-1 text-lg font-semibold text-success">{formatCurrency(currentRegister.total_revenue ?? 0)}</p>
            </Card>
            <Card className="border-border/60 bg-card/40 p-4">
              <div className="flex items-center gap-2">
                <TrendingDown className="h-4 w-4 text-destructive" />
                <p className="text-xs text-muted-foreground">Saídas</p>
              </div>
              <p className="mt-1 text-lg font-semibold text-destructive">{formatCurrency(currentRegister.total_expense ?? 0)}</p>
            </Card>
            <Card className="border-border/60 bg-card/40 p-4">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-primary" />
                <p className="text-xs text-muted-foreground">Saldo Esperado</p>
              </div>
              <p className="mt-1 text-lg font-bold text-primary">{formatCurrency(expectedBalance)}</p>
            </Card>
          </div>

          {/* Movement buttons */}
          <div className="flex flex-wrap gap-2">
            {(Object.keys(movementLabels) as CashMovementType[]).map((type) => {
              const Icon = movementIcons[type];
              return (
                <Button
                  key={type}
                  variant="outline"
                  size="sm"
                  className="gap-2"
                  onClick={() => setMovementDialog(type)}
                >
                  <Icon className={cn('h-4 w-4', movementColors[type])} />
                  {movementLabels[type]}
                </Button>
              );
            })}
            <Button
              variant="destructive"
              size="sm"
              className="gap-2 ml-auto"
              onClick={() => {
                setCloseBalance(String(expectedBalance.toFixed(2)));
                setCloseDialog(true);
              }}
            >
              <Lock className="h-4 w-4" /> Fechar Caixa
            </Button>
          </div>

          {/* Movements table */}
          <Card className="border-border/60 bg-card/40 p-0">
            {movements.length === 0 ? (
              <EmptyState
                icon={Wallet}
                title="Nenhuma movimentação"
                description="Registre entradas, saídas, sangrias ou suprimentos."
              />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Descrição</TableHead>
                      <TableHead className="text-right">Valor</TableHead>
                      <TableHead>Data/Hora</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {movements.map((m) => {
                      const Icon = movementIcons[m.movement_type];
                      return (
                        <TableRow key={m.id}>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Icon className={cn('h-4 w-4', movementColors[m.movement_type])} />
                              <span className="text-sm font-medium">{movementLabels[m.movement_type]}</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">{m.description ?? '—'}</TableCell>
                          <TableCell className={cn('text-right text-sm font-medium tabular-nums', movementColors[m.movement_type])}>
                            {m.movement_type === 'entrada' || m.movement_type === 'suprimento' ? '+' : '-'}{formatCurrency(m.amount)}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">{formatDateTime(m.created_at)}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </Card>
        </>
      ) : (
        <Card className="border-border/60 bg-card/40">
          <EmptyState
            icon={Wallet}
            title="Nenhum caixa aberto"
            description="Abra um novo caixa para começar a registrar movimentações."
            action={
              <Button className="gap-2" onClick={() => setOpenDialog(true)}>
                <Unlock className="h-4 w-4" /> Abrir Caixa
              </Button>
            }
          />
        </Card>
      )}

      {/* Open dialog */}
      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Abrir Caixa</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Saldo Inicial</Label>
              <Input
                type="number"
                step="0.01"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenDialog(false)}>Cancelar</Button>
            <Button onClick={handleOpen} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Abrir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Movement dialog */}
      <Dialog open={!!movementDialog} onOpenChange={(o) => !o && setMovementDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{movementDialog ? movementLabels[movementDialog] : ''}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Valor</Label>
              <Input
                type="number"
                step="0.01"
                value={movementAmount}
                onChange={(e) => setMovementAmount(e.target.value)}
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label>Descrição (opcional)</Label>
              <Textarea
                value={movementDesc}
                onChange={(e) => setMovementDesc(e.target.value)}
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMovementDialog(null)}>Cancelar</Button>
            <Button
              onClick={() => movementDialog && handleMovement(movementDialog)}
              disabled={saving || !movementAmount}
            >
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Close dialog */}
      <AlertDialog open={closeDialog} onOpenChange={setCloseDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Fechar Caixa</AlertDialogTitle>
            <AlertDialogDescription>
              Informe o saldo contado. O sistema calculará a diferença automaticamente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-3 py-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Saldo Esperado:</span>
              <span className="font-semibold">{formatCurrency(expectedBalance)}</span>
            </div>
            <div className="space-y-1.5">
              <Label>Saldo Contado</Label>
              <Input
                type="number"
                step="0.01"
                value={closeBalance}
                onChange={(e) => setCloseBalance(e.target.value)}
                autoFocus
              />
            </div>
            {closeBalance && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Diferença:</span>
                <span className={cn('font-semibold', Number(closeBalance) - expectedBalance !== 0 ? 'text-warning' : 'text-success')}>
                  {formatCurrency(Number(closeBalance) - expectedBalance)}
                </span>
              </div>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleClose();
              }}
              disabled={saving}
            >
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Fechar Caixa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
