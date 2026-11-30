import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, differenceInMinutes, differenceInSeconds } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';
import { ptBR } from 'date-fns/locale';
import { SLAStatusCalculation, SolicitacaoStatus, SolicitacaoPrioridade } from '@/types/database';
import * as XLSX from 'xlsx';

export const TIMEZONE = 'America/Sao_Paulo';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formata data no padrão corporativo: DD/MM/AAAA HH:mm no fuso de São Paulo
 */
export function formatDateTime(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '-';
  try {
    const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (isNaN(date.getTime())) return '-';
    const zonedDate = toZonedTime(date, TIMEZONE);
    return format(zonedDate, 'dd/MM/yyyy HH:mm', { locale: ptBR });
  } catch {
    return '-';
  }
}

/**
 * Formata apenas a data no padrão DD/MM/AAAA
 */
export function formatDate(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '-';
  try {
    const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (isNaN(date.getTime())) return '-';
    const zonedDate = toZonedTime(date, TIMEZONE);
    return format(zonedDate, 'dd/MM/yyyy', { locale: ptBR });
  } catch {
    return '-';
  }
}

/**
 * Formata duração em minutos para formato amigável (ex: 2h 15m ou 45m)
 */
export function formatDuration(minutes: number): string {
  if (minutes < 0) minutes = 0;
  const hours = Math.floor(minutes / 60);
  const remainingMins = Math.floor(minutes % 60);
  if (hours === 0) return `${remainingMins}m`;
  return `${hours}h ${remainingMins}m`;
}

/**
 * Cálculo detalhado do SLA conforme as regras de negócio
 */
export function calculateSLA(solicitacao: {
  created_at: string;
  prazo_sla?: string | null;
  status: string;
  concluido_em?: string | null;
}): SLAStatusCalculation {
  const isConcluida = solicitacao.status === 'Concluída';
  const isCancelada = solicitacao.status === 'Cancelada' || solicitacao.status === 'Rejeitada';

  const criadoEm = new Date(solicitacao.created_at);
  const now = new Date();
  const pontoFinal = isConcluida && solicitacao.concluido_em ? new Date(solicitacao.concluido_em) : now;

  const totalMinutosAberto = Math.max(0, differenceInMinutes(pontoFinal, criadoEm));
  const tempoDecorridoStr = formatDuration(totalMinutosAberto);

  if (isCancelada) {
    return {
      status: 'concluido',
      label: 'Cancelada',
      colorClass: 'text-gray-500',
      badgeBg: 'bg-gray-100',
      badgeText: 'text-gray-700',
      tempoDecorrido: tempoDecorridoStr,
      tempoRestante: '-',
      percentualConsumido: 0,
    };
  }

  if (!solicitacao.prazo_sla) {
    return {
      status: 'dentro',
      label: isConcluida ? 'Concluída' : 'Dentro do Prazo',
      colorClass: 'text-green-600',
      badgeBg: 'bg-green-100',
      badgeText: 'text-green-800',
      tempoDecorrido: tempoDecorridoStr,
      tempoRestante: '-',
      percentualConsumido: 0,
    };
  }

  const prazoSla = new Date(solicitacao.prazo_sla);
  const totalSegundosSla = Math.max(1, differenceInSeconds(prazoSla, criadoEm));
  const segundosGastos = differenceInSeconds(pontoFinal, criadoEm);

  let percentualConsumido = Math.round((segundosGastos / totalSegundosSla) * 100);
  if (percentualConsumido < 0) percentualConsumido = 0;

  const minutosRestantes = differenceInMinutes(prazoSla, pontoFinal);
  const tempoRestanteStr =
    minutosRestantes > 0
      ? formatDuration(minutosRestantes)
      : `${formatDuration(Math.abs(minutosRestantes))} atrás`;

  if (isConcluida) {
    const cumpriuNoPrazo = pontoFinal <= prazoSla;
    return {
      status: cumpriuNoPrazo ? 'dentro' : 'fora',
      label: cumpriuNoPrazo ? 'Concluída no Prazo' : 'Concluída Fora do Prazo',
      colorClass: cumpriuNoPrazo ? 'text-green-600' : 'text-red-600',
      badgeBg: cumpriuNoPrazo ? 'bg-green-100' : 'bg-red-100',
      badgeText: cumpriuNoPrazo ? 'text-green-800' : 'text-red-800',
      tempoDecorrido: tempoDecorridoStr,
      tempoRestante: '0m',
      percentualConsumido: Math.min(100, percentualConsumido),
    };
  }

  // Em andamento
  if (now > prazoSla) {
    return {
      status: 'fora',
      label: 'Fora do SLA',
      colorClass: 'text-red-600 font-semibold',
      badgeBg: 'bg-red-100 border border-red-300',
      badgeText: 'text-red-700',
      tempoDecorrido: tempoDecorridoStr,
      tempoRestante: tempoRestanteStr,
      percentualConsumido: Math.max(100, percentualConsumido),
    };
  }

  if (percentualConsumido >= 80) {
    return {
      status: 'proximo',
      label: 'Próximo do SLA',
      colorClass: 'text-amber-600 font-semibold',
      badgeBg: 'bg-amber-100 border border-amber-300',
      badgeText: 'text-amber-800',
      tempoDecorrido: tempoDecorridoStr,
      tempoRestante: tempoRestanteStr,
      percentualConsumido,
    };
  }

  return {
    status: 'dentro',
    label: 'Dentro do SLA',
    colorClass: 'text-green-600',
    badgeBg: 'bg-green-100',
    badgeText: 'text-green-800',
    tempoDecorrido: tempoDecorridoStr,
    tempoRestante: tempoRestanteStr,
    percentualConsumido,
  };
}

