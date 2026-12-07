import type { SupabaseClient } from '@supabase/supabase-js';
import { RxDemanda, RxRegional } from '@/types/rx-demandas';
import { normalizeRxText } from '@/lib/rx-demandas/normalizacao';
import {
  dispatchPendingOutboxEvents,
  isWhatsAppAutoDispatchEnabled,
} from '@/lib/whatsapp/outbox';

const APP_BASE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
).replace(/\/$/, '');

export function formatBrDateTime(iso: string | Date | null | undefined): string {
  const date = iso ? new Date(iso) : new Date();
  if (isNaN(date.getTime())) return String(iso || '');
  return date.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function buildDemandaPortalLink(
  protocolo: string,
  target: 'solicitante' | 'cop' = 'solicitante'
): string {
  const path =
    target === 'cop'
      ? `/portal/tratativas-rx?protocolo=${encodeURIComponent(protocolo)}`
      : `/portal/solicitante/fila?protocolo=${encodeURIComponent(protocolo)}`;
  return `${APP_BASE_URL}${path}`;
}

/**
 * Formata a mensagem padrão WhatsApp conforme o modelo corporativo definido.
 */
export function formatNovaDemandaWhatsappMessage(params: {
  protocolo: string;
  node: string;
  cidade: string;
  uf?: string | null;
  regional: string;
  incidenteSgo?: string | null;
  encaminhadoPor: string;
  dataHora?: string | Date;
  motivo?: string | null;
}): string {
  const cidadeDisplay = params.uf
    ? `${params.cidade} (${params.uf})`
    : params.cidade;
  const sgoDisplay = params.incidenteSgo || 'Sem incidente SGO (Proativo)';
  const dataHoraDisplay = formatBrDateTime(params.dataHora);
  const link = buildDemandaPortalLink(params.protocolo, 'solicitante');

  return [
    '🚨 PORTAL COP REDE',
    'NOVA DEMANDA RX',
    '',
    `Protocolo: ${params.protocolo}`,
    `Node: ${params.node}`,
    `Cidade: ${cidadeDisplay}`,
    `Regional: ${params.regional}`,
    `Incidente SGO: ${sgoDisplay}`,
    '',
    'Status: Aguardando análise de HUB/HEADEND',
    '',
    `Encaminhado por: ${params.encaminhadoPor}`,
    `Data/Hora: ${dataHoraDisplay}`,
    '',
    'Ação necessária:',
    params.motivo?.trim() || 'Verificar possível problema de HUB/HEADEND.',
    '',
    'Comandos disponíveis:',
    '',
    `Assumir ${params.node}`,
    `Status ${params.node}`,
    `Analisar ${params.node}`,
    '',
    'Link:',
    link,
  ].join('\n');
}

export function formatEventoDemandaWhatsappMessage(params: {
  tipoEvento: string;
  protocolo: string;
  node: string;
  cidade: string;
  regional: string;
  statusFluxo: string;
  resultadoDiagnostico?: string | null;
  statusPendencia?: string | null;
  responsavelNome: string;
  observacao?: string | null;
  previsaoNormalizacao?: string | null;
  dataHora?: string | Date | null;
}): string {
  const titulos: Record<string, string> = {
    DEMANDA_ASSUMIDA: 'DEMANDA RX ASSUMIDA',
    DIAGNOSTICO_REGISTRADO: 'DIAGNÓSTICO TÉCNICO REGISTRADO',
    DIAGNOSTICO_DEVOLVIDO: 'DIAGNÓSTICO DEVOLVIDO AO COP',
    FIBRA_CONFIRMADA: '⚠️ PROBLEMA DE HUB/HEADEND CONFIRMADO',
    FIBRA_DESCARTADA: '✅ PROBLEMA DE HUB/HEADEND DESCARTADO',
    ANALISE_INCONCLUSIVA: 'ℹ️ ANÁLISE INCONCLUSIVA',
    PENDENCIA_ATUALIZADA: 'ATUALIZAÇÃO DE PENDÊNCIA DE HUB/HEADEND',
    PENDENCIA_RESOLVIDA: '✅ PENDÊNCIA DE HUB/HEADEND RESOLVIDA',
    DEMANDA_ENCERRADA: 'DEMANDA RX ENCERRADA',
    DEMANDA_CANCELADA: 'DEMANDA RX CANCELADA',
  };

  const titulo = titulos[params.tipoEvento] || params.tipoEvento;
  const link = buildDemandaPortalLink(params.protocolo, 'cop');

  const lines = [
    '📡 PORTAL COP REDE',
    titulo,
    '',
    `Protocolo: ${params.protocolo}`,
    `Node: ${params.node} | Cidade: ${params.cidade} | Regional: ${params.regional}`,
    `Status: ${params.statusFluxo}`,
  ];

  if (params.resultadoDiagnostico && params.resultadoDiagnostico !== 'Pendente') {
    const diagLabel =
      params.resultadoDiagnostico === 'Fibra Confirmada'
        ? 'HUB/HEADEND Confirmado'
        : params.resultadoDiagnostico === 'Fibra Descartada'
          ? 'HUB/HEADEND Descartado'
          : params.resultadoDiagnostico;
    lines.push(`Diagnóstico: ${diagLabel}`);
  }
  if (params.statusPendencia && params.statusPendencia !== 'Sem Pendência') {
    lines.push(`Pendência de HUB/HEADEND: ${params.statusPendencia}`);
  }
  if (params.previsaoNormalizacao) {
    lines.push(`Previsão Normalização: ${formatBrDateTime(params.previsaoNormalizacao)}`);
  }

  lines.push(`Responsável: ${params.responsavelNome}`);
  lines.push(`Data/Hora: ${formatBrDateTime(params.dataHora)}`);

  if (params.observacao?.trim()) {
    lines.push('', `Detalhes: ${params.observacao.trim()}`);
  }

  lines.push('', 'Link:', link);
  return lines.join('\n');
}

export function buildOutboxIdempotencyKey(params: {
  demandaId: string;
  tipoEvento: string;
  discriminator?: string;
}): string {
  const disc = params.discriminator ? `:${params.discriminator}` : '';
  return `rx:${params.demandaId}:${params.tipoEvento}${disc}`;
}

/**
 * Enfileira evento na tabela persistente `rx_eventos_outbox` com proteção contra duplicidade.
 */
export async function enqueueRxOutboxEvent(
  admin: SupabaseClient,
  params: {
    idempotencyKey: string;
    demanda: Pick<RxDemanda, 'id' | 'protocolo' | 'node' | 'cidade' | 'uf' | 'regional_id' | 'regional_codigo' | 'regional_nome' | 'incidente_sgo' | 'status_fluxo' | 'resultado_diagnostico' | 'status_pendencia_fibra'>;
    tipoEvento: string;
    destinoGrupoJid?: string | null;
    mensagemFormatada: string;
    extraPayload?: Record<string, unknown>;
  }
): Promise<void> {
  const { error } = await admin.from('rx_eventos_outbox').upsert(
    {
      idempotency_key: params.idempotencyKey,
      demanda_id: params.demanda.id,
      protocolo: params.demanda.protocolo,
      tipo_evento: params.tipoEvento,
      regional_id: params.demanda.regional_id || null,
      regional_codigo: params.demanda.regional_codigo,
      destino_grupo_jid: params.destinoGrupoJid || null,
      mensagem_formatada: params.mensagemFormatada,
      payload: {
        demanda_id: params.demanda.id,
        protocolo: params.demanda.protocolo,
        node: params.demanda.node,
        cidade: params.demanda.cidade,
        uf: params.demanda.uf,
        regional_codigo: params.demanda.regional_codigo,
        regional_nome: params.demanda.regional_nome,
        incidente_sgo: params.demanda.incidente_sgo || null,
        status_fluxo: params.demanda.status_fluxo,
        resultado_diagnostico: params.demanda.resultado_diagnostico,
        status_pendencia_fibra: params.demanda.status_pendencia_fibra,
        ...(params.extraPayload || {}),
      },
      status: 'PENDENTE',
    },
    { onConflict: 'idempotency_key', ignoreDuplicates: true }
  );

  if (error) {
    console.error('[RX Outbox] Erro ao enfileirar evento:', error.message);
    return;
  }

  // Disparo imediato quando Evolution API está configurada diretamente (sem bloquear a operação do Portal)
  if (isWhatsAppAutoDispatchEnabled()) {
    try {
      await dispatchPendingOutboxEvents(admin, 5);
    } catch (dispatchErr: any) {
      console.error(
        '[RX Outbox] Falha no disparo automático imediato (ficará em fila para retry):',
        dispatchErr?.message || dispatchErr
      );
    }
  }
}

/**
 * Envia notificação interna (reutilizando `public.notificacoes` + Realtime no Header)
 * para todos os Solicitantes autorizados para a regional ou cidade da demanda.
 */
export async function notifyAuthorizedSolicitantes(
  admin: SupabaseClient,
  params: {
    demanda: Pick<RxDemanda, 'id' | 'protocolo' | 'node' | 'cidade' | 'cidade_normalizada' | 'uf' | 'regional_id' | 'regional_codigo'>;
    regional?: RxRegional | null;
    titulo: string;
    mensagem: string;
    link: string;
  }
): Promise<number> {
  try {
    const userIds = new Set<string>();

    // 1. Usuários vinculados à regional
    if (params.demanda.regional_id) {
      const { data: regUsers } = await admin
        .from('rx_usuario_regionais')
        .select('usuario_id, usuario:profiles!inner(id, status, perfil)')
        .eq('regional_id', params.demanda.regional_id)
        .eq('ativo', true);

      if (Array.isArray(regUsers)) {
        for (const row of regUsers as any[]) {
          if (row.usuario?.status === 'ativo') {
            userIds.add(row.usuario_id);
          }
        }
      }
    }

    // 2. Usuários vinculados à cidade específica
    const cidadeNorm = normalizeRxText(
      params.demanda.cidade_normalizada || params.demanda.cidade
    );
    const ufNorm = normalizeRxText(params.demanda.uf).slice(0, 2);

    if (cidadeNorm && ufNorm) {
      const { data: cidUsers } = await admin
        .from('rx_usuario_cidades')
        .select('usuario_id, usuario:profiles!inner(id, status, perfil)')
        .eq('cidade_normalizada', cidadeNorm)
        .eq('uf', ufNorm)
        .eq('ativo', true);

      if (Array.isArray(cidUsers)) {
        for (const row of cidUsers as any[]) {
          if (row.usuario?.status === 'ativo') {
            userIds.add(row.usuario_id);
          }
        }
      }
    }

    if (userIds.size === 0) return 0;

    const notifications = Array.from(userIds).map((uid) => ({
      usuario_id: uid,
      solicitacao_id: null,
      titulo: params.titulo,
      mensagem: params.mensagem,
      link: params.link,
      lida: false,
    }));

    const { error } = await admin.from('notificacoes').insert(notifications);
    if (error) {
      console.error('[RX Notificações] Erro ao notificar solicitantes:', error.message);
      return 0;
    }

    return notifications.length;
  } catch (err: any) {
    console.error('[RX Notificações] Exceção ao notificar solicitantes:', err?.message);
    return 0;
  }
}

/**
 * Envia notificação interna para o Analista COP responsável pelo encaminhamento
 * (e para os demais analistas ativos caso necessário).
 */
export async function notifyCopStaff(
  admin: SupabaseClient,
  params: {
    targetUserIds: string[];
    titulo: string;
    mensagem: string;
    link: string;
  }
): Promise<number> {
  try {
    const uniqueIds = Array.from(new Set(params.targetUserIds.filter(Boolean)));
    if (uniqueIds.length === 0) return 0;

    const notifications = uniqueIds.map((uid) => ({
      usuario_id: uid,
      solicitacao_id: null,
      titulo: params.titulo,
      mensagem: params.mensagem,
      link: params.link,
      lida: false,
    }));

    const { error } = await admin.from('notificacoes').insert(notifications);
    if (error) {
      console.error('[RX Notificações] Erro ao notificar COP:', error.message);
      return 0;
    }
    return notifications.length;
  } catch (err: any) {
    console.error('[RX Notificações] Exceção ao notificar COP:', err?.message);
    return 0;
  }
}
