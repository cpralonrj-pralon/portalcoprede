'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  MonitorRxNodeItem,
  MonitorRxResponse,
  HeadendRxPort,
  MonitorRxTratamentoStatus,
  MonitorRxAcompanhamento,
  RxDemandaAtivaRef,
  MONITOR_RX_TRATAMENTO_STATUSES,
} from '@/lib/monitor-rx';
import { Profile } from '@/types/database';
import { EncaminharFibraModal } from '@/components/rx-demandas/EncaminharFibraModal';
import { formatDiagnosticoLabel } from '@/components/rx-demandas/rx-badges';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { toast } from 'sonner';
import {
  Radio,
  RefreshCw,
  Search,
  AlertOctagon,
  Link2,
  ShieldAlert,
  FileText,
  Download,
  ExternalLink,
  PlusCircle,
  Clock,
  Layers,
  List,
  Eye,
  Filter,
  AlertTriangle,
  ChevronDown,
  X,
  Users,
  CheckCircle2,
  CircleDashed,
  Clock3,
  MessageSquare,
  Save,
  History,
  Send,
} from 'lucide-react';

type ViewMode = 'nodes' | 'portas';
type CorrFilter = 'todos' | 'com_sgo' | 'sem_sgo' | 'com_cop';
type TratamentoFilter = 'todos' | MonitorRxTratamentoStatus;

function formatDb(val: number | null | undefined): string {
  if (typeof val !== 'number' || isNaN(val)) return '—';
  return `${val.toFixed(2)} dBm`;
}

