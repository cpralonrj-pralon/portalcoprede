'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Profile } from '@/types/database';
import {
  RX_STATUS_FLUXO_LIST,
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
  Inbox,
  RefreshCw,
  Search,
  UserCheck,
  Eye,
  Clock,
  AlertTriangle,
  Filter,
  CheckCircle2,
  Wrench,
} from 'lucide-react';

interface FilaSolicitanteViewProps {
  profile: Profile;
  initialProtocolo?: string;
}

export function FilaSolicitanteView({
  profile,
  initialProtocolo,
}: FilaSolicitanteViewProps) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasConfiguredScope, setHasConfiguredScope] = useState(true);
  const [demandas, setDemandas] = useState<RxDemanda[]>([]);
  const [regionais, setRegionais] = useState<RxRegional[]>([]);

  // Filtros (todos os exigidos na Seção 5)
  const [regionalFilter, setRegionalFilter] = useState('');
  const [cidadeFilter, setCidadeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [prioridadeFilter, setPrioridadeFilter] = useState('');
  const [nodeFilter, setNodeFilter] = useState('');
  const [protocoloFilter, setProtocoloFilter] = useState(initialProtocolo || '');
  const [sgoFilter, setSgoFilter] = useState('');
  const [responsavelFilter, setResponsavelFilter] = useState('');

  // Modal de detalhes
  const [selectedIdOrProto, setSelectedIdOrProto] = useState<string | null>(
    initialProtocolo || null
  );
  const [assumingId, setAssumingId] = useState<string | null>(null);

  const loadFila = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch('/api/rx-demandas', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao carregar fila RX.');
      setHasConfiguredScope(json.hasConfiguredScope !== false);
      setDemandas(json.demandas || []);
      setRegionais(json.regionais || []);
      if (isManual) toast.success('Fila RX atualizada.');
    } catch (err: any) {
      toast.error(err.message || 'Falha ao carregar fila do Solicitante.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadFila(false);
  }, [loadFila]);

  const handleQuickAssumir = async (demanda: RxDemanda) => {
    setAssumingId(demanda.id);
    try {
      const res = await fetch(`/api/rx-demandas/${demanda.id}/assumir`, {
        method: 'POST',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Não foi possível assumir.');
      toast.success(`Demanda ${demanda.protocolo} assumida com sucesso!`);
      await loadFila(false);
      setSelectedIdOrProto(demanda.id);
    } catch (err: any) {
      toast.error(err.message);
      await loadFila(false);
    } finally {
      setAssumingId(null);
    }
  };

  // Opções dinâmicas de cidades e responsáveis presentes na fila
  const cidadesOptions = useMemo(() => {
    return Array.from(
      new Set(demandas.map((d) => d.cidade).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [demandas]);

  const responsaveisOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of demandas) {
      if (d.solicitante_responsavel_id && d.solicitante_responsavel?.nome_completo) {
        map.set(
          d.solicitante_responsavel_id,
          d.solicitante_responsavel.nome_completo
        );
      }
    }
    return Array.from(map.entries()).map(([id, nome]) => ({ id, nome }));
  }, [demandas]);

  // Filtragem local instantânea
  const filteredDemandas = useMemo(() => {
    const cidTerm = cidadeFilter.trim().toLowerCase();
    const nodeTerm = nodeFilter.trim().toLowerCase();
    const protoTerm = protocoloFilter.trim().toLowerCase();
    const sgoTerm = sgoFilter.trim().toLowerCase();

    return demandas.filter((d) => {
      if (regionalFilter && d.regional_codigo !== regionalFilter) return false;
      if (cidTerm && !d.cidade.toLowerCase().includes(cidTerm)) return false;
      if (statusFilter && d.status_fluxo !== statusFilter) return false;
      if (prioridadeFilter && d.prioridade !== prioridadeFilter) return false;
      if (nodeTerm && !d.node.toLowerCase().includes(nodeTerm)) return false;
      if (protoTerm && !d.protocolo.toLowerCase().includes(protoTerm)) return false;
      if (sgoTerm && !(d.incidente_sgo || '').toLowerCase().includes(sgoTerm)) {
        return false;
      }
      if (responsavelFilter) {
        if (responsavelFilter === 'SEM_RESPONSAVEL' && d.solicitante_responsavel_id) {
          return false;
        }
        if (
          responsavelFilter === 'MEUS' &&
          d.solicitante_responsavel_id !== profile.id
        ) {
          return false;
        }
        if (
          responsavelFilter !== 'SEM_RESPONSAVEL' &&
          responsavelFilter !== 'MEUS' &&
          d.solicitante_responsavel_id !== responsavelFilter
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    demandas,
    regionalFilter,
    cidadeFilter,
    statusFilter,
    prioridadeFilter,
    nodeFilter,
    protocoloFilter,
    sgoFilter,
    responsavelFilter,
    profile.id,
  ]);

  // KPIs rápidos
  const kpis = useMemo(() => {
    const aguardando = demandas.filter(
      (d) => d.status_fluxo === 'Aguardando Solicitante'
    ).length;
    const emAnalise = demandas.filter(
      (d) =>
        d.status_fluxo === 'Em Análise' ||
        d.status_fluxo === 'Aguardando Informações'
    ).length;
    const minhas = demandas.filter(
      (d) => d.solicitante_responsavel_id === profile.id
    ).length;
    const pendencias = demandas.filter(
      (d) =>
        d.status_pendencia_fibra === 'Pendência Aberta' ||
        d.status_pendencia_fibra === 'Em Tratamento de Campo'
    ).length;
    return { total: demandas.length, aguardando, emAnalise, minhas, pendencias };
  }, [demandas, profile.id]);

  const hasFilters = Boolean(
    regionalFilter ||
      cidadeFilter ||
      statusFilter ||
      prioridadeFilter ||
      nodeFilter ||
      protocoloFilter ||
      sgoFilter ||
      responsavelFilter
  );

  const clearFilters = () => {
    setRegionalFilter('');
    setCidadeFilter('');
    setStatusFilter('');
    setPrioridadeFilter('');
    setNodeFilter('');
    setProtocoloFilter('');
    setSgoFilter('');
    setResponsavelFilter('');
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-200">
        <div>
          <div className="flex items-center gap-2">
            <Inbox className="w-6 h-6 text-[#E2231A]" />
            <h1 className="text-2xl font-bold text-[#101828]">
              Fila Operacional RX — Análise de HUB/HEADEND
            </h1>
          </div>
          <p className="text-xs text-[#667085] mt-1">
            Demandas RX encaminhadas pelo COP Rede para sua regional/cidade autorizada. Assuma, analise e devolva o diagnóstico técnico.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => loadFila(true)}
          isLoading={refreshing}
          leftIcon={<RefreshCw className="w-4 h-4" />}
        >
          Atualizar Fila
        </Button>
      </div>

      {/* Aviso quando Solicitante ainda não tem escopo configurado */}
      {!loading && profile.perfil === 'solicitante' && !hasConfiguredScope && (
        <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Nenhuma regional ou cidade vinculada ao seu usuário</p>
            <p className="mt-0.5">
              Para visualizar demandas RX da sua região, solicite a um Administrador que vincule sua conta às regionais ou cidades correspondentes em{' '}
              <strong>Administração → Escopos RX / WhatsApp</strong>.
            </p>
          </div>
        </div>
      )}

      {/* KPIs clicáveis */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={clearFilters}
          className="text-left p-3.5 rounded-lg bg-white border border-gray-200 shadow-xs hover:border-gray-400 transition-colors"
        >
          <div className="text-[11px] font-semibold uppercase text-gray-500">
            Total na Fila
          </div>
          <div className="text-2xl font-bold text-[#101828] mt-1">{kpis.total}</div>
        </button>

        <button
          type="button"
          onClick={() => {
            clearFilters();
            setStatusFilter('Aguardando Solicitante');
          }}
          className="text-left p-3.5 rounded-lg bg-white border border-amber-200 shadow-xs hover:border-amber-400 transition-colors"
        >
          <div className="text-[11px] font-semibold uppercase text-amber-700 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Aguardando
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-1">{kpis.aguardando}</div>
        </button>

        <button
          type="button"
          onClick={() => {
            clearFilters();
            setStatusFilter('Em Análise');
          }}
          className="text-left p-3.5 rounded-lg bg-white border border-blue-200 shadow-xs hover:border-blue-400 transition-colors"
        >
          <div className="text-[11px] font-semibold uppercase text-blue-700">
            Em Análise
          </div>
          <div className="text-2xl font-bold text-blue-700 mt-1">{kpis.emAnalise}</div>
        </button>

        <button
          type="button"
          onClick={() => {
            clearFilters();
            setResponsavelFilter('MEUS');
          }}
          className="text-left p-3.5 rounded-lg bg-white border border-emerald-200 shadow-xs hover:border-emerald-400 transition-colors"
        >
          <div className="text-[11px] font-semibold uppercase text-emerald-700 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Minhas Demandas
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{kpis.minhas}</div>
        </button>

        <button
          type="button"
          onClick={() => {
            clearFilters();
            setStatusFilter('Em Acompanhamento');
          }}
          className="text-left p-3.5 rounded-lg bg-white border border-red-200 shadow-xs hover:border-red-400 transition-colors"
        >
          <div className="text-[11px] font-semibold uppercase text-red-700 flex items-center gap-1">
            <Wrench className="w-3.5 h-3.5" />
            Pendências HUB/HEADEND
          </div>
          <div className="text-2xl font-bold text-red-700 mt-1">{kpis.pendencias}</div>
        </button>
      </div>

      {/* Filtros completos */}
      <Card className="p-4 border-[#D0D5DD] space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={protocoloFilter}
              onChange={(e) => setProtocoloFilter(e.target.value)}
              placeholder="Protocolo (ex: RX-2026-000001)"
              className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-gray-300 rounded-md focus:border-[#E2231A] focus:outline-none"
            />
          </div>

          <input
            type="text"
            value={nodeFilter}
            onChange={(e) => setNodeFilter(e.target.value)}
            placeholder="Filtrar por Node..."
            className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-md focus:border-[#E2231A] focus:outline-none"
          />

          <input
            type="text"
            value={sgoFilter}
            onChange={(e) => setSgoFilter(e.target.value)}
            placeholder="Incidente SGO (ex: INM...)"
            className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-md focus:border-[#E2231A] focus:outline-none"
          />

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
            value={cidadeFilter}
            onChange={(e) => setCidadeFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-md bg-white"
          >
            <option value="">Cidade: Todas ({cidadesOptions.length})</option>
            {cidadesOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-md bg-white"
          >
            <option value="">Status: Todos</option>
            {RX_STATUS_FLUXO_LIST.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={prioridadeFilter}
            onChange={(e) => setPrioridadeFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-md bg-white"
          >
            <option value="">Prioridade: Todas</option>
            <option value="Crítica">Crítica</option>
            <option value="Alta">Alta</option>
            <option value="Média">Média</option>
            <option value="Baixa">Baixa</option>
          </select>

          <select
            value={responsavelFilter}
            onChange={(e) => setResponsavelFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-md bg-white"
          >
            <option value="">Responsável: Todos</option>
            <option value="SEM_RESPONSAVEL">Sem responsável (Livre)</option>
            <option value="MEUS">Minhas demandas</option>
            {responsaveisOptions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nome}
              </option>
            ))}
          </select>
        </div>

        {hasFilters && (
          <div className="flex items-center justify-between text-xs text-gray-500 pt-1">
            <span className="inline-flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" />
              Exibindo <strong>{filteredDemandas.length}</strong> de {demandas.length} demanda(s)
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="text-[#E2231A] font-semibold hover:underline"
            >
              Limpar filtros
            </button>
          </div>
        )}
      </Card>

      {/* Tabela da Fila */}
      <div className="bg-white rounded-lg border border-[#D0D5DD] shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-gray-500">
            <RefreshCw className="w-6 h-6 animate-spin text-[#E2231A] mx-auto mb-2" />
            Carregando fila de tratativas RX...
          </div>
        ) : filteredDemandas.length === 0 ? (
          <div className="p-12 text-center text-xs text-gray-500">
            Nenhuma demanda RX encontrada para os filtros atuais.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-gray-200 text-xs">
              <thead className="bg-gray-50 text-gray-600 uppercase text-[10px] font-semibold tracking-wider">
                <tr>
                  <th className="px-3 py-2.5 text-left">Protocolo / Node</th>
                  <th className="px-2.5 py-2.5 text-left">Cidade / Reg.</th>
                  <th className="px-2.5 py-2.5 text-left">Incidente SGO</th>
                  <th className="px-2.5 py-2.5 text-center">Prioridade</th>
                  <th className="px-2.5 py-2.5 text-left">Encaminhado / Espera</th>
                  <th className="px-2.5 py-2.5 text-left">Status / Pendência</th>
                  <th className="px-2.5 py-2.5 text-left">Responsável</th>
                  <th className="px-2.5 py-2.5 text-left">Diagnóstico</th>
                  <th className="px-2.5 py-2.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {filteredDemandas.map((d) => (
                  <tr
                    key={d.id}
                    onClick={() => setSelectedIdOrProto(d.id)}
                    className="hover:bg-red-50/40 cursor-pointer transition-colors"
                  >
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="font-mono font-bold text-[#E2231A] text-[12px]">
                        {d.protocolo}
                      </div>
                      <div className="font-mono font-semibold text-[#101828] text-[12px]">
                        Node: {d.node}
                      </div>
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <div className="font-medium text-gray-900">
                        {d.cidade} <span className="text-gray-400">({d.uf})</span>
                      </div>
                      <Badge variant="neutral" size="sm" className="text-[10px] mt-0.5">
                        Reg. {d.regional_codigo}
                      </Badge>
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap font-mono text-[11px] text-blue-700">
                      {d.incidente_sgo || <span className="text-gray-400 font-sans">Proativo</span>}
                    </td>

                    <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                      <Badge variant={getPrioridadeBadgeVariant(d.prioridade)} size="sm">
                        {d.prioridade}
                      </Badge>
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <div className="text-gray-800">{formatRxDateTime(d.encaminhado_em)}</div>
                      <div className="text-[10px] text-gray-500 font-medium">
                        Espera: <strong>{formatElapsedWaitTime(d.encaminhado_em, d.encerrado_em)}</strong>
                      </div>
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <div className="flex flex-col gap-0.5 items-start">
                        <Badge
                          variant={getFluxoBadgeVariant(d.status_fluxo)}
                          size="sm"
                          className="whitespace-nowrap text-[10px]"
                        >
                          {d.status_fluxo}
                        </Badge>
                        {d.status_pendencia_fibra !== 'Sem Pendência' && (
                          <Badge
                            variant={getPendenciaBadgeVariant(d.status_pendencia_fibra)}
                            size="sm"
                            className="whitespace-nowrap text-[10px]"
                          >
                            {d.status_pendencia_fibra}
                          </Badge>
                        )}
                      </div>
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap text-gray-700">
                      {d.solicitante_responsavel?.nome_completo || (
                        <span className="text-amber-700 font-medium">Livre</span>
                      )}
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

                    <td
                      className="px-2.5 py-2.5 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        {d.status_fluxo === 'Aguardando Solicitante' && (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            isLoading={assumingId === d.id}
                            onClick={() => handleQuickAssumir(d)}
                            leftIcon={<UserCheck className="w-3.5 h-3.5" />}
                          >
                            Assumir
                          </Button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedIdOrProto(d.id)}
                          title="Abrir detalhes da demanda"
                          className="inline-flex items-center justify-center p-1.5 rounded-md border border-gray-200 bg-white text-gray-600 hover:text-[#E2231A] hover:border-red-200 hover:bg-red-50 transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal de Detalhes */}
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
