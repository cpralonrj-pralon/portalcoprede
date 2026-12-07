'use client';

import React, { useState } from 'react';
import { RxDemanda } from '@/types/rx-demandas';
import { Button } from '@/components/ui/Button';
import { toast } from 'sonner';
import {
  ShieldCheck,
  HelpCircle,
  CheckCircle2,
  Lock,
  XCircle,
} from 'lucide-react';

interface AcoesCopDemandaPanelProps {
  demanda: RxDemanda;
  onSuccess: () => Promise<void>;
}

type CopAcao =
  | 'SOLICITAR_INFORMACOES'
  | 'CONFIRMAR_RESOLUCAO'
  | 'ENCERRAR'
  | 'CANCELAR';

export function AcoesCopDemandaPanel({
  demanda,
  onSuccess,
}: AcoesCopDemandaPanelProps) {
  const [selectedAcao, setSelectedAcao] = useState<CopAcao | null>(null);
  const [observacao, setObservacao] = useState('');
  const [saving, setSaving] = useState(false);

  if (demanda.status_fluxo === 'Encerrada' || demanda.status_fluxo === 'Cancelada') {
    return null;
  }

  const execute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAcao) return;

    if (
      (selectedAcao === 'SOLICITAR_INFORMACOES' || selectedAcao === 'CANCELAR') &&
      observacao.trim().length < 5
    ) {
      toast.error('Informe a justificativa/observação (mínimo 5 caracteres).');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/rx-demandas/${demanda.id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: selectedAcao,
          observacao: observacao.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao executar ação do COP.');
      toast.success(`Demanda ${demanda.protocolo} atualizada com sucesso.`);
      setSelectedAcao(null);
      setObservacao('');
      await onSuccess();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-3.5 rounded-lg bg-gray-50 border border-gray-200 space-y-3">
      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-700">
        <ShieldCheck className="w-4 h-4 text-[#E2231A]" />
        Ações do Analista COP Rede
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={selectedAcao === 'SOLICITAR_INFORMACOES' ? 'primary' : 'secondary'}
          onClick={() => setSelectedAcao('SOLICITAR_INFORMACOES')}
          leftIcon={<HelpCircle className="w-3.5 h-3.5" />}
        >
          Solicitar Informações
        </Button>

        {demanda.resultado_diagnostico === 'Fibra Confirmada' &&
          demanda.status_pendencia_fibra !== 'Resolvida' && (
            <Button
              type="button"
              size="sm"
              variant={selectedAcao === 'CONFIRMAR_RESOLUCAO' ? 'primary' : 'secondary'}
              onClick={() => setSelectedAcao('CONFIRMAR_RESOLUCAO')}
              leftIcon={<CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
            >
              Confirmar Resolução da Pendência
            </Button>
          )}

        <Button
          type="button"
          size="sm"
          variant={selectedAcao === 'ENCERRAR' ? 'primary' : 'secondary'}
          onClick={() => setSelectedAcao('ENCERRAR')}
          leftIcon={<Lock className="w-3.5 h-3.5" />}
        >
          Encerrar Demanda
        </Button>

        <Button
          type="button"
          size="sm"
          variant={selectedAcao === 'CANCELAR' ? 'danger' : 'secondary'}
          onClick={() => setSelectedAcao('CANCELAR')}
          leftIcon={<XCircle className="w-3.5 h-3.5 text-red-600" />}
        >
          Cancelar
        </Button>
      </div>

      {selectedAcao && (
        <form onSubmit={execute} className="space-y-2 pt-2 border-t border-gray-200">
          <textarea
            rows={2}
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            required={
              selectedAcao === 'SOLICITAR_INFORMACOES' ||
              selectedAcao === 'CANCELAR'
            }
            placeholder={
              selectedAcao === 'SOLICITAR_INFORMACOES'
                ? 'Informe quais dados adicionais são necessários ao Solicitante...'
                : selectedAcao === 'CANCELAR'
                ? 'Informe o motivo do cancelamento...'
                : 'Observação de validação / encerramento (opcional)...'
            }
            className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 focus:border-[#E2231A] focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setSelectedAcao(null);
                setObservacao('');
              }}
            >
              Fechar
            </Button>
            <Button
              type="submit"
              variant={selectedAcao === 'CANCELAR' ? 'danger' : 'primary'}
              size="sm"
              isLoading={saving}
            >
              Confirmar Ação
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
