import {
  RxResultadoDiagnostico,
  RxStatusPendenciaFibra,
} from '@/types/rx-demandas';
import {
  normalizeRxText,
  toWhatsappJid,
} from '@/lib/rx-demandas/normalizacao';

export interface IncomingWhatsAppMessage {
  messageId: string;
  groupJid: string;
  participantJid: string;
  text: string;
  fromMe: boolean;
  isGroup: boolean;
}

export type ParsedBotCommand =
  | { type: 'ASSUMIR'; protocolo: string }
  | { type: 'STATUS'; protocolo: string }
  | { type: 'ANALISAR'; protocolo: string }
  | { type: 'ATUALIZAR_PENDENCIA'; protocolo: string; observacao?: string }
  | { type: 'PENDENTES'; regional?: string }
  | { type: 'CANCELAR_CONVERSA' }
  | { type: 'AJUDA' }
  | { type: 'TEXTO_LIVRE'; texto: string };

/**
 * Extrai mensagem recebida tanto do payload nativo da Evolution API (MESSAGES_UPSERT)
 * quanto de payloads normalizados enviados pelo n8n.
 */
export function extractIncomingWhatsAppMessage(
  raw: any
): IncomingWhatsAppMessage | null {
  if (!raw || typeof raw !== 'object') return null;

  // Caso 1: Payload normalizado (enviado diretamente por n8n ou testes)
  if (raw.group_jid || raw.participant_jid || raw.message_id) {
    const text = String(raw.text || raw.conteudo || '').trim();
    const groupJid = String(raw.group_jid || raw.remote_jid || '').trim();
    const participantJid = toWhatsappJid(
      raw.participant_jid || raw.sender_jid || raw.participant || ''
    );
    const messageId = String(raw.message_id || raw.id || '').trim();
    if (!messageId || !groupJid || !participantJid || !text) return null;

    return {
      messageId,
      groupJid,
      participantJid,
      text,
      fromMe: Boolean(raw.from_me),
      isGroup: groupJid.endsWith('@g.us'),
    };
  }

  // Caso 2: Payload nativo da Evolution API v1/v2 (MESSAGES_UPSERT)
  const data = raw.data || raw;
  const key = data?.key;
  const msg = data?.message;
  if (!key || !msg) return null;

  const text = String(
    msg.conversation ||
      msg.extendedTextMessage?.text ||
      msg.imageMessage?.caption ||
      msg.documentMessage?.caption ||
      ''
  ).trim();

  const remoteJid = String(key.remoteJid || '').trim();
  const isGroup = remoteJid.endsWith('@g.us');
  const fromMe = Boolean(key.fromMe);
  const keyParticipant = String(key.participant || '').trim();
  const rawParticipantCandidate = isGroup
    ? (keyParticipant && !keyParticipant.endsWith('@lid')
        ? keyParticipant
        : key.participantAlt ||
          key.senderPn ||
          (fromMe ? raw.sender : '') ||
          keyParticipant ||
          data.participant ||
          raw.sender ||
          '')
    : fromMe
      ? raw.sender || remoteJid
      : key.senderPn || remoteJid;
  const participantJid = toWhatsappJid(rawParticipantCandidate);
  const messageId = String(key.id || '').trim();

  if (!messageId || !remoteJid || !participantJid || !text) return null;

  return {
    messageId,
    groupJid: remoteJid,
    participantJid,
    text,
    fromMe,
    isGroup,
  };
}

const TARGET_STOPWORDS = new Set([
  'DE',
  'DO',
  'DA',
  'DOS',
  'DAS',
  'NO',
  'NA',
  'NOS',
  'NAS',
  'EM',
  'OS',
  'AS',
  'UM',
  'UMA',
  'POR',
  'PARA',
  'COM',
  'QUE',
  'A',
  'O',
  'E',
]);

function extractCommandTarget(rawToken: string | undefined): string | null {
  const clean = normalizeRxText(rawToken || '');
  if (!clean || clean.length < 2) return null;
  if (TARGET_STOPWORDS.has(clean)) return null;
  return clean;
}

/**
 * Interpreta comandos explícitos do Bot WhatsApp (case/acento-insensível).
 * Aceita tanto o NODE (ex.: `Status LAGBCA`, `Assumir VPEM`) quanto o protocolo completo (`RX-2026-000001`).
 */
