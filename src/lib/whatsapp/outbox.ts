import type { SupabaseClient } from '@supabase/supabase-js';
import { RxEventoOutbox } from '@/types/rx-demandas';
import {
  createWhatsAppProvider,
  EvolutionApiProvider,
  N8nWebhookProvider,
} from '@/lib/whatsapp/provider';

/**
 * Indica se o disparo imediato da outbox está habilitado (ex.: Evolution API configurada diretamente).
 * Pode ser desativado explicitamente com WHATSAPP_AUTO_DISPATCH=false (ex.: quando n8n fará polling).
 */
export function isWhatsAppAutoDispatchEnabled(): boolean {
  const flag = (process.env.WHATSAPP_AUTO_DISPATCH || '').trim().toLowerCase();
  if (flag === 'false' || flag === '0') return false;

  const providerMode = (process.env.WHATSAPP_PROVIDER || 'n8n')
    .trim()
    .toLowerCase();

  if (providerMode === 'evolution') {
    return new EvolutionApiProvider().isConfigured();
  }

  if (flag === 'true' || flag === '1') {
    return new N8nWebhookProvider().isConfigured();
  }

  return false;
}

/**
 * Calcula atraso de retry exponencial (em minutos) com teto de 60 minutos.
 */
export function computeRetryBackoffMinutes(tentativas: number): number {
  const exp = Math.pow(2, Math.max(0, Math.min(tentativas, 6)));
  return Math.min(60, exp);
}

/**
 * Busca eventos pendentes/re-tentáveis na outbox e opcionalmente faz claim (`PROCESSANDO`)
 * para evitar disparo duplicado quando o n8n faz polling periódico.
 */
export async function fetchPendingOutboxEvents(
  admin: SupabaseClient,
  options: { limit?: number; claim?: boolean } = {}
): Promise<RxEventoOutbox[]> {
  const limit = Math.max(1, Math.min(options.limit || 20, 100));
  const nowIso = new Date().toISOString();

  const { data: candidates, error } = await admin
    .from('rx_eventos_outbox')
    .select('*')
    .in('status', ['PENDENTE', 'ERRO'])
    .lte('proxima_tentativa_em', nowIso)
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error) {
    throw new Error(`Erro ao consultar outbox WhatsApp: ${error.message}`);
  }

  const eligible = ((candidates as RxEventoOutbox[]) || []).filter(
    (ev) => ev.tentativas < ev.max_tentativas
  );

  if (!options.claim || eligible.length === 0) {
    return eligible;
  }

  const claimed: RxEventoOutbox[] = [];
  for (const ev of eligible) {
    const nextRetry = new Date(
      Date.now() + computeRetryBackoffMinutes(ev.tentativas + 1) * 60 * 1000
    ).toISOString();

    const { data: locked } = await admin
      .from('rx_eventos_outbox')
      .update({
        status: 'PROCESSANDO',
        tentativas: ev.tentativas + 1,
        proxima_tentativa_em: nextRetry,
      })
      .eq('id', ev.id)
      .in('status', ['PENDENTE', 'ERRO'])
      .select('*')
      .maybeSingle();

    if (locked) {
      claimed.push(locked as RxEventoOutbox);
    }
  }

  return claimed;
}

/**
 * Registra confirmação de entrega (ACK) ou erro retornado pelo n8n / Evolution API.
 */
export async function acknowledgeOutboxEvent(
  admin: SupabaseClient,
  params: {
    eventId: string;
    success: boolean;
    providerMessageId?: string | null;
    errorMessage?: string | null;
  }
): Promise<RxEventoOutbox | null> {
  const { data: current } = await admin
    .from('rx_eventos_outbox')
    .select('*')
    .eq('id', params.eventId)
    .maybeSingle();

  if (!current) return null;

  const nowIso = new Date().toISOString();
  if (params.success) {
    const { data, error } = await admin
      .from('rx_eventos_outbox')
      .update({
        status: 'ENVIADO',
        enviado_em: nowIso,
        provider_message_id: params.providerMessageId || null,
        ultimo_erro: null,
      })
      .eq('id', params.eventId)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return data as RxEventoOutbox;
  }

  const nextRetry = new Date(
    Date.now() + computeRetryBackoffMinutes((current.tentativas || 1) + 1) * 60 * 1000
  ).toISOString();

  const { data, error } = await admin
    .from('rx_eventos_outbox')
    .update({
      status: 'ERRO',
      ultimo_erro: String(params.errorMessage || 'Falha reportada no envio').slice(0, 500),
      proxima_tentativa_em: nextRetry,
    })
    .eq('id', params.eventId)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data as RxEventoOutbox;
}

/**
 * Despacha ativamente eventos pendentes usando o provedor configurado (Evolution API ou n8n Webhook).
 */
export async function dispatchPendingOutboxEvents(
  admin: SupabaseClient,
  limit = 20
): Promise<{
  processed: number;
  sent: number;
  failed: number;
  results: Array<{ id: string; protocolo: string; ok: boolean; error?: string }>;
}> {
  const provider = createWhatsAppProvider();
  const defaultGroupJid = (process.env.WHATSAPP_DEFAULT_GROUP_JID || '').trim();
  const events = await fetchPendingOutboxEvents(admin, { limit, claim: true });

  let sent = 0;
  let failed = 0;
  const results: Array<{ id: string; protocolo: string; ok: boolean; error?: string }> = [];

  for (const ev of events) {
    const targetJid = ev.destino_grupo_jid || defaultGroupJid;
    if (!targetJid) {
      await acknowledgeOutboxEvent(admin, {
        eventId: ev.id,
        success: false,
        errorMessage:
          'Grupo WhatsApp destino não configurado na regional nem em WHATSAPP_DEFAULT_GROUP_JID.',
      });
      failed++;
      results.push({
        id: ev.id,
        protocolo: ev.protocolo,
        ok: false,
        error: 'Grupo destino ausente',
      });
      continue;
    }

    const sendRes = await provider.sendMessage({
      toJid: targetJid,
      text: ev.mensagem_formatada,
      metadata: {
        outbox_id: ev.id,
        idempotency_key: ev.idempotency_key,
        tipo_evento: ev.tipo_evento,
        ...ev.payload,
      },
    });

    await acknowledgeOutboxEvent(admin, {
      eventId: ev.id,
      success: sendRes.ok,
      providerMessageId: sendRes.providerMessageId,
      errorMessage: sendRes.error,
    });

    // Registrar o ID enviado no log de mensagens para evitar eco/loop quando WHATSAPP_ALLOW_SELF_COMMANDS=true
    if (sendRes.ok && sendRes.providerMessageId) {
      await admin
        .from('rx_whatsapp_mensagens_log')
        .upsert(
          {
            provider_message_id: sendRes.providerMessageId,
            grupo_jid: targetJid,
            participante_jid: targetJid,
            protocolo: ev.protocolo,
            conteudo: ev.mensagem_formatada,
            comando_interpretado: `OUTBOX_${ev.tipo_evento}`,
            resultado: 'ENVIADO',
          },
          { onConflict: 'provider_message_id', ignoreDuplicates: true }
        );
    }

    if (sendRes.ok) sent++;
    else failed++;

    results.push({
      id: ev.id,
      protocolo: ev.protocolo,
      ok: sendRes.ok,
      error: sendRes.error,
    });
  }

  return {
    processed: events.length,
    sent,
    failed,
    results,
  };
}
