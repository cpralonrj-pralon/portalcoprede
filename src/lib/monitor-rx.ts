export type MonitorRxTratamentoStatus =
  | 'Sem Tratamento'
  | 'Em Tratamento'
  | 'Tratado';

export interface MonitorRxHistoricoEntry {
  id: string;
  status_tratamento: MonitorRxTratamentoStatus;
  observacao: string;
  atualizado_por_id: string | null;
  atualizado_por_nome: string;
  atualizado_em: string;
  sgo_ids?: string[];
}

export interface MonitorRxAcompanhamento {
  base_node: string;
  status_tratamento: MonitorRxTratamentoStatus;
  observacao: string;
  atualizado_por_id: string | null;
  atualizado_por_nome: string | null;
  atualizado_em: string | null;
  sgo_ids?: string[];
  saiu_monitoracao_em?: string | null;
  reincidente?: boolean;
  reincidente_motivo?: string | null;
  historico: MonitorRxHistoricoEntry[];
}

export interface HeadendRxPort {
  chave_porta: string;
  id: number | null;
  cod_operadora: number | null;
  estado: string | null;
  grupo: string | null;
  sigla: string | null;
  cidade: string | null;
  data_coleta: string | null;
  cluster: string | null;
  sigla_grafana: string | null;
  cmts: string | null;
  tipo: string | null;
  node: string | null;
  porta: string | null;
  potencia: number | null;
  media_potencia: number | null;
  delta_potencia: number | null;
  status: string | null;
  status_potencia: string | null;
  obs: string | null;
  status_receptores: string | null;
  updated_at: string | null;
}

export interface SgoIncidente {
  id: string;
  tecnologia: string | null;
  origem_fibra: string | null;
  cidade: string | null;
  status_sgo: string | null;
  tipo: string | null;
  topologia: string | null;
  node: string | null;
  qtd_nodes: number | null;
  tempo_aberto: string | null;
  tempo_aberto_horas: number | null;
  inicio: string | null;
  causas: string | null;
  toa: string | null;
  status_toa: string | null;
  sla: string | null;
  sla_label: string | null;
  organizacao: string | null;
  grupo: string | null;
  sumario: string | null;
}

export interface CopSolicitacaoRef {
  id: string;
  protocolo: string;
  node: string;
  status: string;
  prioridade: string;
  created_at: string;
}

export interface RxDemandaAtivaRef {
  id: string;
  protocolo: string;
  node: string;
  status_fluxo: string;
  resultado_diagnostico: string;
  status_pendencia_fibra: string;
  regional_codigo: string;
  encaminhado_em: string;
  solicitante_responsavel_nome?: string | null;
}

export interface RxRegionalRef {
  id: string;
  codigo: string;
  nome: string;
  ufs: string[];
  grupos_headend: string[];
}

export interface MonitorRxNodeItem {
  baseNode: string;
  estado: string;
  cidade: string;
  cluster: string;
  grupo: string;
  cmtsList: string[];
  totalPortasRx: number;
  portasOfflineCritico: number;
  percentualOffline: number;
  piorPotencia: number | null;
  mediaPotencia: number | null;
  piorDelta: number | null;
  temObsSemColeta: boolean;
  obsResumo: string | null;
  ultimaColeta: string | null;
  portas: HeadendRxPort[];
  sgoTickets: SgoIncidente[];
  matchType: 'EXATO' | 'BASE' | 'SEM_SGO';
  copSolicitacoes: CopSolicitacaoRef[];
  acompanhamento: MonitorRxAcompanhamento;
  demandaRxAtiva?: RxDemandaAtivaRef | null;
}

export interface SyncStatusItem {
  fonte: string;
  ultima_coleta: string | null;
  ultima_sincronizacao: string | null;
  total_registros: number | null;
  status: string | null;
  mensagem: string | null;
}

export interface MonitorRxResponse {
  generatedAt: string;
  syncStatus: SyncStatusItem[];
  regionais?: RxRegionalRef[];
  summary: {
    totalPortasRxAnalisadas: number;
    totalNodes100Off: number;
    totalPortas100Off: number;
    nodesComSgo: number;
    nodesSemSgo: number;
    nodesComCop: number;
    nodesSemObs: number;
    nodesComObs: number;
    nodesSemTratamento: number;
    nodesEmTratamento: number;
    nodesTratados: number;
    sgoTotalAnalisado: number;
    sgoExcluidosSegPub: number;
  };
  nodes: MonitorRxNodeItem[];
}

export const MONITOR_RX_TRATAMENTO_STATUSES: MonitorRxTratamentoStatus[] = [
  'Sem Tratamento',
  'Em Tratamento',
  'Tratado',
];

export function createDefaultAcompanhamento(baseNode: string): MonitorRxAcompanhamento {
  return {
    base_node: baseNode,
    status_tratamento: 'Sem Tratamento',
    observacao: '',
    atualizado_por_id: null,
    atualizado_por_nome: null,
    atualizado_em: null,
    historico: [],
  };
}

const SEG_PUB_REGEX = /SEGURAN[CÇ]A\s*P[UÚ]BLICA/i;

export function isSegurancaPublica(sumario: string | null | undefined): boolean {
  if (!sumario) return false;
  return SEG_PUB_REGEX.test(sumario);
}

export function normalizeBaseNode(rawNode: string | null | undefined): string {
  const exact = String(rawNode || '').trim().toUpperCase();
  if (!exact) return '';
  const firstPart = exact.split('_')[0] || exact;
  return firstPart.split('-')[0] || firstPart;
}

