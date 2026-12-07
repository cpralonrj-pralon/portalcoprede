'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  RX_RESULTADOS_DIAGNOSTICO_LIST,
  RX_STATUS_FLUXO_LIST,
  RX_STATUS_PENDENCIA_LIST,
  RxDemanda,
  RxRegional,
} from '@/types/rx-demandas';
import {
  formatDiagnosticoLabel,
  formatElapsedWaitTime,
  formatRxDateTime,
  getDiagnosticoBadgeVariant,
  getFluxoBadgeVariant,
  getPendenciaBadgeVariant,
  getPrioridadeBadgeVariant,
} from '@/components/rx-demandas/rx-badges';
import { DemandaRxDetalheModal } from '@/components/rx-demandas/DemandaRxDetalheModal';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { toast } from 'sonner';
import {
  ClipboardCheck,
  RefreshCw,
  Search,
  Download,
  Eye,
  Filter,
} from 'lucide-react';

interface AcompanhamentoCopRxViewProps {
  initialProtocolo?: string;
}

type QuickPreset =
  | 'todos'
  | 'aguardando'
  | 'em_analise'
  | 'diagnosticos'
  | 'fibra_confirmada'
  | 'fibra_descartada'
  | 'pendencias_abertas'
  | 'pendencias_resolvidas';

