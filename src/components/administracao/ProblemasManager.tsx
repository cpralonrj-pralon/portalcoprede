'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { TipoProblema } from '@/types/database';
import { createClient } from '@/lib/supabase/client';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Modal } from '@/components/ui/Modal';
import { toast } from 'sonner';
import { Plus, Edit, Check, X } from 'lucide-react';

interface ProblemasManagerProps {
  initialProblemas: TipoProblema[];
}

export function ProblemasManager({ initialProblemas }: ProblemasManagerProps) {
  const router = useRouter();
  const supabase = createClient();
  const [problemas, setProblemas] = useState<TipoProblema[]>(initialProblemas);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProblema, setEditingProblema] = useState<TipoProblema | null>(null);
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [slaHoras, setSlaHoras] = useState(24);
  const [ativo, setAtivo] = useState(true);
  const [loading, setLoading] = useState(false);

  const handleOpenCreate = () => {
    setEditingProblema(null);
    setNome('');
    setDescricao('');
    setSlaHoras(24);
    setAtivo(true);
    setModalOpen(true);
  };

  const handleOpenEdit = (tp: TipoProblema) => {
    setEditingProblema(tp);
    setNome(tp.nome);
    setDescricao(tp.descricao || '');
    setSlaHoras(tp.sla_padrao_horas || 24);
    setAtivo(tp.ativo);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;

    setLoading(true);
    try {
      if (editingProblema) {
        const { error } = await supabase
          .from('tipos_problema')
          .update({
            nome: nome.trim(),
            descricao: descricao.trim() || null,
            sla_padrao_horas: Number(slaHoras),
            ativo,
          })
          .eq('id', editingProblema.id);

        if (error) throw error;
        toast.success('Tipo de problema atualizado com sucesso!');
        setProblemas((prev) =>
          prev.map((p) =>
            p.id === editingProblema.id
              ? {
                  ...p,
                  nome: nome.trim(),
                  descricao: descricao.trim() || null,
                  sla_padrao_horas: Number(slaHoras),
                  ativo,
                }
              : p
          )
        );
      } else {
        const { data, error } = await supabase
          .from('tipos_problema')
          .insert({
            nome: nome.trim(),
            descricao: descricao.trim() || null,
            sla_padrao_horas: Number(slaHoras),
            ativo,
          })
          .select('*')
          .single();

        if (error) throw error;
        toast.success('Tipo de problema cadastrado com sucesso!');
        setProblemas((prev) => [...prev, data as TipoProblema]);
      }

      setModalOpen(false);
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao salvar problema.');
    } finally {
      setLoading(false);
    }
  };

  const toggleAtivo = async (tp: TipoProblema) => {
    try {
      const { error } = await supabase
        .from('tipos_problema')
        .update({ ativo: !tp.ativo })
        .eq('id', tp.id);

      if (error) throw error;
      setProblemas((prev) =>
        prev.map((p) => (p.id === tp.id ? { ...p, ativo: !p.ativo } : p))
      );
      toast.success(`Tipo de problema ${!tp.ativo ? 'ativado' : 'inativado'} com sucesso.`);
    } catch {
      toast.error('Erro ao alternar status do problema.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-bold text-gray-900">
          Tipos de Problema e Ocorrência ({problemas.length})
        </h2>
        <Button variant="primary" size="sm" onClick={handleOpenCreate} leftIcon={<Plus className="w-4 h-4" />}>
          Novo Tipo de Problema
        </Button>
      </div>

      <Card className="border-[#D0D5DD] overflow-hidden p-0">
        <table className="min-w-full divide-y divide-gray-200 text-xs">
          <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[10px]">
            <tr>
              <th className="px-4 py-3 text-left">Problema</th>
              <th className="px-4 py-3 text-left">Descrição</th>
              <th className="px-4 py-3 text-center">SLA Padrão</th>
              <th className="px-4 py-3 text-center">Status</th>
              <th className="px-4 py-3 text-center">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 text-gray-700 bg-white">
            {problemas.map((p) => (
              <tr key={p.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-semibold text-gray-900">{p.nome}</td>
                <td className="px-4 py-3 text-gray-500 max-w-xs truncate">{p.descricao || '-'}</td>
                <td className="px-4 py-3 text-center font-bold text-gray-800">
                  {p.sla_padrao_horas}h
                </td>
                <td className="px-4 py-3 text-center">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      p.ativo ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {p.ativo ? 'Ativo' : 'Inativo'}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  <div className="flex items-center justify-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => handleOpenEdit(p)}
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className={`h-7 text-xs ${p.ativo ? 'text-red-600' : 'text-green-600'}`}
                      onClick={() => toggleAtivo(p)}
                      title={p.ativo ? 'Inativar' : 'Ativar'}
                    >
                      {p.ativo ? <X className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingProblema ? 'Editar Tipo de Problema' : 'Cadastrar Tipo de Problema'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Nome do Tipo de Problema"
            required
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex: Rompimento de Fibra Óptica"
          />
          <Textarea
            label="Descrição Operacional"
            rows={2}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Explicação do padrão de falha..."
          />
          <Input
            label="SLA Padrão (em horas)"
            type="number"
            required
            min={1}
            value={slaHoras}
            onChange={(e) => setSlaHoras(Number(e.target.value))}
          />
          <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={ativo}
              onChange={(e) => setAtivo(e.target.checked)}
              className="rounded border-gray-300 text-[#E2231A] focus:ring-[#E2231A]"
            />
            <span>Tipo de Problema Ativo</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" isLoading={loading}>
              Salvar
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
