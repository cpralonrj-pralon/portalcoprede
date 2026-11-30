'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Rota, Cidade } from '@/types/database';
import { createClient } from '@/lib/supabase/client';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { toast } from 'sonner';
import { Plus, Edit, Check, X } from 'lucide-react';

interface RotasManagerProps {
  initialRotas: Rota[];
  cidades: Cidade[];
}

export function RotasManager({ initialRotas, cidades }: RotasManagerProps) {
  const router = useRouter();
  const supabase = createClient();
  const [rotas, setRotas] = useState<Rota[]>(initialRotas);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRota, setEditingRota] = useState<Rota | null>(null);
  const [nome, setNome] = useState('');
  const [codigo, setCodigo] = useState('');
  const [cidadeId, setCidadeId] = useState(cidades[0]?.id || '');
  const [ativo, setAtivo] = useState(true);
  const [loading, setLoading] = useState(false);

  const handleOpenCreate = () => {
    setEditingRota(null);
    setNome('');
    setCodigo('');
    setCidadeId(cidades[0]?.id || '');
    setAtivo(true);
    setModalOpen(true);
  };

  const handleOpenEdit = (rota: Rota) => {
    setEditingRota(rota);
    setNome(rota.nome);
    setCodigo(rota.codigo || '');
    setCidadeId(rota.cidade_id);
    setAtivo(rota.ativo);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || !cidadeId) return;

    setLoading(true);
    try {
      if (editingRota) {
        const { error } = await supabase
          .from('rotas')
          .update({
            nome: nome.trim(),
            codigo: codigo.trim() || null,
            cidade_id: cidadeId,
            ativo,
          })
          .eq('id', editingRota.id);

        if (error) throw error;
        toast.success('Rota atualizada com sucesso!');
        setRotas((prev) =>
          prev.map((r) =>
            r.id === editingRota.id
              ? {
                  ...r,
                  nome: nome.trim(),
                  codigo: codigo.trim() || null,
                  cidade_id: cidadeId,
                  cidade: cidades.find((c) => c.id === cidadeId),
                  ativo,
                }
              : r
          )
        );
      } else {
        const { data, error } = await supabase
          .from('rotas')
          .insert({
            nome: nome.trim(),
            codigo: codigo.trim() || null,
            cidade_id: cidadeId,
            ativo,
          })
          .select('*, cidade:cidades(*)')
          .single();

        if (error) throw error;
        toast.success('Rota cadastrada com sucesso!');
        setRotas((prev) => [...prev, data as Rota]);
      }

      setModalOpen(false);
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao salvar rota.');
    } finally {
      setLoading(false);
    }
  };

  const toggleAtivo = async (rota: Rota) => {
    try {
      const { error } = await supabase
        .from('rotas')
        .update({ ativo: !rota.ativo })
        .eq('id', rota.id);

      if (error) throw error;
      setRotas((prev) =>
        prev.map((r) => (r.id === rota.id ? { ...r, ativo: !r.ativo } : r))
      );
      toast.success(`Rota ${!rota.ativo ? 'ativada' : 'inativada'} com sucesso.`);
    } catch {
      toast.error('Erro ao alternar status da rota.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-bold text-gray-900">Rotas e Backbones ({rotas.length})</h2>
        <Button variant="primary" size="sm" onClick={handleOpenCreate} leftIcon={<Plus className="w-4 h-4" />}>
          Nova Rota
        </Button>
      </div>

      <Card className="border-[#D0D5DD] overflow-hidden p-0">
        <table className="min-w-full divide-y divide-gray-200 text-xs">
          <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[10px]">
            <tr>
              <th className="px-4 py-3 text-left">Código</th>
              <th className="px-4 py-3 text-left">Rota</th>
              <th className="px-4 py-3 text-left">Cidade Vinculada</th>
              <th className="px-4 py-3 text-center">Status</th>
              <th className="px-4 py-3 text-center">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 text-gray-700 bg-white">
            {rotas.map((r) => (
              <tr key={r.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-mono font-bold text-gray-700">{r.codigo || '-'}</td>
                <td className="px-4 py-3 font-semibold text-gray-900">{r.nome}</td>
                <td className="px-4 py-3">{r.cidade?.nome || '-'}</td>
                <td className="px-4 py-3 text-center">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      r.ativo ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {r.ativo ? 'Ativa' : 'Inativa'}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  <div className="flex items-center justify-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => handleOpenEdit(r)}
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className={`h-7 text-xs ${r.ativo ? 'text-red-600' : 'text-green-600'}`}
                      onClick={() => toggleAtivo(r)}
                      title={r.ativo ? 'Inativar' : 'Ativar'}
                    >
                      {r.ativo ? <X className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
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
        title={editingRota ? 'Editar Rota' : 'Cadastrar Nova Rota'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Código da Rota"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.toUpperCase())}
            placeholder="Ex: ROTA-SP-001"
          />
          <Input
            label="Nome da Rota"
            required
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex: Anel Central - Sé/Paulista"
          />
          <Select
            label="Cidade Vinculada"
            required
            value={cidadeId}
            onChange={(e) => setCidadeId(e.target.value)}
            options={cidades.map((c) => ({ value: c.id, label: `${c.nome} - ${c.uf}` }))}
          />
          <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={ativo}
              onChange={(e) => setAtivo(e.target.checked)}
              className="rounded border-gray-300 text-[#E2231A] focus:ring-[#E2231A]"
            />
            <span>Rota Ativa</span>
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
