'use client';

import React, { useState, useMemo } from 'react';
import { Solicitacao, Profile, Cidade, TipoProblema, Rota } from '@/types/database';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import {
  formatDateTime,
  formatDate,
  calculateSLA,
  exportToExcel,
  exportToCSV,
} from '@/lib/utils';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import {
  FileSpreadsheet,
  Download,
  Filter,
  Clock,
  Sun,
  Sunrise,
  Sunset,
  Moon,
  TrendingUp,
} from 'lucide-react';
import { format, startOfWeek, startOfMonth } from 'date-fns';

interface RelatoriosViewProps {
  solicitacoes: Solicitacao[];
  profile: Profile;
  cidades: Cidade[];
  tiposProblema: TipoProblema[];
  rotas: Rota[];
}

export function RelatoriosView({
  solicitacoes,
  profile,
  cidades,
  tiposProblema,
  rotas,
}: RelatoriosViewProps) {
  // Filtros
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [agrupamento, setAgrupamento] = useState<'hora' | 'turno' | 'dia' | 'semana' | 'mes'>('turno');
  const [selectedCidade, setSelectedCidade] = useState('');
  const [selectedProblema, setSelectedProblema] = useState('');
  const [selectedImpacto, setSelectedImpacto] = useState('');
  const [selectedPrioridade, setSelectedPrioridade] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');

  // Filtragem
  const filteredData = useMemo(() => {
    return solicitacoes.filter((item) => {
      const d = new Date(item.created_at);
      if (dataInicio && d < new Date(dataInicio)) return false;
      if (dataFim) {
        const dEnd = new Date(dataFim);
        dEnd.setHours(23, 59, 59, 999);
        if (d > dEnd) return false;
      }
      if (selectedCidade && item.cidade_id !== selectedCidade) return false;
      if (selectedProblema && item.tipo_problema_id !== selectedProblema) return false;
      if (selectedImpacto && item.impacto !== selectedImpacto) return false;
      if (selectedPrioridade && item.prioridade !== selectedPrioridade) return false;
      if (selectedStatus && item.status !== selectedStatus) return false;

      return true;
    });
  }, [
    solicitacoes,
    dataInicio,
    dataFim,
    selectedCidade,
    selectedProblema,
    selectedImpacto,
    selectedPrioridade,
    selectedStatus,
  ]);

  // Agrupamento por Turno
  // Madrugada: 00h às 05h59, Manhã: 06h às 11h59, Tarde: 12h às 17h59, Noite: 18h às 23h59
  const dadosTurno = useMemo(() => {
    const counts = {
      Madrugada: 0,
      Manhã: 0,
      Tarde: 0,
      Noite: 0,
    };

    filteredData.forEach((s) => {
      const h = new Date(s.created_at).getHours();
      if (h >= 0 && h < 6) counts.Madrugada++;
      else if (h >= 6 && h < 12) counts.Manhã++;
      else if (h >= 12 && h < 18) counts.Tarde++;
      else counts.Noite++;
    });

    const total = filteredData.length || 1;
    return [
      { turno: 'Madrugada (00h-05h59)', total: counts.Madrugada, pct: ((counts.Madrugada / total) * 100).toFixed(1) },
      { turno: 'Manhã (06h-11h59)', total: counts.Manhã, pct: ((counts.Manhã / total) * 100).toFixed(1) },
      { turno: 'Tarde (12h-17h59)', total: counts.Tarde, pct: ((counts.Tarde / total) * 100).toFixed(1) },
      { turno: 'Noite (18h-23h59)', total: counts.Noite, pct: ((counts.Noite / total) * 100).toFixed(1) },
    ];
  }, [filteredData]);

  // Agrupamento por Hora (00h às 23h)
  const dadosHora = useMemo(() => {
    const list = Array.from({ length: 24 }, (_, i) => ({
      faixa: `${String(i).padStart(2, '0')}h às ${String((i + 1) % 24).padStart(2, '0')}h`,
      hora: `${String(i).padStart(2, '0')}h`,
      total: 0,
    }));
    filteredData.forEach((s) => {
      const h = new Date(s.created_at).getHours();
      list[h].total++;
    });
    return list;
  }, [filteredData]);

  // Exportação
  const handleExportExcel = () => {
    const rows = filteredData.map((item) => {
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
        ClientesImpactados: item.clientes_impactados,
        Prioridade: item.prioridade,
        Status: item.status,
        Solicitante: item.solicitante?.nome_completo || '',
        Responsavel: item.responsavel?.nome_completo || '',
        SituacaoSLA: sla.label,
        TempoDecorrido: sla.tempoDecorrido,
        Solucao: item.solucao || '',
      };
    });
    exportToExcel(rows, `relatorio_cop_rede_${new Date().toISOString().slice(0, 10)}`);
  };

  const handleExportCSV = () => {
    const rows = filteredData.map((item) => {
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
        ClientesImpactados: item.clientes_impactados,
        Prioridade: item.prioridade,
        Status: item.status,
        Solicitante: item.solicitante?.nome_completo || '',
        Responsavel: item.responsavel?.nome_completo || '',
        SituacaoSLA: sla.label,
      };
    });
    exportToCSV(rows, `relatorio_cop_rede_${new Date().toISOString().slice(0, 10)}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-2 border-b border-gray-200">
        <div>
          <h1 className="text-2xl font-bold text-[#101828]">Relatórios Gerenciais</h1>
          <p className="text-xs text-[#667085]">
            Análise aprofundada de volumetria por hora, turno, cidade, rota e SLA operacional
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportExcel}
            leftIcon={<FileSpreadsheet className="w-4 h-4 text-green-600" />}
          >
            Exportar XLSX
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportCSV}
            leftIcon={<Download className="w-4 h-4 text-blue-600" />}
          >
            Exportar CSV
          </Button>
        </div>
      </div>

      {/* Filtros Paramétricos */}
      <Card className="p-4 border-[#D0D5DD]">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
          <Input
            label="Data Inicial"
            type="date"
            value={dataInicio}
            onChange={(e) => setDataInicio(e.target.value)}
          />

          <Input
            label="Data Final"
            type="date"
            value={dataFim}
            onChange={(e) => setDataFim(e.target.value)}
          />

          <Select
            label="Visualização Principal"
            value={agrupamento}
            onChange={(e) => setAgrupamento(e.target.value as any)}
            options={[
              { value: 'turno', label: 'Por Turno Operacional' },
              { value: 'hora', label: 'Por Faixa de Hora (00h-23h)' },
            ]}
          />

          <Select
            label="Cidade"
            value={selectedCidade}
            onChange={(e) => setSelectedCidade(e.target.value)}
            options={cidades.map((c) => ({ value: c.id, label: `${c.nome} - ${c.uf}` }))}
            placeholder="Todas as Cidades"
          />

          <Select
            label="Tipo de Problema"
            value={selectedProblema}
            onChange={(e) => setSelectedProblema(e.target.value)}
            options={tiposProblema.map((tp) => ({ value: tp.id, label: tp.nome }))}
            placeholder="Todos os Problemas"
          />
        </div>
      </Card>

      {/* Relatório por Turno Operacional */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        {dadosTurno.map((t, idx) => (
          <Card key={idx} className="p-4 border-gray-200">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-700">{t.turno}</span>
              {idx === 0 && <Moon className="w-4 h-4 text-indigo-500" />}
              {idx === 1 && <Sunrise className="w-4 h-4 text-amber-500" />}
              {idx === 2 && <Sun className="w-4 h-4 text-yellow-500" />}
              {idx === 3 && <Sunset className="w-4 h-4 text-blue-500" />}
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-extrabold text-gray-900">{t.total}</span>
              <span className="text-xs font-semibold text-gray-500">{t.pct}%</span>
            </div>
            <div className="w-full bg-gray-100 rounded-full h-1.5 mt-2">
              <div
                className="bg-[#E2231A] h-1.5 rounded-full"
                style={{ width: `${t.pct}%` }}
              />
            </div>
          </Card>
        ))}
      </div>

      {/* Gráfico de Distribuição Horária */}
      <Card className="border-[#D0D5DD]">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Distribuição das Demandas por Faixa Horária</CardTitle>
        </CardHeader>
        <div className="h-72 mt-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dadosHora}>
              <XAxis dataKey="hora" tick={{ fontSize: 10 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
              <Tooltip formatter={(value, _, item) => [`${value} solicitações`, item.payload.faixa]} />
              <Bar dataKey="total" fill="#E2231A" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Tabela de Dados Consolidados */}
      <Card className="border-[#D0D5DD] overflow-hidden p-0">
        <div className="px-6 py-4 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
          <h3 className="font-semibold text-sm text-gray-900">
            Base de Registros Analisados ({filteredData.length} solicitações)
          </h3>
        </div>
        <div className="overflow-x-auto max-h-96">
          <table className="min-w-full divide-y divide-gray-200 text-xs">
            <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[10px] sticky top-0">
              <tr>
                <th className="px-4 py-2.5 text-left">Protocolo</th>
                <th className="px-4 py-2.5 text-left">Data/Hora</th>
                <th className="px-4 py-2.5 text-left">Cidade</th>
                <th className="px-4 py-2.5 text-left">Node</th>
                <th className="px-4 py-2.5 text-left">Problema</th>
                <th className="px-4 py-2.5 text-center">Impacto</th>
                <th className="px-4 py-2.5 text-center">Prioridade</th>
                <th className="px-4 py-2.5 text-center">Status</th>
                <th className="px-4 py-2.5 text-left">SLA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-700">
              {filteredData.slice(0, 100).map((s) => {
                const sla = calculateSLA(s);
                return (
                  <tr key={s.id} className="hover:bg-gray-50">
                    <td className="px-4 py-2 font-mono font-bold text-[#E2231A]">{s.protocolo}</td>
                    <td className="px-4 py-2">{formatDateTime(s.created_at)}</td>
                    <td className="px-4 py-2">{s.cidade?.nome || '-'}</td>
                    <td className="px-4 py-2 font-semibold">{s.node}</td>
                    <td className="px-4 py-2">{s.tipo_problema?.nome || '-'}</td>
                    <td className="px-4 py-2 text-center">{s.impacto}</td>
                    <td className="px-4 py-2 text-center">{s.prioridade}</td>
                    <td className="px-4 py-2 text-center">{s.status}</td>
                    <td className="px-4 py-2">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${sla.badgeBg} ${sla.badgeText}`}>
                        {sla.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
