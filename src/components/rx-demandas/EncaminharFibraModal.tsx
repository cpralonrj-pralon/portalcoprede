'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Profile, SolicitacaoPrioridade } from '@/types/database';
import {
  MonitorRxNodeItem,
  RxDemandaAtivaRef,
  RxRegionalRef,
} from '@/lib/monitor-rx';
import { normalizeRxText } from '@/lib/rx-demandas/normalizacao';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { toast } from 'sonner';
import { Send, AlertTriangle, CheckCircle2, Radio } from 'lucide-react';

interface EncaminharFibraModalProps {
  isOpen: boolean;
  onClose: () => void;
  node: MonitorRxNodeItem | null;
  profile: Profile;
  regionais: RxRegionalRef[];
  onSuccess: (demandaAtiva: RxDemandaAtivaRef) => void;
}

export function EncaminharFibraModal({
  isOpen,
  onClose,
  node,
  profile,
  regionais,
  onSuccess,
}: EncaminharFibraModalProps) {
  const [regionalId, setRegionalId] = useState<string>('');
  const [regionalCodigoManual, setRegionalCodigoManual] = useState<string>('');
  const [incidenteSgo, setIncidenteSgo] = useState<string>('');
  const [prioridade, setPrioridade] = useState<SolicitacaoPrioridade>('Alta');
  const [motivo, setMotivo] = useState<string>('');
  const [observacao, setObservacao] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [dataHoraPreview, setDataHoraPreview] = useState<string>('');

  // Auto-resolve regional priorizando UF (ex.: RJ vs ES) e usando Grupo Headend como fallback
  const defaultRegional = useMemo(() => {
    if (!node || regionais.length === 0) return null;
    const ufNorm = normalizeRxText(node.estado);
    const grupoNorm = normalizeRxText(node.grupo);

    const byUf = regionais.find((r) =>
      (r.ufs || []).some((u) => normalizeRxText(u) === ufNorm)
    );
    if (byUf) return byUf;

    const byGrupo = regionais.find((r) =>
      (r.grupos_headend || []).some((g) => normalizeRxText(g) === grupoNorm)
    );
    return byGrupo || null;
  }, [node, regionais]);

  useEffect(() => {
    if (!isOpen || !node) return;

    setRegionalId(defaultRegional?.id || '');
    setRegionalCodigoManual(defaultRegional?.codigo || node.estado || '');
    setIncidenteSgo(node.sgoTickets[0]?.id || '');

    const hasSlaPerdido = node.sgoTickets.some((t) =>
      String(t.sla || '').toUpperCase().includes('PERDIDO')
    );
    setPrioridade(hasSlaPerdido ? 'Crítica' : 'Alta');

    setMotivo(
      `Suspeita de falha em HUB/HEADEND no node ${node.baseNode} (${node.portasOfflineCritico}/${node.totalPortasRx} portas RX 100% OFF, receptor CRÍTICO).`
    );
    setObservacao(node.acompanhamento?.observacao || '');
    setDataHoraPreview(
      new Date().toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    );
  }, [isOpen, node, defaultRegional]);

  if (!node) return null;

  const statusRxTexto = `${node.portasOfflineCritico}/${node.totalPortasRx} portas RX 100% OFF • Receptor CRÍTICO • Pior Potência: ${
    typeof node.piorPotencia === 'number' ? `${node.piorPotencia.toFixed(2)} dBm` : '—'
  }`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (motivo.trim().length < 5) {
      toast.error('Informe o motivo do encaminhamento (mínimo 5 caracteres).');
      return;
    }

    setSubmitting(true);
    try {
      const selectedReg = regionais.find((r) => r.id === regionalId);

      const res = await fetch('/api/rx-demandas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          node: node.baseNode,
          cidade: node.cidade,
          uf: node.estado,
          regional_id: selectedReg?.id || null,
          regional_codigo: selectedReg?.codigo || regionalCodigoManual || node.estado,
          grupo_headend: node.grupo,
          cluster: node.cluster,
          cmts_list: node.cmtsList,
          incidente_sgo: incidenteSgo.trim() || null,
          status_rx_snapshot: {
            total_portas_rx: node.totalPortasRx,
            portas_offline_critico: node.portasOfflineCritico,
            percentual_offline: node.percentualOffline,
            status_receptor: 'CRITICO',
            pior_potencia: node.piorPotencia,
            media_potencia: node.mediaPotencia,
            pior_delta: node.piorDelta,
            obs_resumo: node.obsResumo,
            ultima_coleta: node.ultimaColeta,
            sgo_tickets: node.sgoTickets.map((t) => ({
              id: t.id,
              status_sgo: t.status_sgo,
              sla: t.sla_label || t.sla,
              grupo: t.grupo,
              tempo_aberto: t.tempo_aberto,
            })),
          },
          prioridade,
          motivo_encaminhamento: motivo.trim(),
          observacao_cop: observacao.trim() || null,
        }),
      });

      const json = await res.json();

      if (res.status === 409) {
        toast.warning(json.error || 'Já existe demanda RX ativa para esta ocorrência.');
        if (json.existingDemanda) {
          onSuccess({
            id: json.existingDemanda.id,
            protocolo: json.existingDemanda.protocolo,
            node: node.baseNode,
            status_fluxo: json.existingDemanda.status_fluxo || 'Aguardando Solicitante',
            resultado_diagnostico: 'Pendente',
            status_pendencia_fibra: 'Sem Pendência',
            regional_codigo:
              json.existingDemanda.regional_codigo ||
              selectedReg?.codigo ||
              node.estado,
            encaminhado_em: new Date().toISOString(),
            solicitante_responsavel_nome: null,
          });
        }
        onClose();
        return;
      }

      if (!res.ok || !json.demanda) {
        throw new Error(json.error || 'Erro ao encaminhar demanda RX.');
      }

      const d = json.demanda;
      toast.success(
        `Demanda ${d.protocolo} encaminhada para análise de HUB/HEADEND (Regional ${d.regional_codigo})!`,
        { duration: 6000 }
      );

      onSuccess({
        id: d.id,
        protocolo: d.protocolo,
        node: d.node,
        status_fluxo: d.status_fluxo,
        resultado_diagnostico: d.resultado_diagnostico,
        status_pendencia_fibra: d.status_pendencia_fibra,
        regional_codigo: d.regional_codigo,
        encaminhado_em: d.encaminhado_em,
        solicitante_responsavel_nome: null,
      });

      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Falha ao encaminhar para análise de HUB/HEADEND.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Encaminhar Alarme RX para Análise de HUB/HEADEND"
      description="Gera protocolo RX único, envia para a fila regional do Solicitante e registra evento de notificação WhatsApp."
      maxWidth="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
        {/* Resumo automático do Node / Alarme RX */}
        <div className="p-3.5 rounded-lg bg-red-50/60 border border-red-200 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-[#E2231A]" />
              <span className="font-mono font-bold text-sm text-[#101828]">
                Node {node.baseNode}
              </span>
              <Badge variant="danger" size="sm">
                {node.portasOfflineCritico}/{node.totalPortasRx} • 100% OFF
              </Badge>
            </div>
            <span className="text-[11px] text-gray-600">{dataHoraPreview}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-gray-700">
            <div>
              <span className="text-gray-500">Cidade / UF:</span>{' '}
              <strong>
                {node.cidade} ({node.estado})
              </strong>
            </div>
            <div>
              <span className="text-gray-500">Encaminhado por:</span>{' '}
              <strong>{profile.nome_completo}</strong>
            </div>
            <div className="sm:col-span-2">
              <span className="text-gray-500">Status RX:</span>{' '}
              <strong className="text-red-700">{statusRxTexto}</strong>
            </div>
          </div>
        </div>

        {/* Regional, Incidente SGO e Prioridade */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Regional <span className="text-[#E2231A]">*</span>
            </label>
            {regionais.length > 0 ? (
              <select
                value={regionalId}
                onChange={(e) => {
                  const id = e.target.value;
                  setRegionalId(id);
                  const found = regionais.find((r) => r.id === id);
                  if (found) setRegionalCodigoManual(found.codigo);
                }}
                required
                className="w-full px-2.5 py-2 text-xs border border-gray-300 rounded-md bg-white focus:border-[#E2231A] focus:outline-none focus:ring-1 focus:ring-[#E2231A]"
              >
                <option value="">Selecione...</option>
                {regionais.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.codigo} — {r.nome}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={regionalCodigoManual}
                onChange={(e) => setRegionalCodigoManual(e.target.value.toUpperCase())}
                required
                placeholder="Ex: RJ"
                className="w-full px-2.5 py-2 text-xs border border-gray-300 rounded-md uppercase"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Incidente SGO Correlacionado
            </label>
            {node.sgoTickets.length > 1 ? (
              <select
                value={incidenteSgo}
                onChange={(e) => setIncidenteSgo(e.target.value)}
                className="w-full px-2.5 py-2 text-xs border border-gray-300 rounded-md bg-white font-mono"
              >
                {node.sgoTickets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.id} ({t.status_sgo || 'Ativo'})
                  </option>
                ))}
                <option value="">Sem incidente SGO</option>
              </select>
            ) : (
              <input
                type="text"
                value={incidenteSgo}
                onChange={(e) => setIncidenteSgo(e.target.value.toUpperCase())}
                placeholder="Sem SGO (Proativo)"
                className="w-full px-2.5 py-2 text-xs border border-gray-300 rounded-md font-mono"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Prioridade <span className="text-[#E2231A]">*</span>
            </label>
            <select
              value={prioridade}
              onChange={(e) => setPrioridade(e.target.value as SolicitacaoPrioridade)}
              required
              className="w-full px-2.5 py-2 text-xs border border-gray-300 rounded-md bg-white focus:border-[#E2231A] focus:outline-none focus:ring-1 focus:ring-[#E2231A]"
            >
              <option value="Crítica">Crítica</option>
              <option value="Alta">Alta</option>
              <option value="Média">Média</option>
              <option value="Baixa">Baixa</option>
            </select>
          </div>
        </div>

        {/* Motivo do encaminhamento */}
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Motivo do Encaminhamento <span className="text-[#E2231A]">*</span>
          </label>
          <textarea
            rows={2}
            required
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Descreva o motivo técnico para solicitação de análise de HUB/HEADEND..."
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs text-gray-900 focus:border-[#E2231A] focus:outline-none focus:ring-1 focus:ring-[#E2231A]"
          />
        </div>

        {/* Observação operacional complementar */}
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Observação Operacional Complementar (Opcional)
          </label>
          <textarea
            rows={3}
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            placeholder="Informe detalhes de OTDR, suspeita de trecho, histórico de quedas ou orientações para o Solicitante..."
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs text-gray-900 focus:border-[#E2231A] focus:outline-none focus:ring-1 focus:ring-[#E2231A]"
          />
        </div>

        <div className="p-2.5 rounded-md bg-blue-50 border border-blue-200 text-[11px] text-blue-800 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <span>
            Ao confirmar: será gerado um protocolo único <strong>RX-ANO-XXXXXX</strong>, a demanda entrará automaticamente na fila dos Solicitantes autorizados da regional/cidade, o evento será auditado e enfileirado para notificação WhatsApp.
          </span>
        </div>

        {regionais.length === 0 && (
          <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Nenhuma regional ativa carregada de <code>rx_regionais</code>. Certifique-se de ter executado os scripts SQL da Fase 2 no Supabase.
            </span>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
          <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={submitting}
            leftIcon={<Send className="w-3.5 h-3.5" />}
          >
            Confirmar Encaminhamento
          </Button>
        </div>
      </form>
    </Modal>
  );
}
