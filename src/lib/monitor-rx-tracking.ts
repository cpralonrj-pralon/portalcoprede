import type { SupabaseClient } from '@supabase/supabase-js';
import {
  MONITOR_RX_TRATAMENTO_STATUSES,
  MonitorRxAcompanhamento,
  MonitorRxHistoricoEntry,
  MonitorRxTratamentoStatus,
  createDefaultAcompanhamento,
} from '@/lib/monitor-rx';

const AUDITORIA_ACAO = 'MONITOR_RX_ACOMPANHAMENTO';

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

  // 1. Carregar histórico completo registrado em logs_auditoria (ordenado do mais recente para o mais antigo)
  const { data: auditRows, error: auditError } = await admin
    .from('logs_auditoria')
    .select('id, usuario_id, detalhes, created_at')
    .eq('acao', AUDITORIA_ACAO)
    .order('created_at', { ascending: false })
    .limit(2000);

  if (!auditError && Array.isArray(auditRows)) {
    for (const row of auditRows) {
      const detalhes = (row.detalhes || {}) as Record<string, unknown>;
      const baseNode = String(detalhes.base_node || '')
        .trim()
        .toUpperCase();
      if (!baseNode) continue;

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

      const entry: MonitorRxHistoricoEntry = {
        id: String(row.id),
        status_tratamento: statusTratamento,
        observacao,
        atualizado_por_id: row.usuario_id || null,
        atualizado_por_nome: atualizadoPorNome,
        atualizado_em: String(row.created_at),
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
          atualizado_em: String(row.created_at),
          sgo_ids: sgoIds,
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

  // 1. Gravar no histórico permanente (logs_auditoria)
  const { error: insertError } = await admin.from('logs_auditoria').insert({
    usuario_id: input.userId,
    acao: AUDITORIA_ACAO,
    detalhes: {
      base_node: baseNode,
      status_tratamento: input.statusTratamento,
      observacao,
      sgo_ids: sgoIds,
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
