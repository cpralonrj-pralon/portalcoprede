'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Solicitacao, Profile, Cidade, TipoProblema, Rota } from '@/types/database';
import {
  formatDateTime,
  calculateSLA,
  getStatusColor,
  getPriorityColor,
  exportToExcel,
  exportToCSV,
} from '@/lib/utils';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Card } from '@/components/ui/Card';
import {
  Search,
  Filter,
  Download,
  Eye,
  RefreshCw,
  XCircle,
  Clock,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  FileSpreadsheet,
} from 'lucide-react';

interface SolicitacoesTableProps {
  initialSolicitacoes: Solicitacao[];
  profile: Profile;
  cidades: Cidade[];
  tiposProblema: TipoProblema[];
  rotas: Rota[];
}

export function SolicitacoesTable({
  initialSolicitacoes,
  profile,
  cidades,
  tiposProblema,
  rotas,
}: SolicitacoesTableProps) {
  const [solicitacoes, setSolicitacoes] = useState<Solicitacao[]>(initialSolicitacoes);
  const [search, setSearch] = useState('');
  const [selectedCidade, setSelectedCidade] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedPrioridade, setSelectedPrioridade] = useState('');
  const [selectedImpacto, setSelectedImpacto] = useState('');
  const [selectedSla, setSelectedSla] = useState('');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');

  // Paginação e ordenação
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortField, setSortField] = useState<'created_at' | 'protocolo' | 'prioridade'>('created_at');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Filtros aplicados
  const filteredData = solicitacoes.filter((item) => {
    // Busca textual ampla
    if (search) {
      const q = search.toLowerCase();
      const matchProto = item.protocolo.toLowerCase().includes(q);
      const matchNode = item.node.toLowerCase().includes(q);
      const matchSolicitante = item.solicitante?.nome_completo.toLowerCase().includes(q);
      const matchDesc = item.descricao.toLowerCase().includes(q);
      if (!matchProto && !matchNode && !matchSolicitante && !matchDesc) return false;
    }

    if (selectedCidade && item.cidade_id !== selectedCidade) return false;
    if (selectedStatus && item.status !== selectedStatus) return false;
    if (selectedPrioridade && item.prioridade !== selectedPrioridade) return false;
    if (selectedImpacto && item.impacto !== selectedImpacto) return false;

    // SLA
    if (selectedSla) {
      const sla = calculateSLA(item);
      if (selectedSla === 'dentro' && sla.status !== 'dentro') return false;
      if (selectedSla === 'proximo' && sla.status !== 'proximo') return false;
      if (selectedSla === 'fora' && sla.status !== 'fora') return false;
    }

    // Período
    if (dataInicio) {
      const dStart = new Date(dataInicio);
      const dItem = new Date(item.created_at);
      if (dItem < dStart) return false;
    }
    if (dataFim) {
      const dEnd = new Date(dataFim);
      dEnd.setHours(23, 59, 59, 999);
      const dItem = new Date(item.created_at);
      if (dItem > dEnd) return false;
    }

    return true;
  });

  // Ordenação
  const sortedData = [...filteredData].sort((a, b) => {
    let factor = sortDirection === 'asc' ? 1 : -1;
    if (sortField === 'created_at') {
      return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * factor;
    }
    if (sortField === 'protocolo') {
      return a.protocolo.localeCompare(b.protocolo) * factor;
    }
    return 0;
  });

  // Paginação
  const totalPages = Math.ceil(sortedData.length / pageSize) || 1;
  const paginatedData = sortedData.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const clearFilters = () => {
    setSearch('');
    setSelectedCidade('');
    setSelectedStatus('');
    setSelectedPrioridade('');
    setSelectedImpacto('');
    setSelectedSla('');
    setDataInicio('');
    setDataFim('');
    setCurrentPage(1);
  };

  const handleExportExcel = () => {
    const exportRows = filteredData.map((item) => {
      const sla = calculateSLA(item);
      return {
        Protocolo: item.protocolo,
        'Data de Abertura': formatDateTime(item.created_at),
        Cidade: item.cidade?.nome || '-',
        Node: item.node,
        'Metragem (m)': item.metragem,
        Problema: item.tipo_problema?.nome || '-',
        Rota: item.rota?.nome || '-',
        Impacto: item.impacto,
        Prioridade: item.prioridade,
        Status: item.status,
        Solicitante: item.solicitante?.nome_completo || '-',
        'Analista Responsável': item.responsavel?.nome_completo || 'Não atribuído',
        'Tempo Aberto': sla.tempoDecorrido,
        'Situação SLA': sla.label,
        'Prazo SLA': formatDateTime(item.prazo_sla),
      };
    });
    exportToExcel(exportRows, `solicitacoes_cop_rede_${new Date().toISOString().slice(0, 10)}`);
  };

  const handleExportCSV = () => {
    const exportRows = filteredData.map((item) => {
      const sla = calculateSLA(item);
      return {
        Protocolo: item.protocolo,
        DataAbertura: formatDateTime(item.created_at),
        Cidade: item.cidade?.nome || '',
        Node: item.node,
        Metragem: item.metragem,
        Problema: item.tipo_problema?.nome || '',
        Rota: item.rota?.nome || '',
        Impacto: item.impacto,
        Prioridade: item.prioridade,
        Status: item.status,
        Solicitante: item.solicitante?.nome_completo || '',
        Responsavel: item.responsavel?.nome_completo || '',
        TempoAberto: sla.tempoDecorrido,
        SituacaoSLA: sla.label,
      };
    });
    exportToCSV(exportRows, `solicitacoes_cop_rede_${new Date().toISOString().slice(0, 10)}`);
  };

  return (
    <div className="space-y-4">
      {/* Barra de Filtros */}
      <Card className="p-4 border-[#D0D5DD]">
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <Input
                placeholder="Pesquisar por protocolo, node, solicitante ou descrição..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                leftAddon={<Search className="w-4 h-4 text-gray-400" />}
              />
            </div>

            <Select
              options={cidades.map((c) => ({ value: c.id, label: `${c.nome} (${c.uf})` }))}
              placeholder="Todas as Cidades"
              value={selectedCidade}
              onChange={(e) => {
                setSelectedCidade(e.target.value);
                setCurrentPage(1);
              }}
            />

            <Select
              options={[
                { value: 'Nova', label: 'Nova' },
                { value: 'Aguardando Triagem', label: 'Aguardando Triagem' },
                { value: 'Em Análise', label: 'Em Análise' },
                { value: 'Em Tratamento', label: 'Em Tratamento' },
                { value: 'Aguardando Informação', label: 'Aguardando Informação' },
                { value: 'Concluída', label: 'Concluída' },
                { value: 'Cancelada', label: 'Cancelada' },
                { value: 'Rejeitada', label: 'Rejeitada' },
                { value: 'Duplicada', label: 'Duplicada' },
                { value: 'Encaminhada', label: 'Encaminhada' },
              ]}
              placeholder="Todos os Status"
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setCurrentPage(1);
              }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-3">
            <Select
              options={[
                { value: 'Crítica', label: 'Crítica' },
                { value: 'Alta', label: 'Alta' },
                { value: 'Média', label: 'Média' },
                { value: 'Baixa', label: 'Baixa' },
              ]}
              placeholder="Prioridade"
              value={selectedPrioridade}
              onChange={(e) => {
                setSelectedPrioridade(e.target.value);
                setCurrentPage(1);
              }}
            />

            <Select
              options={[
                { value: 'Com Impacto', label: 'Com Impacto' },
                { value: 'Sem Impacto', label: 'Sem Impacto' },
              ]}
              placeholder="Impacto"
              value={selectedImpacto}
              onChange={(e) => {
                setSelectedImpacto(e.target.value);
                setCurrentPage(1);
              }}
            />

            <Select
              options={[
                { value: 'dentro', label: 'Dentro do SLA' },
                { value: 'proximo', label: 'Próximo do SLA (>=80%)' },
                { value: 'fora', label: 'Fora do SLA (Vencido)' },
              ]}
              placeholder="Situação SLA"
              value={selectedSla}
              onChange={(e) => {
                setSelectedSla(e.target.value);
                setCurrentPage(1);
              }}
            />

            <Input
              type="date"
              value={dataInicio}
              onChange={(e) => {
                setDataInicio(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Data inicial"
            />

            <Input
              type="date"
              value={dataFim}
              onChange={(e) => {
                setDataFim(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Data final"
            />

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={clearFilters}
                className="w-full text-xs"
                leftIcon={<XCircle className="w-3.5 h-3.5" />}
              >
                Limpar
              </Button>
            </div>
          </div>
        </div>

        {/* Resumo de resultados e botões de exportação */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-3 mt-3 border-t border-gray-100 text-xs text-gray-500">
          <div>
            Exibindo <span className="font-semibold text-gray-900">{filteredData.length}</span> solicitações encontradas
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportExcel}
              leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-green-600" />}
            >
              Exportar XLSX
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportCSV}
              leftIcon={<Download className="w-3.5 h-3.5 text-blue-600" />}
            >
              Exportar CSV
            </Button>
          </div>
        </div>
      </Card>

      {/* Visualização Mobile: Cards */}
      <div className="block lg:hidden space-y-3">
        {paginatedData.length === 0 ? (
          <Card className="p-8 text-center text-gray-500 text-sm">
            Nenhuma solicitação encontrada com os filtros selecionados.
          </Card>
        ) : (
          paginatedData.map((item) => {
            const sla = calculateSLA(item);
            const statusColor = getStatusColor(item.status);
            const priorityColor = getPriorityColor(item.prioridade);

            return (
              <Card key={item.id} className="p-4 space-y-3 border-gray-200 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-[#E2231A]">
                    {item.protocolo}
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${statusColor.bg} ${statusColor.text} ${statusColor.border}`}
                  >
                    {item.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-gray-400 block text-[10px] uppercase">Node / Metragem</span>
                    <span className="font-semibold text-gray-800">
                      {item.node} ({item.metragem}m)
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-400 block text-[10px] uppercase">Cidade</span>
                    <span className="text-gray-800">{item.cidade?.nome || '-'}</span>
                  </div>
                  <div>
                    <span className="text-gray-400 block text-[10px] uppercase">Problema</span>
                    <span className="text-gray-800 line-clamp-1">
                      {item.tipo_problema?.nome || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-400 block text-[10px] uppercase">Prioridade</span>
                    <span
                      className={`inline-block px-1.5 py-0.5 rounded text-[10px] ${priorityColor.bg} ${priorityColor.text}`}
                    >
                      {item.prioridade}
                    </span>
                  </div>
                </div>

                {/* Situação do SLA */}
                <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-gray-400" />
                    <span className={sla.colorClass}>{sla.label}</span>
                  </div>
                  <span className="text-[11px] text-gray-500 font-mono">
                    Aberto há {sla.tempoDecorrido}
                  </span>
                </div>

                <div className="pt-2 flex justify-end">
                  <Link href={`/portal/solicitacoes/${item.id}`} className="w-full">
                    <Button variant="secondary" size="sm" className="w-full text-xs" leftIcon={<Eye className="w-3.5 h-3.5" />}>
                      Visualizar Detalhes
                    </Button>
                  </Link>
                </div>
              </Card>
            );
          })
        )}
      </div>

      {/* Visualização Desktop: Tabela Responsiva Completa */}
      <div className="hidden lg:block bg-white rounded-lg border border-[#D0D5DD] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-xs">
            <thead className="bg-gray-50 text-gray-600 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th
                  scope="col"
                  className="px-4 py-3 text-left cursor-pointer hover:bg-gray-100"
                  onClick={() => {
                    setSortField('protocolo');
                    setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
                  }}
                >
                  <div className="flex items-center gap-1">
                    Protocolo
                    <ArrowUpDown className="w-3 h-3 text-gray-400" />
                  </div>
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 text-left cursor-pointer hover:bg-gray-100"
                  onClick={() => {
                    setSortField('created_at');
                    setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
                  }}
                >
                  <div className="flex items-center gap-1">
                    Abertura
                    <ArrowUpDown className="w-3 h-3 text-gray-400" />
                  </div>
                </th>
                <th scope="col" className="px-4 py-3 text-left">Cidade</th>
                <th scope="col" className="px-4 py-3 text-left">Node / Metragem</th>
                <th scope="col" className="px-4 py-3 text-left">Problema</th>
                <th scope="col" className="px-4 py-3 text-left">Rota</th>
                <th scope="col" className="px-3 py-3 text-center">Impacto</th>
                <th scope="col" className="px-3 py-3 text-center">Prioridade</th>
                <th scope="col" className="px-3 py-3 text-center">Status</th>
                <th scope="col" className="px-4 py-3 text-left">Responsável</th>
                <th scope="col" className="px-4 py-3 text-left">SLA</th>
                <th scope="col" className="px-4 py-3 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200 text-gray-700">
              {paginatedData.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-6 py-12 text-center text-gray-500 text-sm">
                    Nenhuma solicitação encontrada com os critérios informados.
                  </td>
                </tr>
              ) : (
                paginatedData.map((item) => {
                  const sla = calculateSLA(item);
                  const statusColor = getStatusColor(item.status);
                  const priorityColor = getPriorityColor(item.prioridade);

                  return (
                    <tr key={item.id} className="hover:bg-gray-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono font-bold text-[#E2231A] whitespace-nowrap">
                        <Link href={`/portal/solicitacoes/${item.id}`} className="hover:underline">
                          {item.protocolo}
                        </Link>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-gray-600">
                        {formatDateTime(item.created_at)}
                      </td>
                      <td className="px-4 py-3 font-medium whitespace-nowrap">
                        {item.cidade?.nome || '-'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-semibold text-gray-900">{item.node}</span>
                        <span className="text-gray-400 ml-1">({item.metragem}m)</span>
                      </td>
                      <td className="px-4 py-3 max-w-[150px] truncate" title={item.tipo_problema?.nome}>
                        {item.tipo_problema?.nome || '-'}
                      </td>
                      <td className="px-4 py-3 max-w-[130px] truncate" title={item.rota?.nome}>
                        {item.rota?.nome || '-'}
                      </td>
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        {item.impacto === 'Com Impacto' ? (
                          <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800 border border-red-300">
                            COM IMPACTO
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-600">
                            Sem Impacto
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] ${priorityColor.bg} ${priorityColor.text}`}
                        >
                          {item.prioridade}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-semibold border ${statusColor.bg} ${statusColor.text} ${statusColor.border}`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {item.responsavel ? (
                          <span className="font-medium text-gray-900">
                            {item.responsavel.nome_completo}
                          </span>
                        ) : (
                          <span className="text-gray-400 italic">Aguardando atribuição</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${sla.badgeBg} ${sla.badgeText}`}
                          >
                            {sla.label}
                          </span>
                          <span className="text-[10px] text-gray-400 mt-0.5 font-mono">
                            {sla.tempoDecorrido} decorridos
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <Link href={`/portal/solicitacoes/${item.id}`}>
                          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" title="Visualizar detalhes">
                            <Eye className="w-4 h-4 text-gray-600 hover:text-[#E2231A]" />
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Rodapé de Paginação */}
        <div className="px-4 py-3 bg-gray-50 border-t border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-gray-600">
            <span>Página {currentPage} de {totalPages}</span>
            <span>•</span>
            <select
              className="border border-gray-300 rounded px-1.5 py-0.5 text-xs bg-white"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
            >
              <option value={10}>10 por página</option>
              <option value={20}>20 por página</option>
              <option value={50}>50 por página</option>
            </select>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="secondary"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => p - 1)}
              className="h-8 px-2"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => p - 1)}
              className="h-8 px-2"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
