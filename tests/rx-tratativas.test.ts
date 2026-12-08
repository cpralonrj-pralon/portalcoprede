import assert from 'node:assert';
import test from 'node:test';
import {
  buildOcorrenciaChave,
  checkUserScopeAuthorization,
  normalizeRxText,
  normalizeWhatsappPhone,
  resolveRegionalMatch,
  toWhatsappJid,
} from '../src/lib/rx-demandas/normalizacao';
import { RxRegional } from '../src/types/rx-demandas';

const MOCK_REGIONAIS: RxRegional[] = [
  {
    id: 'reg-rj',
    codigo: 'RJ',
    nome: 'Regional Rio de Janeiro',
    ufs: ['RJ'],
    grupos_headend: ['Grupo Rio e ES'],
    whatsapp_grupo_jid: '1203630001@g.us',
    whatsapp_grupo_nome: 'COP x Fibra RJ',
    ativo: true,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 'reg-es',
    codigo: 'ES',
    nome: 'Regional Espírito Santo',
    ufs: ['ES'],
    grupos_headend: ['Grupo Rio e ES'],
    whatsapp_grupo_jid: '1203630002@g.us',
    whatsapp_grupo_nome: 'COP x Fibra ES',
    ativo: true,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 'reg-ba',
    codigo: 'BA',
    nome: 'Regional Bahia',
    ufs: ['BA'],
    grupos_headend: ['Grupo Nordeste'],
    whatsapp_grupo_jid: null,
    whatsapp_grupo_nome: null,
    ativo: true,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  },
];

test('1. Normalização canônica remove acentos, espaços extras e converte para maiúsculas', () => {
  assert.strictEqual(normalizeRxText('  Niterói  '), 'NITEROI');
  assert.strictEqual(normalizeRxText('São   Paulo'), 'SAO PAULO');
  assert.strictEqual(normalizeRxText('Rio de Janeiro'), 'RIO DE JANEIRO');
});

test('2. Normalização de telefone e JID WhatsApp', () => {
  assert.strictEqual(normalizeWhatsappPhone('(21) 99999-8888'), '5521999998888');
  assert.strictEqual(normalizeWhatsappPhone('5521999998888@s.whatsapp.net'), '5521999998888');
  assert.strictEqual(toWhatsappJid('(21) 99999-8888'), '5521999998888@s.whatsapp.net');
  assert.strictEqual(toWhatsappJid('5521999998888:12@s.whatsapp.net'), '5521999998888@s.whatsapp.net');
});

test('3. Chave de ocorrência RX distingue ciclos diferentes do mesmo node e bloqueia duplicata no mesmo ciclo', () => {
  const c1 = buildOcorrenciaChave({
    node: 'VPEM',
    regionalCodigo: 'RJ',
    incidenteSgo: 'INM00002561128',
  });
  const c2 = buildOcorrenciaChave({
    node: ' vpem ',
    regionalCodigo: 'rj',
    incidenteSgo: 'INM00002561128',
  });
  const cNovoCiclo = buildOcorrenciaChave({
    node: 'VPEM',
    regionalCodigo: 'RJ',
    incidenteSgo: 'INM00002999999',
  });

  assert.strictEqual(c1.ocorrenciaChave, c2.ocorrenciaChave);
  assert.notStrictEqual(c1.ocorrenciaChave, cNovoCiclo.ocorrenciaChave);
});

test('4. Resolução automática de Regional prioriza UF sobre grupo Headend compartilhado (RJ vs ES)', () => {
  const byUfEs = resolveRegionalMatch(MOCK_REGIONAIS, {
    grupoHeadend: 'Grupo Rio e ES',
    uf: 'ES',
  });
  assert.strictEqual(byUfEs?.codigo, 'ES');

  const byUfRj = resolveRegionalMatch(MOCK_REGIONAIS, {
    grupoHeadend: 'Grupo Rio e ES',
    uf: 'RJ',
  });
  assert.strictEqual(byUfRj?.codigo, 'RJ');

  const byGrupoFallback = resolveRegionalMatch(MOCK_REGIONAIS, {
    grupoHeadend: 'Grupo Nordeste',
  });
  assert.strictEqual(byGrupoFallback?.codigo, 'BA');
});

