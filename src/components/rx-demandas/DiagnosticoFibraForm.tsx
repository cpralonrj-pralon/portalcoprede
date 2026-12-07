'use client';

import React, { useState } from 'react';
import { RxDemanda, RxResultadoDiagnostico } from '@/types/rx-demandas';
import { formatDiagnosticoLabel } from '@/components/rx-demandas/rx-badges';
import { Button } from '@/components/ui/Button';
import { toast } from 'sonner';
import {
  AlertOctagon,
  CheckCircle2,
  HelpCircle,
  Send,
  Paperclip,
  X,
} from 'lucide-react';

interface DiagnosticoFibraFormProps {
  demanda: RxDemanda;
  onSuccess: () => Promise<void>;
}

type ResultadoEscolha = Exclude<RxResultadoDiagnostico, 'Pendente'>;

export function DiagnosticoFibraForm({
  demanda,
  onSuccess,
}: DiagnosticoFibraFormProps) {
  const [resultado, setResultado] = useState<ResultadoEscolha>('Fibra Confirmada');
  const [diagnosticoTecnico, setDiagnosticoTecnico] = useState('');
  const [acoesRealizadas, setAcoesRealizadas] = useState('');
  const [observacao, setObservacao] = useState('');
  const [previsao, setPrevisao] = useState('');
  const [evidenciaFile, setEvidenciaFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (diagnosticoTecnico.trim().length < 5) {
      toast.error('O diagnóstico técnico é obrigatório (mínimo 5 caracteres).');
      return;
    }

    setSubmitting(true);
    try {
      // 1. Se houver evidência selecionada no formulário, enviar primeiro
      if (evidenciaFile) {
        const fd = new FormData();
        fd.append('file', evidenciaFile);
        const upRes = await fetch(`/api/rx-demandas/${demanda.id}/anexos`, {
          method: 'POST',
          body: fd,
        });
        const upJson = await upRes.json();
        if (!upRes.ok) {
          throw new Error(upJson.error || 'Falha ao enviar evidência.');
        }
      }

      // 2. Registrar o diagnóstico técnico e devolver ao COP
      const res = await fetch(`/api/rx-demandas/${demanda.id}/analise`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resultado_diagnostico: resultado,
          diagnostico_tecnico: diagnosticoTecnico.trim(),
          acoes_realizadas: acoesRealizadas.trim() || null,
          observacao_solicitante: observacao.trim() || null,
          previsao_normalizacao:
            resultado === 'Fibra Confirmada' && previsao ? previsao : null,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Erro ao registrar diagnóstico.');
      }

      toast.success(
        resultado === 'Fibra Confirmada'
          ? `Diagnóstico "${formatDiagnosticoLabel(resultado)}" devolvido ao COP! Pendência de HUB/HEADEND aberta em acompanhamento.`
          : `Diagnóstico "${formatDiagnosticoLabel(resultado)}" registrado e devolvido ao COP Rede!`,
        { duration: 5000 }
      );

      setDiagnosticoTecnico('');
      setAcoesRealizadas('');
      setObservacao('');
      setPrevisao('');
      setEvidenciaFile(null);

      await onSuccess();
    } catch (err: any) {
      toast.error(err.message || 'Falha ao enviar diagnóstico.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="p-4 rounded-lg bg-slate-50 border-2 border-[#E2231A]/30 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#101828]">
          Registrar Análise Técnica e Devolver ao COP Rede
        </h4>
        <span className="text-[11px] text-gray-500">
          Responsável:{' '}
          <strong>
            {demanda.solicitante_responsavel?.nome_completo || 'Você'}
          </strong>
        </span>
      </div>

      {/* Seleção dos 3 Resultados */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setResultado('Fibra Confirmada')}
          className={`p-2.5 rounded-md border text-left transition-all text-xs ${
            resultado === 'Fibra Confirmada'
              ? 'bg-red-600 text-white border-red-600 shadow-xs'
              : 'bg-white text-gray-700 border-gray-300 hover:border-red-300'
          }`}
        >
          <div className="flex items-center gap-1.5 font-bold">
            <AlertOctagon className="w-4 h-4 shrink-0" />
            1. HUB/HEADEND Confirmado
          </div>
          <div
            className={`text-[10px] mt-1 ${
              resultado === 'Fibra Confirmada' ? 'text-red-100' : 'text-gray-500'
            }`}
          >
            Devolve ao COP e abre pendência de HUB/HEADEND em acompanhamento.
          </div>
        </button>

        <button
          type="button"
          onClick={() => setResultado('Fibra Descartada')}
          className={`p-2.5 rounded-md border text-left transition-all text-xs ${
            resultado === 'Fibra Descartada'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
              : 'bg-white text-gray-700 border-gray-300 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center gap-1.5 font-bold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            2. HUB/HEADEND Descartado
          </div>
          <div
            className={`text-[10px] mt-1 ${
              resultado === 'Fibra Descartada' ? 'text-emerald-100' : 'text-gray-500'
            }`}
          >
            Devolve conclusão ao COP para prosseguir tratativa interna.
          </div>
        </button>

        <button
          type="button"
          onClick={() => setResultado('Análise Inconclusiva')}
          className={`p-2.5 rounded-md border text-left transition-all text-xs ${
            resultado === 'Análise Inconclusiva'
              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
              : 'bg-white text-gray-700 border-gray-300 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center gap-1.5 font-bold">
            <HelpCircle className="w-4 h-4 shrink-0" />
            3. Análise Inconclusiva
          </div>
          <div
            className={`text-[10px] mt-1 ${
              resultado === 'Análise Inconclusiva' ? 'text-amber-100' : 'text-gray-500'
            }`}
          >
            Devolve com justificativa e permite solicitar informações.
          </div>
        </button>
      </div>

      {/* Diagnóstico Técnico Obrigatório */}
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">
          Diagnóstico Técnico <span className="text-[#E2231A]">*</span>
        </label>
        <textarea
          rows={3}
          required
          value={diagnosticoTecnico}
          onChange={(e) => setDiagnosticoTecnico(e.target.value)}
          placeholder={
            resultado === 'Fibra Confirmada'
              ? 'Ex: Identificado rompimento de fibra a 1.450m do hub na medição OTDR (trecho Av. Brasil)...'
              : resultado === 'Fibra Descartada'
              ? 'Ex: Fibra aferida sem atenuação anômala até o node; falha descartada na planta óptica externa...'
              : 'Ex: Sem acesso à caixa de emenda / necessário confirmar porta óptica no Headend...'
          }
          className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 focus:border-[#E2231A] focus:outline-none focus:ring-1 focus:ring-[#E2231A]"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Ações Realizadas (Opcional)
          </label>
          <textarea
            rows={2}
            value={acoesRealizadas}
            onChange={(e) => setAcoesRealizadas(e.target.value)}
            placeholder="Ex: Teste OTDR, inspeção de rota, acionamento de equipe de fusão..."
            className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 focus:border-[#E2231A] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Observação Operacional (Opcional)
          </label>
          <textarea
            rows={2}
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            placeholder="Informações complementares para o Analista COP..."
            className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 focus:border-[#E2231A] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        {resultado === 'Fibra Confirmada' ? (
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Previsão de Normalização (Opcional)
            </label>
            <input
              type="datetime-local"
              value={previsao}
              onChange={(e) => setPrevisao(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-gray-300 rounded-md bg-white"
            />
          </div>
        ) : (
          <div />
        )}

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Anexar Evidência (Opcional)
          </label>
          {evidenciaFile ? (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-gray-300 bg-white text-xs">
              <span className="truncate font-medium text-gray-800">
                {evidenciaFile.name}
              </span>
              <button
                type="button"
                onClick={() => setEvidenciaFile(null)}
                className="text-gray-400 hover:text-red-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-gray-300 bg-white hover:bg-gray-50 text-xs font-medium text-gray-700 cursor-pointer w-full justify-center">
              <Paperclip className="w-3.5 h-3.5 text-gray-500" />
              Selecionar print / OTDR / PDF
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.xlsx,.csv,.txt"
                onChange={(e) => setEvidenciaFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          )}
        </div>
      </div>

      <div className="flex justify-end pt-2 border-t border-gray-200">
        <Button
          type="submit"
          variant="primary"
          size="sm"
          isLoading={submitting}
          leftIcon={<Send className="w-3.5 h-3.5" />}
        >
          Registrar Diagnóstico e Devolver ao COP
        </Button>
      </div>
    </form>
  );
}
