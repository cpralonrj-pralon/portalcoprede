import type { SupabaseClient } from '@supabase/supabase-js';
import {
  RxActor,
  RxServiceError,
  assertActorCanAccessDemanda,
  assumirDemandaRx,
  atualizarPendenciaFibraRx,
  findDemandaByIdOrProtocolo,
  listarDemandasRx,
  obterDemandaRxDetalhes,
  registrarDiagnosticoRx,
} from '@/lib/rx-demandas/service';
import {
  normalizeWhatsappPhone,
  toWhatsappJid,
} from '@/lib/rx-demandas/normalizacao';
import {
  extractIncomingWhatsAppMessage,
  parseBotCommand,
  parseDiagnosticoChoice,
  parsePendenciaChoice,
} from '@/lib/whatsapp/parser';
import {
  createWhatsAppProvider,
  EvolutionApiProvider,
} from '@/lib/whatsapp/provider';
import { formatBrDateTime } from '@/lib/rx-demandas/notificacoes';

const CONTEXT_TTL_MINUTES = 15;

export interface BotProcessResult {
  handled: boolean;
  ignored?: boolean;
  reason?: string;
  groupJid?: string;
  participantJid?: string;
  protocolo?: string | null;
  command?: string;
  reply?: string | null;
  autoReplySent?: boolean;
}

interface ActiveContext {
  id: string;
  grupo_jid: string;
  participante_jid: string;
  usuario_id: string | null;
  demanda_id: string | null;
  protocolo: string | null;
  etapa: string;
  dados_parciais: Record<string, any>;
  ultima_interacao_em: string;
  expira_em: string;
}

function phonesMatchBr(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  // Tolerância para 9º dígito móvel brasileiro (55 + DD + 9 + 8 dígitos vs 55 + DD + 8 dígitos)
  const stripNine = (p: string) =>
    p.startsWith('55') && p.length === 13 && p[4] === '9'
      ? p.slice(0, 4) + p.slice(5)
      : p;
  return stripNine(a) === stripNine(b);
}

async function resolveWhatsAppActor(
  admin: SupabaseClient,
  participantJid: string
): Promise<RxActor | null> {
  const canonicalJid = toWhatsappJid(participantJid);
  const phone = normalizeWhatsappPhone(participantJid);

  // 1. Busca direta na tabela de vínculos explícitos `rx_usuario_whatsapp`
  const { data: links } = await admin
    .from('rx_usuario_whatsapp')
    .select(
      'usuario_id, ativo, whatsapp_jid, whatsapp_numero, usuario:profiles!inner(id, nome_completo, email, perfil, status)'
    )
    .eq('ativo', true)
    .or(`whatsapp_jid.eq.${canonicalJid},whatsapp_numero.eq.${phone}`)
    .limit(1);

  if (links && links.length > 0) {
    const profile = (links[0] as any).usuario;
    if (profile && profile.status === 'ativo') {
      return {
        id: profile.id,
        nome_completo: profile.nome_completo,
        email: profile.email,
        perfil: profile.perfil,
        status: profile.status,
      };
    }
  }

  // 2. Fallback automático usando `profiles.telefone` (inclusive resolvendo @lid via Evolution API)
  const { data: activeProfiles } = await admin
    .from('profiles')
    .select('id, nome_completo, email, perfil, status, telefone')
    .eq('status', 'ativo')
    .not('telefone', 'is', null);

  if (!activeProfiles || activeProfiles.length === 0) return null;

  const candidates = (activeProfiles as any[])
    .map((p) => ({
      profile: p,
      phoneNorm: normalizeWhatsappPhone(p.telefone),
    }))
    .filter((c) => c.phoneNorm.length >= 12);

  let matched: any | null = null;

  if (!canonicalJid.endsWith('@lid')) {
    matched =
      candidates.find((c) => phonesMatchBr(c.phoneNorm, phone))?.profile || null;
  } else {
    const evo = new EvolutionApiProvider();
    if (evo.isConfigured()) {
      const lookup = await evo.lookupNumbers(candidates.map((c) => c.phoneNorm));
      const foundEntry = lookup.find(
        (item) => item.exists && item.lid && toWhatsappJid(item.lid) === canonicalJid
      );
      if (foundEntry) {
        const entryPhone = normalizeWhatsappPhone(foundEntry.number || foundEntry.jid || '');
        matched =
          candidates.find((c) => phonesMatchBr(c.phoneNorm, entryPhone))?.profile ||
          null;
      }
    }
  }

  if (!matched) return null;

  // Auto-cacheia o vínculo em `rx_usuario_whatsapp` para que os próximos comandos sejam instantâneos
  await admin
    .from('rx_usuario_whatsapp')
    .upsert(
      {
        usuario_id: matched.id,
        whatsapp_numero: phone,
        whatsapp_jid: canonicalJid,
        ativo: true,
      },
      { onConflict: 'whatsapp_jid' }
    );

  return {
    id: matched.id,
    nome_completo: matched.nome_completo,
    email: matched.email,
    perfil: matched.perfil,
    status: matched.status,
  };
}

