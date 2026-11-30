'use client';

import React, { useState, useMemo } from 'react';
import { Solicitacao, Profile, Cidade, TipoProblema } from '@/types/database';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { calculateSLA, formatDuration } from '@/lib/utils';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from 'recharts';
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ClockAlert,
  Flame,
  CheckCheck,
  TrendingUp,
  XCircle,
  Filter,
  BarChart2,
} from 'lucide-react';
import { differenceInMinutes, subDays, startOfMonth, endOfMonth, subMonths, isSameDay } from 'date-fns';

interface DashboardViewProps {
  solicitacoes: Solicitacao[];
  profile: Profile;
  cidades: Cidade[];
  tiposProblema: TipoProblema[];
}

const COLORS = ['#E2231A', '#2563EB', '#16A34A', '#F59E0B', '#8B5CF6', '#06B6D4', '#64748B'];

export function DashboardView({
  solicitacoes,
  profile,
  cidades,
  tiposProblema,
}: DashboardViewProps) {
  // Filtros
  const [periodoPredefinido, setPeriodoPredefinido] = useState('ultimos-30');
  const [selectedCidade, setSelectedCidade] = useState('');
  const [selectedProblema, setSelectedProblema] = useState('');
  const [selectedImpacto, setSelectedImpacto] = useState('');
  const [selectedPrioridade, setSelectedPrioridade] = useState('');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');

  // Filtragem dos dados reais
  const filteredData = useMemo(() => {
    const now = new Date();
    return solicitacoes.filter((item) => {
      const itemDate = new Date(item.created_at);

      // Período
      if (periodoPredefinido === 'hoje') {
        if (!isSameDay(itemDate, now)) return false;
      } else if (periodoPredefinido === 'ontem') {
        if (!isSameDay(itemDate, subDays(now, 1))) return false;
      } else if (periodoPredefinido === 'ultimos-7') {
        if (itemDate < subDays(now, 7)) return false;
      } else if (periodoPredefinido === 'ultimos-30') {
        if (itemDate < subDays(now, 30)) return false;
      } else if (periodoPredefinido === 'mes-atual') {
        if (itemDate < startOfMonth(now) || itemDate > endOfMonth(now)) return false;
      } else if (periodoPredefinido === 'mes-anterior') {
        const lastMonth = subMonths(now, 1);
        if (itemDate < startOfMonth(lastMonth) || itemDate > endOfMonth(lastMonth)) return false;
      } else if (periodoPredefinido === 'personalizado') {
        if (dataInicio && itemDate < new Date(dataInicio)) return false;
        if (dataFim) {
          const endD = new Date(dataFim);
          endD.setHours(23, 59, 59, 999);
          if (itemDate > endD) return false;
        }
      }

      if (selectedCidade && item.cidade_id !== selectedCidade) return false;
      if (selectedProblema && item.tipo_problema_id !== selectedProblema) return false;
      if (selectedImpacto && item.impacto !== selectedImpacto) return false;
      if (selectedPrioridade && item.prioridade !== selectedPrioridade) return false;

      return true;
    });
  }, [
    solicitacoes,
    periodoPredefinido,
    selectedCidade,
    selectedProblema,
    selectedImpacto,
    selectedPrioridade,
    dataInicio,
    dataFim,
  ]);

  // KPIs
  const kpis = useMemo(() => {
    const total = filteredData.length;
    const novas = filteredData.filter((s) => s.status === 'Nova').length;
    const emAndamento = filteredData.filter((s) =>
      ['Aguardando Triagem', 'Em Análise', 'Em Tratamento'].includes(s.status)
    ).length;
    const aguardandoInfo = filteredData.filter((s) => s.status === 'Aguardando Informação').length;
    const concluidas = filteredData.filter((s) => s.status === 'Concluída').length;
    const canceladas = filteredData.filter((s) => ['Cancelada', 'Rejeitada'].includes(s.status)).length;
    const comImpacto = filteredData.filter((s) => s.impacto === 'Com Impacto').length;
    const semImpacto = filteredData.filter((s) => s.impacto === 'Sem Impacto').length;

    // SLA metrics
    let dentroSla = 0;
    let proximoSla = 0;
    let foraSla = 0;
    let totalMinutosAtendimento = 0;
    let totalConcluidasParaTempo = 0;
    let totalMinutosInicio = 0;
    let totalIniciadas = 0;

    filteredData.forEach((s) => {
      const sla = calculateSLA(s);
      if (sla.status === 'dentro') dentroSla++;
      else if (sla.status === 'proximo') proximoSla++;
      else if (sla.status === 'fora') foraSla++;

      if (s.status === 'Concluída' && s.concluido_em) {
        totalMinutosAtendimento += Math.max(0, differenceInMinutes(new Date(s.concluido_em), new Date(s.created_at)));
        totalConcluidasParaTempo++;
      }

      if (s.iniciado_em) {
        totalMinutosInicio += Math.max(0, differenceInMinutes(new Date(s.iniciado_em), new Date(s.created_at)));
        totalIniciadas++;
      }
    });

    const tempoMedioAtendimento =
      totalConcluidasParaTempo > 0
        ? formatDuration(Math.round(totalMinutosAtendimento / totalConcluidasParaTempo))
        : '-';

    const tempoMedioInicio =
      totalIniciadas > 0
        ? formatDuration(Math.round(totalMinutosInicio / totalIniciadas))
        : '-';

    const percentualConclusao = total > 0 ? Math.round((concluidas / total) * 100) : 0;

    return {
      total,
      novas,
      emAndamento,
      aguardandoInfo,
      concluidas,
      canceladas,
      comImpacto,
      semImpacto,
      dentroSla,
      proximoSla,
      foraSla,
      tempoMedioAtendimento,
      tempoMedioInicio,
      percentualConclusao,
    };
  }, [filteredData]);

  // Gráficos agregados
  // 1. Por Cidade
  const dadosPorCidade = useMemo(() => {
    const map = new Map<string, number>();
    filteredData.forEach((s) => {
      const nome = s.cidade?.nome || 'Não definida';
      map.set(nome, (map.get(nome) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([nome, total]) => ({ nome, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [filteredData]);

  // 2. Por Problema
  const dadosPorProblema = useMemo(() => {
    const map = new Map<string, number>();
    filteredData.forEach((s) => {
      const nome = s.tipo_problema?.nome || 'Outro';
      map.set(nome, (map.get(nome) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([nome, total]) => ({ nome, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
  }, [filteredData]);

  // 3. Por Status
  const dadosPorStatus = useMemo(() => {
    const map = new Map<string, number>();
    filteredData.forEach((s) => {
      map.set(s.status, (map.get(s.status) || 0) + 1);
    });
    return Array.from(map.entries()).map(([nome, total]) => ({ nome, total }));
  }, [filteredData]);

  // 4. Por Prioridade
  const dadosPorPrioridade = useMemo(() => {
    const map = new Map<string, number>();
    ['Baixa', 'Média', 'Alta', 'Crítica'].forEach((p) => map.set(p, 0));
    filteredData.forEach((s) => {
      map.set(s.prioridade, (map.get(s.prioridade) || 0) + 1);
    });
    return Array.from(map.entries()).map(([nome, total]) => ({ nome, total }));
  }, [filteredData]);

  // 5. Impacto (Donut)
  const dadosImpacto = useMemo(() => {
    return [
      { name: 'Com Impacto', value: kpis.comImpacto, color: '#E2231A' },
      { name: 'Sem Impacto', value: kpis.semImpacto, color: '#2563EB' },
    ];
  }, [kpis.comImpacto, kpis.semImpacto]);

  // 6. SLA (Donut)
  const dadosSla = useMemo(() => {
    return [
      { name: 'Dentro do SLA', value: kpis.dentroSla, color: '#16A34A' },
      { name: 'Próximo do SLA', value: kpis.proximoSla, color: '#F59E0B' },
      { name: 'Fora do SLA', value: kpis.foraSla, color: '#DC2626' },
    ];
  }, [kpis.dentroSla, kpis.proximoSla, kpis.foraSla]);

  // 7. Por Hora de Abertura (00h às 23h)
  const dadosPorHora = useMemo(() => {
    const horas = Array.from({ length: 24 }, (_, i) => ({
      hora: `${String(i).padStart(2, '0')}h`,
      total: 0,
    }));
    filteredData.forEach((s) => {
      const h = new Date(s.created_at).getHours();
      horas[h].total += 1;
    });
    return horas;
  }, [filteredData]);

  return (
    <div className="space-y-6">
      {/* Topo / Filtros Globais */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-gray-200">
        <div>
          <h1 className="text-2xl font-bold text-[#101828]">Visão Geral Operacional</h1>
          <p className="text-xs text-[#667085]">
            Painel de indicadores em tempo real da rede COP Rede
          </p>
        </div>

        {/* Seletor rápido de período */}
        <div className="flex items-center gap-2">
          <Select
            value={periodoPredefinido}
            onChange={(e) => setPeriodoPredefinido(e.target.value)}
            options={[
              { value: 'hoje', label: 'Hoje' },
              { value: 'ontem', label: 'Ontem' },
              { value: 'ultimos-7', label: 'Últimos 7 dias' },
              { value: 'ultimos-30', label: 'Últimos 30 dias' },
              { value: 'mes-atual', label: 'Mês atual' },
              { value: 'mes-anterior', label: 'Mês anterior' },
              { value: 'personalizado', label: 'Período personalizado' },
            ]}
          />
        </div>
      </div>

      {/* Barra de Filtros Complementares */}
      <Card className="p-3 border-[#D0D5DD]">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
          <Select
            placeholder="Todas as Cidades"
            value={selectedCidade}
            onChange={(e) => setSelectedCidade(e.target.value)}
            options={cidades.map((c) => ({ value: c.id, label: `${c.nome} - ${c.uf}` }))}
          />

          <Select
            placeholder="Todos os Problemas"
            value={selectedProblema}
            onChange={(e) => setSelectedProblema(e.target.value)}
            options={tiposProblema.map((tp) => ({ value: tp.id, label: tp.nome }))}
          />

          <Select
            placeholder="Impacto Operacional"
            value={selectedImpacto}
            onChange={(e) => setSelectedImpacto(e.target.value)}
            options={[
              { value: 'Com Impacto', label: 'Com Impacto' },
              { value: 'Sem Impacto', label: 'Sem Impacto' },
            ]}
          />

          <Select
            placeholder="Prioridade"
            value={selectedPrioridade}
            onChange={(e) => setSelectedPrioridade(e.target.value)}
            options={[
              { value: 'Crítica', label: 'Crítica' },
              { value: 'Alta', label: 'Alta' },
              { value: 'Média', label: 'Média' },
              { value: 'Baixa', label: 'Baixa' },
            ]}
          />

          {periodoPredefinido === 'personalizado' ? (
            <div className="flex gap-2">
              <Input
                type="date"
                value={dataInicio}
                onChange={(e) => setDataInicio(e.target.value)}
                placeholder="Início"
              />
              <Input
                type="date"
                value={dataFim}
                onChange={(e) => setDataFim(e.target.value)}
                placeholder="Fim"
              />
            </div>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSelectedCidade('');
                setSelectedProblema('');
                setSelectedImpacto('');
                setSelectedPrioridade('');
                setPeriodoPredefinido('ultimos-30');
              }}
              className="text-xs"
            >
              Resetar Filtros
            </Button>
          )}
        </div>
      </Card>

      {/* Grid de Cards KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="p-3.5 border-l-4 border-l-blue-600 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-gray-500 block">Total</span>
          <span className="text-xl font-extrabold text-gray-900 mt-1 block">{kpis.total}</span>
          <span className="text-[10px] text-gray-400">Demandas no período</span>
        </Card>

        <Card className="p-3.5 border-l-4 border-l-sky-500 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-gray-500 block">Novas</span>
          <span className="text-xl font-extrabold text-sky-700 mt-1 block">{kpis.novas}</span>
          <span className="text-[10px] text-gray-400">Aguardando triagem</span>
        </Card>

        <Card className="p-3.5 border-l-4 border-l-amber-500 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-gray-500 block">Em Andamento</span>
          <span className="text-xl font-extrabold text-amber-700 mt-1 block">{kpis.emAndamento}</span>
          <span className="text-[10px] text-gray-400">Análise e tratamento</span>
        </Card>

        <Card className="p-3.5 border-l-4 border-l-green-600 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-gray-500 block">Concluídas</span>
          <span className="text-xl font-extrabold text-green-700 mt-1 block">{kpis.concluidas}</span>
          <span className="text-[10px] text-green-700 font-semibold">{kpis.percentualConclusao}% concluído</span>
        </Card>

        <Card className="p-3.5 border-l-4 border-l-red-600 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-gray-500 block">Com Impacto</span>
          <span className="text-xl font-extrabold text-red-600 mt-1 block">{kpis.comImpacto}</span>
          <span className="text-[10px] text-gray-400">Clientes afetados</span>
        </Card>

        <Card className="p-3.5 border-l-4 border-l-red-800 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-gray-500 block">Fora do SLA</span>
          <span className="text-xl font-extrabold text-red-800 mt-1 block">{kpis.foraSla}</span>
          <span className="text-[10px] text-red-700 font-semibold">Prazo estourado</span>
        </Card>
      </div>

      {/* Segundo Nível de KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="p-4 flex items-center gap-3 border-[#D0D5DD]">
          <div className="w-10 h-10 rounded-full bg-green-50 text-green-700 flex items-center justify-center font-bold">
            <CheckCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-gray-500 block font-medium">Cumprimento de SLA</span>
            <span className="text-base font-bold text-gray-900">
              {kpis.total > 0 ? Math.round((kpis.dentroSla / kpis.total) * 100) : 0}% no prazo
            </span>
            <span className="text-[10px] text-gray-400 block">{kpis.dentroSla} solicitações conformes</span>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-3 border-[#D0D5DD]">
          <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-gray-500 block font-medium">Tempo Médio de Atendimento</span>
            <span className="text-base font-bold text-gray-900">{kpis.tempoMedioAtendimento}</span>
            <span className="text-[10px] text-gray-400 block">Até a conclusão da solução</span>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-3 border-[#D0D5DD]">
          <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
            <ClockAlert className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-gray-500 block font-medium">Tempo Médio até o Início</span>
            <span className="text-base font-bold text-gray-900">{kpis.tempoMedioInicio}</span>
            <span className="text-[10px] text-gray-400 block">Da abertura até Em Tratamento</span>
          </div>
        </Card>
      </div>

      {/* Gráficos Linha 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gráfico 1: Solicitações por Hora */}
        <Card className="border-[#D0D5DD]">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Distribuição por Hora de Abertura (00h às 23h)</CardTitle>
          </CardHeader>
          <div className="h-64 mt-2">
            {filteredData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-gray-400">
                Sem dados para o período
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dadosPorHora}>
                  <XAxis dataKey="hora" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(value) => [`${value} solicitações`, 'Total']} />
                  <Bar dataKey="total" fill="#E2231A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        {/* Gráfico 2: Top Cidades */}
        <Card className="border-[#D0D5DD]">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Volume de Solicitações por Cidade</CardTitle>
          </CardHeader>
          <div className="h-64 mt-2">
            {dadosPorCidade.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-gray-400">
                Sem dados para o período
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dadosPorCidade} layout="vertical">
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis dataKey="nome" type="category" width={110} tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(value) => [`${value} demandas`, 'Total']} />
                  <Bar dataKey="total" fill="#2563EB" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      {/* Gráficos Linha 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Gráfico 3: Tipos de Problema */}
        <Card className="border-[#D0D5DD]">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Ocorrências por Tipo de Problema</CardTitle>
          </CardHeader>
          <div className="h-60 mt-2">
            {dadosPorProblema.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-gray-400">
                Sem dados para o período
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dadosPorProblema}>
                  <XAxis dataKey="nome" tick={{ fontSize: 9 }} interval={0} angle={-15} textAnchor="end" height={50} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="total" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        {/* Gráfico 4: Donut Impacto */}
        <Card className="border-[#D0D5DD]">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Proporção de Impacto na Rede</CardTitle>
          </CardHeader>
          <div className="h-60 mt-2 flex flex-col items-center justify-center">
            {kpis.total === 0 ? (
              <div className="text-xs text-gray-400">Sem dados para o período</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={dadosImpacto}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={3}
                  >
                    {dadosImpacto.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend verticalAlign="bottom" height={36} iconSize={10} wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        {/* Gráfico 5: Donut SLA */}
        <Card className="border-[#D0D5DD]">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Conformidade de SLA</CardTitle>
          </CardHeader>
          <div className="h-60 mt-2 flex flex-col items-center justify-center">
            {kpis.total === 0 ? (
              <div className="text-xs text-gray-400">Sem dados para o período</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={dadosSla}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={3}
                  >
                    {dadosSla.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend verticalAlign="bottom" height={36} iconSize={10} wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
