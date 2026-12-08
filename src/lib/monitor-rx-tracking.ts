import type { SupabaseClient } from '@supabase/supabase-js';
import {
  MONITOR_RX_TRATAMENTO_STATUSES,
  MonitorRxAcompanhamento,
  MonitorRxHistoricoEntry,
  MonitorRxTratamentoStatus,
  createDefaultAcompanhamento,
} from '@/lib/monitor-rx';

const AUDITORIA_ACAO = 'MONITOR_RX_ACOMPANHAMENTO';
const AUDITORIA_SAIDA_ACAO = 'MONITOR_RX_SAIDA';

/**
 * Converte o timestamp de `logs_auditoria` para UTC real (ISO).
 * A coluna `logs_auditoria.created_at` possui DEFAULT `timezone('America/Sao_Paulo', now())`
 * em uma coluna TIMESTAMPTZ, o que desloca registros legados em -3h (gravando horário BRT com +00:00).
 * Novos registros gravam `detalhes.atualizado_em_utc` + `created_at` explícito em UTC.
 */
function resolveAuditTimestampUtc(
  createdAt: string,
  detalhes: Record<string, unknown>
): string {
  const explicitUtc =
    typeof detalhes.atualizado_em_utc === 'string'
      ? detalhes.atualizado_em_utc.trim()
      : '';
  if (explicitUtc && !isNaN(Date.parse(explicitUtc))) {
    return explicitUtc;
  }

  // Registro legado gravado pelo DEFAULT do Postgres: interpreta a parede de hora como -03:00 (BRT)
  const raw = String(createdAt || '').trim();
  const match = raw.match(
    /^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2}:\d{2}(?:\.\d+)?)(?:\+00:00|Z)$/
  );
  if (match) {
    const correctedMs = Date.parse(`${match[1]}T${match[2]}-03:00`);
    if (!isNaN(correctedMs)) {
      return new Date(correctedMs).toISOString();
    }
  }
  return raw;
}

function isValidStatus(value: unknown): value is MonitorRxTratamentoStatus {
  return (
    typeof value === 'string' &&
    MONITOR_RX_TRATAMENTO_STATUSES.includes(value as MonitorRxTratamentoStatus)
  );
}

/**
 * Carrega todos os acompanhamentos de eventos do Monitor RX agrupados por base_node.
 * Lê o histórico de `logs_auditoria` (já existente no banco) e, caso a tabela dedicada
 * `monitor_rx_acompanhamentos` também exista, mescla o estado atual com transparência.
 */
