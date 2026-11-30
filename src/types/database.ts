export type UserRole = 'solicitante' | 'analista' | 'administrador';
export type UserStatus = 'pendente' | 'ativo' | 'bloqueado' | 'rejeitado';

export type SolicitacaoStatus =
  | 'Nova'
  | 'Aguardando Triagem'
  | 'Em Análise'
  | 'Em Tratamento'
  | 'Aguardando Informação'
  | 'Concluída'
  | 'Cancelada'
  | 'Rejeitada'
  | 'Duplicada'
  | 'Encaminhada';

export type SolicitacaoImpacto = 'Com Impacto' | 'Sem Impacto';
export type SolicitacaoPrioridade = 'Baixa' | 'Média' | 'Alta' | 'Crítica';

export interface Profile {
  id: string;
  nome_completo: string;
  email: string;
  matricula: string;
  area: string;
  regional: string;
  cidade_id?: string | null;
  cidade?: Cidade | null;
  telefone?: string | null;
  perfil: UserRole;
  status: UserStatus;
  ultimo_acesso?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Cidade {
  id: string;
  nome: string;
  uf: string;
  ativo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Rota {
  id: string;
  cidade_id: string;
  cidade?: Cidade;
  nome: string;
  codigo?: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string;
}

export interface TipoProblema {
  id: string;
  nome: string;
  descricao?: string | null;
  sla_padrao_horas: number;
  ativo: boolean;
  created_at: string;
  updated_at: string;
}

export interface ConfiguracaoSLA {
  id: string;
  prioridade: SolicitacaoPrioridade;
  impacto: SolicitacaoImpacto;
  tipo_problema_id?: string | null;
  tipo_problema?: TipoProblema | null;
  horas: number;
  tipo_contagem: 'corridas' | 'uteis';
  percentual_alerta: number;
  created_at: string;
  updated_at: string;
}

export interface Solicitacao {
  id: string;
  protocolo: string;
  solicitante_id: string;
  solicitante?: Profile;
  responsavel_id?: string | null;
  responsavel?: Profile | null;
  cidade_id: string;
  cidade?: Cidade;
  node: string;
  metragem: number;
  tipo_problema_id: string;
  tipo_problema?: TipoProblema;
  problema_outro?: string | null;
  rota_id: string;
  rota?: Rota;
  impacto: SolicitacaoImpacto;
  prioridade: SolicitacaoPrioridade;
  clientes_impactados: number;
  descricao: string;
  contato?: string | null;
  prazo_necessario?: string | null;
  status: SolicitacaoStatus;
  solucao?: string | null;
  protocolo_duplicado?: string | null;
  area_encaminhada?: string | null;
  motivo_cancelamento?: string | null;
  motivo_rejeicao?: string | null;
  prazo_sla?: string | null;
  iniciado_em?: string | null;
  concluido_em?: string | null;
  cancelado_em?: string | null;
  created_at: string;
  updated_at: string;
  anexos?: Anexo[];
  comentarios?: Comentario[];
  historico?: HistoricoSolicitacao[];
}

export interface Comentario {
  id: string;
  solicitacao_id: string;
  usuario_id: string;
  usuario?: Profile;
  comentario: string;
  interno: boolean;
  created_at: string;
  updated_at: string;
}

export interface Anexo {
  id: string;
  solicitacao_id: string;
  comentario_id?: string | null;
  usuario_id: string;
  usuario?: Profile;
  nome_arquivo: string;
  caminho_arquivo: string;
  tipo_arquivo: string;
  tamanho_bytes: number;
  created_at: string;
}

export interface HistoricoSolicitacao {
  id: string;
  solicitacao_id: string;
  usuario_id?: string | null;
  usuario?: Profile | null;
  acao: string;
  status_anterior?: string | null;
  status_novo?: string | null;
  valor_anterior?: Record<string, unknown> | null;
  valor_novo?: Record<string, unknown> | null;
  observacao?: string | null;
  created_at: string;
}

export interface Notificacao {
  id: string;
  usuario_id: string;
  solicitacao_id?: string | null;
  titulo: string;
  mensagem: string;
  lida: boolean;
  link?: string | null;
  created_at: string;
}

export interface Avaliacao {
  id: string;
  solicitacao_id: string;
  usuario_id: string;
  nota: number;
  comentario?: string | null;
  created_at: string;
}

export interface LogAuditoria {
  id: string;
  usuario_id?: string | null;
  usuario?: Profile | null;
  solicitacao_id?: string | null;
  acao: string;
  detalhes?: Record<string, unknown> | null;
  ip?: string | null;
  created_at: string;
}

export interface SLAStatusCalculation {
  status: 'dentro' | 'proximo' | 'fora' | 'concluido';
  label: string;
  colorClass: string;
  badgeBg: string;
  badgeText: string;
  tempoDecorrido: string;
  tempoRestante: string;
  percentualConsumido: number;
}