test('5. Autorização por escopo Regional e Cidade (Solicitante RJ vs SP)', () => {
  const demandaNiteroi = {
    regional_id: 'reg-rj',
    regional_codigo: 'RJ',
    cidade: 'Niterói',
    cidade_normalizada: 'NITEROI',
    uf: 'RJ',
    solicitante_responsavel_id: null,
  };

  const demandaCampinas = {
    regional_id: 'reg-sp',
    regional_codigo: 'SP',
    cidade: 'Campinas',
    cidade_normalizada: 'CAMPINAS',
    uf: 'SP',
    solicitante_responsavel_id: null,
  };

  const vinculosRJ = [
    { regional_id: 'reg-rj', ativo: true, regional: MOCK_REGIONAIS[0] },
  ];

  // Solicitante autorizado apenas para RJ vê Niterói, mas NÃO vê Campinas
  assert.strictEqual(
    checkUserScopeAuthorization({
      userId: 'usr-sol-rj',
      userRole: 'solicitante',
      userStatus: 'ativo',
      demanda: demandaNiteroi,
      userRegionais: vinculosRJ,
      userCidades: [],
    }),
    true
  );

  assert.strictEqual(
    checkUserScopeAuthorization({
      userId: 'usr-sol-rj',
      userRole: 'solicitante',
      userStatus: 'ativo',
      demanda: demandaCampinas,
      userRegionais: vinculosRJ,
      userCidades: [],
    }),
    false
  );

  // Solicitante autorizado especificamente para Campinas-SP vê Campinas
  assert.strictEqual(
    checkUserScopeAuthorization({
      userId: 'usr-sol-campinas',
      userRole: 'solicitante',
      userStatus: 'ativo',
      demanda: demandaCampinas,
      userRegionais: [],
      userCidades: [
        {
          cidade_nome: 'Campinas',
          cidade_normalizada: 'CAMPINAS',
          uf: 'SP',
          ativo: true,
        },
      ],
    }),
    true
  );

  // Analista COP tem visibilidade global
  assert.strictEqual(
    checkUserScopeAuthorization({
      userId: 'usr-analista',
      userRole: 'analista',
      userStatus: 'ativo',
      demanda: demandaCampinas,
      userRegionais: [],
      userCidades: [],
    }),
    true
  );

  // Usuário bloqueado nunca tem acesso
  assert.strictEqual(
    checkUserScopeAuthorization({
      userId: 'usr-sol-rj',
      userRole: 'solicitante',
      userStatus: 'bloqueado',
      demanda: demandaNiteroi,
      userRegionais: vinculosRJ,
      userCidades: [],
    }),
    false
  );
});

import {
  buildOutboxIdempotencyKey,
  formatNovaDemandaWhatsappMessage,
} from '../src/lib/rx-demandas/notificacoes';

test('6. Template de notificação WhatsApp para NOVA DEMANDA RX contém todos os campos e comandos', () => {
  const msg = formatNovaDemandaWhatsappMessage({
    protocolo: 'RX-2026-000001',
    node: 'VPEM',
    cidade: 'Niterói',
    uf: 'RJ',
    regional: 'RJ',
    incidenteSgo: 'INM00002561128',
    encaminhadoPor: 'Claudio Pralon',
    dataHora: '2026-12-04T12:00:00Z',
    motivo: 'Verificar possível rompimento de fibra no trecho.',
  });

  assert.ok(msg.includes('🚨 PORTAL COP REDE'));
  assert.ok(msg.includes('NOVA DEMANDA RX'));
  assert.ok(msg.includes('Protocolo: RX-2026-000001'));
  assert.ok(msg.includes('Node: VPEM'));
  assert.ok(msg.includes('Cidade: Niterói (RJ)'));
  assert.ok(msg.includes('Regional: RJ'));
  assert.ok(msg.includes('Incidente SGO: INM00002561128'));
  assert.ok(msg.includes('Assumir VPEM'));
  assert.ok(msg.includes('Status VPEM'));
  assert.ok(msg.includes('Analisar VPEM'));
  assert.ok(msg.includes('/portal/solicitante/fila?protocolo=RX-2026-000001'));
});

