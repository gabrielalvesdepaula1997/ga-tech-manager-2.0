import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { ServiceOrderWithRelations } from '@/lib/types';
import { serviceOrderStatusMeta, priorityMeta } from '@/lib/status';
import { formatCurrency, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

interface RecentOrdersTableProps {
  orders: ServiceOrderWithRelations[];
}

export function RecentOrdersTable({ orders }: RecentOrdersTableProps) {
  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
        <p className="text-sm text-muted-foreground">
          Nenhuma ordem de serviço encontrada
        </p>
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow className="border-border/60 hover:bg-transparent">
          <TableHead className="text-muted-foreground">OS</TableHead>
          <TableHead className="text-muted-foreground">Cliente</TableHead>
          <TableHead className="hidden text-muted-foreground sm:table-cell">
            Aparelho
          </TableHead>
          <TableHead className="text-muted-foreground">Status</TableHead>
          <TableHead className="hidden text-muted-foreground md:table-cell">
            Prioridade
          </TableHead>
          <TableHead className="hidden text-right text-muted-foreground sm:table-cell">
            Valor
          </TableHead>
          <TableHead className="hidden text-muted-foreground lg:table-cell">
            Recebida
          </TableHead>
          <TableHead className="w-8" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {orders.map((order) => {
          const meta = serviceOrderStatusMeta[order.status];
          const priority = priorityMeta[order.priority];
          const device = order.device
            ? [order.device.type, order.device.brand, order.device.model]
                .filter(Boolean)
                .join(' ')
            : '—';
          return (
            <TableRow
              key={order.id}
              className="border-border/40 group transition-colors"
            >
              <TableCell>
                <Link
                  href={`/ordens/${order.id}`}
                  className="font-mono text-xs font-medium text-primary group-hover:underline"
                >
                  {order.number}
                </Link>
              </TableCell>
              <TableCell className="text-sm font-medium">
                {order.client?.name ?? '—'}
              </TableCell>
              <TableCell className="hidden max-w-[180px] truncate text-sm text-muted-foreground sm:table-cell">
                {device}
              </TableCell>
              <TableCell>
                <Badge
                  variant="outline"
                  className={cn('gap-1.5 border font-medium', meta.color)}
                >
                  <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} />
                  {meta.label}
                </Badge>
              </TableCell>
              <TableCell className="hidden text-sm md:table-cell">
                <span className={cn('text-xs font-medium', priority.color)}>
                  {priority.label}
                </span>
              </TableCell>
              <TableCell className="hidden text-right text-sm font-medium tabular-nums sm:table-cell">
                {order.total_cost > 0 ? formatCurrency(order.total_cost) : '—'}
              </TableCell>
              <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                {formatDate(order.received_at)}
              </TableCell>
              <TableCell>
                <Link
                  href={`/ordens/${order.id}`}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  aria-label="Ver detalhes"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
