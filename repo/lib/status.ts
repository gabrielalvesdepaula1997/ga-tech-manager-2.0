import type {
  ServiceOrderStatus,
  Priority,
  TechTicketStatus,
} from '@/lib/types';

export interface StatusMeta {
  value: ServiceOrderStatus;
  label: string;
  color: string;
  dot: string;
}

export const kanbanColumns: ServiceOrderStatus[] = [
  'recebido',
  'diagnostico',
  'aguardando_aprovacao',
  'aguardando_peca',
  'em_reparo',
  'em_testes',
  'pronto',
  'entregue',
  'cancelada',
];

export const serviceOrderStatusMeta: Record<ServiceOrderStatus, StatusMeta> = {
  recebido: {
    value: 'recebido',
    label: 'Recebido',
    color: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    dot: 'bg-slate-400',
  },
  diagnostico: {
    value: 'diagnostico',
    label: 'Diagnóstico',
    color: 'bg-info/15 text-info border-info/30',
    dot: 'bg-info',
  },
  aguardando_aprovacao: {
    value: 'aguardando_aprovacao',
    label: 'Aguardando Aprovação',
    color: 'bg-warning/15 text-warning border-warning/30',
    dot: 'bg-warning',
  },
  aguardando_peca: {
    value: 'aguardando_peca',
    label: 'Aguardando Peça',
    color: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
    dot: 'bg-orange-400',
  },
  em_reparo: {
    value: 'em_reparo',
    label: 'Em Reparo',
    color: 'bg-primary/15 text-primary border-primary/30',
    dot: 'bg-primary',
  },
  em_testes: {
    value: 'em_testes',
    label: 'Em Testes',
    color: 'bg-chart-5/15 text-chart-5 border-chart-5/30',
    dot: 'bg-chart-5',
  },
  pronto: {
    value: 'pronto',
    label: 'Pronto',
    color: 'bg-success/15 text-success border-success/30',
    dot: 'bg-success',
  },
  entregue: {
    value: 'entregue',
    label: 'Entregue',
    color: 'bg-success/20 text-success border-success/40',
    dot: 'bg-success',
  },
  cancelada: {
    value: 'cancelada',
    label: 'Cancelada',
    color: 'bg-destructive/15 text-destructive border-destructive/30',
    dot: 'bg-destructive',
  },
};

export const priorityMeta: Record<
  Priority,
  { label: string; color: string }
> = {
  baixa: { label: 'Baixa', color: 'text-slate-400' },
  normal: { label: 'Normal', color: 'text-info' },
  alta: { label: 'Alta', color: 'text-warning' },
  urgente: { label: 'Urgente', color: 'text-destructive' },
};

export const techTicketStatusMeta: Record<
  TechTicketStatus,
  { label: string; color: string }
> = {
  aberto: { label: 'Aberto', color: 'bg-info/15 text-info border-info/30' },
  em_andamento: {
    label: 'Em Andamento',
    color: 'bg-primary/15 text-primary border-primary/30',
  },
  aguardando_resposta: {
    label: 'Aguardando Resposta',
    color: 'bg-warning/15 text-warning border-warning/30',
  },
  resolvido: {
    label: 'Resolvido',
    color: 'bg-success/15 text-success border-success/30',
  },
  fechado: {
    label: 'Fechado',
    color: 'bg-slate-500/15 text-slate-400 border-slate-500/30' },
};