async function getValidContext(
  admin: SupabaseClient,
  groupJid: string,
  participantJid: string
): Promise<ActiveContext | null> {
  const { data } = await admin
    .from('rx_whatsapp_contextos')
    .select('*')
    .eq('grupo_jid', groupJid)
    .eq('participante_jid', participantJid)
    .maybeSingle();

  if (!data) return null;

  const expira = new Date(data.expira_em).getTime();
  if (isNaN(expira) || expira < Date.now()) {
    await admin.from('rx_whatsapp_contextos').delete().eq('id', data.id);
    return null;
  }

  return data as ActiveContext;
}

async function upsertContext(
  admin: SupabaseClient,
  params: {
    groupJid: string;
    participantJid: string;
    userId: string;
    demandaId: string | null;
    protocolo: string | null;
    etapa: string;
    dadosParciais?: Record<string, unknown>;
  }
): Promise<void> {
  const nowIso = new Date().toISOString();
  const expiraIso = new Date(
    Date.now() + CONTEXT_TTL_MINUTES * 60 * 1000
  ).toISOString();

  await admin.from('rx_whatsapp_contextos').upsert(
    {
      grupo_jid: params.groupJid,
      participante_jid: params.participantJid,
      usuario_id: params.userId,
      demanda_id: params.demandaId,
      protocolo: params.protocolo,
      etapa: params.etapa,
      dados_parciais: params.dadosParciais || {},
      ultima_interacao_em: nowIso,
      expira_em: expiraIso,
    },
    { onConflict: 'grupo_jid,participante_jid' }
  );
}

async function clearContext(
  admin: SupabaseClient,
  groupJid: string,
  participantJid: string
): Promise<void> {
  await admin
    .from('rx_whatsapp_contextos')
    .delete()
    .eq('grupo_jid', groupJid)
    .eq('participante_jid', participantJid);
}

/**
 * Motor principal do Bot Interativo WhatsApp.
 * - Idempotência por `provider_message_id` (mensagens repetidas nunca executam 2x)
 * - Contexto isolado por `(grupo_jid, participante_jid)` com expiração TTL
 * - Validação estrita de vínculo WhatsApp ↔ Usuário ↔ Regional/Cidade
 * - Reutiliza integralmente os serviços de domínio (`service.ts`) com origem = 'WHATSAPP'
 */
const BOT_REPLY_PREFIXES = [
  '📡',
  '🚨',
  '✅',
  '⚠️',
  '⛔',
  '📋',
  'Qual o resultado da análise',
  'Informe o diagnóstico técnico',
  'Qual o novo status da pendência',
  'Informe a observação de atualização',
  'Operação em andamento cancelada',
  'Não entendi sua opção',
  'Opção inválida',
  'Sessão expirada',
  'Sessão incompleta',
];

function looksLikeBotReply(text: string): boolean {
  const trimmed = text.trim();
  return BOT_REPLY_PREFIXES.some((p) => trimmed.startsWith(p));
}

async function isAuthorizedRxGroup(
  admin: SupabaseClient,
  groupJid: string
): Promise<boolean> {
  const defaultGroup = (process.env.WHATSAPP_DEFAULT_GROUP_JID || '').trim();
  if (defaultGroup && groupJid === defaultGroup) {
    return true;
  }

  const { data } = await admin
    .from('rx_regionais')
    .select('id')
    .eq('ativo', true)
    .eq('whatsapp_grupo_jid', groupJid)
    .limit(1);

  return Boolean(data && data.length > 0);
}

