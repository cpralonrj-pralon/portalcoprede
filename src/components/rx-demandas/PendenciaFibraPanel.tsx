'use client';

import React, { useState } from 'react';
import { RxDemanda, RxStatusPendenciaFibra } from '@/types/rx-demandas';
import { Button } from '@/components/ui/Button';
import { toast } from 'sonner';
import { Wrench, Save } from 'lucide-react';

interface PendenciaFibraPanelProps {
  demanda: RxDemanda;
  canResolveFinal: boolean;
  onSuccess: () => Promise<void>;
}

type PendenciaStatusOpt = Exclude<RxStatusPendenciaFibra, 'Sem Pendência'>;

export function PendenciaFibraPanel({
  demanda,
  canResolveFinal,
  onSuccess,
}: PendenciaFibraPanelProps) {
  const initialStatus: PendenciaStatusOpt =
    demanda.status_pendencia_fibra !== 'Sem Pendência'
      ? (demanda.status_pendencia_fibra as PendenciaStatusOpt)
      : 'Em Tratamento de Campo';

  const [statusPendencia, setStatusPendencia] =
    useState<PendenciaStatusOpt>(initialStatus);
  const [previsao, setPrevisao] = useState<string>(
    demanda.previsao_normalizacao
      ? new Date(demanda.previsao_normalizacao).toISOString().slice(0, 16)
      : ''
  );
  const [observacao, setObservacao] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (observacao.trim().length < 3) {
      toast.error('Informe a atualização da pendência (mínimo 3 caracteres).');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/rx-demandas/${demanda.id}/pendencia`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status_pendencia_fibra: statusPendencia,
          observacao: observacao.trim(),
          previsao_normalizacao: previsao || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Erro ao atualizar pendência.');
      }
      toast.success(`Pendência de HUB/HEADEND atualizada para "${statusPendencia}".`);
      setObservacao('');
      await onSuccess();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="p-4 rounded-lg bg-red-50/50 border border-red-200 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-900">
          <Wrench className="w-4 h-4 text-[#E2231A]" />
          Acompanhamento da Pendência de HUB/HEADEND
        </div>
        <span className="text-[11px] text-red-700 font-medium">
          Atual: {demanda.status_pendencia_fibra}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Status da Pendência
          </label>
          <select
            value={statusPendencia}
            onChange={(e) =>
              setStatusPendencia(e.target.value as PendenciaStatusOpt)
            }
            className="w-full px-2.5 py-2 text-xs border border-gray-300 rounded-md bg-white"
          >
            <option value="Pendência Aberta">Pendência Aberta</option>
            <option value="Em Tratamento de Campo">Em Tratamento de Campo</option>
            <option value="Aguardando Validação COP">
              Aguardando Validação COP (Reparo concluído)
            </option>
            {canResolveFinal && (
              <option value="Resolvida">Resolvida (Confirmado pelo COP)</option>
            )}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Previsão de Normalização (Opcional)
          </label>
          <input
            type="datetime-local"
            value={previsao}
            onChange={(e) => setPrevisao(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-md bg-white"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">
          Atualização do Tratamento de HUB/HEADEND <span className="text-[#E2231A]">*</span>
        </label>
        <textarea
          rows={2}
          required
          value={observacao}
          onChange={(e) => setObservacao(e.target.value)}
          placeholder="Ex: Equipe em campo realizando fusão na CEO-18, previsão de normalização em 1h..."
          className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 focus:border-[#E2231A] focus:outline-none"
        />
      </div>

      <div className="flex justify-end">
        <Button
          type="submit"
          variant="primary"
          size="sm"
          isLoading={saving}
          leftIcon={<Save className="w-3.5 h-3.5" />}
        >
          Atualizar Pendência
        </Button>
      </div>
    </form>
  );
}
