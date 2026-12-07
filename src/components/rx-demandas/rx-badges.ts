import {
  RxResultadoDiagnostico,
  RxStatusFluxo,
  RxStatusPendenciaFibra,
} from '@/types/rx-demandas';

export type BadgeVariant =
  | 'default'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'neutral';

export function getFluxoBadgeVariant(
  status: RxStatusFluxo | string | null | undefined
): BadgeVariant {
  switch (status) {
    case 'Aguardando Solicitante':
      return 'warning';
    case 'Em Análise':
      return 'info';
    case 'Aguardando Informações':
      return 'warning';
    case 'Diagnóstico Devolvido ao COP':
      return 'info';
    case 'Em Acompanhamento':
      return 'danger';
    case 'Resolvida':
    case 'Encerrada':
      return 'success';
    case 'Cancelada':
      return 'neutral';
    default:
      return 'neutral';
  }
}

export function getDiagnosticoBadgeVariant(
  resultado: RxResultadoDiagnostico | string | null | undefined
): BadgeVariant {
  switch (resultado) {
    case 'Fibra Confirmada':
      return 'danger';
    case 'Fibra Descartada':
      return 'success';
    case 'Análise Inconclusiva':
      return 'warning';
    default:
      return 'neutral';
  }
}

export function formatDiagnosticoLabel(
  resultado: RxResultadoDiagnostico | string | null | undefined
): string {
  switch (resultado) {
    case 'Fibra Confirmada':
      return 'HUB/HEADEND Confirmado';
    case 'Fibra Descartada':
      return 'HUB/HEADEND Descartado';
    default:
      return resultado || 'Pendente';
  }
}

export function getPendenciaBadgeVariant(
  status: RxStatusPendenciaFibra | string | null | undefined
): BadgeVariant {
  switch (status) {
    case 'Pendência Aberta':
      return 'danger';
    case 'Em Tratamento de Campo':
      return 'warning';
    case 'Aguardando Validação COP':
      return 'info';
    case 'Resolvida':
      return 'success';
    default:
      return 'neutral';
  }
}

export function getPrioridadeBadgeVariant(
  prioridade: string | null | undefined
): BadgeVariant {
  switch (prioridade) {
    case 'Crítica':
      return 'danger';
    case 'Alta':
      return 'warning';
    case 'Média':
      return 'info';
    default:
      return 'neutral';
  }
}

export function formatRxDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatElapsedWaitTime(
  startIso: string | null | undefined,
  endIso?: string | null
): string {
  if (!startIso) return '—';
  const start = new Date(startIso).getTime();
  if (isNaN(start)) return '—';
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  const diffMin = Math.max(0, Math.floor((end - start) / 60000));

  if (diffMin < 60) return `${diffMin}min`;
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hours < 24) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}