export function parseBotCommand(rawText: string): ParsedBotCommand {
  const texto = String(rawText || '').trim();
  const norm = normalizeRxText(texto);

  if (!norm) return { type: 'TEXTO_LIVRE', texto: '' };

  if (norm === 'CANCELAR' || norm === 'SAIR' || norm === '/CANCELAR') {
    return { type: 'CANCELAR_CONVERSA' };
  }

  if (
    norm === 'AJUDA' ||
    norm === 'HELP' ||
    norm === 'MENU' ||
    norm === 'COMANDOS' ||
    norm === '/AJUDA'
  ) {
    return { type: 'AJUDA' };
  }

  const assumirMatch = norm.match(
    /^\/?ASSUMIR\s+(?:NODE\s+)?([A-Z0-9][A-Z0-9._/-]{1,30})\s*$/
  );
  if (assumirMatch) {
    const target = extractCommandTarget(assumirMatch[1]);
    if (target) return { type: 'ASSUMIR', protocolo: target };
  }

  const statusMatch = norm.match(
    /^\/?STATUS\s+(?:NODE\s+)?([A-Z0-9][A-Z0-9._/-]{1,30})\s*$/
  );
  if (statusMatch) {
    const target = extractCommandTarget(statusMatch[1]);
    if (target) return { type: 'STATUS', protocolo: target };
  }

  const analisarMatch = norm.match(
    /^\/?ANALISAR\s+(?:NODE\s+)?([A-Z0-9][A-Z0-9._/-]{1,30})\s*$/
  );
  if (analisarMatch) {
    const target = extractCommandTarget(analisarMatch[1]);
    if (target) return { type: 'ANALISAR', protocolo: target };
  }

  const atualizarMatch = texto.match(
    /^\/?atualizar\s+(?:node\s+)?([A-Za-z0-9][A-Za-z0-9._/-]{1,30})(?:\s*[-:]?\s+([\s\S]+))?\s*$/i
  );
  if (atualizarMatch) {
    const target = extractCommandTarget(atualizarMatch[1]);
    if (target) {
      const obs = (atualizarMatch[2] || '').trim();
      return {
        type: 'ATUALIZAR_PENDENCIA',
        protocolo: target,
        observacao: obs || undefined,
      };
    }
  }

  if (/^\/?(PENDENTES?|FILA|ABERTAS|DEMANDAS)\b/.test(norm)) {
    const parts = norm.split(/\s+/);
    const regional = parts[1] && parts[1].length <= 4 ? parts[1] : undefined;
    return { type: 'PENDENTES', regional };
  }

  return { type: 'TEXTO_LIVRE', texto };
}

/**
 * Interpreta a escolha numérica ou textual na etapa de resultado de diagnóstico.
 */
export function parseDiagnosticoChoice(
  rawText: string
): Exclude<RxResultadoDiagnostico, 'Pendente'> | null {
  const norm = normalizeRxText(rawText);
  if (norm === '1' || norm.includes('CONFIRMADO') || norm.includes('CONFIRMADA')) {
    return 'Fibra Confirmada';
  }
  if (norm === '2' || norm.includes('DESCARTADO') || norm.includes('DESCARTADA')) {
    return 'Fibra Descartada';
  }
  if (norm === '3' || norm.includes('INCONCLUSIVA') || norm.includes('INCONCLUSIVO')) {
    return 'Análise Inconclusiva';
  }
  return null;
}

/**
 * Interpreta escolha de status na atualização interativa de pendência pelo Solicitante.
 */
export function parsePendenciaChoice(
  rawText: string
): Extract<
  RxStatusPendenciaFibra,
  'Em Tratamento de Campo' | 'Aguardando Validação COP' | 'Pendência Aberta'
> | null {
  const norm = normalizeRxText(rawText);
  if (norm === '1' || norm.includes('CAMPO') || norm.includes('TRATAMENTO')) {
    return 'Em Tratamento de Campo';
  }
  if (norm === '2' || norm.includes('VALIDACAO') || norm.includes('CONCLUID')) {
    return 'Aguardando Validação COP';
  }
  if (norm === '3' || norm.includes('ABERTA')) {
    return 'Pendência Aberta';
  }
  return null;
}
