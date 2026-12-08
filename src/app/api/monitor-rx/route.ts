import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  CopSolicitacaoRef,
  HeadendRxPort,
  MonitorRxAcompanhamento,
  MonitorRxNodeItem,
  MonitorRxResponse,
  RxDemandaAtivaRef,
  RxRegionalRef,
  SgoIncidente,
  SyncStatusItem,
  extractSgoNodeTokens,
  isSegurancaPublica,
  normalizeBaseNode,
  resolveAcompanhamentoComReincidencia,
} from '@/lib/monitor-rx';
import {
  getAcompanhamentosMap,
  recordExitedMonitoredNodes,
} from '@/lib/monitor-rx-tracking';

export const dynamic = 'force-dynamic';

const DEFAULT_HEADEND_SUPABASE_URL = 'https://zsvcsznookfmckajtluh.supabase.co';
const DEFAULT_HEADEND_SUPABASE_KEY =
  'sb_publishable_WN_EsS2X7cn9vVfHQc6r-A_JrzaOK10';
const DEPRECATED_HEADEND_HOSTS = ['xtobkeseyhslxbcphdmf.supabase.co'];

function getHeadendSupabaseConfig(): { url: string; key: string } {
  const envUrl = (process.env.HEADEND_SUPABASE_URL || '').trim();
  const envKey = (process.env.HEADEND_SUPABASE_KEY || '').trim();

  if (
    !envUrl ||
    DEPRECATED_HEADEND_HOSTS.some((host) => envUrl.toLowerCase().includes(host))
  ) {
    return {
      url: DEFAULT_HEADEND_SUPABASE_URL,
      key: DEFAULT_HEADEND_SUPABASE_KEY,
    };
  }

  return {
    url: envUrl.replace(/\/$/, ''),
    key: envKey || DEFAULT_HEADEND_SUPABASE_KEY,
  };
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  attempts = 3
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetch(url, init);
      if (res.ok || (res.status >= 400 && res.status < 500)) {
        return res;
      }
      lastError = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastError = err;
    }
    if (attempt < attempts) {
      await new Promise((resolve) => setTimeout(resolve, attempt * 350));
    }
  }
  const causeMsg =
    (lastError as any)?.cause?.code ||
    (lastError as any)?.cause?.message ||
    (lastError as any)?.message ||
    'fetch failed';
  throw new Error(`Falha de conexão com Supabase Headend: ${causeMsg}`);
}

async function fetchAllPaginated<T>(
  tablePathWithQuery: string,
  pageSize = 1000
): Promise<T[]> {
  const { url: baseUrl, key: apiKey } = getHeadendSupabaseConfig();
  const headers: Record<string, string> = {
    apikey: apiKey,
    Authorization: `Bearer ${apiKey}`,
    Prefer: 'count=exact',
  };

  const sep = tablePathWithQuery.includes('?') ? '&' : '?';
  const firstUrl = `${baseUrl}/rest/v1/${tablePathWithQuery}${sep}limit=${pageSize}&offset=0`;

  const firstRes = await fetchWithRetry(firstUrl, { headers, cache: 'no-store' });
  if (!firstRes.ok) {
    throw new Error(`Falha ao consultar ${tablePathWithQuery}: HTTP ${firstRes.status}`);
  }

  const firstData = (await firstRes.json()) as T[];
  const contentRange = firstRes.headers.get('content-range') || '';
  const totalMatch = contentRange.match(/\/(\d+)$/);
  const totalCount = totalMatch ? parseInt(totalMatch[1], 10) : firstData.length;

  if (totalCount <= firstData.length || firstData.length < pageSize) {
    return firstData;
  }

  const offsets: number[] = [];
  for (let offset = pageSize; offset < totalCount; offset += pageSize) {
    offsets.push(offset);
  }

  const restPages: T[][] = [];
  const concurrency = 4;
  for (let i = 0; i < offsets.length; i += concurrency) {
    const batch = offsets.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      batch.map(async (offset) => {
        const pageUrl = `${baseUrl}/rest/v1/${tablePathWithQuery}${sep}limit=${pageSize}&offset=${offset}`;
        const r = await fetchWithRetry(pageUrl, {
          headers: {
            apikey: apiKey,
            Authorization: `Bearer ${apiKey}`,
          },
          cache: 'no-store',
        });
        if (!r.ok) {
          throw new Error(`Falha na página offset=${offset}: HTTP ${r.status}`);
        }
        return (await r.json()) as T[];
      })
    );
    restPages.push(...batchResults);
  }

  return [firstData, ...restPages].flat();
}

