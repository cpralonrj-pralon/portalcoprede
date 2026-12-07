import type { SupabaseClient } from '@supabase/supabase-js';
import { SolicitacaoPrioridade, UserRole, UserStatus } from '@/types/database';
import {
  RX_STATUS_FLUXO_ATIVOS,
  RxDemanda,
  RxDemandaAnexo,
  RxDemandaHistorico,
  RxOrigemAcao,
  RxRegional,
  RxResultadoDiagnostico,
  RxStatusPendenciaFibra,
  RxStatusSnapshot,
  RxUsuarioCidade,
  RxUsuarioRegional,
} from '@/types/rx-demandas';
import {
  buildOcorrenciaChave,
  checkUserScopeAuthorization,
  computeDiagnosticoTransition,
  normalizeRxText,
  resolveRegionalMatch,
} from '@/lib/rx-demandas/normalizacao';
import {
  buildOutboxIdempotencyKey,
  enqueueRxOutboxEvent,
  formatEventoDemandaWhatsappMessage,
  formatNovaDemandaWhatsappMessage,
  notifyAuthorizedSolicitantes,
  notifyCopStaff,
} from '@/lib/rx-demandas/notificacoes';

export interface RxActor {
  id: string;
  nome_completo: string;
  email: string;
  perfil: UserRole;
  status: UserStatus;
}