export async function getAcompanhamentosMap(
  admin: SupabaseClient
): Promise<Map<string, MonitorRxAcompanhamento>> {
  const result = new Map<string, MonitorRxAcompanhamento>();

  // 1. Carregar histórico de acompanhamentos e saídas da monitoração (ordenado do mais recente para o mais antigo)
  const { data: auditRows, error: auditError } = await admin
    .from('logs_auditoria')
    .select('id, usuario_id, acao, detalhes, created_at')
    .in('acao', [AUDITORIA_ACAO, AUDITORIA_SAIDA_ACAO])
    .order('created_at', { ascending: false })
    .limit(3000);

  const latestExitByNode = new Map<string, string>();

  if (!auditError && Array.isArray(auditRows)) {
    // Normalizar timestamps reais em UTC e ordenar do mais recente para o mais antigo
    const normalizedRows = auditRows
      .map((row) => {
        const detalhes = (row.detalhes || {}) as Record<string, unknown>;
        const tsUtc = resolveAuditTimestampUtc(String(row.created_at), detalhes);
        return { row, detalhes, tsUtc, tsMs: Date.parse(tsUtc) || 0 };
      })
      .sort((a, b) => b.tsMs - a.tsMs);

    for (const { row, detalhes, tsUtc } of normalizedRows) {
      const baseNode = String(detalhes.base_node || '')
        .trim()
        .toUpperCase();
      if (!baseNode) continue;

      if (row.acao === AUDITORIA_SAIDA_ACAO) {
        // Registra saída mais recente (somente se ainda não houve acompanhamento mais novo para este node)
        if (!result.has(baseNode) && !latestExitByNode.has(baseNode)) {
          const exitIso =
            typeof detalhes.saiu_em_utc === 'string' && detalhes.saiu_em_utc
              ? detalhes.saiu_em_utc
              : tsUtc;
          latestExitByNode.set(baseNode, exitIso);
        }
        continue;
      }

      const statusTratamento: MonitorRxTratamentoStatus = isValidStatus(
        detalhes.status_tratamento
      )
        ? detalhes.status_tratamento
        : 'Sem Tratamento';
      const observacao = String(detalhes.observacao || '');
      const atualizadoPorNome = String(
        detalhes.atualizado_por_nome || 'Usuário COP Rede'
      );
      const sgoIds = Array.isArray(detalhes.sgo_ids)
        ? detalhes.sgo_ids
            .map((v) => String(v || '').trim().toUpperCase())
            .filter(Boolean)
        : undefined;

      const atualizadoEmUtc = tsUtc;

      const entry: MonitorRxHistoricoEntry = {
        id: String(row.id),
        status_tratamento: statusTratamento,
        observacao,
        atualizado_por_id: row.usuario_id || null,
        atualizado_por_nome: atualizadoPorNome,
        atualizado_em: atualizadoEmUtc,
        sgo_ids: sgoIds,
      };

      if (!result.has(baseNode)) {
        // Primeiro registro encontrado (mais recente) define o estado atual
        result.set(baseNode, {
          base_node: baseNode,
          status_tratamento: statusTratamento,
          observacao,
          atualizado_por_id: row.usuario_id || null,
          atualizado_por_nome: atualizadoPorNome,
          atualizado_em: atualizadoEmUtc,
          sgo_ids: sgoIds,
          saiu_monitoracao_em: latestExitByNode.get(baseNode) || null,
          historico: [entry],
        });
      } else {
        result.get(baseNode)!.historico.push(entry);
      }
    }
  }

  // 2. Caso a tabela dedicada `monitor_rx_acompanhamentos` exista, incorporar registros dela também
  try {
    const { data: tableRows, error: tableError } = await admin
      .from('monitor_rx_acompanhamentos')
      .select(
        'base_node, status_tratamento, observacao, atualizado_por_id, atualizado_por_nome, atualizado_em'
      )
      .limit(2000);

    if (!tableError && Array.isArray(tableRows)) {
      for (const row of tableRows) {
        const baseNode = String(row.base_node || '')
          .trim()
          .toUpperCase();
        if (!baseNode) continue;

        const statusTratamento: MonitorRxTratamentoStatus = isValidStatus(
          row.status_tratamento
        )
          ? row.status_tratamento
          : 'Sem Tratamento';

        const existing = result.get(baseNode);
        if (!existing) {
          result.set(baseNode, {
            base_node: baseNode,
            status_tratamento: statusTratamento,
            observacao: String(row.observacao || ''),
            atualizado_por_id: row.atualizado_por_id || null,
            atualizado_por_nome: row.atualizado_por_nome || null,
            atualizado_em: row.atualizado_em || null,
            historico: [],
          });
        } else if (
          row.atualizado_em &&
          (!existing.atualizado_em || row.atualizado_em > existing.atualizado_em)
        ) {
          existing.status_tratamento = statusTratamento;
          existing.observacao = String(row.observacao || '');
          existing.atualizado_por_id = row.atualizado_por_id || null;
          existing.atualizado_por_nome = row.atualizado_por_nome || null;
          existing.atualizado_em = row.atualizado_em;
        }
      }
    }
  } catch {
    // Tabela opcional ainda não criada; persistência em logs_auditoria já cobre 100%
  }

  return result;
}

/**
 * Registra em `logs_auditoria` quando um node que estava com acompanhamento ativo
 * (`Tratado` ou `Em Tratamento`) saiu da monitoração (não está mais 100% OFF + CRÍTICO).
 * Assim, somente quando esse alerta retornar futuramente à monitoração será marcado como reincidente.
 */