export function AcompanhamentoCopRxView({
  initialProtocolo,
}: AcompanhamentoCopRxViewProps) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [demandas, setDemandas] = useState<RxDemanda[]>([]);
  const [regionais, setRegionais] = useState<RxRegional[]>([]);

  const [preset, setPreset] = useState<QuickPreset>('todos');
  const [search, setSearch] = useState(initialProtocolo || '');
  const [regionalFilter, setRegionalFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [diagFilter, setDiagFilter] = useState('');
  const [pendFilter, setPendFilter] = useState('');
  const [selectedIdOrProto, setSelectedIdOrProto] = useState<string | null>(
    initialProtocolo || null
  );

  const loadData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch('/api/rx-demandas', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao carregar demandas RX.');
      setDemandas(json.demandas || []);
      setRegionais(json.regionais || []);
      if (isManual) toast.success('Acompanhamento COP RX atualizado.');
    } catch (err: any) {
      toast.error(err.message || 'Falha ao carregar acompanhamento COP RX.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // 8 Indicadores solicitados na Seção 8
  const kpis = useMemo(() => {
    const encaminhadas = demandas.length;
    const aguardando = demandas.filter(
      (d) => d.status_fluxo === 'Aguardando Solicitante'
    ).length;
    const emAnalise = demandas.filter(
      (d) =>
        d.status_fluxo === 'Em Análise' ||
        d.status_fluxo === 'Aguardando Informações'
    ).length;
    const diagnosticos = demandas.filter(
      (d) => d.resultado_diagnostico !== 'Pendente'
    ).length;
    const fibraConfirmada = demandas.filter(
      (d) => d.resultado_diagnostico === 'Fibra Confirmada'
    ).length;
    const fibraDescartada = demandas.filter(
      (d) => d.resultado_diagnostico === 'Fibra Descartada'
    ).length;
    const pendenciasAbertas = demandas.filter(
      (d) =>
        d.status_pendencia_fibra === 'Pendência Aberta' ||
        d.status_pendencia_fibra === 'Em Tratamento de Campo' ||
        d.status_pendencia_fibra === 'Aguardando Validação COP'
    ).length;
    const pendenciasResolvidas = demandas.filter(
      (d) => d.status_pendencia_fibra === 'Resolvida'
    ).length;

    return {
      encaminhadas,
      aguardando,
      emAnalise,
      diagnosticos,
      fibraConfirmada,
      fibraDescartada,
      pendenciasAbertas,
      pendenciasResolvidas,
    };
  }, [demandas]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    return demandas.filter((d) => {
      if (preset === 'aguardando' && d.status_fluxo !== 'Aguardando Solicitante') {
        return false;
      }
      if (
        preset === 'em_analise' &&
        d.status_fluxo !== 'Em Análise' &&
        d.status_fluxo !== 'Aguardando Informações'
      ) {
        return false;
      }
      if (preset === 'diagnosticos' && d.resultado_diagnostico === 'Pendente') {
        return false;
      }
      if (
        preset === 'fibra_confirmada' &&
        d.resultado_diagnostico !== 'Fibra Confirmada'
      ) {
        return false;
      }
      if (
        preset === 'fibra_descartada' &&
        d.resultado_diagnostico !== 'Fibra Descartada'
      ) {
        return false;
      }
      if (
        preset === 'pendencias_abertas' &&
        d.status_pendencia_fibra !== 'Pendência Aberta' &&
        d.status_pendencia_fibra !== 'Em Tratamento de Campo' &&
        d.status_pendencia_fibra !== 'Aguardando Validação COP'
      ) {
        return false;
      }
      if (
        preset === 'pendencias_resolvidas' &&
        d.status_pendencia_fibra !== 'Resolvida'
      ) {
        return false;
      }

      if (regionalFilter && d.regional_codigo !== regionalFilter) return false;
      if (statusFilter && d.status_fluxo !== statusFilter) return false;
      if (diagFilter && d.resultado_diagnostico !== diagFilter) return false;
      if (pendFilter && d.status_pendencia_fibra !== pendFilter) return false;

      if (q) {
        const hay = [
          d.protocolo,
          d.node,
          d.cidade,
          d.uf,
          d.regional_codigo,
          d.incidente_sgo || '',
          d.solicitante_responsavel?.nome_completo || '',
          d.encaminhado_por?.nome_completo || '',
          d.diagnostico_tecnico || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [demandas, preset, regionalFilter, statusFilter, diagFilter, pendFilter, search]);

  const handleExportCsv = () => {
    if (!filtered.length) {
      toast.warning('Não há demandas filtradas para exportar.');
      return;
    }
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Protocolo',
      'Node',
      'Incidente SGO',
      'Regional',
      'Cidade',
      'UF',
      'Prioridade',
      'Encaminhado Por',
      'Solicitante Responsável',
      'Data Encaminhamento',
      'Status Fluxo',
      'Diagnóstico Recebido',
      'Pendência HUB/HEADEND',
      'Diagnóstico Técnico',
      'Última Atualização',
    ];
    const lines = [
      headers.map(esc).join(';'),
      ...filtered.map((d) =>
        [
          d.protocolo,
          d.node,
          d.incidente_sgo || '',
          d.regional_codigo,
          d.cidade,
          d.uf,
          d.prioridade,
          d.encaminhado_por?.nome_completo || '',
          d.solicitante_responsavel?.nome_completo || '',
          d.encaminhado_em,
          d.status_fluxo,
          d.resultado_diagnostico,
          d.status_pendencia_fibra,
          d.diagnostico_tecnico || '',
          d.updated_at,
        ]
          .map(esc)
          .join(';')
      ),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tratativas_rx_cop_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Exportação CSV gerada.');
  };

  const kpiCards: Array<{
    key: QuickPreset;
    label: string;
    value: number;
    accent: string;
  }> = [
    { key: 'todos', label: 'Encaminhadas', value: kpis.encaminhadas, accent: 'text-[#101828]' },
    { key: 'aguardando', label: 'Aguardando Análise', value: kpis.aguardando, accent: 'text-amber-700' },
    { key: 'em_analise', label: 'Em Análise', value: kpis.emAnalise, accent: 'text-blue-700' },
    { key: 'diagnosticos', label: 'Diagnósticos Rec.', value: kpis.diagnosticos, accent: 'text-indigo-700' },
    { key: 'fibra_confirmada', label: 'HUB/HEADEND Conf.', value: kpis.fibraConfirmada, accent: 'text-red-700' },
    { key: 'fibra_descartada', label: 'HUB/HEADEND Desc.', value: kpis.fibraDescartada, accent: 'text-emerald-700' },
    { key: 'pendencias_abertas', label: 'Pendências Abertas', value: kpis.pendenciasAbertas, accent: 'text-orange-700' },
    { key: 'pendencias_resolvidas', label: 'Pend. Resolvidas', value: kpis.pendenciasResolvidas, accent: 'text-green-700' },
  ];

  const hasFilters = Boolean(
    preset !== 'todos' || search || regionalFilter || statusFilter || diagFilter || pendFilter
  );

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-200">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-[#E2231A]" />
            <h1 className="text-2xl font-bold text-[#101828]">
              Tratativas RX — Acompanhamento COP Rede
            </h1>
          </div>
          <p className="text-xs text-[#667085] mt-1">
            Controle centralizado das demandas RX encaminhadas para análise de HUB/HEADEND, diagnósticos devolvidos e pendências de campo.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportCsv}
            disabled={loading || filtered.length === 0}
            leftIcon={<Download className="w-4 h-4" />}
          >
            Exportar CSV
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => loadData(true)}
            isLoading={refreshing}
            leftIcon={<RefreshCw className="w-4 h-4" />}
          >
            Atualizar
          </Button>
        </div>
      </div>

      {/* 8 Indicadores clicáveis */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
        {kpiCards.map((c) => {
          const active = preset === c.key;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => setPreset(active ? 'todos' : c.key)}
              className={`text-left p-3 rounded-lg border bg-white shadow-2xs transition-all hover:shadow-sm ${
                active
                  ? 'border-[#E2231A] ring-1 ring-[#E2231A]'
                  : 'border-gray-200'
              }`}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wide text-gray-500 truncate">
                {c.label}
              </div>
              <div className={`text-2xl font-bold mt-1 ${c.accent}`}>
                {loading ? '—' : c.value}
              </div>
            </button>
          );
        })}
      </div>

      {/* Filtros */}
      <Card className="p-4 border-[#D0D5DD] space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar Protocolo, Node, SGO, Solicitante..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-gray-300 rounded-md focus:border-[#E2231A] focus:outline-none"
            />
          </div>

          <select
            value={regionalFilter}
            onChange={(e) => setRegionalFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-md bg-white"
          >
            <option value="">Regional: Todas</option>
            {regionais.map((r) => (
              <option key={r.id} value={r.codigo}>
                {r.codigo} — {r.nome}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-md bg-white"
          >
            <option value="">Fluxo: Todos</option>
            {RX_STATUS_FLUXO_LIST.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={diagFilter}
            onChange={(e) => setDiagFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-md bg-white"
          >
            <option value="">Diagnóstico: Todos</option>
            {RX_RESULTADOS_DIAGNOSTICO_LIST.map((r) => (
              <option key={r} value={r}>
                {formatDiagnosticoLabel(r)}
              </option>
            ))}
          </select>

          <select
            value={pendFilter}
            onChange={(e) => setPendFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-md bg-white"
          >
            <option value="">Pendência HUB/HEADEND: Todas</option>
            {RX_STATUS_PENDENCIA_LIST.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        {hasFilters && (
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span className="inline-flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" />
              Exibindo <strong>{filtered.length}</strong> de {demandas.length} demanda(s)
            </span>
            <button
              type="button"
              onClick={() => {
                setPreset('todos');
                setSearch('');
                setRegionalFilter('');
                setStatusFilter('');
                setDiagFilter('');
                setPendFilter('');
              }}
              className="text-[#E2231A] font-semibold hover:underline"
            >
              Limpar filtros
            </button>
          </div>
        )}
      </Card>

      {/* Tabela */}
      <div className="bg-white rounded-lg border border-[#D0D5DD] shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-gray-500">
            <RefreshCw className="w-6 h-6 animate-spin text-[#E2231A] mx-auto mb-2" />
            Carregando acompanhamento de tratativas RX...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-xs text-gray-500">
            Nenhuma demanda RX encontrada para os filtros selecionados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-gray-200 text-xs">
              <thead className="bg-gray-50 text-gray-600 uppercase text-[10px] font-semibold tracking-wider">
                <tr>
                  <th className="px-3 py-2.5 text-left">Protocolo / Node</th>
                  <th className="px-2.5 py-2.5 text-left">Regional / SGO</th>
                  <th className="px-2.5 py-2.5 text-left">Solicitante</th>
                  <th className="px-2.5 py-2.5 text-left">Encaminhado / Espera</th>
                  <th className="px-2.5 py-2.5 text-left">Status Atual</th>
                  <th className="px-2.5 py-2.5 text-left">Diagnóstico</th>
                  <th className="px-2.5 py-2.5 text-left">Pendência HUB/HEADEND</th>
                  <th className="px-2.5 py-2.5 text-left">Últ. Atualização</th>
                  <th className="px-2.5 py-2.5 text-center w-12">Ver</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {filtered.map((d) => (
                  <tr
                    key={d.id}
                    onClick={() => setSelectedIdOrProto(d.id)}
                    className="hover:bg-red-50/40 cursor-pointer transition-colors"
                  >
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="font-mono font-bold text-[#E2231A] text-[12px]">
                        {d.protocolo}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="font-mono font-semibold text-gray-900">
                          {d.node}
                        </span>
                        <Badge
                          variant={getPrioridadeBadgeVariant(d.prioridade)}
                          size="sm"
                          className="text-[10px]"
                        >
                          {d.prioridade}
                        </Badge>
                      </div>
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <div className="font-semibold text-gray-900">
                        Reg. {d.regional_codigo}{' '}
                        <span className="text-gray-400 font-normal">
                          ({d.cidade}/{d.uf})
                        </span>
                      </div>
                      <div className="font-mono text-[10px] text-blue-700 mt-0.5">
                        {d.incidente_sgo || 'Proativo (Sem SGO)'}
                      </div>
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      {d.solicitante_responsavel?.nome_completo ? (
                        <span className="font-medium text-gray-900">
                          {d.solicitante_responsavel.nome_completo}
                        </span>
                      ) : (
                        <span className="text-amber-700 font-medium">
                          Aguardando
                        </span>
                      )}
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <div className="text-gray-800">{formatRxDateTime(d.encaminhado_em)}</div>
                      <div className="text-[10px] text-gray-500">
                        Espera: <strong>{formatElapsedWaitTime(d.encaminhado_em, d.encerrado_em)}</strong>
                      </div>
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <Badge
                        variant={getFluxoBadgeVariant(d.status_fluxo)}
                        size="sm"
                        className="whitespace-nowrap text-[10px]"
                      >
                        {d.status_fluxo}
                      </Badge>
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <Badge
                        variant={getDiagnosticoBadgeVariant(d.resultado_diagnostico)}
                        size="sm"
                        className="whitespace-nowrap text-[10px]"
                      >
                        {formatDiagnosticoLabel(d.resultado_diagnostico)}
                      </Badge>
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <Badge
                        variant={getPendenciaBadgeVariant(d.status_pendencia_fibra)}
                        size="sm"
                        className="whitespace-nowrap text-[10px]"
                      >
                        {d.status_pendencia_fibra}
                      </Badge>
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap text-[11px] text-gray-600">
                      {formatRxDateTime(d.updated_at)}
                    </td>

                    <td
                      className="px-2.5 py-2.5 text-center whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedIdOrProto(d.id)}
                        title="Abrir histórico completo e ações do COP"
                        className="inline-flex items-center justify-center p-1.5 rounded-md border border-gray-200 bg-white text-gray-600 hover:text-[#E2231A] hover:border-red-200 hover:bg-red-50 transition-colors"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal de Detalhes com Histórico Completo, Pendências e Ações COP */}
      <DemandaRxDetalheModal
        isOpen={Boolean(selectedIdOrProto)}
        onClose={() => setSelectedIdOrProto(null)}
        demandaIdOrProtocolo={selectedIdOrProto}
        onUpdated={(updated) => {
          setDemandas((prev) =>
            prev.map((d) => (d.id === updated.id ? updated : d))
          );
        }}
      />
    </div>
  );
}