export class RxServiceError extends Error {
  statusCode: number;
  details?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode = 400,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'RxServiceError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function isMissingRxSchemaError(error: any): boolean {
  const code = String(error?.code || '');
  const msg = String(error?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === '42883' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

export async function registrarHistoricoRx(
  admin: SupabaseClient,
  params: {
    demandaId: string;
    tipoEvento: string;
    actor: RxActor;
    origem: RxOrigemAcao;
    valorAnterior?: Record<string, unknown> | null;
    valorNovo?: Record<string, unknown> | null;
    observacao?: string | null;
  }
): Promise<void> {
  const { error } = await admin.from('rx_demandas_historico').insert({
    demanda_id: params.demandaId,
    tipo_evento: params.tipoEvento,
    usuario_id: params.actor.id,
    usuario_nome: params.actor.nome_completo,
    perfil: params.actor.perfil,
    origem: params.origem,
    valor_anterior: params.valorAnterior || null,
    valor_novo: params.valorNovo || null,
    observacao: params.observacao || null,
  });

  if (error) {
    console.error('[RX Histórico] Falha ao gravar evento:', error.message);
  }
}

export async function getUserScope(
  admin: SupabaseClient,
  userId: string
): Promise<{
  userRegionais: Array<RxUsuarioRegional & { regional?: RxRegional | null }>;
  userCidades: RxUsuarioCidade[];
}> {
  const [regRes, cidRes] = await Promise.all([
    admin
      .from('rx_usuario_regionais')
      .select('*, regional:rx_regionais(*)')
      .eq('usuario_id', userId)
      .eq('ativo', true),
    admin
      .from('rx_usuario_cidades')
      .select('*')
      .eq('usuario_id', userId)
      .eq('ativo', true),
  ]);

  return {
    userRegionais: (regRes.data as any[]) || [],
    userCidades: (cidRes.data as RxUsuarioCidade[]) || [],
  };
}

export interface EncaminharDemandaRxInput {
  node: string;
  cidade: string;
  uf: string;
  regional_id?: string | null;
  regional_codigo?: string | null;
  grupo_headend?: string | null;
  cluster?: string | null;
  cmts_list?: string[];
  incidente_sgo?: string | null;
  ciclo_alarme?: string | null;
  status_rx_snapshot?: RxStatusSnapshot;
  prioridade: SolicitacaoPrioridade;
  motivo_encaminhamento: string;
  observacao_cop?: string | null;
  origem?: RxOrigemAcao;
}

/**
 * Fluxo unificado de encaminhamento de alarme RX para análise de fibra (Analista COP / Admin).
 */
export async function encaminharDemandaRx(
  admin: SupabaseClient,
  actor: RxActor,
  input: EncaminharDemandaRxInput
): Promise<{ demanda: RxDemanda; notificacoesEnviadas: number }> {
  if (actor.status !== 'ativo') {
    throw new RxServiceError('Usuário inativo.', 403);
  }
  if (actor.perfil !== 'analista' && actor.perfil !== 'administrador') {
    throw new RxServiceError(
      'Apenas Analistas COP ou Administradores podem encaminhar alarmes RX para análise de fibra.',
      403
    );
  }

  const node = normalizeRxText(input.node);
  const cidade = String(input.cidade || '').trim();
  const cidadeNormalizada = normalizeRxText(cidade);
  const uf = normalizeRxText(input.uf).slice(0, 2);
  const motivo = String(input.motivo_encaminhamento || '').trim();
  const observacaoCop = String(input.observacao_cop || '').trim() || null;
  const incidenteSgo = String(input.incidente_sgo || '').trim() || null;
  const origem: RxOrigemAcao = input.origem || 'PORTAL';

  if (!node || !cidade || uf.length !== 2 || !motivo) {
    throw new RxServiceError(
      'Campos obrigatórios: Node, Cidade, UF e Motivo do encaminhamento.',
      400
    );
  }

  // 1. Resolver Regional
  const { data: regionaisRaw, error: regErr } = await admin
    .from('rx_regionais')
    .select('*')
    .eq('ativo', true);

  if (regErr) {
    if (isMissingRxSchemaError(regErr)) {
      throw new RxServiceError(
        'As tabelas do módulo RX ainda não foram criadas no Supabase. Execute supabase/rx_tratativas_schema.sql e supabase/rx_tratativas_seed.sql.',
        503
      );
    }
    throw new RxServiceError(regErr.message, 500);
  }

  const regionais = (regionaisRaw as RxRegional[]) || [];
  let matchedRegional: RxRegional | null = null;

  if (input.regional_id) {
    matchedRegional = regionais.find((r) => r.id === input.regional_id) || null;
  }
  if (!matchedRegional) {
    matchedRegional = resolveRegionalMatch(regionais, {
      regionalCodigo: input.regional_codigo,
      grupoHeadend: input.grupo_headend,
      uf,
    });
  }

  const regionalCodigo = matchedRegional?.codigo || normalizeRxText(input.regional_codigo || uf);
  const regionalNome = matchedRegional?.nome || `Regional ${regionalCodigo}`;

  // 2. Gerar chave persistente da ocorrência (Node + Regional + Ciclo do alarme)
  const { ocorrenciaChave, cicloAlarme } = buildOcorrenciaChave({
    node,
    regionalCodigo,
    cicloAlarme: input.ciclo_alarme,
    incidenteSgo,
  });

  // 3. Verificar duplicidade ativa para a mesma ocorrência RX
  const { data: existingAtiva } = await admin
    .from('rx_demandas')
    .select('id, protocolo, status_fluxo, node, regional_codigo')
    .eq('ocorrencia_chave', ocorrenciaChave)
    .in('status_fluxo', RX_STATUS_FLUXO_ATIVOS)
    .limit(1);

  if (existingAtiva && existingAtiva.length > 0) {
    const dup = existingAtiva[0];
    throw new RxServiceError(
      `Já existe uma demanda RX ativa (${dup.protocolo} — ${dup.status_fluxo}) para esta ocorrência do node ${node}.`,
      409,
      { existingDemanda: dup }
    );
  }

  // 4. Gerar protocolo único atômico (RX-ANO-000001)
  const { data: protocoloData, error: protoErr } = await admin.rpc(
    'gerar_proximo_protocolo_rx'
  );
  if (protoErr || !protocoloData) {
    throw new RxServiceError(
      `Erro ao gerar protocolo RX: ${protoErr?.message || 'função indisponível'}`,
      500
    );
  }
  const protocolo = String(protocoloData);

  // 5. Inserir demanda RX
  const nowIso = new Date().toISOString();
  const { data: inserted, error: insertErr } = await admin
    .from('rx_demandas')
    .insert({
      protocolo,
      ocorrencia_chave: ocorrenciaChave,
      ciclo_alarme: cicloAlarme,
      node,
      cidade,
      cidade_normalizada: cidadeNormalizada,
      uf,
      regional_id: matchedRegional?.id || null,
      regional_codigo: regionalCodigo,
      regional_nome: regionalNome,
      grupo_headend: input.grupo_headend || null,
      cluster: input.cluster || null,
      cmts_list: Array.isArray(input.cmts_list) ? input.cmts_list : [],
      incidente_sgo: incidenteSgo,
      status_rx_snapshot: input.status_rx_snapshot || {},
      prioridade: input.prioridade || 'Alta',
      motivo_encaminhamento: motivo,
      observacao_cop: observacaoCop,
      encaminhado_por_id: actor.id,
      encaminhado_em: nowIso,
      status_fluxo: 'Aguardando Solicitante',
      resultado_diagnostico: 'Pendente',
      status_pendencia_fibra: 'Sem Pendência',
    })
    .select(
      '*, encaminhado_por:profiles!encaminhado_por_id(id, nome_completo, email, perfil), solicitante_responsavel:profiles!solicitante_responsavel_id(id, nome_completo, email, perfil), regional:rx_regionais(*)'
    )
    .single();

  if (insertErr || !inserted) {
    // Tratar corrida concorrente capturada pelo índice único parcial
    if (insertErr?.code === '23505') {
      const { data: raceExisting } = await admin
        .from('rx_demandas')
        .select('id, protocolo, status_fluxo')
        .eq('ocorrencia_chave', ocorrenciaChave)
        .in('status_fluxo', RX_STATUS_FLUXO_ATIVOS)
        .limit(1);
      const dupProto = raceExisting?.[0]?.protocolo;
      throw new RxServiceError(
        dupProto
          ? `Já existe uma demanda RX ativa (${dupProto}) para esta ocorrência.`
          : 'Demanda duplicada bloqueada para esta ocorrência RX ativa.',
        409,
        { existingDemanda: raceExisting?.[0] }
      );
    }
    throw new RxServiceError(
      insertErr?.message || 'Erro ao registrar demanda RX.',
      500
    );
  }

  const demanda = inserted as RxDemanda;

  // 6. Registrar histórico completo (Criação + Encaminhamento)
  await registrarHistoricoRx(admin, {
    demandaId: demanda.id,
    tipoEvento: 'DEMANDA_CRIADA',
    actor,
    origem,
    valorNovo: {
      protocolo: demanda.protocolo,
      node: demanda.node,
      cidade: demanda.cidade,
      uf: demanda.uf,
      regional_codigo: demanda.regional_codigo,
      prioridade: demanda.prioridade,
      incidente_sgo: demanda.incidente_sgo,
      ocorrencia_chave: demanda.ocorrencia_chave,
    },
    observacao: motivo,
  });

  await registrarHistoricoRx(admin, {
    demandaId: demanda.id,
    tipoEvento: 'DEMANDA_ENCAMINHADA',
    actor,
    origem,
    valorNovo: {
      status_fluxo: demanda.status_fluxo,
      resultado_diagnostico: demanda.resultado_diagnostico,
      status_pendencia_fibra: demanda.status_pendencia_fibra,
    },
    observacao: observacaoCop || `Encaminhada para fila da regional ${demanda.regional_codigo}.`,
  });

  // 7. Notificação interna para os Solicitantes autorizados da Regional/Cidade
  const notificacoesEnviadas = await notifyAuthorizedSolicitantes(admin, {
    demanda,
    regional: matchedRegional,
    titulo: `Nova Demanda RX ${demanda.protocolo} — Node ${demanda.node}`,
    mensagem: `Encaminhada por ${actor.nome_completo} (${demanda.cidade}/${demanda.uf} • Regional ${demanda.regional_codigo}). Motivo: ${motivo}`,
    link: `/portal/solicitante/fila?protocolo=${encodeURIComponent(demanda.protocolo)}`,
  });

  // 8. Enfileirar evento persistente na Outbox para notificação WhatsApp (n8n + Evolution API)
  const mensagemWhatsApp = formatNovaDemandaWhatsappMessage({
    protocolo: demanda.protocolo,
    node: demanda.node,
    cidade: demanda.cidade,
    uf: demanda.uf,
    regional: demanda.regional_codigo,
    incidenteSgo: demanda.incidente_sgo,
    encaminhadoPor: actor.nome_completo,
    dataHora: demanda.encaminhado_em,
    motivo,
  });

  await enqueueRxOutboxEvent(admin, {
    idempotencyKey: buildOutboxIdempotencyKey({
      demandaId: demanda.id,
      tipoEvento: 'NOVA_DEMANDA_RX',
    }),
    demanda,
    tipoEvento: 'NOVA_DEMANDA_RX',
    destinoGrupoJid: matchedRegional?.whatsapp_grupo_jid || null,
    mensagemFormatada: mensagemWhatsApp,
    extraPayload: {
      encaminhado_por: actor.nome_completo,
      motivo_encaminhamento: motivo,
      observacao_cop: observacaoCop,
      prioridade: demanda.prioridade,
    },
  });

  return { demanda, notificacoesEnviadas };
}

export interface ListarDemandasRxFilters {
  regional?: string | null;
  cidade?: string | null;
  status_fluxo?: string | null;
  resultado_diagnostico?: string | null;
  status_pendencia_fibra?: string | null;
  prioridade?: string | null;
  node?: string | null;
  protocolo?: string | null;
  incidente_sgo?: string | null;
  responsavel_id?: string | null;
  search?: string | null;
}

/**
 * Lista demandas RX respeitando estritamente o escopo regional/cidade do Solicitante.
 */
export async function listarDemandasRx(
  admin: SupabaseClient,
  actor: RxActor,
  filters: ListarDemandasRxFilters = {}
): Promise<{
  schemaReady: boolean;
  hasConfiguredScope: boolean;
  demandas: RxDemanda[];
  regionais: RxRegional[];
}> {
  const [demRes, regRes] = await Promise.all([
    admin
      .from('rx_demandas')
      .select(
        '*, encaminhado_por:profiles!encaminhado_por_id(id, nome_completo, email, perfil), solicitante_responsavel:profiles!solicitante_responsavel_id(id, nome_completo, email, perfil), regional:rx_regionais(*)'
      )
      .order('encaminhado_em', { ascending: false })
      .limit(500),
    admin.from('rx_regionais').select('*').eq('ativo', true).order('codigo'),
  ]);

  if (isMissingRxSchemaError(demRes.error) || isMissingRxSchemaError(regRes.error)) {
    return {
      schemaReady: false,
      hasConfiguredScope: true,
      demandas: [],
      regionais: [],
    };
  }

  if (demRes.error) throw new RxServiceError(demRes.error.message, 500);

  let demandas = (demRes.data as RxDemanda[]) || [];
  const regionais = (regRes.data as RxRegional[]) || [];
  let hasConfiguredScope = true;

  // Aplicar autorização estrita de escopo para perfil Solicitante (espelho de RLS)
  if (actor.perfil === 'solicitante') {
    const { userRegionais, userCidades } = await getUserScope(admin, actor.id);
    hasConfiguredScope = userRegionais.length > 0 || userCidades.length > 0;
    demandas = demandas.filter((d) =>
      checkUserScopeAuthorization({
        userId: actor.id,
        userRole: actor.perfil,
        userStatus: actor.status,
        demanda: d,
        userRegionais,
        userCidades,
      })
    );
  }

  // Filtros opcionais
  const regFilter = normalizeRxText(filters.regional);
  const cidFilter = normalizeRxText(filters.cidade);
  const nodeFilter = normalizeRxText(filters.node);
  const protoFilter = normalizeRxText(filters.protocolo);
  const sgoFilter = normalizeRxText(filters.incidente_sgo);
  const searchTerm = normalizeRxText(filters.search);

  demandas = demandas.filter((d) => {
    if (regFilter && normalizeRxText(d.regional_codigo) !== regFilter) return false;
    if (cidFilter && !normalizeRxText(d.cidade).includes(cidFilter)) return false;
    if (filters.status_fluxo && d.status_fluxo !== filters.status_fluxo) return false;
    if (
      filters.resultado_diagnostico &&
      d.resultado_diagnostico !== filters.resultado_diagnostico
    ) {
      return false;
    }
    if (
      filters.status_pendencia_fibra &&
      d.status_pendencia_fibra !== filters.status_pendencia_fibra
    ) {
      return false;
    }
    if (filters.prioridade && d.prioridade !== filters.prioridade) return false;
    if (nodeFilter && !normalizeRxText(d.node).includes(nodeFilter)) return false;
    if (protoFilter && !normalizeRxText(d.protocolo).includes(protoFilter)) return false;
    if (sgoFilter && !normalizeRxText(d.incidente_sgo).includes(sgoFilter)) return false;
    if (filters.responsavel_id) {
      if (filters.responsavel_id === 'SEM_RESPONSAVEL') {
        if (d.solicitante_responsavel_id) return false;
      } else if (filters.responsavel_id === 'MEUS') {
        if (d.solicitante_responsavel_id !== actor.id) return false;
      } else if (d.solicitante_responsavel_id !== filters.responsavel_id) {
        return false;
      }
    }

    if (searchTerm) {
      const hay = normalizeRxText(
        [
          d.protocolo,
          d.node,
          d.cidade,
          d.uf,
          d.regional_codigo,
          d.regional_nome,
          d.incidente_sgo,
          d.motivo_encaminhamento,
          d.solicitante_responsavel?.nome_completo,
          d.encaminhado_por?.nome_completo,
        ].join(' ')
      );
      if (!hay.includes(searchTerm)) return false;
    }

    return true;
  });

  return { schemaReady: true, hasConfiguredScope, demandas, regionais };
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROTOCOLO_RX_REGEX = /^RX-\d{4}-\d{6}$/i;

export async function findDemandaByIdOrProtocolo(
  admin: SupabaseClient,
  idOrProtocoloOrNode: string
): Promise<RxDemanda | null> {
  const clean = String(idOrProtocoloOrNode || '').trim();
  if (!clean) return null;

  const selectCols =
    '*, encaminhado_por:profiles!encaminhado_por_id(id, nome_completo, email, perfil), solicitante_responsavel:profiles!solicitante_responsavel_id(id, nome_completo, email, perfil), regional:rx_regionais(*)';

  if (UUID_REGEX.test(clean) || PROTOCOLO_RX_REGEX.test(clean)) {
    const query = admin.from('rx_demandas').select(selectCols);
    const { data, error } = UUID_REGEX.test(clean)
      ? await query.eq('id', clean).maybeSingle()
      : await query.eq('protocolo', clean.toUpperCase()).maybeSingle();

    if (error) {
      if (isMissingRxSchemaError(error)) {
        throw new RxServiceError('Tabelas RX não configuradas no Supabase.', 503);
      }
      throw new RxServiceError(error.message, 500);
    }

    return (data as RxDemanda) || null;
  }

  // Busca por nome do NODE (priorizando demanda ativa mais recente; fallback para última do histórico)
  const nodeNorm = normalizeRxText(clean);
  const { data: byNode, error } = await admin
    .from('rx_demandas')
    .select(selectCols)
    .eq('node', nodeNorm)
    .order('encaminhado_em', { ascending: false })
    .limit(20);

  if (error) {
    if (isMissingRxSchemaError(error)) {
      throw new RxServiceError('Tabelas RX não configuradas no Supabase.', 503);
    }
    throw new RxServiceError(error.message, 500);
  }

  const rows = (byNode as RxDemanda[]) || [];
  if (rows.length === 0) return null;

  const active = rows.find((r) => RX_STATUS_FLUXO_ATIVOS.includes(r.status_fluxo));
  return active || rows[0];
}

export async function assertActorCanAccessDemanda(
  admin: SupabaseClient,
  actor: RxActor,
  demanda: RxDemanda
): Promise<void> {
  if (actor.status !== 'ativo') {
    throw new RxServiceError('Usuário inativo.', 403);
  }
  if (actor.perfil === 'administrador' || actor.perfil === 'analista') {
    return;
  }

  const { userRegionais, userCidades } = await getUserScope(admin, actor.id);
  const allowed = checkUserScopeAuthorization({
    userId: actor.id,
    userRole: actor.perfil,
    userStatus: actor.status,
    demanda,
    userRegionais,
    userCidades,
  });

  if (!allowed) {
    throw new RxServiceError(
      'Você não possui autorização para visualizar ou operar demandas desta regional/cidade.',
      403
    );
  }
}

/**
 * Carrega detalhes completos da demanda RX, histórico e anexos com URLs assinadas temporárias.
 */
export async function obterDemandaRxDetalhes(
  admin: SupabaseClient,
  actor: RxActor,
  idOrProtocolo: string
): Promise<{
  demanda: RxDemanda;
  historico: RxDemandaHistorico[];
  anexos: RxDemandaAnexo[];
}> {
  const demanda = await findDemandaByIdOrProtocolo(admin, idOrProtocolo);
  if (!demanda) {
    throw new RxServiceError('Demanda RX não encontrada.', 404);
  }

  await assertActorCanAccessDemanda(admin, actor, demanda);

  const [histRes, anexosRes] = await Promise.all([
    admin
      .from('rx_demandas_historico')
      .select('*')
      .eq('demanda_id', demanda.id)
      .order('created_at', { ascending: false }),
    admin
      .from('rx_demandas_anexos')
      .select('*')
      .eq('demanda_id', demanda.id)
      .order('created_at', { ascending: false }),
  ]);

  const historico = (histRes.data as RxDemandaHistorico[]) || [];
  const rawAnexos = (anexosRes.data as RxDemandaAnexo[]) || [];

  // Gerar URLs assinadas temporárias (1h) para cada anexo no bucket privado
  const anexos: RxDemandaAnexo[] = await Promise.all(
    rawAnexos.map(async (anexo) => {
      try {
        const { data: signed } = await admin.storage
          .from('solicitacoes-anexos')
          .createSignedUrl(anexo.caminho_arquivo, 3600);
        return { ...anexo, signed_url: signed?.signedUrl || null };
      } catch {
        return { ...anexo, signed_url: null };
      }
    })
  );

  return { demanda, historico, anexos };
}

/**
 * Atribuição ATÔMICA da demanda RX ao Solicitante autorizado (impede atribuições simultâneas).
 * Compartilhada entre Portal e Bot WhatsApp.
 */
export async function assumirDemandaRx(
  admin: SupabaseClient,
  actor: RxActor,
  idOrProtocolo: string,
  origem: RxOrigemAcao = 'PORTAL'
): Promise<RxDemanda> {
  const demanda = await findDemandaByIdOrProtocolo(admin, idOrProtocolo);
  if (!demanda) {
    throw new RxServiceError('Demanda RX não encontrada.', 404);
  }

  await assertActorCanAccessDemanda(admin, actor, demanda);

  if (demanda.status_fluxo !== 'Aguardando Solicitante') {
    const respNome = demanda.solicitante_responsavel?.nome_completo;
    throw new RxServiceError(
      respNome
        ? `Esta demanda já está em "${demanda.status_fluxo}" sob responsabilidade de ${respNome}.`
        : `Esta demanda não pode ser assumida pois está no status "${demanda.status_fluxo}".`,
      409
    );
  }

  // Executa função SQL atômica (UPDATE ... WHERE status_fluxo = 'Aguardando Solicitante' AND solicitante_responsavel_id IS NULL)
  const { data: rpcRows, error: rpcError } = await admin.rpc(
    'assumir_demanda_rx_atomico',
    {
      p_demanda_id: demanda.id,
      p_usuario_id: actor.id,
    }
  );

  if (rpcError) {
    throw new RxServiceError(
      `Erro ao assumir demanda atomicamente: ${rpcError.message}`,
      500
    );
  }

  const updatedRows = Array.isArray(rpcRows) ? rpcRows : rpcRows ? [rpcRows] : [];
  if (updatedRows.length === 0) {
    // Outra requisição assumiu no mesmo milissegundo
    const latest = await findDemandaByIdOrProtocolo(admin, demanda.id);
    const resp = latest?.solicitante_responsavel?.nome_completo || 'outro responsável';
    throw new RxServiceError(
      `Demanda ${demanda.protocolo} acabou de ser assumida por ${resp}.`,
      409
    );
  }

  const nowIso = new Date().toISOString();
  await admin
    .from('rx_demandas')
    .update({ assumido_em: nowIso, updated_at: nowIso })
    .eq('id', demanda.id);

  const updated = (await findDemandaByIdOrProtocolo(admin, demanda.id)) || demanda;

  // Registrar auditoria
  await registrarHistoricoRx(admin, {
    demandaId: updated.id,
    tipoEvento: 'DEMANDA_ASSUMIDA',
    actor,
    origem,
    valorAnterior: {
      status_fluxo: demanda.status_fluxo,
      solicitante_responsavel_id: demanda.solicitante_responsavel_id || null,
    },
    valorNovo: {
      status_fluxo: updated.status_fluxo,
      solicitante_responsavel_id: actor.id,
      solicitante_responsavel_nome: actor.nome_completo,
    },
    observacao: `Demanda assumida por ${actor.nome_completo} via ${origem}.`,
  });

  // Notificação interna para o Analista COP que encaminhou
  await notifyCopStaff(admin, {
    targetUserIds: [updated.encaminhado_por_id],
    titulo: `Demanda ${updated.protocolo} assumida`,
    mensagem: `${actor.nome_completo} assumiu a análise de fibra do node ${updated.node} (${updated.cidade}/${updated.uf}).`,
    link: `/portal/tratativas-rx?protocolo=${encodeURIComponent(updated.protocolo)}`,
  });

  // Enfileirar notificação WhatsApp na Outbox
  const msg = formatEventoDemandaWhatsappMessage({
    tipoEvento: 'DEMANDA_ASSUMIDA',
    protocolo: updated.protocolo,
    node: updated.node,
    cidade: `${updated.cidade}/${updated.uf}`,
    regional: updated.regional_codigo,
    statusFluxo: updated.status_fluxo,
    responsavelNome: actor.nome_completo,
    dataHora: updated.assumido_em,
  });

  await enqueueRxOutboxEvent(admin, {
    idempotencyKey: buildOutboxIdempotencyKey({
      demandaId: updated.id,
      tipoEvento: 'DEMANDA_ASSUMIDA',
      discriminator: actor.id,
    }),
    demanda: updated,
    tipoEvento: 'DEMANDA_ASSUMIDA',
    destinoGrupoJid: updated.regional?.whatsapp_grupo_jid || null,
    mensagemFormatada: msg,
    extraPayload: {
      responsavel: actor.nome_completo,
      origem,
    },
  });

  return updated;
}

/**
 * Registra uma observação complementar no histórico da demanda RX.
 */
export async function adicionarObservacaoDemandaRx(
  admin: SupabaseClient,
  actor: RxActor,
  idOrProtocolo: string,
  observacao: string,
  origem: RxOrigemAcao = 'PORTAL'
): Promise<RxDemandaHistorico> {
  const texto = String(observacao || '').trim();
  if (texto.length < 3) {
    throw new RxServiceError('Informe uma observação com ao menos 3 caracteres.', 400);
  }

  const demanda = await findDemandaByIdOrProtocolo(admin, idOrProtocolo);
  if (!demanda) {
    throw new RxServiceError('Demanda RX não encontrada.', 404);
  }

  await assertActorCanAccessDemanda(admin, actor, demanda);

  const { data, error } = await admin
    .from('rx_demandas_historico')
    .insert({
      demanda_id: demanda.id,
      tipo_evento: 'OBSERVACAO_REGISTRADA',
      usuario_id: actor.id,
      usuario_nome: actor.nome_completo,
      perfil: actor.perfil,
      origem,
      observacao: texto,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new RxServiceError(error?.message || 'Erro ao registrar observação.', 500);
  }

  return data as RxDemandaHistorico;
}

export interface RegistrarDiagnosticoRxInput {
  resultado_diagnostico: Exclude<RxResultadoDiagnostico, 'Pendente'>;
  diagnostico_tecnico: string;
  acoes_realizadas?: string | null;
  observacao_solicitante?: string | null;
  previsao_normalizacao?: string | null;
  origem?: RxOrigemAcao;
}

/**
 * Registra o diagnóstico técnico do Solicitante e devolve automaticamente o resultado ao COP Rede.
 * Compartilhada entre Portal e Bot WhatsApp (zero duplicação de regra).
 */
export async function registrarDiagnosticoRx(
  admin: SupabaseClient,
  actor: RxActor,
  idOrProtocolo: string,
  input: RegistrarDiagnosticoRxInput
): Promise<RxDemanda> {
  const diagnosticoTecnico = String(input.diagnostico_tecnico || '').trim();
  if (diagnosticoTecnico.length < 5) {
    throw new RxServiceError(
      'O diagnóstico técnico é obrigatório (mínimo 5 caracteres).',
      400
    );
  }

  const origem: RxOrigemAcao = input.origem || 'PORTAL';
  let demanda = await findDemandaByIdOrProtocolo(admin, idOrProtocolo);
  if (!demanda) {
    throw new RxServiceError('Demanda RX não encontrada.', 404);
  }

  await assertActorCanAccessDemanda(admin, actor, demanda);

  if (
    demanda.status_fluxo === 'Encerrada' ||
    demanda.status_fluxo === 'Cancelada' ||
    demanda.status_fluxo === 'Resolvida'
  ) {
    throw new RxServiceError(
      `Demanda ${demanda.protocolo} já se encontra no status final "${demanda.status_fluxo}".`,
      409
    );
  }

  const isStaff = actor.perfil === 'analista' || actor.perfil === 'administrador';

  // Se ainda aguardando solicitante, assume atomicamente antes de registrar o diagnóstico
  if (demanda.status_fluxo === 'Aguardando Solicitante') {
    demanda = await assumirDemandaRx(admin, actor, demanda.id, origem);
  } else if (
    demanda.solicitante_responsavel_id &&
    demanda.solicitante_responsavel_id !== actor.id &&
    !isStaff
  ) {
    throw new RxServiceError(
      `Esta demanda está atribuída a ${
        demanda.solicitante_responsavel?.nome_completo || 'outro responsável'
      }. Apenas o responsável atual pode registrar o diagnóstico.`,
      403
    );
  }

  const transition = computeDiagnosticoTransition(input.resultado_diagnostico);
  const nowIso = new Date().toISOString();

  let previsaoIso: string | null = null;
  if (transition.cria_pendencia && input.previsao_normalizacao) {
    const parsedPrev = new Date(input.previsao_normalizacao);
    if (!isNaN(parsedPrev.getTime())) {
      previsaoIso = parsedPrev.toISOString();
    }
  }

  const acoesRealizadas = String(input.acoes_realizadas || '').trim() || null;
  const obsSolicitante = String(input.observacao_solicitante || '').trim() || null;

  const { error: updateErr } = await admin
    .from('rx_demandas')
    .update({
      status_fluxo: transition.status_fluxo,
      resultado_diagnostico: transition.resultado_diagnostico,
      status_pendencia_fibra: transition.status_pendencia_fibra,
      diagnostico_tecnico: diagnosticoTecnico,
      acoes_realizadas: acoesRealizadas,
      observacao_solicitante: obsSolicitante,
      diagnostico_registrado_em: nowIso,
      diagnostico_devolvido_em: nowIso,
      previsao_normalizacao: previsaoIso,
    })
    .eq('id', demanda.id);

  if (updateErr) {
    throw new RxServiceError(
      `Erro ao registrar diagnóstico técnico: ${updateErr.message}`,
      500
    );
  }

  const updated = (await findDemandaByIdOrProtocolo(admin, demanda.id)) || demanda;

  const valorAnterior = {
    status_fluxo: demanda.status_fluxo,
    resultado_diagnostico: demanda.resultado_diagnostico,
    status_pendencia_fibra: demanda.status_pendencia_fibra,
  };
  const valorNovo = {
    status_fluxo: updated.status_fluxo,
    resultado_diagnostico: updated.resultado_diagnostico,
    status_pendencia_fibra: updated.status_pendencia_fibra,
    previsao_normalizacao: previsaoIso,
  };

  // Auditoria completa: diagnóstico registrado, devolvido ao COP e criação de pendência (se fibra confirmada)
  await registrarHistoricoRx(admin, {
    demandaId: updated.id,
    tipoEvento: 'DIAGNOSTICO_REGISTRADO',
    actor,
    origem,
    valorAnterior,
    valorNovo,
    observacao: `${transition.resultado_diagnostico}: ${diagnosticoTecnico}${
      acoesRealizadas ? `\nAções realizadas: ${acoesRealizadas}` : ''
    }${obsSolicitante ? `\nObs.: ${obsSolicitante}` : ''}`,
  });

  await registrarHistoricoRx(admin, {
    demandaId: updated.id,
    tipoEvento: 'DIAGNOSTICO_DEVOLVIDO',
    actor,
    origem,
    valorNovo: {
      status_fluxo: updated.status_fluxo,
      resultado_diagnostico: updated.resultado_diagnostico,
    },
    observacao: `Diagnóstico "${transition.resultado_diagnostico}" devolvido automaticamente ao COP Rede.`,
  });

  if (transition.cria_pendencia) {
    await registrarHistoricoRx(admin, {
      demandaId: updated.id,
      tipoEvento: 'PENDENCIA_CRIADA',
      actor,
      origem,
      valorNovo: {
        status_pendencia_fibra: updated.status_pendencia_fibra,
        previsao_normalizacao: previsaoIso,
      },
      observacao:
        'Pendência de fibra aberta e mantida em acompanhamento com o Solicitante até confirmação de normalização.',
    });
  }

  // Notificação interna para o Analista COP
  await notifyCopStaff(admin, {
    targetUserIds: [updated.encaminhado_por_id],
    titulo: `Diagnóstico ${updated.protocolo}: ${transition.resultado_diagnostico}`,
    mensagem: `Node ${updated.node} (${updated.cidade}/${updated.uf}) analisado por ${actor.nome_completo}. Diagnóstico: ${diagnosticoTecnico}`,
    link: `/portal/tratativas-rx?protocolo=${encodeURIComponent(updated.protocolo)}`,
  });

  // Enfileirar notificação WhatsApp na Outbox
  const msg = formatEventoDemandaWhatsappMessage({
    tipoEvento: transition.outbox_evento,
    protocolo: updated.protocolo,
    node: updated.node,
    cidade: `${updated.cidade}/${updated.uf}`,
    regional: updated.regional_codigo,
    statusFluxo: updated.status_fluxo,
    resultadoDiagnostico: updated.resultado_diagnostico,
    statusPendencia: updated.status_pendencia_fibra,
    responsavelNome: actor.nome_completo,
    observacao: diagnosticoTecnico,
    previsaoNormalizacao: previsaoIso,
    dataHora: nowIso,
  });

  await enqueueRxOutboxEvent(admin, {
    idempotencyKey: buildOutboxIdempotencyKey({
      demandaId: updated.id,
      tipoEvento: transition.outbox_evento,
      discriminator: nowIso.slice(0, 16),
    }),
    demanda: updated,
    tipoEvento: transition.outbox_evento,
    destinoGrupoJid: updated.regional?.whatsapp_grupo_jid || null,
    mensagemFormatada: msg,
    extraPayload: {
      diagnostico_tecnico: diagnosticoTecnico,
      acoes_realizadas: acoesRealizadas,
      observacao_solicitante: obsSolicitante,
      previsao_normalizacao: previsaoIso,
      responsavel: actor.nome_completo,
      origem,
    },
  });

  return updated;
}

export interface AtualizarPendenciaFibraInput {
  status_pendencia_fibra: Exclude<RxStatusPendenciaFibra, 'Sem Pendência'>;
  observacao: string;
  previsao_normalizacao?: string | null;
  origem?: RxOrigemAcao;
}

/**
 * Atualiza o andamento da pendência de fibra vinculada ao Solicitante (ou confirma resolução pelo COP).
 * Compartilhada entre Portal e Bot WhatsApp.
 */
export async function atualizarPendenciaFibraRx(
  admin: SupabaseClient,
  actor: RxActor,
  idOrProtocolo: string,
  input: AtualizarPendenciaFibraInput
): Promise<RxDemanda> {
  const observacao = String(input.observacao || '').trim();
  if (observacao.length < 3) {
    throw new RxServiceError(
      'Informe uma observação descrevendo a atualização da pendência (mínimo 3 caracteres).',
      400
    );
  }

  const origem: RxOrigemAcao = input.origem || 'PORTAL';
  const demanda = await findDemandaByIdOrProtocolo(admin, idOrProtocolo);
  if (!demanda) {
    throw new RxServiceError('Demanda RX não encontrada.', 404);
  }

  await assertActorCanAccessDemanda(admin, actor, demanda);

  if (demanda.resultado_diagnostico !== 'Fibra Confirmada') {
    throw new RxServiceError(
      'Esta demanda não possui pendência de fibra confirmada.',
      400
    );
  }

  if (demanda.status_fluxo === 'Encerrada' || demanda.status_fluxo === 'Cancelada') {
    throw new RxServiceError(
      `Demanda ${demanda.protocolo} já está no status "${demanda.status_fluxo}".`,
      409
    );
  }

  const isStaff = actor.perfil === 'analista' || actor.perfil === 'administrador';
  if (
    !isStaff &&
    demanda.solicitante_responsavel_id &&
    demanda.solicitante_responsavel_id !== actor.id
  ) {
    throw new RxServiceError(
      'Apenas o Solicitante responsável ou a equipe COP podem atualizar esta pendência.',
      403
    );
  }

  if (input.status_pendencia_fibra === 'Resolvida' && !isStaff) {
    throw new RxServiceError(
      'O encerramento/resolução final da pendência exige validação do Analista COP. Marque como "Aguardando Validação COP" para notificar a central.',
      403
    );
  }

  const nowIso = new Date().toISOString();
  let previsaoIso: string | null | undefined = undefined;
  if (input.previsao_normalizacao !== undefined) {
    if (!input.previsao_normalizacao) {
      previsaoIso = null;
    } else {
      const parsed = new Date(input.previsao_normalizacao);
      if (!isNaN(parsed.getTime())) previsaoIso = parsed.toISOString();
    }
  }

  const isResolvida = input.status_pendencia_fibra === 'Resolvida';
  const updatePayload: Record<string, unknown> = {
    status_pendencia_fibra: input.status_pendencia_fibra,
    observacao_solicitante: observacao,
    status_fluxo: isResolvida ? 'Resolvida' : 'Em Acompanhamento',
  };
  if (previsaoIso !== undefined) {
    updatePayload.previsao_normalizacao = previsaoIso;
  }
  if (isResolvida) {
    updatePayload.pendencia_resolvida_em = nowIso;
  }

  const { error: updErr } = await admin
    .from('rx_demandas')
    .update(updatePayload)
    .eq('id', demanda.id);

  if (updErr) {
    throw new RxServiceError(
      `Erro ao atualizar pendência de fibra: ${updErr.message}`,
      500
    );
  }

  const updated = (await findDemandaByIdOrProtocolo(admin, demanda.id)) || demanda;
  const tipoEvento = isResolvida ? 'PENDENCIA_RESOLVIDA' : 'PENDENCIA_ATUALIZADA';

  await registrarHistoricoRx(admin, {
    demandaId: updated.id,
    tipoEvento,
    actor,
    origem,
    valorAnterior: {
      status_fluxo: demanda.status_fluxo,
      status_pendencia_fibra: demanda.status_pendencia_fibra,
      previsao_normalizacao: demanda.previsao_normalizacao,
    },
    valorNovo: {
      status_fluxo: updated.status_fluxo,
      status_pendencia_fibra: updated.status_pendencia_fibra,
      previsao_normalizacao: updated.previsao_normalizacao,
    },
    observacao,
  });

  // Notificação interna para COP ou Solicitante
  const notifyTargets = isStaff
    ? [updated.solicitante_responsavel_id || '']
    : [updated.encaminhado_por_id];

  await notifyCopStaff(admin, {
    targetUserIds: notifyTargets,
    titulo: isResolvida
      ? `Pendência Resolvida — ${updated.protocolo}`
      : `Atualização de Pendência — ${updated.protocolo}`,
    mensagem: `Node ${updated.node}: ${updated.status_pendencia_fibra} por ${actor.nome_completo}. ${observacao}`,
    link: isStaff
      ? `/portal/solicitante/fila?protocolo=${encodeURIComponent(updated.protocolo)}`
      : `/portal/tratativas-rx?protocolo=${encodeURIComponent(updated.protocolo)}`,
  });

  // Enfileirar na Outbox WhatsApp
  const msg = formatEventoDemandaWhatsappMessage({
    tipoEvento,
    protocolo: updated.protocolo,
    node: updated.node,
    cidade: `${updated.cidade}/${updated.uf}`,
    regional: updated.regional_codigo,
    statusFluxo: updated.status_fluxo,
    resultadoDiagnostico: updated.resultado_diagnostico,
    statusPendencia: updated.status_pendencia_fibra,
    responsavelNome: actor.nome_completo,
    observacao,
    previsaoNormalizacao: updated.previsao_normalizacao,
    dataHora: nowIso,
  });

  await enqueueRxOutboxEvent(admin, {
    idempotencyKey: buildOutboxIdempotencyKey({
      demandaId: updated.id,
      tipoEvento,
      discriminator: `${updated.status_pendencia_fibra}:${nowIso.slice(0, 16)}`,
    }),
    demanda: updated,
    tipoEvento,
    destinoGrupoJid: updated.regional?.whatsapp_grupo_jid || null,
    mensagemFormatada: msg,
    extraPayload: {
      status_pendencia_fibra: updated.status_pendencia_fibra,
      previsao_normalizacao: updated.previsao_normalizacao,
      observacao,
      origem,
    },
  });

  return updated;
}

export type CopDemandaActionType =
  | 'SOLICITAR_INFORMACOES'
  | 'CONFIRMAR_RESOLUCAO'
  | 'ENCERRAR'
  | 'CANCELAR';

export interface ExecutarAcaoCopInput {
  acao: CopDemandaActionType;
  observacao?: string | null;
  origem?: RxOrigemAcao;
}

/**
 * Executa ações gerenciais do Analista COP Rede sobre uma demanda RX.
 */
export async function executarAcaoCopDemandaRx(
  admin: SupabaseClient,
  actor: RxActor,
  idOrProtocolo: string,
  input: ExecutarAcaoCopInput
): Promise<RxDemanda> {
  if (actor.status !== 'ativo') {
    throw new RxServiceError('Usuário inativo.', 403);
  }
  if (actor.perfil !== 'analista' && actor.perfil !== 'administrador') {
    throw new RxServiceError(
      'Apenas Analistas COP ou Administradores podem executar esta ação.',
      403
    );
  }

  const demanda = await findDemandaByIdOrProtocolo(admin, idOrProtocolo);
  if (!demanda) {
    throw new RxServiceError('Demanda RX não encontrada.', 404);
  }

  const obs = String(input.observacao || '').trim();
  const origem: RxOrigemAcao = input.origem || 'PORTAL';
  const nowIso = new Date().toISOString();

  if (
    (input.acao === 'SOLICITAR_INFORMACOES' || input.acao === 'CANCELAR') &&
    obs.length < 5
  ) {
    throw new RxServiceError(
      'Informe uma justificativa/observação (mínimo 5 caracteres).',
      400
    );
  }

  const updatePayload: Record<string, unknown> = {};
  let tipoEvento = '';
  let outboxEvento: string | null = null;

  if (input.acao === 'SOLICITAR_INFORMACOES') {
    updatePayload.status_fluxo = 'Aguardando Informações';
    tipoEvento = 'INFORMACOES_SOLICITADAS';
    outboxEvento = 'PENDENCIA_ATUALIZADA';
  } else if (input.acao === 'CONFIRMAR_RESOLUCAO') {
    updatePayload.status_fluxo = 'Resolvida';
    if (demanda.resultado_diagnostico === 'Fibra Confirmada') {
      updatePayload.status_pendencia_fibra = 'Resolvida';
      updatePayload.pendencia_resolvida_em = nowIso;
    }
    tipoEvento = 'PENDENCIA_RESOLVIDA';
    outboxEvento = 'PENDENCIA_RESOLVIDA';
  } else if (input.acao === 'ENCERRAR') {
    updatePayload.status_fluxo = 'Encerrada';
    updatePayload.encerrado_em = nowIso;
    updatePayload.encerrado_por_id = actor.id;
    if (
      demanda.resultado_diagnostico === 'Fibra Confirmada' &&
      demanda.status_pendencia_fibra !== 'Resolvida'
    ) {
      updatePayload.status_pendencia_fibra = 'Resolvida';
      updatePayload.pendencia_resolvida_em = nowIso;
    }
    tipoEvento = 'DEMANDA_ENCERRADA';
    outboxEvento = 'DEMANDA_ENCERRADA';
  } else if (input.acao === 'CANCELAR') {
    updatePayload.status_fluxo = 'Cancelada';
    updatePayload.motivo_cancelamento = obs;
    updatePayload.encerrado_em = nowIso;
    updatePayload.encerrado_por_id = actor.id;
    tipoEvento = 'DEMANDA_CANCELADA';
    outboxEvento = 'DEMANDA_CANCELADA';
  } else {
    throw new RxServiceError('Ação operacional inválida.', 400);
  }

  const { error: updErr } = await admin
    .from('rx_demandas')
    .update(updatePayload)
    .eq('id', demanda.id);

  if (updErr) {
    throw new RxServiceError(`Erro ao atualizar demanda RX: ${updErr.message}`, 500);
  }

  const updated = (await findDemandaByIdOrProtocolo(admin, demanda.id)) || demanda;

  await registrarHistoricoRx(admin, {
    demandaId: updated.id,
    tipoEvento,
    actor,
    origem,
    valorAnterior: {
      status_fluxo: demanda.status_fluxo,
      status_pendencia_fibra: demanda.status_pendencia_fibra,
    },
    valorNovo: {
      status_fluxo: updated.status_fluxo,
      status_pendencia_fibra: updated.status_pendencia_fibra,
    },
    observacao: obs || `Ação ${input.acao} executada pelo COP Rede.`,
  });

  if (updated.solicitante_responsavel_id) {
    await notifyCopStaff(admin, {
      targetUserIds: [updated.solicitante_responsavel_id],
      titulo: `Demanda ${updated.protocolo} — ${updated.status_fluxo}`,
      mensagem: `COP Rede (${actor.nome_completo}) atualizou o node ${updated.node} para "${updated.status_fluxo}". ${obs}`,
      link: `/portal/solicitante/fila?protocolo=${encodeURIComponent(updated.protocolo)}`,
    });
  }

  if (outboxEvento) {
    const msg = formatEventoDemandaWhatsappMessage({
      tipoEvento: outboxEvento,
      protocolo: updated.protocolo,
      node: updated.node,
      cidade: `${updated.cidade}/${updated.uf}`,
      regional: updated.regional_codigo,
      statusFluxo: updated.status_fluxo,
      resultadoDiagnostico: updated.resultado_diagnostico,
      statusPendencia: updated.status_pendencia_fibra,
      responsavelNome: actor.nome_completo,
      observacao: obs || `Demanda atualizada para ${updated.status_fluxo}.`,
      dataHora: nowIso,
    });

    await enqueueRxOutboxEvent(admin, {
      idempotencyKey: buildOutboxIdempotencyKey({
        demandaId: updated.id,
        tipoEvento: outboxEvento,
        discriminator: `${input.acao}:${nowIso.slice(0, 16)}`,
      }),
      demanda: updated,
      tipoEvento: outboxEvento,
      destinoGrupoJid: updated.regional?.whatsapp_grupo_jid || null,
      mensagemFormatada: msg,
      extraPayload: { acao: input.acao, observacao: obs, origem },
    });
  }

  return updated;
}
