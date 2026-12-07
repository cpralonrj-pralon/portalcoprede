import {
  RxRegional,
  RxResultadoDiagnostico,
  RxStatusFluxo,
  RxStatusPendenciaFibra,
  RxUsuarioCidade,
  RxUsuarioRegional,
} from '@/types/rx-demandas';

/**
 * Normalização canônica compatível com a função SQL `public.normalize_rx_text`.
 * Remove acentos, converte para maiúsculas e colapsa espaços.
 */
export function normalizeRxText(input: string | null | undefined): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Normaliza número de WhatsApp para dígitos E.164 (ex.: 5521999998888).
 */
export function normalizeWhatsappPhone(raw: string | null | undefined): string {
  const beforeAt = String(raw || '').split('@')[0] || '';
  const digits = beforeAt.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

/**
 * Converte número ou JID em JID canônico de participante WhatsApp (ex.: 5521999998888@s.whatsapp.net).
 */
export function toWhatsappJid(raw: string | null | undefined): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.includes('@')) {
    const [left, right] = trimmed.split('@');
    const cleanLeft = left.includes(':') ? left.split(':')[0] : left;
    return `${cleanLeft}@${right.toLowerCase()}`;
  }
  const phone = normalizeWhatsappPhone(trimmed);
  return phone ? `${phone}@s.whatsapp.net` : '';
}

/**
 * Gera chave persistente da ocorrência RX considerando Node, Regional e Ciclo do Alarme.
 * Não utiliza apenas o nome do node, permitindo novas ocorrências futuras para o mesmo node
 * em ciclos distintos de alarme.
 */
export function buildOcorrenciaChave(params: {
  node: string;
  regionalCodigo: string;
  cicloAlarme?: string | null;
  incidenteSgo?: string | null;
}): { ocorrenciaChave: string; cicloAlarme: string } {
  const nodeNorm = normalizeRxText(params.node);
  const regNorm = normalizeRxText(params.regionalCodigo || 'GERAL');

  // Se houver incidente SGO correlacionado ou timestamp de ciclo explícito, vincula o ciclo a ele;
  // caso contrário usa janela operacional da data (YYYY-MM-DD) para distinguir novas ocorrências futuras.
  let ciclo = normalizeRxText(params.cicloAlarme);
  if (!ciclo) {
    const sgoNorm = normalizeRxText(params.incidenteSgo);
    const hoje = new Date().toISOString().slice(0, 10);
    ciclo = sgoNorm ? `SGO:${sgoNorm}` : `PROATIVO:${hoje}`;
  }

  return {
    ocorrenciaChave: `${nodeNorm}|${regNorm}|${ciclo}`,
    cicloAlarme: ciclo,
  };
}

/**
 * Resolve automaticamente a Regional correspondente a partir do código informado,
 * grupo do Headend ou UF do node.
 */
export function resolveRegionalMatch(
  regionais: RxRegional[],
  params: {
    regionalCodigo?: string | null;
    grupoHeadend?: string | null;
    uf?: string | null;
  }
): RxRegional | null {
  const ativas = regionais.filter((r) => r.ativo);
  if (ativas.length === 0) return null;

  const codNorm = normalizeRxText(params.regionalCodigo);
  if (codNorm) {
    const byCodigo = ativas.find((r) => normalizeRxText(r.codigo) === codNorm);
    if (byCodigo) return byCodigo;
  }

  // Priorizar UF antes do grupo Headend (ex.: RJ e ES compartilham 'Grupo Rio e ES')
  const ufNorm = normalizeRxText(params.uf);
  if (ufNorm) {
    const byUf = ativas.find((r) =>
      (r.ufs || []).some((u) => normalizeRxText(u) === ufNorm)
    );
    if (byUf) return byUf;
  }

  const grupoNorm = normalizeRxText(params.grupoHeadend);
  if (grupoNorm) {
    const byGrupo = ativas.find((r) =>
      (r.grupos_headend || []).some((g) => normalizeRxText(g) === grupoNorm)
    );
    if (byGrupo) return byGrupo;
  }

  return null;
}

/**
 * Espelho em TypeScript da função RLS `public.usuario_pode_acessar_demanda_rx`
 * para validação dupla na camada de serviço e testes unitários.
 */