test('7. Chave de idempotência da Outbox evita duplicação de notificações do mesmo evento', () => {
  const k1 = buildOutboxIdempotencyKey({
    demandaId: 'dem-1',
    tipoEvento: 'NOVA_DEMANDA_RX',
  });
  const k2 = buildOutboxIdempotencyKey({
    demandaId: 'dem-1',
    tipoEvento: 'NOVA_DEMANDA_RX',
  });
  const kOutroEvento = buildOutboxIdempotencyKey({
    demandaId: 'dem-1',
    tipoEvento: 'DEMANDA_ASSUMIDA',
  });

  assert.strictEqual(k1, k2);
  assert.notStrictEqual(k1, kOutroEvento);
});

import { computeDiagnosticoTransition } from '../src/lib/rx-demandas/normalizacao';

test('8. Transição de diagnóstico separa corretamente Fluxo, Diagnóstico e Pendência de Fibra', () => {
  const conf = computeDiagnosticoTransition('Fibra Confirmada');
  assert.strictEqual(conf.status_fluxo, 'Em Acompanhamento');
  assert.strictEqual(conf.resultado_diagnostico, 'Fibra Confirmada');
  assert.strictEqual(conf.status_pendencia_fibra, 'Pendência Aberta');
  assert.strictEqual(conf.cria_pendencia, true);
  assert.strictEqual(conf.outbox_evento, 'FIBRA_CONFIRMADA');

  const desc = computeDiagnosticoTransition('Fibra Descartada');
  assert.strictEqual(desc.status_fluxo, 'Diagnóstico Devolvido ao COP');
  assert.strictEqual(desc.resultado_diagnostico, 'Fibra Descartada');
  assert.strictEqual(desc.status_pendencia_fibra, 'Sem Pendência');
  assert.strictEqual(desc.cria_pendencia, false);
  assert.strictEqual(desc.outbox_evento, 'FIBRA_DESCARTADA');

  const incon = computeDiagnosticoTransition('Análise Inconclusiva');
  assert.strictEqual(incon.status_fluxo, 'Diagnóstico Devolvido ao COP');
  assert.strictEqual(incon.resultado_diagnostico, 'Análise Inconclusiva');
  assert.strictEqual(incon.status_pendencia_fibra, 'Sem Pendência');
  assert.strictEqual(incon.cria_pendencia, false);
  assert.strictEqual(incon.outbox_evento, 'ANALISE_INCONCLUSIVA');
});

import { safeCompareSecret } from '../src/lib/whatsapp/security';
import { computeRetryBackoffMinutes } from '../src/lib/whatsapp/outbox';

test('9. Validação timing-safe de segredo de integração WhatsApp/n8n', () => {
  assert.strictEqual(safeCompareSecret('segredo-forte-123', 'segredo-forte-123'), true);
  assert.strictEqual(safeCompareSecret('segredo-errado', 'segredo-forte-123'), false);
  assert.strictEqual(safeCompareSecret('', 'segredo-forte-123'), false);
});

test('10. Backoff exponencial da outbox limita atraso máximo em 60 minutos', () => {
  assert.strictEqual(computeRetryBackoffMinutes(1), 2);
  assert.strictEqual(computeRetryBackoffMinutes(2), 4);
  assert.strictEqual(computeRetryBackoffMinutes(3), 8);
  assert.strictEqual(computeRetryBackoffMinutes(10), 60);
});

import {
  extractIncomingWhatsAppMessage,
  parseBotCommand,
  parseDiagnosticoChoice,
  parsePendenciaChoice,
} from '../src/lib/whatsapp/parser';