export function extractSgoNodeTokens(rawNode: string | null | undefined): string[] {
  if (!rawNode) return [];
  const parts = String(rawNode).toUpperCase().split(/[,;/\s]+/);
  const out: string[] = [];
  const seen = new Set<string>();
  for (let p of parts) {
    p = p.trim();
    if (p.length >= 3 && !seen.has(p)) {
      seen.add(p);
      out.push(p);
    }
  }
  return out;
}

const CLOCK_SKEW_TOLERANCE_MS = 60 * 1000; // 1 minuto

/**
 * Converte data/hora de início de incidente SGO para timestamp UTC (ms).
 * Datas sem fuso explícito (ex.: "2026-12-07 15:56:10" ou "07/12/2026 15:56:10")
 * são interpretadas no fuso oficial de Brasília (-03:00).
 */
export function parseSgoInicioToMs(inicio: string | null | undefined): number | null {
  const raw = String(inicio || '').trim();
  if (!raw) return null;

  // Já possui offset ou Z (ISO completo)
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(raw)) {
    const ms = Date.parse(raw);
    return isNaN(ms) ? null : ms;
  }

  // Formato "YYYY-MM-DD HH:mm:ss" ou "YYYY-MM-DDTHH:mm:ss"
  const isoLocal = raw.match(
    /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?/
  );
  if (isoLocal) {
    const [, y, m, d, hh, mm, ss = '00'] = isoLocal;
    const ms = Date.parse(`${y}-${m}-${d}T${hh}:${mm}:${ss}-03:00`);
    return isNaN(ms) ? null : ms;
  }

  // Formato brasileiro "DD/MM/YYYY HH:mm(:ss)"
  const brLocal = raw.match(
    /^(\d{2})\/(\d{2})\/(\d{4})[,\s]+(\d{2}):(\d{2})(?::(\d{2}))?/
  );
  if (brLocal) {
    const [, d, m, y, hh, mm, ss = '00'] = brLocal;
    const ms = Date.parse(`${y}-${m}-${d}T${hh}:${mm}:${ss}-03:00`);
    return isNaN(ms) ? null : ms;
  }

  const fallback = Date.parse(raw);
  return isNaN(fallback) ? null : fallback;
}

/**
 * Avalia se um node com acompanhamento anterior é reincidente:
 * - SOMENTE quando o alerta saiu da monitoração e voltou a entrar (`saiu_monitoracao_em`),
 *   OU quando abriu um novo incidente SGO distinto após a tratativa anterior.
 * - Um alerta contínuo que permanece na monitoração NUNCA é reiniciado por tempo.
 * Quando reincidente, reinicia o status efetivo para "Sem Tratamento" preservando o histórico.
 */
export function resolveAcompanhamentoComReincidencia(
  baseNode: string,
  saved: MonitorRxAcompanhamento | undefined | null,
  sgoTickets: Array<Pick<SgoIncidente, 'id' | 'inicio'>>
): MonitorRxAcompanhamento {
  if (!saved) {
    return createDefaultAcompanhamento(baseNode);
  }

  if (saved.status_tratamento === 'Sem Tratamento' || !saved.atualizado_em) {
    return saved;
  }

  const savedAtMs = Date.parse(saved.atualizado_em);
  if (isNaN(savedAtMs)) {
    return saved;
  }

  const prevSgoSet = new Set(
    (Array.isArray(saved.sgo_ids) ? saved.sgo_ids : [])
      .map((id) => String(id || '').trim().toUpperCase())
      .filter(Boolean)
  );

  let reincidenteMotivo: string | null = null;

  // Regra 1: Alerta saiu da monitoração após a tratativa anterior e voltou a alarmar
  if (saved.saiu_monitoracao_em) {
    const saiuMs = Date.parse(saved.saiu_monitoracao_em);
    if (!isNaN(saiuMs) && saiuMs >= savedAtMs - CLOCK_SKEW_TOLERANCE_MS) {
      reincidenteMotivo =
        'Alerta saiu da monitoração após tratativa anterior e voltou a alarmar.';
    }
  }

  // Regra 2: Novo incidente SGO aberto APÓS a última tratativa registrada
  // (ignora tickets que já estavam explicitamente vinculados na tratativa salva)
  if (!reincidenteMotivo) {
    for (const ticket of sgoTickets) {
      const ticketId = String(ticket.id || '').trim().toUpperCase();
      if (ticketId && prevSgoSet.has(ticketId)) {
        continue;
      }
      const inicioMs = parseSgoInicioToMs(ticket.inicio);
      if (inicioMs !== null && inicioMs > savedAtMs + CLOCK_SKEW_TOLERANCE_MS) {
        reincidenteMotivo = `Novo incidente SGO (${ticket.id}) aberto após tratativa anterior.`;
        break;
      }
    }
  }

  // Regra 3: Node marcado como "Tratado" vinculado a SGO(s) anterior(es) e agora com novo ID de SGO
  if (
    !reincidenteMotivo &&
    saved.status_tratamento === 'Tratado' &&
    prevSgoSet.size > 0 &&
    sgoTickets.length > 0
  ) {
    const novoTicket = sgoTickets.find(
      (t) => !prevSgoSet.has(String(t.id || '').trim().toUpperCase())
    );
    if (novoTicket) {
      reincidenteMotivo = `Novo incidente SGO (${novoTicket.id}) diferente da ocorrência tratada anteriormente.`;
    }
  }

  if (!reincidenteMotivo) {
    return saved;
  }

  return {
    base_node: saved.base_node || baseNode,
    status_tratamento: 'Sem Tratamento',
    observacao: '',
    atualizado_por_id: null,
    atualizado_por_nome: null,
    atualizado_em: null,
    sgo_ids: [],
    saiu_monitoracao_em: saved.saiu_monitoracao_em || null,
    reincidente: true,
    reincidente_motivo: reincidenteMotivo,
    historico: saved.historico || [],
  };
}