export async function processIncomingWhatsAppWebhook(
  admin: SupabaseClient,
  rawPayload: any,
  options: { autoReply?: boolean } = {}
): Promise<BotProcessResult> {
  const incoming = extractIncomingWhatsAppMessage(rawPayload);
  if (!incoming) {
    return { handled: false, ignored: true, reason: 'unparseable_or_empty' };
  }

  // Só interagir em grupos RX explicitamente autorizados (rx_regionais.whatsapp_grupo_jid ou WHATSAPP_DEFAULT_GROUP_JID)
  if (!incoming.isGroup || !(await isAuthorizedRxGroup(admin, incoming.groupJid))) {
    return {
      handled: false,
      ignored: true,
      reason: 'unauthorized_group',
      groupJid: incoming.groupJid,
      participantJid: incoming.participantJid,
    };
  }

  const allowSelfCommands =
    process.env.WHATSAPP_ALLOW_SELF_COMMANDS === 'true';

  if (incoming.fromMe && (!allowSelfCommands || looksLikeBotReply(incoming.text))) {
    return { handled: false, ignored: true, reason: 'from_me' };
  }

  const parsed = parseBotCommand(incoming.text);
  const existingCtx = await getValidContext(
    admin,
    incoming.groupJid,
    incoming.participantJid
  );

  // Ignorar mensagens normais do grupo quando não há comando explícito nem conversa ativa para este participante
  if (parsed.type === 'TEXTO_LIVRE' && !existingCtx) {
    return {
      handled: false,
      ignored: true,
      reason: 'not_a_command',
      groupJid: incoming.groupJid,
      participantJid: incoming.participantJid,
    };
  }

  // Controle de idempotência: registra provider_message_id antes de executar qualquer ação
  const { error: idempErr } = await admin
    .from('rx_whatsapp_mensagens_log')
    .insert({
      provider_message_id: incoming.messageId,
      grupo_jid: incoming.groupJid,
      participante_jid: incoming.participantJid,
      conteudo: incoming.text,
      comando_interpretado: parsed.type,
      resultado: 'PROCESSANDO',
    });

  if (idempErr?.code === '23505') {
    return {
      handled: false,
      ignored: true,
      reason: 'duplicate_message',
      groupJid: incoming.groupJid,
      participantJid: incoming.participantJid,
    };
  }

  let actor: RxActor | null = null;
  let reply = '';
  let resultadoLog = 'OK';
  let protocoloLog: string | null = existingCtx?.protocolo || null;

  try {
    // 1. Autenticar participante WhatsApp vinculado ao Portal COP Rede
    actor = await resolveWhatsAppActor(admin, incoming.participantJid);
    if (!actor) {
      resultadoLog = 'NAO_AUTORIZADO';
      reply = `⛔ Seu identificador WhatsApp (${incoming.participantJid}) não está vinculado a um usuário ativo no Portal COP Rede. Solicite ao Administrador o vínculo em Administração → Escopos RX / WhatsApp.`;
    } else if (parsed.type === 'CANCELAR_CONVERSA') {
      await clearContext(admin, incoming.groupJid, incoming.participantJid);
      reply = 'Operação em andamento cancelada.';
    } else if (parsed.type === 'AJUDA') {
      reply = [
        '📡 *PORTAL COP REDE — Comandos WhatsApp*',
        '',
        '• `Assumir LAGBCA` — Assume a demanda do Node',
        '• `Status LAGBCA` — Consulta status e detalhes do Node',
        '• `Analisar LAGBCA` — Registra diagnóstico técnico',
        '• `Atualizar LAGBCA <texto>` — Atualiza pendência de HUB/HEADEND',
        '• `Pendentes` — Lista demandas pendentes da sua regional',
        '• `Cancelar` — Encerra a conversa atual',
        '',
        '_(Você pode informar o nome do Node ou o protocolo RX)_',
      ].join('\n');
    } else if (parsed.type === 'PENDENTES') {
      const list = await listarDemandasRx(admin, actor, {
        regional: parsed.regional || null,
      });
      const ativas = list.demandas.filter(
        (d) =>
          d.status_fluxo !== 'Encerrada' &&
          d.status_fluxo !== 'Cancelada' &&
          d.status_fluxo !== 'Resolvida'
      );

      if (ativas.length === 0) {
        reply = '✅ Não há demandas RX pendentes na sua regional/cidade no momento.';
      } else {
        const linhas = ativas.slice(0, 10).map(
          (d) =>
            `• *${d.node}* (${d.cidade}/${d.uf}) — ${d.status_fluxo}${
              d.solicitante_responsavel?.nome_completo
                ? ` [${d.solicitante_responsavel.nome_completo}]`
                : ' [Livre]'
            } (${d.protocolo})`
        );
        reply = [
          `📋 *Demandas RX Pendentes (${ativas.length}):*`,
          '',
          ...linhas,
          ativas.length > 10 ? `\n... e mais ${ativas.length - 10} no Portal COP Rede.` : '',
        ]
          .filter(Boolean)
          .join('\n');
      }
    } else if (parsed.type === 'ASSUMIR') {
      const updated = await assumirDemandaRx(
        admin,
        actor,
        parsed.protocolo,
        'WHATSAPP'
      );
      protocoloLog = updated.protocolo;
      reply = [
        '✅ Demanda atribuída com sucesso.',
        '',
        `Node: ${updated.node} (${updated.cidade}/${updated.uf})`,
        `Protocolo: ${updated.protocolo}`,
        `Responsável: ${actor.nome_completo}`,
        `Status: ${updated.status_fluxo}`,
      ].join('\n');
    } else if (parsed.type === 'STATUS') {
      const det = await obterDemandaRxDetalhes(admin, actor, parsed.protocolo);
      const d = det.demanda;
      protocoloLog = d.protocolo;
      reply = [
        `📡 *Status do Node ${d.node}* (${d.protocolo})`,
        '',
        `Cidade: ${d.cidade}/${d.uf} | Regional: ${d.regional_codigo}`,
        `Incidente SGO: ${d.incidente_sgo || 'Proativo (Sem SGO)'}`,
        `Status Fluxo: ${d.status_fluxo}`,
        `Diagnóstico: ${d.resultado_diagnostico}`,
        `Pendência HUB/HEADEND: ${d.status_pendencia_fibra}`,
        `Responsável: ${d.solicitante_responsavel?.nome_completo || 'Aguardando atribuição'}`,
        `Encaminhada em: ${formatBrDateTime(d.encaminhado_em)}`,
        d.diagnostico_tecnico ? `\nÚltimo diagnóstico: ${d.diagnostico_tecnico}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    } else if (parsed.type === 'ANALISAR') {
      // Verifica existência e autorização antes de abrir conversa
      const demanda = await findDemandaByIdOrProtocolo(admin, parsed.protocolo);
      if (!demanda) {
        throw new RxServiceError(`Nenhuma demanda RX encontrada para "${parsed.protocolo}".`, 404);
      }
      protocoloLog = demanda.protocolo;
      await assertActorCanAccessDemanda(admin, actor, demanda);

      if (
        demanda.status_fluxo === 'Encerrada' ||
        demanda.status_fluxo === 'Cancelada' ||
        demanda.status_fluxo === 'Resolvida'
      ) {
        throw new RxServiceError(
          `Demanda ${demanda.protocolo} já está no status "${demanda.status_fluxo}".`,
          409
        );
      }

      if (
        existingCtx &&
        existingCtx.protocolo &&
        existingCtx.protocolo !== demanda.protocolo
      ) {
        // Evitar ambiguidade entre protocolos: substitui somente com aviso explícito
        await upsertContext(admin, {
          groupJid: incoming.groupJid,
          participantJid: incoming.participantJid,
          userId: actor.id,
          demandaId: demanda.id,
          protocolo: demanda.protocolo,
          etapa: 'ANALISAR_ESCOLHA_RESULTADO',
          dadosParciais: {},
        });
        reply = [
          `⚠️ Conversa anterior (${existingCtx.protocolo}) substituída por *${demanda.protocolo}*.`,
          '',
          `Qual o resultado da análise para *${demanda.protocolo}* (Node ${demanda.node})?`,
          '',
          '1 - Problema de HUB/HEADEND confirmado',
          '2 - Problema de HUB/HEADEND descartado',
          '3 - Análise inconclusiva',
        ].join('\n');
      } else {
        await upsertContext(admin, {
          groupJid: incoming.groupJid,
          participantJid: incoming.participantJid,
          userId: actor.id,
          demandaId: demanda.id,
          protocolo: demanda.protocolo,
          etapa: 'ANALISAR_ESCOLHA_RESULTADO',
          dadosParciais: {},
        });
        reply = [
          `Qual o resultado da análise para *${demanda.protocolo}* (Node ${demanda.node})?`,
          '',
          '1 - Problema de HUB/HEADEND confirmado',
          '2 - Problema de HUB/HEADEND descartado',
          '3 - Análise inconclusiva',
        ].join('\n');
      }
    } else if (parsed.type === 'ATUALIZAR_PENDENCIA') {
      const demanda = await findDemandaByIdOrProtocolo(admin, parsed.protocolo);
      if (!demanda) {
        throw new RxServiceError(`Nenhuma demanda RX encontrada para "${parsed.protocolo}".`, 404);
      }
      protocoloLog = demanda.protocolo;
      await assertActorCanAccessDemanda(admin, actor, demanda);

      if (parsed.observacao && parsed.observacao.length >= 3) {
        const updated = await atualizarPendenciaFibraRx(
          admin,
          actor,
          demanda.protocolo,
          {
            status_pendencia_fibra: 'Em Tratamento de Campo',
            observacao: parsed.observacao,
            origem: 'WHATSAPP',
          }
        );
        reply = [
          '✅ Pendência de HUB/HEADEND atualizada com sucesso.',
          '',
          `Protocolo: ${updated.protocolo}`,
          `Status Pendência: ${updated.status_pendencia_fibra}`,
          `Atualização: ${parsed.observacao}`,
        ].join('\n');
      } else {
        await upsertContext(admin, {
          groupJid: incoming.groupJid,
          participantJid: incoming.participantJid,
          userId: actor.id,
          demandaId: demanda.id,
          protocolo: demanda.protocolo,
          etapa: 'PENDENCIA_ESCOLHA_STATUS',
          dadosParciais: {},
        });
        reply = [
          `Qual o novo status da pendência para *${demanda.protocolo}*?`,
          '',
          '1 - Em Tratamento de Campo',
          '2 - Aguardando Validação COP (Reparo concluído)',
          '3 - Pendência Aberta',
        ].join('\n');
      }
    } else if (parsed.type === 'TEXTO_LIVRE' && existingCtx) {
      protocoloLog = existingCtx.protocolo;

      if (existingCtx.etapa === 'ANALISAR_ESCOLHA_RESULTADO') {
        const escolha = parseDiagnosticoChoice(parsed.texto);
        if (!escolha) {
          reply = [
            `Não entendi sua opção para *${existingCtx.protocolo}*. Responda apenas com:`,
            '1 - Problema de HUB/HEADEND confirmado',
            '2 - Problema de HUB/HEADEND descartado',
            '3 - Análise inconclusiva',
            '(ou envie "Cancelar")',
          ].join('\n');
        } else {
          await upsertContext(admin, {
            groupJid: incoming.groupJid,
            participantJid: incoming.participantJid,
            userId: actor.id,
            demandaId: existingCtx.demanda_id,
            protocolo: existingCtx.protocolo,
            etapa: 'ANALISAR_DIAGNOSTICO_TEXTO',
            dadosParciais: { resultado_diagnostico: escolha },
          });
          reply = `Informe o diagnóstico técnico para *${existingCtx.protocolo}* (${escolha}).`;
        }
      } else if (existingCtx.etapa === 'ANALISAR_DIAGNOSTICO_TEXTO') {
        const resultadoDiagnostico = existingCtx.dados_parciais
          ?.resultado_diagnostico as
          | 'Fibra Confirmada'
          | 'Fibra Descartada'
          | 'Análise Inconclusiva';

        if (!existingCtx.protocolo || !resultadoDiagnostico) {
          await clearContext(admin, incoming.groupJid, incoming.participantJid);
          reply = 'Sessão expirada ou incompleta. Envie novamente `Analisar RX-ANO-XXXXXX`.';
        } else {
          const updated = await registrarDiagnosticoRx(
            admin,
            actor,
            existingCtx.protocolo,
            {
              resultado_diagnostico: resultadoDiagnostico,
              diagnostico_tecnico: parsed.texto,
              origem: 'WHATSAPP',
            }
          );

          await clearContext(admin, incoming.groupJid, incoming.participantJid);

          if (resultadoDiagnostico === 'Fibra Confirmada') {
            reply = [
              '✅ Diagnóstico registrado com sucesso.',
              '',
              `Protocolo: ${updated.protocolo}`,
              'Problema de HUB/HEADEND confirmado.',
              '',
              'O diagnóstico foi devolvido ao COP Rede.',
              'A pendência permanece em acompanhamento com o Solicitante.',
            ].join('\n');
          } else if (resultadoDiagnostico === 'Fibra Descartada') {
            reply = [
              '✅ Diagnóstico registrado com sucesso.',
              '',
              `Protocolo: ${updated.protocolo}`,
              'Problema de HUB/HEADEND descartado.',
              '',
              'O diagnóstico foi devolvido ao COP Rede para prosseguimento.',
            ].join('\n');
          } else {
            reply = [
              '✅ Diagnóstico registrado com sucesso.',
              '',
              `Protocolo: ${updated.protocolo}`,
              'Análise inconclusiva devolvida ao COP Rede com sua justificativa.',
            ].join('\n');
          }
        }
      } else if (existingCtx.etapa === 'PENDENCIA_ESCOLHA_STATUS') {
        const stPend = parsePendenciaChoice(parsed.texto);
        if (!stPend) {
          reply = [
            `Opção inválida para *${existingCtx.protocolo}*. Responda com:`,
            '1 - Em Tratamento de Campo',
            '2 - Aguardando Validação COP',
            '3 - Pendência Aberta',
          ].join('\n');
        } else {
          await upsertContext(admin, {
            groupJid: incoming.groupJid,
            participantJid: incoming.participantJid,
            userId: actor.id,
            demandaId: existingCtx.demanda_id,
            protocolo: existingCtx.protocolo,
            etapa: 'PENDENCIA_TEXTO_OBS',
            dadosParciais: { status_pendencia_fibra: stPend },
          });
          reply = `Informe a observação de atualização para *${existingCtx.protocolo}* (${stPend}).`;
        }
      } else if (existingCtx.etapa === 'PENDENCIA_TEXTO_OBS') {
        const stPend = existingCtx.dados_parciais?.status_pendencia_fibra as
          | 'Em Tratamento de Campo'
          | 'Aguardando Validação COP'
          | 'Pendência Aberta';

        if (!existingCtx.protocolo || !stPend) {
          await clearContext(admin, incoming.groupJid, incoming.participantJid);
          reply = 'Sessão incompleta. Envie novamente `Atualizar RX-ANO-XXXXXX`.';
        } else {
          const updated = await atualizarPendenciaFibraRx(
            admin,
            actor,
            existingCtx.protocolo,
            {
              status_pendencia_fibra: stPend,
              observacao: parsed.texto,
              origem: 'WHATSAPP',
            }
          );
          await clearContext(admin, incoming.groupJid, incoming.participantJid);
          reply = [
            '✅ Pendência de HUB/HEADEND atualizada com sucesso.',
            '',
            `Protocolo: ${updated.protocolo}`,
            `Status Pendência: ${updated.status_pendencia_fibra}`,
            'COP Rede notificado.',
          ].join('\n');
        }
      }
    }
  } catch (err: any) {
    resultadoLog = err instanceof RxServiceError ? `ERRO_${err.statusCode}` : 'ERRO_500';
    reply = `⚠️ ${err?.message || 'Não foi possível processar seu comando.'}`;
  }

  // Atualizar log da mensagem processada
  await admin
    .from('rx_whatsapp_mensagens_log')
    .update({
      usuario_id: actor?.id || null,
      protocolo: protocoloLog,
      resultado: resultadoLog,
      resposta_enviada: reply || null,
    })
    .eq('provider_message_id', incoming.messageId);

  // Envio direto opcional via provedor configurado (quando autoReply=true)
  let autoReplySent = false;
  if (options.autoReply && reply) {
    const provider = createWhatsAppProvider();
    const sendRes = await provider.sendMessage({
      toJid: incoming.groupJid,
      text: reply,
    });
    autoReplySent = sendRes.ok;

    // Registrar o ID da resposta enviada para impedir eco/loop caso fromMe esteja liberado
    if (sendRes.ok && sendRes.providerMessageId) {
      await admin
        .from('rx_whatsapp_mensagens_log')
        .upsert(
          {
            provider_message_id: sendRes.providerMessageId,
            grupo_jid: incoming.groupJid,
            participante_jid: incoming.participantJid,
            usuario_id: actor?.id || null,
            protocolo: protocoloLog,
            conteudo: reply,
            comando_interpretado: 'BOT_REPLY',
            resultado: 'ENVIADO',
          },
          { onConflict: 'provider_message_id', ignoreDuplicates: true }
        );
    }
  }

  return {
    handled: true,
    groupJid: incoming.groupJid,
    participantJid: incoming.participantJid,
    protocolo: protocoloLog,
    command: parsed.type,
    reply,
    autoReplySent,
  };
}
