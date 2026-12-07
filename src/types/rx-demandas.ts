import { Profile, SolicitacaoPrioridade } from '@/types/database';

export type RxStatusFluxo =
  | 'Aguardando Solicitante'
  | 'Em Análise'
  | 'Aguardando Informações'
  | 'Diagnóstico Devolvido ao COP'
  | 'Em Acompanhamento'
  | 'Resolvida'
  | 'Encerrada'
  | 'Cancelada';

export type RxResultadoDiagnostico =
  | 'Pendente'
  | 'Fibra Confirmada'
  | 'Fibra Descartada'
  | 'Análise Inconclusiva';

export type RxStatusPendenciaFibra =
  | 'Sem Pendência'
  | 'Pendência Aberta'
  | 'Em Tratamento de Campo'
  | 'Aguardando Validação COP'
  | 'Resolvida';

export type RxOrigemAcao = 'PORTAL' | 'WHATSAPP' | 'AUTOMACAO';

export type RxOutboxStatus =
  | 'PENDENTE'
  | 'PROCESSANDO'
  | 'ENVIADO'
  | 'ERRO'
  | 'CANCELADO';

export const RX_STATUS_FLUXO_LIST: RxStatusFluxo[] = [
  'Aguardando Solicitante',
  'Em Análise',
  'Aguardando Informações',
  'Diagnóstico Devolvido ao COP',
  'Em Acompanhamento',
  'Resolvida',
  'Encerrada',
  'Cancelada',
];

export const RX_STATUS_FLUXO_ATIVOS: RxStatusFluxo[] = [
  'Aguardando Solicitante',
  'Em Análise',
  'Aguardando Informações',
  'Diagnóstico Devolvido ao COP',
  'Em Acompanhamento',
];

export const RX_RESULTADOS_DIAGNOSTICO_LIST: RxResultadoDiagnostico[] = [
  'Pendente',
  'Fibra Confirmada',
  'Fibra Descartada',
  'Análise Inconclusiva',
];

export const RX_STATUS_PENDENCIA_LIST: RxStatusPendenciaFibra[] = [
  'Sem Pendência',
  'Pendência Aberta',
  'Em Tratamento de Campo',
  'Aguardando Validação COP',
  'Resolvida',
];

export interface RxRegional {
  id: string;
  codigo: string;
  nome: string;
  ufs: string[];
  grupos_headend: string[];
  whatsapp_grupo_jid?: string | null;
  whatsapp_grupo_nome?: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string;
}

export interface RxUsuarioRegional {
  id: string;
  usuario_id: string;
  regional_id: string;
  ativo: boolean;
  created_at: string;
  regional?: RxRegional | null;
  usuario?: Pick<Profile, 'id' | 'nome_completo' | 'email' | 'perfil' | 'status'> | null;
}

export interface RxUsuarioCidade {
  id: string;
  usuario_id: string;
  cidade_id?: string | null;
  cidade_nome: string;
  cidade_normalizada: string;
  uf: string;
  ativo: boolean;
  created_at: string;
  usuario?: Pick<Profile, 'id' | 'nome_completo' | 'email' | 'perfil' | 'status'> | null;
}

export interface RxUsuarioWhatsapp {
  id: string;
  usuario_id: string;
  whatsapp_numero: string;
  whatsapp_jid: string;
  ativo: boolean;
  created_at: string;
  updated_at: string;
  usuario?: Pick<Profile, 'id' | 'nome_completo' | 'email' | 'perfil' | 'status'> | null;
}

export interface RxStatusSnapshot {
  total_portas_rx?: number;
  portas_offline_critico?: number;
  percentual_offline?: number;
  status_receptor?: string;
  pior_potencia?: number | null;
  media_potencia?: number | null;
  pior_delta?: number | null;
  obs_resumo?: string | null;
  ultima_coleta?: string | null;
  sgo_tickets?: Array<{
    id: string;
    status_sgo?: string | null;
    sla?: string | null;
    grupo?: string | null;
    tempo_aberto?: string | null;
  }>;
}

export interface RxDemanda {
  id: string;
  protocolo: string;
  ocorrencia_chave: string;
  ciclo_alarme: string;
  node: string;
  cidade: string;
  cidade_normalizada: string;
  uf: string;
  regional_id?: string | null;
  regional_codigo: string;
  regional_nome: string;
  grupo_headend?: string | null;
  cluster?: string | null;
  cmts_list: string[];
  incidente_sgo?: string | null;
  status_rx_snapshot: RxStatusSnapshot;
  prioridade: SolicitacaoPrioridade;
  motivo_encaminhamento: string;
  observacao_cop?: string | null;
  encaminhado_por_id: string;
  encaminhado_em: string;
  solicitante_responsavel_id?: string | null;
  assumido_em?: string | null;
  status_fluxo: RxStatusFluxo;
  resultado_diagnostico: RxResultadoDiagnostico;
  status_pendencia_fibra: RxStatusPendenciaFibra;
  diagnostico_tecnico?: string | null;
  acoes_realizadas?: string | null;
  observacao_solicitante?: string | null;
  diagnostico_registrado_em?: string | null;
  diagnostico_devolvido_em?: string | null;
  previsao_normalizacao?: string | null;
  pendencia_resolvida_em?: string | null;
  encerrado_em?: string | null;
  encerrado_por_id?: string | null;
  motivo_cancelamento?: string | null;
  created_at: string;
  updated_at: string;
  encaminhado_por?: Pick<Profile, 'id' | 'nome_completo' | 'email' | 'perfil'> | null;
  solicitante_responsavel?: Pick<Profile, 'id' | 'nome_completo' | 'email' | 'perfil'> | null;
  regional?: RxRegional | null;
  historico?: RxDemandaHistorico[];
  anexos?: RxDemandaAnexo[];
}

export interface RxDemandaHistorico {
  id: string;
  demanda_id: string;
  tipo_evento: string;
  usuario_id?: string | null;
  usuario_nome: string;
  perfil: string;
  origem: RxOrigemAcao;
  valor_anterior?: Record<string, unknown> | null;
  valor_novo?: Record<string, unknown> | null;
  observacao?: string | null;
  created_at: string;
}

export interface RxDemandaAnexo {
  id: string;
  demanda_id: string;
  usuario_id?: string | null;
  nome_arquivo: string;
  caminho_arquivo: string;
  tipo_arquivo: string;
  tamanho_bytes: number;
  origem: RxOrigemAcao;
  created_at: string;
  signed_url?: string | null;
}

export interface RxEventoOutbox {
  id: string;
  idempotency_key: string;
  demanda_id: string;
  protocolo: string;
  tipo_evento: string;
  regional_id?: string | null;
  regional_codigo?: string | null;
  destino_grupo_jid?: string | null;
  mensagem_formatada: string;
  payload: Record<string, unknown>;
  status: RxOutboxStatus;
  tentativas: number;
  max_tentativas: number;
  ultimo_erro?: string | null;
  proxima_tentativa_em: string;
  enviado_em?: string | null;
  provider_message_id?: string | null;
  created_at: string;
  updated_at: string;
}