export function checkUserScopeAuthorization(params: {
  userId: string;
  userRole: string;
  userStatus: string;
  demanda: {
    regional_id?: string | null;
    regional_codigo?: string | null;
    cidade_normalizada?: string | null;
    cidade?: string | null;
    uf?: string | null;
    solicitante_responsavel_id?: string | null;
  };
  userRegionais: Array<Pick<RxUsuarioRegional, 'regional_id' | 'ativo'> & { regional?: Pick<RxRegional, 'codigo' | 'ufs' | 'ativo'> | null }>;
  userCidades: Array<Pick<RxUsuarioCidade, 'cidade_normalizada' | 'cidade_nome' | 'uf' | 'ativo'>>;
}): boolean {
  if (params.userStatus !== 'ativo') return false;

  if (params.userRole === 'administrador' || params.userRole === 'analista') {
    return true;
  }

  const { demanda } = params;

  if (
    demanda.solicitante_responsavel_id &&
    demanda.solicitante_responsavel_id === params.userId
  ) {
    return true;
  }

  const demRegCod = normalizeRxText(demanda.regional_codigo);
  const demUf = normalizeRxText(demanda.uf);
  const demCidadeNorm = normalizeRxText(demanda.cidade_normalizada || demanda.cidade);

  const authorizedByRegional = params.userRegionais.some((ur) => {
    if (!ur.ativo) return false;
    if (ur.regional && !ur.regional.ativo) return false;
    if (demanda.regional_id && ur.regional_id === demanda.regional_id) return true;
    if (ur.regional && demRegCod && normalizeRxText(ur.regional.codigo) === demRegCod) {
      return true;
    }
    if (
      ur.regional &&
      demUf &&
      (ur.regional.ufs || []).some((u) => normalizeRxText(u) === demUf)
    ) {
      return true;
    }
    return false;
  });

  if (authorizedByRegional) return true;

  const authorizedByCidade = params.userCidades.some((uc) => {
    if (!uc.ativo) return false;
    const ucCidadeNorm = normalizeRxText(uc.cidade_normalizada || uc.cidade_nome);
    const ucUf = normalizeRxText(uc.uf);
    return ucCidadeNorm === demCidadeNorm && ucUf === demUf;
  });

  return authorizedByCidade;
}

export interface DiagnosticoTransitionResult {
  status_fluxo: RxStatusFluxo;
  resultado_diagnostico: Exclude<RxResultadoDiagnostico, 'Pendente'>;
  status_pendencia_fibra: RxStatusPendenciaFibra;
  outbox_evento: 'FIBRA_CONFIRMADA' | 'FIBRA_DESCARTADA' | 'ANALISE_INCONCLUSIVA';
  cria_pendencia: boolean;
}

/**
 * Calcula a transição determinística dos 3 estados separados (Fluxo, Diagnóstico, Pendência)
 * conforme o resultado técnico informado pelo Solicitante.
 */
export function computeDiagnosticoTransition(
  resultado: Exclude<RxResultadoDiagnostico, 'Pendente'>
): DiagnosticoTransitionResult {
  if (resultado === 'Fibra Confirmada') {
    return {
      status_fluxo: 'Em Acompanhamento',
      resultado_diagnostico: 'Fibra Confirmada',
      status_pendencia_fibra: 'Pendência Aberta',
      outbox_evento: 'FIBRA_CONFIRMADA',
      cria_pendencia: true,
    };
  }

  if (resultado === 'Fibra Descartada') {
    return {
      status_fluxo: 'Diagnóstico Devolvido ao COP',
      resultado_diagnostico: 'Fibra Descartada',
      status_pendencia_fibra: 'Sem Pendência',
      outbox_evento: 'FIBRA_DESCARTADA',
      cria_pendencia: false,
    };
  }

  return {
    status_fluxo: 'Diagnóstico Devolvido ao COP',
    resultado_diagnostico: 'Análise Inconclusiva',
    status_pendencia_fibra: 'Sem Pendência',
    outbox_evento: 'ANALISE_INCONCLUSIVA',
    cria_pendencia: false,
  };
}