export async function GET() {
  try {
    // Garantir que apenas usuários autenticados no Portal COP Rede consultem o endpoint
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    }

    // Buscar em paralelo: Portas RX do Headend, Incidentes SGO, Status Sync, Solicitações, Acompanhamentos, Demandas RX ativas e Regionais
    const [
      rxRaw,
      sgoRaw,
      syncStatus,
      copSolicitacoesRaw,
      acompanhamentosMap,
      rxDemandasAtivasMap,
      regionaisList,
    ] = await Promise.all([
      fetchAllPaginated<Omit<HeadendRxPort, 'delta_potencia'>>(
        'headend_tx_rx?select=chave_porta,id,cod_operadora,estado,grupo,sigla,cidade,data_coleta,cluster,sigla_grafana,cmts,tipo,node,porta,potencia,media_potencia,status,status_potencia,obs,status_receptores,updated_at&tipo=eq.RX&order=chave_porta.asc',
        1000
      ),
      fetchAllPaginated<SgoIncidente>(
        'sgo_incidentes?select=id,tecnologia,origem_fibra,cidade,status_sgo,tipo,topologia,node,qtd_nodes,tempo_aberto,tempo_aberto_horas,inicio,causas,toa,status_toa,sla,sla_label,organizacao,grupo,sumario&order=tempo_aberto_horas.desc.nullslast',
        1000
      ),
      fetchAllPaginated<SyncStatusItem>('sync_status?select=*', 50),
      (async (): Promise<CopSolicitacaoRef[]> => {
        try {
          const admin = createAdminClient();
          const { data } = await admin
            .from('solicitacoes')
            .select('id, protocolo, node, status, prioridade, created_at')
            .not('status', 'in', '("Concluída","Cancelada","Rejeitada","Duplicada")')
            .order('created_at', { ascending: false })
            .limit(500);
          return (data as CopSolicitacaoRef[]) || [];
        } catch {
          return [];
        }
      })(),
      (async (): Promise<Map<string, MonitorRxAcompanhamento>> => {
        try {
          const admin = createAdminClient();
          return await getAcompanhamentosMap(admin);
        } catch {
          return new Map<string, MonitorRxAcompanhamento>();
        }
      })(),
      (async (): Promise<Map<string, RxDemandaAtivaRef>> => {
        const map = new Map<string, RxDemandaAtivaRef>();
        try {
          const admin = createAdminClient();
          const { data } = await admin
            .from('rx_demandas')
            .select(
              'id, protocolo, node, status_fluxo, resultado_diagnostico, status_pendencia_fibra, regional_codigo, encaminhado_em, solicitante_responsavel:profiles!solicitante_responsavel_id(nome_completo)'
            )
            .not('status_fluxo', 'in', '("Resolvida","Encerrada","Cancelada")')
            .order('encaminhado_em', { ascending: false })
            .limit(500);

          if (Array.isArray(data)) {
            for (const row of data as any[]) {
              const key = normalizeBaseNode(row.node);
              if (!key || map.has(key)) continue;
              map.set(key, {
                id: row.id,
                protocolo: row.protocolo,
                node: row.node,
                status_fluxo: row.status_fluxo,
                resultado_diagnostico: row.resultado_diagnostico,
                status_pendencia_fibra: row.status_pendencia_fibra,
                regional_codigo: row.regional_codigo,
                encaminhado_em: row.encaminhado_em,
                solicitante_responsavel_nome:
                  row.solicitante_responsavel?.nome_completo || null,
              });
            }
          }
        } catch {
          // Tabela rx_demandas ainda não criada; segue normalmente sem erro
        }
        return map;
      })(),
      (async (): Promise<RxRegionalRef[]> => {
        try {
          const admin = createAdminClient();
          const { data } = await admin
            .from('rx_regionais')
            .select('id, codigo, nome, ufs, grupos_headend')
            .eq('ativo', true)
            .order('codigo');
          return (data as RxRegionalRef[]) || [];
        } catch {
          return [];
        }
      })(),
    ]);

    // 1. Indexar incidentes SGO (excluindo #PROBLEMA DE SEGURANÇA PUBLICA# como no projeto Dados SGO + NW)
    let sgoExcluidosSegPub = 0;
    const sgoExactMap = new Map<string, SgoIncidente[]>();
    const sgoBaseMap = new Map<string, SgoIncidente[]>();

    for (const ticket of sgoRaw) {
      if (isSegurancaPublica(ticket.sumario)) {
        sgoExcluidosSegPub++;
        continue;
      }

      const tokens = extractSgoNodeTokens(ticket.node);
      for (const token of tokens) {
        if (!sgoExactMap.has(token)) sgoExactMap.set(token, []);
        sgoExactMap.get(token)!.push(ticket);

        const base = normalizeBaseNode(token);
        if (base.length >= 3) {
          if (!sgoBaseMap.has(base)) sgoBaseMap.set(base, []);
          sgoBaseMap.get(base)!.push(ticket);
        }
      }
    }

    // 2. Indexar solicitações abertas no Portal COP Rede por Node (exato e base)
    const copByNode = new Map<string, CopSolicitacaoRef[]>();
    for (const sol of copSolicitacoesRaw) {
      const exact = String(sol.node || '').trim().toUpperCase();
      const base = normalizeBaseNode(exact);
      for (const key of Array.from(new Set([exact, base].filter((k) => k.length >= 2)))) {
        if (!copByNode.has(key)) copByNode.set(key, []);
        copByNode.get(key)!.push(sol);
      }
    }

    // 3. Agrupar TODAS as portas RX pelo Node base para validar regra de 100% OFF + Receptor Crítico
    const rxGroups = new Map<string, HeadendRxPort[]>();

    for (const row of rxRaw) {
      const base = normalizeBaseNode(row.node);
      if (!base) continue;

      const delta =
        typeof row.potencia === 'number' && typeof row.media_potencia === 'number'
          ? Number((row.potencia - row.media_potencia).toFixed(2))
          : null;

      const port: HeadendRxPort = {
        ...row,
        delta_potencia: delta,
      };

      if (!rxGroups.has(base)) rxGroups.set(base, []);
      rxGroups.get(base)!.push(port);
    }

    // 4. Filtrar SOMENTE nodes onde 100% das portas RX estão offline + status_receptores === 'CRITICO'
    const nodes100Off: MonitorRxNodeItem[] = [];
    let totalPortas100Off = 0;

    for (const [baseNode, ports] of Array.from(rxGroups.entries())) {
      if (ports.length === 0) continue;

      const offlineCriticoPorts = ports.filter(
        (p) =>
          String(p.status || '').toLowerCase() === 'offline' &&
          String(p.status_receptores || '').toUpperCase() === 'CRITICO'
      );

      // REGRA PRINCIPAL: 100% das portas RX do node devem estar offline e com receptor CRÍTICO
      if (offlineCriticoPorts.length !== ports.length) {
        continue;
      }

      totalPortas100Off += ports.length;

      // Correlacionar com Incidentes SGO (EXATO e BASE)
      const matchedSgoMap = new Map<string, SgoIncidente>();
      let hasExactSgo = false;

      for (const p of ports) {
        const exactPortNode = String(p.node || '').trim().toUpperCase();
        if (sgoExactMap.has(exactPortNode)) {
          hasExactSgo = true;
          for (const t of sgoExactMap.get(exactPortNode)!) {
            matchedSgoMap.set(t.id, t);
          }
        }
      }

      if (sgoExactMap.has(baseNode)) {
        hasExactSgo = true;
        for (const t of sgoExactMap.get(baseNode)!) {
          matchedSgoMap.set(t.id, t);
        }
      }

      if (sgoBaseMap.has(baseNode)) {
        for (const t of sgoBaseMap.get(baseNode)!) {
          matchedSgoMap.set(t.id, t);
        }
      }

      const sgoTickets = Array.from(matchedSgoMap.values());
      const matchType: 'EXATO' | 'BASE' | 'SEM_SGO' =
        sgoTickets.length === 0 ? 'SEM_SGO' : hasExactSgo ? 'EXATO' : 'BASE';

      // Correlacionar com Solicitações abertas no Portal COP Rede
      const matchedCopMap = new Map<string, CopSolicitacaoRef>();
      if (copByNode.has(baseNode)) {
        for (const s of copByNode.get(baseNode)!) matchedCopMap.set(s.id, s);
      }
      for (const p of ports) {
        const exactPortNode = String(p.node || '').trim().toUpperCase();
        if (copByNode.has(exactPortNode)) {
          for (const s of copByNode.get(exactPortNode)!) matchedCopMap.set(s.id, s);
        }
      }
      const copSolicitacoes = Array.from(matchedCopMap.values());

      // Métricas consolidadas do Node
      const cmtsSet = new Set<string>();
      let piorPotencia: number | null = null;
      let somaMedia = 0;
      let countMedia = 0;
      let piorDelta: number | null = null;
      let ultimaColeta: string | null = null;
      let obsResumo: string | null = null;

      for (const p of ports) {
        if (p.cmts) cmtsSet.add(p.cmts);
        if (typeof p.potencia === 'number') {
          if (piorPotencia === null || p.potencia < piorPotencia) {
            piorPotencia = p.potencia;
          }
        }
        if (typeof p.media_potencia === 'number') {
          somaMedia += p.media_potencia;
          countMedia++;
        }
        if (typeof p.delta_potencia === 'number') {
          if (piorDelta === null || Math.abs(p.delta_potencia) > Math.abs(piorDelta)) {
            piorDelta = p.delta_potencia;
          }
        }
        if (p.data_coleta && (!ultimaColeta || p.data_coleta > ultimaColeta)) {
          ultimaColeta = p.data_coleta;
        }
        if (p.obs && !obsResumo) {
          obsResumo = p.obs;
        }
      }

      const first = ports[0];
      const temObsSemColeta = ports.some((p) => Boolean(p.obs && p.obs.trim().length > 0));

      nodes100Off.push({
        baseNode,
        estado: first.estado || '-',
        cidade: first.cidade || '-',
        cluster: first.cluster || '-',
        grupo: first.grupo || '-',
        cmtsList: Array.from(cmtsSet).sort(),
        totalPortasRx: ports.length,
        portasOfflineCritico: offlineCriticoPorts.length,
        percentualOffline: 100,
        piorPotencia,
        mediaPotencia: countMedia > 0 ? Number((somaMedia / countMedia).toFixed(2)) : null,
        piorDelta,
        temObsSemColeta,
        obsResumo,
        ultimaColeta,
        portas: ports.sort((a, b) => String(a.node || '').localeCompare(String(b.node || ''))),
        sgoTickets,
        matchType,
        copSolicitacoes,
        acompanhamento: resolveAcompanhamentoComReincidencia(
          baseNode,
          acompanhamentosMap.get(baseNode),
          sgoTickets
        ),
        demandaRxAtiva: rxDemandasAtivasMap.get(baseNode) || null,
      });
    }

    // Registrar saída da monitoração para nodes tratados que normalizaram (não estão mais 100% OFF + CRÍTICO)
    // Só executa quando o feed RX retornou dados válidos para evitar falso registro em falha de coleta
    if (rxRaw.length > 0 && acompanhamentosMap.size > 0) {
      try {
        const activeBaseNodes = new Set(nodes100Off.map((n) => n.baseNode));
        const admin = createAdminClient();
        await recordExitedMonitoredNodes(admin, activeBaseNodes, acompanhamentosMap);
      } catch {
        // Não bloqueia resposta do Monitor RX
      }
    }

    // Ordenação prioritária: Com SGO primeiro -> Sem aviso de "sem coleta" -> Maior qtd portas -> Nome do Node
    nodes100Off.sort((a, b) => {
      const sgoDiff = (b.sgoTickets.length > 0 ? 1 : 0) - (a.sgoTickets.length > 0 ? 1 : 0);
      if (sgoDiff !== 0) return sgoDiff;

      const obsDiff = (a.temObsSemColeta ? 1 : 0) - (b.temObsSemColeta ? 1 : 0);
      if (obsDiff !== 0) return obsDiff;

      const portDiff = b.totalPortasRx - a.totalPortasRx;
      if (portDiff !== 0) return portDiff;

      return a.baseNode.localeCompare(b.baseNode);
    });

    const nodesComSgo = nodes100Off.filter((n) => n.sgoTickets.length > 0).length;
    const nodesComCop = nodes100Off.filter((n) => n.copSolicitacoes.length > 0).length;
    const nodesComObs = nodes100Off.filter((n) => n.temObsSemColeta).length;
    const nodesTratados = nodes100Off.filter(
      (n) => n.acompanhamento.status_tratamento === 'Tratado'
    ).length;
    const nodesEmTratamento = nodes100Off.filter(
      (n) => n.acompanhamento.status_tratamento === 'Em Tratamento'
    ).length;
    const nodesSemTratamento = nodes100Off.length - nodesTratados - nodesEmTratamento;

    const payload: MonitorRxResponse = {
      generatedAt: new Date().toISOString(),
      syncStatus,
      regionais: regionaisList,
      summary: {
        totalPortasRxAnalisadas: rxRaw.length,
        totalNodes100Off: nodes100Off.length,
        totalPortas100Off,
        nodesComSgo,
        nodesSemSgo: nodes100Off.length - nodesComSgo,
        nodesComCop,
        nodesSemObs: nodes100Off.length - nodesComObs,
        nodesComObs,
        nodesSemTratamento,
        nodesEmTratamento,
        nodesTratados,
        sgoTotalAnalisado: sgoRaw.length - sgoExcluidosSegPub,
        sgoExcluidosSegPub,
      },
      nodes: nodes100Off,
    };

    return NextResponse.json(payload);
  } catch (err: any) {
    console.error('Erro em GET /api/monitor-rx:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao carregar dados do Monitor RX Alarmado.' },
      { status: 500 }
    );
  }
}
