'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Cidade } from '@/types/database';
import { createClient } from '@/lib/supabase/client';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { toast } from 'sonner';
import { Plus, Edit, Check, X, Building2 } from 'lucide-react';

interface CidadesManagerProps {
  initialCidades: Cidade[];
}

export function CidadesManager({ initialCidades }: CidadesManagerProps) {
  const router = useRouter();
  const supabase = createClient();
  const [cidades, setCidades] = useState<Cidade[]>(initialCidades);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCidade, setEditingCidade] = useState<Cidade | null>(null);
  const [nome, setNome] = useState('');
  const [uf, setUf] = useState('SP');
  const [ativo, setAtivo] = useState(true);
  const [loading, setLoading] = useState(false);

  const handleOpenCreate = () => {
    setEditingCidade(null);
    setNome('');
    setUf('SP');
    setAtivo(true);
    setModalOpen(true);
  };

  const handleOpenEdit = (cidade: Cidade) => {
    setEditingCidade(cidade);
    setNome(cidade.nome);
    setUf(cidade.uf);
    setAtivo(cidade.ativo);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;

    setLoading(true);
    try {
      if (editingCidade) {
        const { error } = await supabase
          .from('cidades')
          .update({
            nome: nome.trim(),
            uf: uf.toUpperCase().trim(),
            ativo,
          })
          .eq('id', editingCidade.id);

        if (error) throw error;
        toast.success('Cidade atualizada com sucesso!');
        setCidades((prev) =>
          prev.map((c) =>
            c.id === editingCidade.id ? { ...c, nome: nome.trim(), uf, ativo } : c
          )
        );
      } else {
        const { data, error } = await supabase
          .from('cidades')
          .insert({
            nome: nome.trim(),
            uf: uf.toUpperCase().trim(),
            ativo,
          })
          .select('*')
          .single();

        if (error) throw error;
        toast.success('Cidade cadastrada com sucesso!');
        setCidades((prev) => [...prev, data as Cidade]);
      }

      setModalOpen(false);
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao salvar cidade.');
    } finally {
      setLoading(false);
    }
  };

  const toggleAtivo = async (cidade: Cidade) => {
    try {
      const { error } = await supabase
        .from('cidades')
        .update({ ativo: !cidade.ativo })
        .eq('id', cidade.id);

      if (error) throw error;
      setCidades((prev) =>
        prev.map((c) => (c.id === cidade.id ? { ...c, ativo: !c.ativo } : c))
      );
      toast.success(`Cidade ${!cidade.ativo ? 'ativada' : 'inativada'} com sucesso.`);
    } catch {
      toast.error('Erro ao alternar status da cidade.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-bold text-gray-900">Cidades Operacionais ({cidades.length})</h2>
        <Button variant="primary" size="sm" onClick={handleOpenCreate} leftIcon={<Plus className="w-4 h-4" />}>
          Nova Cidade
        </Button>
      </div>

      <Card className="border-[#D0D5DD] overflow-hidden p-0">
        <table className="min-w-full divide-y divide-gray-200 text-xs">
          <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[10px]">
            <tr>
              <th className="px-4 py-3 text-left">Cidade</th>
              <th className="px-4 py-3 text-left">UF</th>
              <th className="px-4 py-3 text-center">Status</th>
              <th className="px-4 py-3 text-center">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 text-gray-700 bg-white">
            {cidades.map((c) => (
              <tr key={c.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-semibold text-gray-900">{c.nome}</td>
                <td className="px-4 py-3 font-mono">{c.uf}</td>
                <td className="px-4 py-3 text-center">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      c.ativo ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {c.ativo ? 'Ativa' : 'Inativa'}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  <div className="flex items-center justify-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => handleOpenEdit(c)}
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className={`h-7 text-xs ${c.ativo ? 'text-red-600' : 'text-green-600'}`}
                      onClick={() => toggleAtivo(c)}
                      title={c.ativo ? 'Inativar' : 'Ativar'}
                    >
                      {c.ativo ? <X className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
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
        title={editingCidade ? 'Editar Cidade' : 'Cadastrar Nova Cidade'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Nome da Cidade"
            required
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex: Campinas"
          />
          <Input
            label="UF"
            required
            maxLength={2}
            value={uf}
            onChange={(e) => setUf(e.target.value.toUpperCase())}
            placeholder="SP"
          />
          <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={ativo}
              onChange={(e) => setAtivo(e.target.checked)}
              className="rounded border-gray-300 text-[#E2231A] focus:ring-[#E2231A]"
            />
            <span>Cidade Ativa</span>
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