function formatDelta(val: number | null | undefined): string {
  if (typeof val !== 'number' || isNaN(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2)} dB`;
}

function formatSyncTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function getSlaBadgeVariant(sla: string | null | undefined): 'danger' | 'warning' | 'success' | 'neutral' {
  const s = String(sla || '').toUpperCase();
  if (s.includes('PERDIDO')) return 'danger';
  if (s.includes('ALERTA') || s.includes('RISCO')) return 'warning';
  if (s.includes('PRAZO')) return 'success';
  return 'neutral';
}

function getTratamentoBadgeVariant(
  status: MonitorRxTratamentoStatus | string | null | undefined
): 'success' | 'info' | 'warning' {
  if (status === 'Tratado') return 'success';
  if (status === 'Em Tratamento') return 'info';
  return 'warning';
}

interface MonitorRxViewProps {
  profile: Profile;
}

export function MonitorRxView({ profile }: MonitorRxViewProps) {
  const canForwardFibra =
    profile.perfil === 'analista' || profile.perfil === 'administrador';

  const [data, setData] = useState<MonitorRxResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Filtros e modos
  const [viewMode, setViewMode] = useState<ViewMode>('nodes');
  const [corrFilter, setCorrFilter] = useState<CorrFilter>('todos');
  const [tratamentoFilter, setTratamentoFilter] = useState<TratamentoFilter>('todos');
  const [search, setSearch] = useState<string>('');
  const [estadoFilter, setEstadoFilter] = useState<string>('');
  const [cidadeFilter, setCidadeFilter] = useState<string>('');
  const [selectedHeadendGrupos, setSelectedHeadendGrupos] = useState<string[]>([]);
  const [selectedSgoGrupos, setSelectedSgoGrupos] = useState<string[]>([]);
  const [grupoMenuOpen, setGrupoMenuOpen] = useState<boolean>(false);
  const [grupoSearch, setGrupoSearch] = useState<string>('');
  const [ocultarSemColeta, setOcultarSemColeta] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);

  const grupoDropdownRef = useRef<HTMLDivElement | null>(null);

  // Modal de detalhes e formulário de acompanhamento
  const [selectedNode, setSelectedNode] = useState<MonitorRxNodeItem | null>(null);
  const [encaminharNode, setEncaminharNode] = useState<MonitorRxNodeItem | null>(null);
  const [editStatus, setEditStatus] = useState<MonitorRxTratamentoStatus>('Sem Tratamento');
  const [editObservacao, setEditObservacao] = useState<string>('');
  const [savingTracking, setSavingTracking] = useState<boolean>(false);

  const handleDemandaRxCreated = useCallback(
    (baseNode: string, demandaAtiva: RxDemandaAtivaRef) => {
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.baseNode === baseNode ? { ...n, demandaRxAtiva: demandaAtiva } : n
          ),
        };
      });
      setSelectedNode((prev) =>
        prev && prev.baseNode === baseNode
          ? { ...prev, demandaRxAtiva: demandaAtiva }
          : prev
      );
    },
    []
  );

  const openNodeModal = useCallback((node: MonitorRxNodeItem) => {
    setSelectedNode(node);
    setEditStatus(node.acompanhamento?.status_tratamento || 'Sem Tratamento');
    setEditObservacao(node.acompanhamento?.observacao || '');
  }, []);

  const handleSaveAcompanhamento = async () => {
    if (!selectedNode) return;
    setSavingTracking(true);
    try {
      const res = await fetch('/api/monitor-rx/acompanhamento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base_node: selectedNode.baseNode,
          status_tratamento: editStatus,
          observacao: editObservacao,
          sgo_ids: selectedNode.sgoTickets.map((t) => t.id),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.acompanhamento) {
        throw new Error(json.error || 'Erro ao salvar acompanhamento.');
      }

      const updatedAcomp = json.acompanhamento as MonitorRxAcompanhamento;

      // Atualiza estado local imediatamente (lista, contadores e modal aberto)
      setData((prev) => {
        if (!prev) return prev;
        const updatedNodes = prev.nodes.map((n) =>
          n.baseNode === selectedNode.baseNode
            ? { ...n, acompanhamento: updatedAcomp }
            : n
        );
        const nodesTratados = updatedNodes.filter(
          (n) => n.acompanhamento.status_tratamento === 'Tratado'
        ).length;
        const nodesEmTratamento = updatedNodes.filter(
          (n) => n.acompanhamento.status_tratamento === 'Em Tratamento'
        ).length;
        const nodesSemTratamento =
          updatedNodes.length - nodesTratados - nodesEmTratamento;

        return {
          ...prev,
          nodes: updatedNodes,
          summary: {
            ...prev.summary,
            nodesSemTratamento,
            nodesEmTratamento,
            nodesTratados,
          },
        };
      });

      setSelectedNode((prev) =>
        prev ? { ...prev, acompanhamento: updatedAcomp } : prev
      );

      toast.success(
        `Acompanhamento do node ${selectedNode.baseNode} salvo (${updatedAcomp.status_tratamento}).`
      );
    } catch (err: any) {
      toast.error(err.message || 'Falha ao salvar acompanhamento.');
    } finally {
      setSavingTracking(false);
    }
  };

  // Fechar dropdown de grupos ao clicar fora ou pressionar ESC
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        grupoDropdownRef.current &&
        !grupoDropdownRef.current.contains(e.target as Node)
      ) {
        setGrupoMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGrupoMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const fetchData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/monitor-rx', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Erro ao buscar dados do Monitor RX.');
      }
      setData(json as MonitorRxResponse);
      if (isManual) {
        toast.success('Dados do Monitor RX atualizados.');
      }
    } catch (err: any) {
      const msg = err.message || 'Falha ao consultar monitoramento RX.';
      setError(msg);
      if (isManual) toast.error(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData(false);
  }, [fetchData]);

  // Atualização automática a cada 5 minutos (mesmo ciclo do coletor Headend+SGO)
  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(() => {
      fetchData(false);
    }, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [autoRefresh, fetchData]);

  // Opções dinâmicas de filtro
  const estados = useMemo(() => {
    if (!data) return [];
    return Array.from(new Set(data.nodes.map((n) => n.estado).filter((e) => e && e !== '-'))).sort();
  }, [data]);

  const cidades = useMemo(() => {
    if (!data) return [];
    const filteredByUf = estadoFilter
      ? data.nodes.filter((n) => n.estado === estadoFilter)
      : data.nodes;
    return Array.from(new Set(filteredByUf.map((n) => n.cidade).filter((c) => c && c !== '-'))).sort();
  }, [data, estadoFilter]);

  // Opções dinâmicas de Grupos (Headend Regional e SGO Atendimento) com contagem de nodes
  const headendGrupoOptions = useMemo(() => {
    if (!data) return [];
    const counts = new Map<string, number>();
    for (const node of data.nodes) {
      const g = (node.grupo || '').trim();
      if (!g || g === '-') continue;
      counts.set(g, (counts.get(g) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
      .map(([name, count]) => ({ name, count }));
  }, [data]);

  const sgoGrupoOptions = useMemo(() => {
    if (!data) return [];
    const counts = new Map<string, number>();
    for (const node of data.nodes) {
      const uniqueGroupsOnNode = new Set<string>();
      for (const ticket of node.sgoTickets) {
        const g = (ticket.grupo || '').trim();
        if (g) uniqueGroupsOnNode.add(g);
      }
      Array.from(uniqueGroupsOnNode).forEach((g) => {
        counts.set(g, (counts.get(g) || 0) + 1);
      });
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
      .map(([name, count]) => ({ name, count }));
  }, [data]);

  const filteredHeadendGrupoOptions = useMemo(() => {
    const q = grupoSearch.trim().toLowerCase();
    if (!q) return headendGrupoOptions;
    return headendGrupoOptions.filter((o) => o.name.toLowerCase().includes(q));
  }, [headendGrupoOptions, grupoSearch]);

  const filteredSgoGrupoOptions = useMemo(() => {
    const q = grupoSearch.trim().toLowerCase();
    if (!q) return sgoGrupoOptions;
    return sgoGrupoOptions.filter((o) => o.name.toLowerCase().includes(q));
  }, [sgoGrupoOptions, grupoSearch]);

  const totalSelectedGrupos = selectedHeadendGrupos.length + selectedSgoGrupos.length;

  const toggleHeadendGrupo = (name: string) => {
    setSelectedHeadendGrupos((prev) =>
      prev.includes(name) ? prev.filter((g) => g !== name) : [...prev, name]
    );
  };

  const toggleSgoGrupo = (name: string) => {
    setSelectedSgoGrupos((prev) =>
      prev.includes(name) ? prev.filter((g) => g !== name) : [...prev, name]
    );
  };

  const selectAllVisibleGrupos = () => {
    if (filteredHeadendGrupoOptions.length > 0) {
      setSelectedHeadendGrupos((prev) =>
        Array.from(new Set([...prev, ...filteredHeadendGrupoOptions.map((o) => o.name)]))
      );
    }
    if (filteredSgoGrupoOptions.length > 0) {
      setSelectedSgoGrupos((prev) =>
        Array.from(new Set([...prev, ...filteredSgoGrupoOptions.map((o) => o.name)]))
      );
    }
  };

  const clearAllGrupos = () => {
    setSelectedHeadendGrupos([]);
    setSelectedSgoGrupos([]);
    setGrupoSearch('');
  };

  const grupoButtonLabel = useMemo(() => {
    if (totalSelectedGrupos === 0) return 'Grupos: Todos';
    if (totalSelectedGrupos === 1) {
      return selectedHeadendGrupos[0] || selectedSgoGrupos[0];
    }
    return `Grupos (${totalSelectedGrupos} selecionados)`;
  }, [totalSelectedGrupos, selectedHeadendGrupos, selectedSgoGrupos]);

  // Lista filtrada de Nodes 100% OFF
  const filteredNodes = useMemo(() => {
    if (!data) return [];
    const term = search.trim().toLowerCase();

    return data.nodes.filter((item) => {
      if (corrFilter === 'com_sgo' && item.sgoTickets.length === 0) return false;
      if (corrFilter === 'sem_sgo' && item.sgoTickets.length > 0) return false;
      if (corrFilter === 'com_cop' && item.copSolicitacoes.length === 0) return false;

      if (
        tratamentoFilter !== 'todos' &&
        (item.acompanhamento?.status_tratamento || 'Sem Tratamento') !== tratamentoFilter
      ) {
        return false;
      }

      if (estadoFilter && item.estado !== estadoFilter) return false;
      if (cidadeFilter && item.cidade !== cidadeFilter) return false;
      if (ocultarSemColeta && item.temObsSemColeta) return false;

      if (selectedHeadendGrupos.length > 0 && !selectedHeadendGrupos.includes(item.grupo)) {
        return false;
      }

      if (selectedSgoGrupos.length > 0) {
        const hasMatchingSgoGrupo = item.sgoTickets.some(
          (t) => t.grupo && selectedSgoGrupos.includes(t.grupo.trim())
        );
        if (!hasMatchingSgoGrupo) return false;
      }

      if (term) {
        const haystack = [
          item.baseNode,
          item.cidade,
          item.estado,
          item.cluster,
          item.grupo,
          item.obsResumo || '',
          item.acompanhamento?.status_tratamento || '',
          item.acompanhamento?.observacao || '',
          item.acompanhamento?.atualizado_por_nome || '',
          ...item.cmtsList,
          ...item.portas.map((p) => `${p.node || ''} ${p.porta || ''}`),
          ...item.sgoTickets.map((t) => `${t.id} ${t.grupo || ''} ${t.status_sgo || ''} ${t.sumario || ''}`),
          ...item.copSolicitacoes.map((c) => `${c.protocolo} ${c.status}`),
        ]
          .join(' ')
          .toLowerCase();

        if (!haystack.includes(term)) return false;
      }

      return true;
    });
  }, [
    data,
    corrFilter,
    tratamentoFilter,
    estadoFilter,
    cidadeFilter,
    ocultarSemColeta,
    selectedHeadendGrupos,
    selectedSgoGrupos,
    search,
  ]);

  // Lista achatada de portas RX dos nodes filtrados (para visão "Por Porta")
  const filteredPortas = useMemo(() => {
    const rows: Array<{ port: HeadendRxPort; parent: MonitorRxNodeItem }> = [];
    for (const node of filteredNodes) {
      for (const port of node.portas) {
        rows.push({ port, parent: node });
      }
    }
    return rows;
  }, [filteredNodes]);

  // Exportação CSV (compatível com Excel pt-BR)
  const handleExportCsv = () => {
    if (!filteredNodes.length) {
      toast.warning('Não há registros filtrados para exportar.');
      return;
    }

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    let lines: string[];
    let filename: string;

    if (viewMode === 'nodes') {
      const headers = [
        'Node Base',
        'UF',
        'Cidade',
        'Cluster',
        'Grupo Headend',
        'CMTS',
        'Portas RX Offline',
        'Total Portas RX',
        '% Offline',
        'Receptor',
        'Pior Potência (dBm)',
        'Média (dBm)',
        'Pior Delta (dB)',
        'OBS',
        'Correlação SGO',
        'Tickets SGO',
        'Grupos SGO',
        'Status SGO',
        'SLA SGO',
        'Protocolos Portal COP',
        'Status Tratamento',
        'Observação Tratamento',
        'Tratado Por',
        'Atualizado Em',
        'Última Coleta',
      ];
      lines = [
        headers.map(esc).join(';'),
        ...filteredNodes.map((n) =>
          [
            n.baseNode,
            n.estado,
            n.cidade,
            n.cluster,
            n.grupo,
            n.cmtsList.join(' | '),
            n.portasOfflineCritico,
            n.totalPortasRx,
            `${n.percentualOffline}%`,
            'CRÍTICO',
            n.piorPotencia ?? '',
            n.mediaPotencia ?? '',
            n.piorDelta ?? '',
            n.obsResumo ?? '',
            n.matchType,
            n.sgoTickets.map((t) => t.id).join(' | '),
            n.sgoTickets.map((t) => t.grupo || '').filter(Boolean).join(' | '),
            n.sgoTickets.map((t) => t.status_sgo || '').join(' | '),
            n.sgoTickets.map((t) => t.sla_label || t.sla || '').join(' | '),
            n.copSolicitacoes.map((c) => c.protocolo).join(' | '),
            n.acompanhamento?.status_tratamento || 'Sem Tratamento',
            n.acompanhamento?.observacao || '',
            n.acompanhamento?.atualizado_por_nome || '',
            n.acompanhamento?.atualizado_em || '',
            n.ultimaColeta ?? '',
          ]
            .map(esc)
            .join(';')
        ),
      ];
      filename = `monitor_rx_100off_nodes_${new Date().toISOString().slice(0, 10)}.csv`;
    } else {
      const headers = [
        'Node Base',
        'Node Porta',
        'CMTS',
        'Porta',
        'UF',
        'Cidade',
        'Cluster',
        'Status',
        'Status Potência',
        'Receptor',
        'Potência (dBm)',
        'Média (dBm)',
        'Delta (dB)',
        'OBS',
        'Tickets SGO',
        'Protocolos Portal COP',
        'Data Coleta',
      ];
      lines = [
        headers.map(esc).join(';'),
        ...filteredPortas.map(({ port, parent }) =>
          [
            parent.baseNode,
            port.node ?? '',
            port.cmts ?? '',
            port.porta ?? '',
            port.estado ?? '',
            port.cidade ?? '',
            port.cluster ?? '',
            port.status ?? '',
            port.status_potencia ?? '',
            port.status_receptores ?? '',
            port.potencia ?? '',
            port.media_potencia ?? '',
            port.delta_potencia ?? '',
            port.obs ?? '',
            parent.sgoTickets.map((t) => t.id).join(' | '),
            parent.copSolicitacoes.map((c) => c.protocolo).join(' | '),
            port.data_coleta ?? '',
          ]
            .map(esc)
            .join(';')
        ),
      ];
      filename = `monitor_rx_100off_portas_${new Date().toISOString().slice(0, 10)}.csv`;
    }

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Exportação gerada (${filename}).`);
  };

  const buildNovaSolicitacaoHref = (node: MonitorRxNodeItem) => {
    const sgoInfo =
      node.sgoTickets.length > 0
        ? ` | SGO Correlacionado: ${node.sgoTickets.map((t) => t.id).join(', ')}`
        : ' | Sem Ticket SGO (Proativo)';
    const descricao = `Monitor RX Alarmado: Node ${node.baseNode} com ${node.portasOfflineCritico}/${node.totalPortasRx} portas RX 100% OFF (Receptor CRÍTICO). CMTS: ${node.cmtsList.join(', ') || 'N/A'}. Pior potência: ${formatDb(node.piorPotencia)} (Média: ${formatDb(node.mediaPotencia)})${sgoInfo}.`;

    const params = new URLSearchParams({
      node: node.baseNode,
      cidade: node.cidade,
      descricao,
    });
    return `/portal/solicitacoes/nova?${params.toString()}`;
  };

  const headendSync = data?.syncStatus.find((s) => s.fonte === 'headend_tx_rx');
  const sgoSync = data?.syncStatus.find((s) => s.fonte === 'sgo_incidentes');

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-gray-200">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Radio className="w-6 h-6 text-[#E2231A]" />
            <h1 className="text-2xl font-bold text-[#101828]">
              Monitor RX Alarmado — 100% OFF Crítico
            </h1>
            <Badge variant="danger" size="sm">
              100% OFF • RECEPTOR CRÍTICO
            </Badge>
          </div>
          <p className="text-xs text-[#667085] mt-1">
            Exibição exclusiva de nodes com 100% das portas ópticas RX offline e receptor em status{' '}
            <strong className="text-red-700">CRÍTICO</strong>, correlacionados com incidentes SGO e solicitações do Portal COP Rede.
          </p>
          {(headendSync || sgoSync) && (
            <div className="flex flex-wrap items-center gap-4 mt-2 text-[11px] text-gray-500">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-gray-400" />
                Headend: <strong className="text-gray-700">{formatSyncTime(headendSync?.ultima_coleta)}</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-gray-400" />
                SGO: <strong className="text-gray-700">{formatSyncTime(sgoSync?.ultima_coleta)}</strong>
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-gray-600 bg-white border border-gray-200 px-3 py-2 rounded-md cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="rounded border-gray-300 text-[#E2231A] focus:ring-[#E2231A]"
            />
            Auto 5 min
          </label>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportCsv}
            disabled={loading || filteredNodes.length === 0}
            leftIcon={<Download className="w-4 h-4" />}
          >
            Exportar CSV
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => fetchData(true)}
            isLoading={refreshing}
            leftIcon={<RefreshCw className="w-4 h-4" />}
          >
            Atualizar
          </Button>
        </div>
      </div>

      {/* Erro */}
      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0 text-[#E2231A]" />
            <span>{error}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => fetchData(true)}>
            Tentar novamente
          </Button>
        </div>
      )}

      {/* KPIs clicáveis */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setCorrFilter('todos')}
          className={`text-left rounded-lg border p-4 bg-white shadow-xs transition-all hover:shadow-md ${
            corrFilter === 'todos' ? 'border-[#E2231A] ring-1 ring-[#E2231A]' : 'border-gray-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Nodes 100% OFF (Crítico)
            </span>
            <AlertOctagon className="w-5 h-5 text-[#E2231A]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-[#101828]">
              {loading ? '—' : data?.summary.totalNodes100Off ?? 0}
            </span>
            <span className="text-xs text-gray-500">
              ({loading ? '—' : data?.summary.totalPortas100Off ?? 0} portas RX)
            </span>
          </div>
          <p className="mt-1 text-[11px] text-gray-500">
            {loading
              ? 'Analisando...'
              : `${data?.summary.nodesSemObs ?? 0} ativos sem OBS • ${data?.summary.nodesComObs ?? 0} com aviso de coleta`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setCorrFilter('com_sgo')}
          className={`text-left rounded-lg border p-4 bg-white shadow-xs transition-all hover:shadow-md ${
            corrFilter === 'com_sgo' ? 'border-blue-600 ring-1 ring-blue-600' : 'border-gray-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Com Correlação SGO
            </span>
            <Link2 className="w-5 h-5 text-blue-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-blue-700">
              {loading ? '—' : data?.summary.nodesComSgo ?? 0}
            </span>
            <span className="text-xs text-gray-500">nodes com ticket</span>
          </div>
          <p className="mt-1 text-[11px] text-gray-500">
            Correlacionados por Node exato ou base no SGO
          </p>
        </button>

        <button
          type="button"
          onClick={() => setCorrFilter('sem_sgo')}
          className={`text-left rounded-lg border p-4 bg-white shadow-xs transition-all hover:shadow-md ${
            corrFilter === 'sem_sgo' ? 'border-amber-600 ring-1 ring-amber-600' : 'border-gray-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Sem Ticket SGO (Proativo)
            </span>
            <ShieldAlert className="w-5 h-5 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-amber-700">
              {loading ? '—' : data?.summary.nodesSemSgo ?? 0}
            </span>
            <span className="text-xs text-gray-500">nodes sem SGO</span>
          </div>
          <p className="mt-1 text-[11px] text-gray-500">
            100% OFF sem incidente SGO aberto vinculado
          </p>
        </button>

        <button
          type="button"
          onClick={() => setCorrFilter('com_cop')}
          className={`text-left rounded-lg border p-4 bg-white shadow-xs transition-all hover:shadow-md ${
            corrFilter === 'com_cop' ? 'border-emerald-600 ring-1 ring-emerald-600' : 'border-gray-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Com Solicitação COP
            </span>
            <FileText className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-emerald-700">
              {loading ? '—' : data?.summary.nodesComCop ?? 0}
            </span>
            <span className="text-xs text-gray-500">demandas ativas</span>
          </div>
          <p className="mt-1 text-[11px] text-gray-500">
            Já possuem protocolo aberto no Portal COP Rede
          </p>
        </button>
      </div>

      {/* Painel de Acompanhamento: Tratados x Em Tratamento x Sem Tratamento */}
      <div className="bg-white rounded-lg border border-[#D0D5DD] p-3.5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#E2231A] shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
              Acompanhamento de Eventos
            </span>
            <span className="text-[11px] text-gray-400 hidden md:inline">
              (clique para filtrar o status de tratamento)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTratamentoFilter('todos')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                tratamentoFilter === 'todos'
                  ? 'bg-gray-900 text-white border-gray-900'
                  : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
              }`}
            >
              Todos
              <span className="font-mono text-[11px] opacity-85">
                ({loading ? '—' : data?.summary.totalNodes100Off ?? 0})
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setTratamentoFilter((prev) =>
                  prev === 'Sem Tratamento' ? 'todos' : 'Sem Tratamento'
                )
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                tratamentoFilter === 'Sem Tratamento'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
              }`}
            >
              <CircleDashed className="w-3.5 h-3.5" />
              Sem Tratamento
              <span className="font-mono text-[11px]">
                ({loading ? '—' : data?.summary.nodesSemTratamento ?? 0})
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setTratamentoFilter((prev) =>
                  prev === 'Em Tratamento' ? 'todos' : 'Em Tratamento'
                )
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                tratamentoFilter === 'Em Tratamento'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100'
              }`}
            >
              <Clock3 className="w-3.5 h-3.5" />
              Em Tratamento
              <span className="font-mono text-[11px]">
                ({loading ? '—' : data?.summary.nodesEmTratamento ?? 0})
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setTratamentoFilter((prev) =>
                  prev === 'Tratado' ? 'todos' : 'Tratado'
                )
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                tratamentoFilter === 'Tratado'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Tratados
              <span className="font-mono text-[11px]">
                ({loading ? '—' : data?.summary.nodesTratados ?? 0})
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Barra de Filtros e Alternador de Visão */}
      <Card className="p-4 border-[#D0D5DD]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 mb-3 border-b border-gray-100">
          {/* Visão Node vs Porta */}
          <div className="inline-flex rounded-md border border-gray-200 bg-gray-50 p-0.5 self-start">
            <button
              type="button"
              onClick={() => setViewMode('nodes')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
                viewMode === 'nodes'
                  ? 'bg-white text-[#E2231A] shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Por Node ({filteredNodes.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('portas')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
                viewMode === 'portas'
                  ? 'bg-white text-[#E2231A] shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Por Porta RX ({filteredPortas.length})
            </button>
          </div>

          {/* Toggle para ocultar avisos de sem coleta */}
          <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={ocultarSemColeta}
              onChange={(e) => setOcultarSemColeta(e.target.checked)}
              className="rounded border-gray-300 text-[#E2231A] focus:ring-[#E2231A]"
            />
            Ocultar portas com aviso &quot;SEM COLETA / SEM PO&quot;
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar Node, CMTS, Cidade, SGO..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-md focus:border-[#E2231A] focus:outline-none focus:ring-1 focus:ring-[#E2231A]"
            />
          </div>

          {/* Multi-select de Grupos */}
          <div className="relative" ref={grupoDropdownRef}>
            <button
              type="button"
              onClick={() => setGrupoMenuOpen((prev) => !prev)}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm border rounded-md bg-white text-left transition-colors focus:outline-none focus:ring-1 focus:ring-[#E2231A] ${
                totalSelectedGrupos > 0
                  ? 'border-[#E2231A] text-[#101828] font-medium'
                  : 'border-gray-300 text-gray-700'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Users className="w-4 h-4 text-gray-400 shrink-0" />
                <span className="truncate">{grupoButtonLabel}</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${
                  grupoMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {grupoMenuOpen && (
              <div className="absolute left-0 right-0 mt-1.5 z-40 bg-white rounded-lg border border-gray-200 shadow-xl min-w-[270px] overflow-hidden">
                {/* Busca interna */}
                <div className="p-2 border-b border-gray-100 bg-gray-50">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={grupoSearch}
                      onChange={(e) => setGrupoSearch(e.target.value)}
                      placeholder="Filtrar grupos..."
                      autoFocus
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-gray-300 rounded bg-white focus:border-[#E2231A] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between mt-2 px-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={selectAllVisibleGrupos}
                      className="text-blue-600 font-semibold hover:underline"
                    >
                      Selecionar todos
                    </button>
                    <button
                      type="button"
                      onClick={clearAllGrupos}
                      className="text-[#E2231A] font-semibold hover:underline"
                    >
                      Limpar ({totalSelectedGrupos})
                    </button>
                  </div>
                </div>

                {/* Lista de opções */}
                <div className="max-h-64 overflow-y-auto p-1.5 space-y-2">
                  {filteredHeadendGrupoOptions.length === 0 &&
                  filteredSgoGrupoOptions.length === 0 ? (
                    <div className="py-4 text-center text-xs text-gray-400">
                      Nenhum grupo encontrado
                    </div>
                  ) : (
                    <>
                      {filteredHeadendGrupoOptions.length > 0 && (
                        <div>
                          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                            Grupos Headend (Regional)
                          </div>
                          <div className="space-y-0.5">
                            {filteredHeadendGrupoOptions.map((opt) => {
                              const checked = selectedHeadendGrupos.includes(opt.name);
                              return (
                                <label
                                  key={`he-${opt.name}`}
                                  className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded text-xs cursor-pointer transition-colors ${
                                    checked
                                      ? 'bg-red-50 text-[#101828] font-medium'
                                      : 'hover:bg-gray-100 text-gray-700'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 truncate">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleHeadendGrupo(opt.name)}
                                      className="rounded border-gray-300 text-[#E2231A] focus:ring-[#E2231A]"
                                    />
                                    <span className="truncate" title={opt.name}>
                                      {opt.name}
                                    </span>
                                  </span>
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 shrink-0">
                                    {opt.count}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {filteredSgoGrupoOptions.length > 0 && (
                        <div className="pt-1 border-t border-gray-100">
                          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-blue-600">
                            Grupos SGO (Atendimento)
                          </div>
                          <div className="space-y-0.5">
                            {filteredSgoGrupoOptions.map((opt) => {
                              const checked = selectedSgoGrupos.includes(opt.name);
                              return (
                                <label
                                  key={`sgo-${opt.name}`}
                                  className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded text-xs cursor-pointer transition-colors ${
                                    checked
                                      ? 'bg-blue-50 text-blue-900 font-medium'
                                      : 'hover:bg-gray-100 text-gray-700'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 truncate">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleSgoGrupo(opt.name)}
                                      className="rounded border-gray-300 text-blue-600 focus:ring-blue-600"
                                    />
                                    <span className="truncate" title={opt.name}>
                                      {opt.name}
                                    </span>
                                  </span>
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 shrink-0">
                                    {opt.count}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          <select
            value={corrFilter}
            onChange={(e) => setCorrFilter(e.target.value as CorrFilter)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md bg-white focus:border-[#E2231A] focus:outline-none focus:ring-1 focus:ring-[#E2231A]"
          >
            <option value="todos">Correlação: Todos</option>
            <option value="com_sgo">Com Ticket SGO Correlacionado</option>
            <option value="sem_sgo">Sem Ticket SGO (Proativo)</option>
            <option value="com_cop">Com Solicitação no Portal COP</option>
          </select>

          <select
            value={estadoFilter}
            onChange={(e) => {
              setEstadoFilter(e.target.value);
              setCidadeFilter('');
            }}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md bg-white focus:border-[#E2231A] focus:outline-none focus:ring-1 focus:ring-[#E2231A]"
          >
            <option value="">UF: Todos os estados</option>
            {estados.map((uf) => (
              <option key={uf} value={uf}>
                {uf}
              </option>
            ))}
          </select>

          <select
            value={cidadeFilter}
            onChange={(e) => setCidadeFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md bg-white focus:border-[#E2231A] focus:outline-none focus:ring-1 focus:ring-[#E2231A]"
          >
            <option value="">Cidade: Todas ({cidades.length})</option>
            {cidades.map((cid) => (
              <option key={cid} value={cid}>
                {cid}
              </option>
            ))}
          </select>
        </div>

        {/* Chips dos grupos selecionados */}
        {totalSelectedGrupos > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {selectedHeadendGrupos.map((g) => (
              <span
                key={`chip-he-${g}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-50 text-[#E2231A] border border-red-200"
              >
                <span>Regional: {g}</span>
                <button
                  type="button"
                  onClick={() => toggleHeadendGrupo(g)}
                  className="hover:text-red-900"
                  aria-label={`Remover ${g}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            {selectedSgoGrupos.map((g) => (
              <span
                key={`chip-sgo-${g}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200"
              >
                <span>SGO: {g}</span>
                <button
                  type="button"
                  onClick={() => toggleSgoGrupo(g)}
                  className="hover:text-blue-900"
                  aria-label={`Remover ${g}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {(search ||
          estadoFilter ||
          cidadeFilter ||
          corrFilter !== 'todos' ||
          tratamentoFilter !== 'todos' ||
          ocultarSemColeta ||
          totalSelectedGrupos > 0) && (
          <div className="mt-3 flex items-center justify-between text-xs text-gray-500">
            <span className="inline-flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" />
              Exibindo <strong>{filteredNodes.length}</strong> nodes ({filteredPortas.length} portas RX 100% OFF)
            </span>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setEstadoFilter('');
                setCidadeFilter('');
                setCorrFilter('todos');
                setTratamentoFilter('todos');
                setOcultarSemColeta(false);
                clearAllGrupos();
              }}
              className="text-[#E2231A] font-semibold hover:underline"
            >
              Limpar filtros
            </button>
          </div>
        )}
      </Card>

      {/* Tabela Principal */}
      <div className="bg-white rounded-lg border border-[#D0D5DD] shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-gray-500">
            <RefreshCw className="w-6 h-6 animate-spin text-[#E2231A] mx-auto mb-2" />
            Consultando portas RX e correlações SGO...
          </div>
        ) : filteredNodes.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-500">
            Nenhum node ou porta RX 100% OFF com receptor Crítico encontrado para os filtros atuais.
          </div>
        ) : viewMode === 'nodes' ? (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-gray-200 text-xs">
              <thead className="bg-gray-50 text-gray-600 uppercase text-[10px] font-semibold tracking-wider">
                <tr>
                  <th className="pl-3 pr-1.5 py-2.5 text-left w-[96px]">Node</th>
                  <th className="pl-1.5 pr-2.5 py-2.5 text-left">Cidade / UF</th>
                  <th className="px-2.5 py-2.5 text-left">CMTS</th>
                  <th className="px-2.5 py-2.5 text-center">Status RX</th>
                  <th className="px-2.5 py-2.5 text-right">Potência / Δ</th>
                  <th className="px-2.5 py-2.5 text-left">Correlação SGO</th>
                  <th className="px-2.5 py-2.5 text-left">Tratamento / COP</th>
                  <th className="px-2.5 py-2.5 text-center w-12">Ver</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {filteredNodes.map((node) => {
                  const statusTrat =
                    node.acompanhamento?.status_tratamento || 'Sem Tratamento';
                  const obsTrat = node.acompanhamento?.observacao || '';
                  return (
                  <tr
                    key={node.baseNode}
                    onClick={() => openNodeModal(node)}
                    className="hover:bg-red-50/40 cursor-pointer transition-colors"
                  >
                    <td className="pl-3 pr-1.5 py-2.5 whitespace-nowrap w-[96px] max-w-[100px]">
                      <div className="font-bold text-[#101828] text-[13px] font-mono">
                        {node.baseNode}
                      </div>
                      {node.temObsSemColeta && (
                        <div
                          className="text-[10px] text-amber-700 font-medium mt-0.5 max-w-[90px] truncate"
                          title={node.obsResumo || ''}
                        >
                          ⚠ Sem coleta
                        </div>
                      )}
                    </td>

                    <td className="pl-1.5 pr-2.5 py-2.5 whitespace-nowrap">
                      <div className="font-medium text-gray-900 max-w-[155px] truncate" title={`${node.cidade} (${node.estado})`}>
                        {node.cidade} <span className="text-gray-400">({node.estado})</span>
                      </div>
                      <div className="text-[10px] text-gray-500 max-w-[155px] truncate" title={node.cluster}>
                        {node.cluster}
                      </div>
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <div
                        className="font-mono text-[11px] text-gray-700 max-w-[125px] truncate"
                        title={node.cmtsList.join(', ')}
                      >
                        {node.cmtsList.join(', ') || '—'}
                      </div>
                    </td>

                    <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                      <div className="inline-flex flex-col items-center gap-0.5">
                        <Badge variant="danger" size="sm" className="whitespace-nowrap text-[11px]">
                          {node.portasOfflineCritico}/{node.totalPortasRx} • 100% OFF
                        </Badge>
                        <span className="text-[10px] font-bold text-red-700 tracking-wide">
                          CRÍTICO
                        </span>
                      </div>
                    </td>

                    <td className="px-2.5 py-2.5 text-right whitespace-nowrap font-mono">
                      <div className="font-semibold text-red-700 text-[12px]">
                        {formatDb(node.piorPotencia)}
                      </div>
                      <div className="text-[10px] text-gray-500">
                        Méd {typeof node.mediaPotencia === 'number' ? node.mediaPotencia.toFixed(1) : '—'} ({formatDelta(node.piorDelta)})
                      </div>
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      {node.sgoTickets.length > 0 ? (
                        <div className="space-y-1">
                          {node.sgoTickets.slice(0, 2).map((t) => (
                            <div key={t.id} className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-1.5">
                                <Badge variant="info" size="sm" className="font-mono text-[11px] whitespace-nowrap">
                                  {t.id}
                                </Badge>
                                {t.tempo_aberto && (
                                  <span className="text-[10px] text-gray-500 font-medium">
                                    {t.tempo_aberto}
                                  </span>
                                )}
                              </div>
                              {t.sla && (
                                <div>
                                  <Badge
                                    variant={getSlaBadgeVariant(t.sla)}
                                    size="sm"
                                    className="text-[10px] whitespace-nowrap"
                                  >
                                    {t.sla_label || t.sla}
                                  </Badge>
                                </div>
                              )}
                            </div>
                          ))}
                          {node.sgoTickets.length > 2 && (
                            <span className="text-[10px] text-blue-600 font-semibold block">
                              +{node.sgoTickets.length - 2} ticket(s)
                            </span>
                          )}
                        </div>
                      ) : (
                        <Badge variant="warning" size="sm" className="whitespace-nowrap text-[11px]">
                          Sem Ticket SGO
                        </Badge>
                      )}
                    </td>

                    <td
                      className="px-2.5 py-2.5 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge
                            variant={getTratamentoBadgeVariant(statusTrat)}
                            size="sm"
                            className="whitespace-nowrap text-[10px]"
                          >
                            {statusTrat}
                          </Badge>
                          {node.acompanhamento?.reincidente && (
                            <span
                              title={
                                node.acompanhamento.reincidente_motivo ||
                                'Node reincidente: nova ocorrência após tratativa anterior.'
                              }
                              className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200 text-[9px] font-bold uppercase tracking-wide whitespace-nowrap"
                            >
                              Reincidente
                            </span>
                          )}
                          {obsTrat && (
                            <span
                              title={`Obs.: ${obsTrat}`}
                              className="inline-flex items-center text-gray-400 hover:text-gray-700"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>

                        {node.demandaRxAtiva && (
                          <span
                            className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-blue-700"
                            title={`Demanda RX ativa: ${node.demandaRxAtiva.protocolo} (${node.demandaRxAtiva.status_fluxo})`}
                          >
                            <Send className="w-2.5 h-2.5 shrink-0" />
                            {node.demandaRxAtiva.protocolo}
                          </span>
                        )}

                        {node.copSolicitacoes.length > 0 ? (
                          <div className="flex flex-col gap-0.5">
                            {node.copSolicitacoes.slice(0, 1).map((sol) => (
                              <Link
                                key={sol.id}
                                href={`/portal/solicitacoes/${sol.id}`}
                                className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline font-mono text-[10px]"
                              >
                                {sol.protocolo}
                                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                              </Link>
                            ))}
                          </div>
                        ) : (
                          <Link
                            href={buildNovaSolicitacaoHref(node)}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#E2231A] hover:underline whitespace-nowrap"
                          >
                            <PlusCircle className="w-3 h-3 shrink-0" />
                            Abrir COP
                          </Link>
                        )}
                      </div>
                    </td>

                    <td
                      className="px-2.5 py-2.5 text-center whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => openNodeModal(node)}
                        title="Abrir acompanhamento, observação e detalhes"
                        className="inline-flex items-center justify-center p-1.5 rounded-md border border-gray-200 bg-white text-gray-600 hover:text-[#E2231A] hover:border-red-200 hover:bg-red-50 transition-colors"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-gray-200 text-xs">
              <thead className="bg-gray-50 text-gray-600 uppercase text-[10px] font-semibold tracking-wider">
                <tr>
                  <th className="px-3 py-2.5 text-left">Node / Porta</th>
                  <th className="px-2.5 py-2.5 text-left">CMTS</th>
                  <th className="px-2.5 py-2.5 text-left">Cidade / UF</th>
                  <th className="px-2.5 py-2.5 text-center">Status RX</th>
                  <th className="px-2.5 py-2.5 text-right">Potência / Δ</th>
                  <th className="px-2.5 py-2.5 text-left">OBS</th>
                  <th className="px-2.5 py-2.5 text-left">Correlação SGO</th>
                  <th className="px-2.5 py-2.5 text-left">Tratamento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {filteredPortas.map(({ port, parent }) => (
                  <tr
                    key={port.chave_porta}
                    onClick={() => openNodeModal(parent)}
                    className="hover:bg-red-50/40 cursor-pointer transition-colors"
                  >
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="font-bold text-[#101828] font-mono text-[13px]">
                        {port.node || parent.baseNode}
                      </div>
                      <div className="text-[10px] text-gray-500">
                        Porta: {port.porta || '—'} • Base: {parent.baseNode} ({parent.totalPortasRx}/{parent.totalPortasRx} OFF)
                      </div>
                    </td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <div
                        className="font-mono text-[11px] text-gray-700 max-w-[125px] truncate"
                        title={port.cmts || ''}
                      >
                        {port.cmts || '—'}
                      </div>
                    </td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <div className="max-w-[145px] truncate" title={`${port.cidade} (${port.estado})`}>
                        {port.cidade} <span className="text-gray-400">({port.estado})</span>
                      </div>
                    </td>
                    <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                      <div className="inline-flex flex-col items-center gap-0.5">
                        <Badge variant="danger" size="sm" className="whitespace-nowrap text-[11px]">
                          {port.status || 'offline'}
                        </Badge>
                        <span className="text-[10px] font-bold text-red-700">CRÍTICO</span>
                      </div>
                    </td>
                    <td className="px-2.5 py-2.5 text-right whitespace-nowrap font-mono">
                      <div className="font-semibold text-red-700">{formatDb(port.potencia)}</div>
                      <div className="text-[10px] text-gray-500">
                        Méd {typeof port.media_potencia === 'number' ? port.media_potencia.toFixed(1) : '—'} ({formatDelta(port.delta_potencia)})
                      </div>
                    </td>
                    <td className="px-2.5 py-2.5 max-w-[165px] truncate text-[11px] text-amber-700" title={port.obs || ''}>
                      {port.obs || '—'}
                    </td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      {parent.sgoTickets.length > 0 ? (
                        <div className="flex items-center gap-1 flex-wrap">
                          {parent.sgoTickets.map((t) => (
                            <Badge key={t.id} variant="info" size="sm" className="font-mono text-[11px] whitespace-nowrap">
                              {t.id}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <Badge variant="warning" size="sm" className="whitespace-nowrap text-[11px]">
                          Sem SGO
                        </Badge>
                      )}
                    </td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <Badge
                        variant={getTratamentoBadgeVariant(
                          parent.acompanhamento?.status_tratamento
                        )}
                        size="sm"
                        className="whitespace-nowrap text-[10px]"
                      >
                        {parent.acompanhamento?.status_tratamento || 'Sem Tratamento'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal de Detalhes do Node & Acompanhamento */}
      <Modal
        isOpen={Boolean(selectedNode)}
        onClose={() => setSelectedNode(null)}
        title={selectedNode ? `Node ${selectedNode.baseNode} — 100% OFF (Receptor Crítico)` : ''}
        description={
          selectedNode
            ? `${selectedNode.cidade} (${selectedNode.estado}) • ${selectedNode.cluster} • ${selectedNode.portasOfflineCritico}/${selectedNode.totalPortasRx} portas RX offline`
            : undefined
        }
        maxWidth="2xl"
      >
        {selectedNode && (
          <div className="space-y-5 max-h-[75vh] overflow-y-auto pr-1">
            {/* Seção de Acompanhamento: Alteração de Status e Campo de Observação */}
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#E2231A]" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-800">
                    Acompanhamento e Tratamento do Evento
                  </h4>
                </div>
                <Badge
                  variant={getTratamentoBadgeVariant(
                    selectedNode.acompanhamento?.status_tratamento
                  )}
                  size="sm"
                >
                  Atual: {selectedNode.acompanhamento?.status_tratamento || 'Sem Tratamento'}
                </Badge>
              </div>

              {selectedNode.acompanhamento?.reincidente && (
                <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                  <strong className="uppercase tracking-wide">Ocorrência Reincidente:</strong>{' '}
                  {selectedNode.acompanhamento.reincidente_motivo ||
                    'Este node voltou a alarmar após tratativa anterior.'}{' '}
                  O status foi reiniciado automaticamente para <strong>Sem Tratamento</strong>{' '}
                  (histórico anterior preservado abaixo).
                </div>
              )}

              {/* Alteração do Status */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Status do Tratamento
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {MONITOR_RX_TRATAMENTO_STATUSES.map((st) => {
                    const active = editStatus === st;
                    const activeStyles =
                      st === 'Tratado'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : st === 'Em Tratamento'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-amber-600 text-white border-amber-600 shadow-xs';
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setEditStatus(st)}
                        className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold border transition-colors ${
                          active
                            ? activeStyles
                            : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                        }`}
                      >
                        {st === 'Tratado' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : st === 'Em Tratamento' ? (
                          <Clock3 className="w-3.5 h-3.5" />
                        ) : (
                          <CircleDashed className="w-3.5 h-3.5" />
                        )}
                        {st}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Campo de Observação */}
              <div>
                <label
                  htmlFor="monitor-rx-observacao"
                  className="block text-xs font-semibold text-gray-700 mb-1.5"
                >
                  Observação Operacional
                </label>
                <textarea
                  id="monitor-rx-observacao"
                  rows={3}
                  value={editObservacao}
                  onChange={(e) => setEditObservacao(e.target.value)}
                  placeholder="Registre o andamento da tratativa, equipe de campo acionada, diagnóstico óptico, previsão ou justificativa..."
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 placeholder-gray-400 focus:border-[#E2231A] focus:outline-none focus:ring-1 focus:ring-[#E2231A]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="text-[11px] text-gray-500">
                  {selectedNode.acompanhamento?.atualizado_em ? (
                    <>
                      Última atualização por{' '}
                      <strong className="text-gray-700">
                        {selectedNode.acompanhamento.atualizado_por_nome || 'Operador'}
                      </strong>{' '}
                      em {formatSyncTime(selectedNode.acompanhamento.atualizado_em)}
                    </>
                  ) : (
                    'Nenhuma tratativa registrada para este node ainda.'
                  )}
                </div>

                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleSaveAcompanhamento}
                  isLoading={savingTracking}
                  leftIcon={<Save className="w-3.5 h-3.5" />}
                >
                  Salvar Acompanhamento
                </Button>
              </div>

              {/* Histórico de tratativas registradas */}
              {selectedNode.acompanhamento?.historico &&
                selectedNode.acompanhamento.historico.length > 0 && (
                  <div className="pt-3 border-t border-slate-200">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                      <History className="w-3.5 h-3.5" />
                      Histórico de Tratamento ({selectedNode.acompanhamento.historico.length})
                    </div>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {selectedNode.acompanhamento.historico.map((entry) => (
                        <div
                          key={entry.id}
                          className="p-2 rounded bg-white border border-gray-200 text-[11px] space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <div className="flex items-center gap-1.5">
                              <Badge
                                variant={getTratamentoBadgeVariant(entry.status_tratamento)}
                                size="sm"
                                className="text-[10px]"
                              >
                                {entry.status_tratamento}
                              </Badge>
                              <span className="font-semibold text-gray-800">
                                {entry.atualizado_por_nome}
                              </span>
                            </div>
                            <span className="text-[10px] text-gray-400">
                              {formatSyncTime(entry.atualizado_em)}
                            </span>
                          </div>
                          {entry.observacao && (
                            <p className="text-gray-700 whitespace-pre-wrap">
                              {entry.observacao}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
            </div>

            {/* Encaminhamento para Análise de HUB/HEADEND (Gestão de Tratativas RX) */}
            <div className="p-3.5 rounded-lg bg-red-50/60 border border-red-200 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-gray-700 space-y-1">
                <div className="font-bold text-[#101828] uppercase tracking-wide text-[11px] flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5 text-[#E2231A]" />
                  Tratativa de HUB/HEADEND (Análise Regional RX)
                </div>
                {selectedNode.demandaRxAtiva ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="info" size="sm" className="font-mono font-bold">
                      {selectedNode.demandaRxAtiva.protocolo}
                    </Badge>
                    <Badge variant="neutral" size="sm">
                      {selectedNode.demandaRxAtiva.status_fluxo}
                    </Badge>
                    {selectedNode.demandaRxAtiva.resultado_diagnostico !== 'Pendente' && (
                      <Badge variant="warning" size="sm">
                        {formatDiagnosticoLabel(selectedNode.demandaRxAtiva.resultado_diagnostico)}
                      </Badge>
                    )}
                    <span className="text-[11px] text-gray-600">
                      Regional <strong>{selectedNode.demandaRxAtiva.regional_codigo}</strong>
                      {selectedNode.demandaRxAtiva.solicitante_responsavel_nome
                        ? ` • Resp.: ${selectedNode.demandaRxAtiva.solicitante_responsavel_nome}`
                        : ' • Aguardando atribuição'}
                    </span>
                  </div>
                ) : (
                  <p className="text-[11px] text-gray-600">
                    Encaminhe este alarme RX para a fila do Solicitante da regional/cidade verificar possível problema de HUB/HEADEND.
                  </p>
                )}
              </div>

              {!selectedNode.demandaRxAtiva && canForwardFibra && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => setEncaminharNode(selectedNode)}
                  leftIcon={<Send className="w-3.5 h-3.5" />}
                >
                  ENCAMINHAR PARA ANÁLISE DE HUB/HEADEND
                </Button>
              )}
            </div>

            {/* Ação rápida para Portal COP */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-gray-50 border border-gray-200">
              <div className="text-xs text-gray-600">
                <span className="font-semibold text-gray-900">Solicitações no Portal COP Rede: </span>
                {selectedNode.copSolicitacoes.length > 0 ? (
                  <span className="inline-flex items-center gap-2 ml-1 flex-wrap">
                    {selectedNode.copSolicitacoes.map((sol) => (
                      <Link
                        key={sol.id}
                        href={`/portal/solicitacoes/${sol.id}`}
                        className="inline-flex items-center gap-1 text-emerald-700 font-bold hover:underline font-mono"
                      >
                        {sol.protocolo} ({sol.status})
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    ))}
                  </span>
                ) : (
                  <span className="text-gray-500">Nenhuma solicitação aberta para este node.</span>
                )}
              </div>

              <Link href={buildNovaSolicitacaoHref(selectedNode)}>
                <Button variant="primary" size="sm" leftIcon={<PlusCircle className="w-4 h-4" />}>
                  Abrir Solicitação COP
                </Button>
              </Link>
            </div>

            {/* Portas RX 100% OFF */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                Portas Ópticas RX — 100% OFF ({selectedNode.portas.length})
              </h4>
              <div className="overflow-x-auto border border-gray-200 rounded-md">
                <table className="min-w-full divide-y divide-gray-200 text-xs">
                  <thead className="bg-gray-50 text-[11px] uppercase text-gray-500">
                    <tr>
                      <th className="px-3 py-2 text-left">Node Porta</th>
                      <th className="px-3 py-2 text-left">CMTS</th>
                      <th className="px-3 py-2 text-left">Porta</th>
                      <th className="px-3 py-2 text-right">Potência</th>
                      <th className="px-3 py-2 text-right">Média</th>
                      <th className="px-3 py-2 text-right">Δ</th>
                      <th className="px-3 py-2 text-center">Status / Receptor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {selectedNode.portas.map((p) => (
                      <tr key={p.chave_porta}>
                        <td className="px-3 py-2 font-mono font-semibold text-gray-900">
                          {p.node}
                          {p.obs && (
                            <div className="text-[10px] font-sans text-amber-700 font-normal">
                              {p.obs}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono text-gray-700">{p.cmts || '—'}</td>
                        <td className="px-3 py-2 font-mono text-gray-700">{p.porta || '—'}</td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-red-700">
                          {formatDb(p.potencia)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-gray-600">
                          {formatDb(p.media_potencia)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-gray-600">
                          {formatDelta(p.delta_potencia)}
                        </td>
                        <td className="px-3 py-2 text-center whitespace-nowrap space-x-1">
                          <Badge variant="danger" size="sm">
                            {p.status}
                          </Badge>
                          <Badge variant="danger" size="sm">
                            {p.status_receptores}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Incidentes SGO Correlacionados */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                Incidentes SGO Correlacionados ({selectedNode.sgoTickets.length})
              </h4>
              {selectedNode.sgoTickets.length === 0 ? (
                <div className="p-4 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  <strong>Sem Ticket SGO correlacionado:</strong> este node está 100% OFF com receptor CRÍTICO e não possui incidente SGO ativo vinculado.
                </div>
              ) : (
                <div className="space-y-3">
                  {selectedNode.sgoTickets.map((t) => (
                    <div
                      key={t.id}
                      className="p-3.5 rounded-md border border-blue-200 bg-blue-50/40 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="info" size="sm" className="font-mono font-bold">
                            {t.id}
                          </Badge>
                          <Badge variant="neutral" size="sm">
                            {t.status_sgo || '—'}
                          </Badge>
                          {t.sla && (
                            <Badge variant={getSlaBadgeVariant(t.sla)} size="sm">
                              SLA: {t.sla_label || t.sla}
                            </Badge>
                          )}
                          {t.tempo_aberto && (
                            <span className="text-gray-600 font-medium">
                              Tempo aberto: <strong>{t.tempo_aberto}</strong>
                            </span>
                          )}
                        </div>
                        {t.inicio && (
                          <span className="text-[11px] text-gray-500">Início: {t.inicio}</span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-gray-700">
                        <div>
                          <span className="text-gray-500">Grupo:</span>{' '}
                          <strong>{t.grupo || '—'}</strong>
                        </div>
                        <div>
                          <span className="text-gray-500">Tipo / Tecnologia:</span>{' '}
                          <strong>
                            {t.tipo || '—'} {t.tecnologia ? `(${t.tecnologia})` : ''}
                          </strong>
                        </div>
                        <div>
                          <span className="text-gray-500">Nodes no Ticket:</span>{' '}
                          <span className="font-mono">{t.node || '—'}</span>
                        </div>
                        <div>
                          <span className="text-gray-500">TOA:</span>{' '}
                          <strong>
                            {t.toa || '—'} {t.status_toa ? `(${t.status_toa})` : ''}
                          </strong>
                        </div>
                        {t.causas && (
                          <div className="sm:col-span-2">
                            <span className="text-gray-500">Causas:</span>{' '}
                            <span>{t.causas}</span>
                          </div>
                        )}
                        {t.sumario && (
                          <div className="sm:col-span-2 bg-white p-2 rounded border border-blue-100 text-gray-800">
                            <span className="text-gray-500 font-semibold block mb-0.5">
                              Sumário SGO:
                            </span>
                            {t.sumario}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Modal de Encaminhamento para Análise de Fibra */}
      <EncaminharFibraModal
        isOpen={Boolean(encaminharNode)}
        onClose={() => setEncaminharNode(null)}
        node={encaminharNode}
        profile={profile}
        regionais={data?.regionais || []}
        onSuccess={(demandaAtiva) => {
          if (encaminharNode) {
            handleDemandaRxCreated(encaminharNode.baseNode, demandaAtiva);
          }
        }}
      />
    </div>
  );
}