test('11. Extração de payload nativo Evolution API (MESSAGES_UPSERT) e ignorar fromMe', () => {
  const evoPayload = {
    event: 'messages.upsert',
    data: {
      key: {
        id: 'BAE59F123456',
        remoteJid: '120363431343670679@g.us',
        participant: '5521999998888:14@s.whatsapp.net',
        fromMe: false,
      },
      message: {
        extendedTextMessage: {
          text: 'Assumir RX-2026-000001',
        },
      },
    },
  };

  const extracted = extractIncomingWhatsAppMessage(evoPayload);
  assert.ok(extracted);
  assert.strictEqual(extracted.messageId, 'BAE59F123456');
  assert.strictEqual(extracted.groupJid, '120363431343670679@g.us');
  assert.strictEqual(extracted.participantJid, '5521999998888@s.whatsapp.net');
  assert.strictEqual(extracted.text, 'Assumir RX-2026-000001');
  assert.strictEqual(extracted.fromMe, false);
  assert.strictEqual(extracted.isGroup, true);

  const botOwn = extractIncomingWhatsAppMessage({
    ...evoPayload,
    data: { ...evoPayload.data, key: { ...evoPayload.data.key, fromMe: true } },
  });
  assert.strictEqual(botOwn?.fromMe, true);
});

test('12. Parser de comandos do Bot WhatsApp e escolhas de diagnóstico/pendência', () => {
  assert.deepStrictEqual(parseBotCommand('Assumir RX-2026-000001'), {
    type: 'ASSUMIR',
    protocolo: 'RX-2026-000001',
  });
  assert.deepStrictEqual(parseBotCommand('status rx-2026-000002'), {
    type: 'STATUS',
    protocolo: 'RX-2026-000002',
  });
  assert.deepStrictEqual(parseBotCommand('Analisar RX-2026-000003'), {
    type: 'ANALISAR',
    protocolo: 'RX-2026-000003',
  });
  assert.deepStrictEqual(
    parseBotCommand('Atualizar RX-2026-000004 Equipe em campo fusionando'),
    {
      type: 'ATUALIZAR_PENDENCIA',
      protocolo: 'RX-2026-000004',
      observacao: 'Equipe em campo fusionando',
    }
  );
  assert.deepStrictEqual(parseBotCommand('Assumir LAGBCA'), {
    type: 'ASSUMIR',
    protocolo: 'LAGBCA',
  });
  assert.deepStrictEqual(parseBotCommand('status node vpem'), {
    type: 'STATUS',
    protocolo: 'VPEM',
  });
  assert.deepStrictEqual(parseBotCommand('Analisar LAGBCA'), {
    type: 'ANALISAR',
    protocolo: 'LAGBCA',
  });
  assert.deepStrictEqual(
    parseBotCommand('Atualizar LAGBCA Equipe em deslocamento'),
    {
      type: 'ATUALIZAR_PENDENCIA',
      protocolo: 'LAGBCA',
      observacao: 'Equipe em deslocamento',
    }
  );
  assert.strictEqual(parseBotCommand('Status de hoje no grupo').type, 'TEXTO_LIVRE');
  assert.deepStrictEqual(parseBotCommand('Pendentes RJ'), {
    type: 'PENDENTES',
    regional: 'RJ',
  });
  assert.deepStrictEqual(parseBotCommand('Pendente'), {
    type: 'PENDENTES',
    regional: undefined,
  });
  assert.deepStrictEqual(parseBotCommand('Fila RJ'), {
    type: 'PENDENTES',
    regional: 'RJ',
  });
  assert.strictEqual(parseBotCommand('bom dia pessoal').type, 'TEXTO_LIVRE');

  assert.strictEqual(parseDiagnosticoChoice('1'), 'Fibra Confirmada');
  assert.strictEqual(parseDiagnosticoChoice('2'), 'Fibra Descartada');
  assert.strictEqual(parseDiagnosticoChoice('3'), 'Análise Inconclusiva');
  assert.strictEqual(parseDiagnosticoChoice('99'), null);

  assert.strictEqual(parsePendenciaChoice('1'), 'Em Tratamento de Campo');
  assert.strictEqual(parsePendenciaChoice('2'), 'Aguardando Validação COP');
});

