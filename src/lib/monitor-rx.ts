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
}

export interface MonitorRxAcompanhamento {
  base_node: string;
  status_tratamento: MonitorRxTratamentoStatus;
  observacao: string;
  atualizado_por_id: string | null;
  atualizado_por_nome: string | null;
  atualizado_em: string | null;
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