export async function recordExitedMonitoredNodes(
  admin: SupabaseClient,
  activeBaseNodes: Set<string>,
  acompanhamentosMap: Map<string, MonitorRxAcompanhamento>
): Promise<number> {
  const exitedRows: Array<{
    usuario_id: null;
    acao: string;
    created_at: string;
    detalhes: Record<string, unknown>;
  }> = [];

  const nowIso = new Date().toISOString();

  for (const [baseNode, acomp] of Array.from(acompanhamentosMap.entries())) {
    if (acomp.status_tratamento === 'Sem Tratamento') continue;
    if (acomp.saiu_monitoracao_em) continue; // Saída já registrada para esta tratativa
    if (activeBaseNodes.has(baseNode)) continue; // Continua alarmado na monitoração

    exitedRows.push({
      usuario_id: null,
      acao: AUDITORIA_SAIDA_ACAO,
      created_at: nowIso,
      detalhes: {
        base_node: baseNode,
        saiu_em_utc: nowIso,
        atualizado_em_utc: nowIso,
        status_anterior: acomp.status_tratamento,
      },
    });
  }

  if (exitedRows.length === 0) return 0;

  try {
    const { error } = await admin.from('logs_auditoria').insert(exitedRows);
    if (error) {
      console.error('[Monitor RX] Erro ao registrar saída de alertas:', error.message);
      return 0;
    }
    return exitedRows.length;
  } catch (err: any) {
    console.error('[Monitor RX] Exceção ao registrar saída de alertas:', err?.message);
    return 0;
  }
}

export interface SaveAcompanhamentoInput {
  baseNode: string;
  statusTratamento: MonitorRxTratamentoStatus;
  observacao: string;
  sgoIds?: string[];
  userId: string;
  userName: string;
  userEmail: string;
}

export async function saveAcompanhamento(
  admin: SupabaseClient,
  input: SaveAcompanhamentoInput
): Promise<MonitorRxAcompanhamento> {
  const baseNode = input.baseNode.trim().toUpperCase();
  const observacao = input.observacao.trim();
  const sgoIds = Array.isArray(input.sgoIds)
    ? Array.from(
        new Set(
          input.sgoIds
            .map((id) => String(id || '').trim().toUpperCase())
            .filter(Boolean)
        )
      )
    : [];
  const nowIso = new Date().toISOString();

  // 1. Gravar no histórico permanente (logs_auditoria) com timestamp UTC explícito
  const { error: insertError } = await admin.from('logs_auditoria').insert({
    usuario_id: input.userId,
    acao: AUDITORIA_ACAO,
    created_at: nowIso,
    detalhes: {
      base_node: baseNode,
      status_tratamento: input.statusTratamento,
      observacao,
      sgo_ids: sgoIds,
      atualizado_em_utc: nowIso,
      atualizado_por_nome: input.userName,
      atualizado_por_email: input.userEmail,
    },
  });

  if (insertError) {
    throw new Error(`Erro ao salvar acompanhamento: ${insertError.message}`);
  }

  // 2. Sincronizar também na tabela dedicada caso exista no Supabase
  try {
    await admin.from('monitor_rx_acompanhamentos').upsert(
      {
        base_node: baseNode,
        status_tratamento: input.statusTratamento,
        observacao,
        atualizado_por_id: input.userId,
        atualizado_por_nome: input.userName,
        atualizado_em: nowIso,
        updated_at: nowIso,
      },
      { onConflict: 'base_node' }
    );
  } catch {
    // Tabela opcional; ignorar silenciosamente se ainda não existir
  }

  // 3. Retornar o acompanhamento atualizado com o histórico completo desse node
  const map = await getAcompanhamentosMap(admin);
  return (
    map.get(baseNode) || {
      ...createDefaultAcompanhamento(baseNode),
      status_tratamento: input.statusTratamento,
      observacao,
      atualizado_por_id: input.userId,
      atualizado_por_nome: input.userName,
      atualizado_em: nowIso,
    }
  );
}