import {
  parseSgoInicioToMs,
  resolveAcompanhamentoComReincidencia,
} from '../src/lib/monitor-rx';

test('13. Monitor RX reinicia status para Sem Tratamento SOMENTE quando alerta sair e voltar ou abrir novo SGO', () => {
  const historicoAnterior = [
    {
      id: 'log-1',
      status_tratamento: 'Tratado' as const,
      observacao: 'TEC DIEGO NO HUB BOTAFOGO',
      atualizado_por_id: 'u1',
      atualizado_por_nome: 'Thiago Ribeiro',
      atualizado_em: '2026-12-04T19:17:31.498Z',
    },
  ];
  const savedTratado = {
    base_node: 'RCPI',
    status_tratamento: 'Tratado' as const,
    observacao: 'TEC DIEGO NO HUB BOTAFOGO',
    atualizado_por_id: 'u1',
    atualizado_por_nome: 'Thiago Ribeiro',
    atualizado_em: '2026-12-04T19:17:31.498Z',
    historico: historicoAnterior,
  };

  // Caso real RCPI: novo SGO aberto em 07/12 às 15:56 BRT (> 04/12)
  assert.ok(parseSgoInicioToMs('2026-12-07 15:56:10') !== null);
  const reincidenteSgo = resolveAcompanhamentoComReincidencia(
    'RCPI',
    savedTratado,
    [{ id: 'INM00002581889', inicio: '2026-12-07 15:56:10' }]
  );
  assert.strictEqual(reincidenteSgo.status_tratamento, 'Sem Tratamento');
  assert.strictEqual(reincidenteSgo.reincidente, true);
  assert.strictEqual(reincidenteSgo.historico.length, 1);
  assert.strictEqual(reincidenteSgo.observacao, '');

  // Mesmo incidente SGO (aberto ANTES de ser marcado Tratado) deve continuar Tratado
  const mesmoIncidente = resolveAcompanhamentoComReincidencia(
    'RCPI',
    savedTratado,
    [{ id: 'INM00002560000', inicio: '2026-12-04 12:00:00' }]
  );
  assert.strictEqual(mesmoIncidente.status_tratamento, 'Tratado');
  assert.ok(!mesmoIncidente.reincidente);

  // Alerta contínuo SEM sair da monitoração e SEM novo SGO NUNCA reseta por tempo
  const continuoSemSair = resolveAcompanhamentoComReincidencia(
    'RCPI',
    savedTratado,
    []
  );
  assert.strictEqual(continuoSemSair.status_tratamento, 'Tratado');
  assert.ok(!continuoSemSair.reincidente);

  // Alerta que SAIU da monitoração (saiu_monitoracao_em) e voltou a entrar: reseta para Sem Tratamento + Reincidente
  const saiuEVoltou = resolveAcompanhamentoComReincidencia(
    'RCPI',
    {
      ...savedTratado,
      saiu_monitoracao_em: '2026-12-05T10:00:00.000Z',
    },
    []
  );
  assert.strictEqual(saiuEVoltou.status_tratamento, 'Sem Tratamento');
  assert.strictEqual(saiuEVoltou.reincidente, true);
  assert.strictEqual(saiuEVoltou.historico.length, 1);

  // Mesmo SGO explicitamente vinculado em sgo_ids nunca deve resetar
  const mesmoSgoVinculado = resolveAcompanhamentoComReincidencia(
    'MH1C',
    {
      ...savedTratado,
      base_node: 'MH1C',
      status_tratamento: 'Em Tratamento',
      atualizado_em: '2026-12-08T12:45:04.827Z',
      sgo_ids: ['INM00002584888'],
    },
    [{ id: 'INM00002584888', inicio: '2026-12-08 08:30:00' }]
  );
  assert.strictEqual(mesmoSgoVinculado.status_tratamento, 'Em Tratamento');
  assert.ok(!mesmoSgoVinculado.reincidente);
});
