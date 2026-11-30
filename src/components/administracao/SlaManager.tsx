'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConfiguracaoSLA, SolicitacaoPrioridade, SolicitacaoImpacto } from '@/types/database';
import { createClient } from '@/lib/supabase/client';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { toast } from 'sonner';
import { Plus, Edit, Clock, AlertTriangle } from 'lucide-react';

interface SlaManagerProps {
  initialConfig: ConfiguracaoSLA[];
}

export function SlaManager({ initialConfig }: SlaManagerProps) {
  const router = useRouter();
  const supabase = createClient();
  const [configs, setConfigs] = useState<ConfiguracaoSLA[]>(initialConfig);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ConfiguracaoSLA | null>(null);
  const [prioridade, setPrioridade] = useState<SolicitacaoPrioridade>('Média');
  const [impacto, setImpacto] = useState<SolicitacaoImpacto>('Sem Impacto');
  const [horas, setHoras] = useState(8);
  const [tipoContagem, setTipoContagem] = useState<'corridas' | 'uteis'>('corridas');
  const [percentualAlerta, setPercentualAlerta] = useState(80);
  const [loading, setLoading] = useState(false);

  const handleOpenEdit = (item: ConfiguracaoSLA) => {
    setEditingItem(item);
    setPrioridade(item.prioridade);
    setImpacto(item.impacto);
    setHoras(item.horas);
    setTipoContagem(item.tipo_contagem);
    setPercentualAlerta(item.percentual_alerta);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (editingItem) {
        const { error } = await supabase
          .from('configuracoes_sla')
          .update({
            horas: Number(horas),
            tipo_contagem: tipoContagem,
            percentual_alerta: Number(percentualAlerta),
          })
          .eq('id', editingItem.id);

        if (error) throw error;
        toast.success('Regra de SLA atualizada com sucesso!');
        setConfigs((prev) =>
          prev.map((c) =>
            c.id === editingItem.id
              ? {
                  ...c,
                  horas: Number(horas),
                  tipo_contagem: tipoContagem,
                  percentual_alerta: Number(percentualAlerta),
                }
              : c
          )
        );
      }

      setModalOpen(false);
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao salvar configuração de SLA.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Matriz de Configuração de SLA</h2>
          <p className="text-xs text-gray-500">
            Defina os limites de tempo de atendimento calculados dinamicamente no cadastro das solicitações
          </p>
        </div>
      </div>

      <Card className="border-[#D0D5DD] overflow-hidden p-0">
        <table className="min-w-full divide-y divide-gray-200 text-xs">
          <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[10px]">
            <tr>
              <th className="px-4 py-3 text-left">Prioridade</th>
              <th className="px-4 py-3 text-left">Impacto Operacional</th>
              <th className="px-4 py-3 text-center">Prazo Limite</th>
              <th className="px-4 py-3 text-center">Tipo de Contagem</th>
              <th className="px-4 py-3 text-center">Alerta Amarelo</th>
              <th className="px-4 py-3 text-center">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 text-gray-700 bg-white">
            {configs.map((c) => (
              <tr key={c.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-bold text-gray-900">{c.prioridade}</td>
                <td className="px-4 py-3">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                      c.impacto === 'Com Impacto'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-blue-50 text-blue-800'
                    }`}
                  >
                    {c.impacto}
                  </span>
                </td>
                <td className="px-4 py-3 text-center font-mono font-bold text-sm text-[#E2231A]">
                  {c.horas} horas
                </td>
                <td className="px-4 py-3 text-center uppercase font-medium text-gray-600 text-[10px]">
                  Horas {c.tipo_contagem}
                </td>
                <td className="px-4 py-3 text-center font-semibold text-amber-700">
                  {c.percentual_alerta}%
                </td>
                <td className="px-4 py-3 text-center">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => handleOpenEdit(c)}
                  >
                    <Edit className="w-3.5 h-3.5 mr-1" /> Editar SLA
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Editar Regra de SLA"
        description={`Prioridade: ${editingItem?.prioridade} • ${editingItem?.impacto}`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Prazo em Horas"
            type="number"
            step="0.5"
            required
            min={0.5}
            value={horas}
            onChange={(e) => setHoras(Number(e.target.value))}
          />

          <Select
            label="Tipo de Contagem de Horas"
            value={tipoContagem}
            onChange={(e) => setTipoContagem(e.target.value as 'corridas' | 'uteis')}
            options={[
              { value: 'corridas', label: 'Horas Corridas (24/7 ininterrupto)' },
              { value: 'uteis', label: 'Horas Úteis (Comercial)' },
            ]}
          />

          <Input
            label="Percentual de Alerta Amarelo (%)"
            type="number"
            required
            min={10}
            max={99}
            value={percentualAlerta}
            onChange={(e) => setPercentualAlerta(Number(e.target.value))}
            helperText="Padrão corporativo COP: 80%"
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" isLoading={loading}>
              Salvar Regra
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