/**
 * Cores dos status conforme a especificação
 */
export function getStatusColor(status: SolicitacaoStatus): {
  bg: string;
  text: string;
  border: string;
} {
  switch (status) {
    case 'Nova':
      return { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' };
    case 'Aguardando Triagem':
      return { bg: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-200' };
    case 'Em Análise':
      return { bg: 'bg-yellow-50', text: 'text-yellow-800', border: 'border-yellow-200' };
    case 'Em Tratamento':
      return { bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200' };
    case 'Aguardando Informação':
      return { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' };
    case 'Concluída':
      return { bg: 'bg-green-50', text: 'text-green-700', border: 'border-green-200' };
    case 'Cancelada':
      return { bg: 'bg-gray-100', text: 'text-gray-600', border: 'border-gray-200' };
    case 'Rejeitada':
      return { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200' };
    case 'Duplicada':
      return { bg: 'bg-zinc-100', text: 'text-zinc-800', border: 'border-zinc-300' };
    case 'Encaminhada':
      return { bg: 'bg-cyan-50', text: 'text-cyan-700', border: 'border-cyan-200' };
    default:
      return { bg: 'bg-gray-50', text: 'text-gray-700', border: 'border-gray-200' };
  }
}

/**
 * Cores para badge de prioridade
 */
export function getPriorityColor(prioridade: SolicitacaoPrioridade): {
  bg: string;
  text: string;
  border: string;
} {
  switch (prioridade) {
    case 'Crítica':
      return { bg: 'bg-red-100', text: 'text-red-800 font-bold', border: 'border-red-300' };
    case 'Alta':
      return { bg: 'bg-orange-100', text: 'text-orange-800 font-semibold', border: 'border-orange-300' };
    case 'Média':
      return { bg: 'bg-blue-100', text: 'text-blue-800', border: 'border-blue-200' };
    case 'Baixa':
      return { bg: 'bg-gray-100', text: 'text-gray-700', border: 'border-gray-200' };
    default:
      return { bg: 'bg-gray-100', text: 'text-gray-700', border: 'border-gray-200' };
  }
}

/**
 * Exporta dados para formato Excel (.xlsx)
 */
export function exportToExcel(data: Record<string, unknown>[], filename: string) {
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Dados');
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

/**
 * Exporta dados para formato CSV com BOM UTF-8
 */
export function exportToCSV(data: Record<string, unknown>[], filename: string) {
  if (data.length === 0) return;
  const headers = Object.keys(data[0]);
  const rows = data.map((row) =>
    headers
      .map((header) => {
        const val = row[header] ?? '';
        const escaped = String(val).replace(/"/g, '""');
        return `"${escaped}"`;
      })
      .join(';')
  );

  const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
