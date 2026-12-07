'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  RxDemanda,
  RxDemandaAnexo,
  RxDemandaHistorico,
} from '@/types/rx-demandas';
import {
  formatDiagnosticoLabel,
  formatElapsedWaitTime,
  formatRxDateTime,
  getDiagnosticoBadgeVariant,
  getFluxoBadgeVariant,
  getPendenciaBadgeVariant,
  getPrioridadeBadgeVariant,
} from '@/components/rx-demandas/rx-badges';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DiagnosticoFibraForm } from '@/components/rx-demandas/DiagnosticoFibraForm';
import { PendenciaFibraPanel } from '@/components/rx-demandas/PendenciaFibraPanel';
import { AcoesCopDemandaPanel } from '@/components/rx-demandas/AcoesCopDemandaPanel';
import { toast } from 'sonner';
import {
  UserCheck,
  Radio,
  Paperclip,
  Download,
  Upload,
  MessageSquare,
  History,
  RefreshCw,
  Clock,
  FileText,
} from 'lucide-react';

export interface DemandaRxPermissions {
  canAssumir: boolean;
  canAnalisar: boolean;
  canAtualizarPendencia: boolean;
  canGerenciarCop: boolean;
}

interface DemandaRxDetalheModalProps {
  isOpen: boolean;
  onClose: () => void;
  demandaIdOrProtocolo: string | null;
  onUpdated?: (demanda: RxDemanda) => void;
  renderExtraActions?: (ctx: {
    demanda: RxDemanda;
    permissions: DemandaRxPermissions;
    reload: () => Promise<void>;
  }) => React.ReactNode;
}

export function DemandaRxDetalheModal({
  isOpen,
  onClose,
  demandaIdOrProtocolo,
  onUpdated,
  renderExtraActions,
}: DemandaRxDetalheModalProps) {
  const [loading, setLoading] = useState(false);
  const [demanda, setDemanda] = useState<RxDemanda | null>(null);
  const [historico, setHistorico] = useState<RxDemandaHistorico[]>([]);
  const [anexos, setAnexos] = useState<RxDemandaAnexo[]>([]);
  const [permissions, setPermissions] = useState<DemandaRxPermissions>({
    canAssumir: false,
    canAnalisar: false,
    canAtualizarPendencia: false,
    canGerenciarCop: false,
  });

  const [assuming, setAssuming] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [obsText, setObsText] = useState('');
  const [savingObs, setSavingObs] = useState(false);

  const loadDetalhes = useCallback(async () => {
    if (!demandaIdOrProtocolo) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/rx-demandas/${encodeURIComponent(demandaIdOrProtocolo)}`,
        { cache: 'no-store' }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Erro ao carregar demanda RX.');
      }
      setDemanda(json.demanda);
      setHistorico(json.historico || []);
      setAnexos(json.anexos || []);
      if (json.permissions) setPermissions(json.permissions);
      if (onUpdated && json.demanda) onUpdated(json.demanda);
    } catch (err: any) {
      toast.error(err.message || 'Falha ao carregar detalhes da demanda.');
    } finally {
      setLoading(false);
    }
  }, [demandaIdOrProtocolo, onUpdated]);

  useEffect(() => {
    if (isOpen && demandaIdOrProtocolo) {
      loadDetalhes();
    } else if (!isOpen) {
      setObsText('');
    }
  }, [isOpen, demandaIdOrProtocolo, loadDetalhes]);

  const handleAssumir = async () => {
    if (!demanda) return;
    setAssuming(true);
    try {
      const res = await fetch(`/api/rx-demandas/${demanda.id}/assumir`, {
        method: 'POST',
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Não foi possível assumir a demanda.');
      }
      toast.success(`Demanda ${demanda.protocolo} atribuída a você!`);
      await loadDetalhes();
    } catch (err: any) {
      toast.error(err.message);
      await loadDetalhes();
    } finally {
      setAssuming(false);
    }
  };

  const handleUploadAnexo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !demanda) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`/api/rx-demandas/${demanda.id}/anexos`, {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Erro ao anexar evidência.');
      }
      toast.success(`Evidência "${file.name}" anexada com sucesso.`);
      await loadDetalhes();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAddObservacao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!demanda || obsText.trim().length < 3) return;
    setSavingObs(true);
    try {
      const res = await fetch(`/api/rx-demandas/${demanda.id}/observacao`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ observacao: obsText.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Erro ao registrar observação.');
      }
      toast.success('Observação registrada no histórico.');
      setObsText('');
      await loadDetalhes();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSavingObs(false);
    }
  };

  const snap = demanda?.status_rx_snapshot || {};

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        demanda
          ? `${demanda.protocolo} — Node ${demanda.node}`
          : 'Carregando Demanda RX...'
      }
      description={
        demanda
          ? `${demanda.cidade} (${demanda.uf}) • Regional ${demanda.regional_codigo} • Encaminhada em ${formatRxDateTime(demanda.encaminhado_em)}`
          : undefined
      }
      maxWidth="2xl"
    >
      {loading && !demanda ? (
        <div className="py-12 text-center text-xs text-gray-500">
          <RefreshCw className="w-5 h-5 animate-spin text-[#E2231A] mx-auto mb-2" />
          Carregando detalhes da demanda RX...
        </div>
      ) : !demanda ? (
        <div className="py-10 text-center text-xs text-gray-500">
          Demanda não encontrada ou sem permissão de acesso.
        </div>
      ) : (
        <div className="space-y-4 max-h-[78vh] overflow-y-auto pr-1">
          {/* Barra de Status Separados + Botão Assumir */}
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div>
                <span className="text-[10px] uppercase text-gray-400 block">Fluxo</span>
                <Badge variant={getFluxoBadgeVariant(demanda.status_fluxo)} size="sm">
                  {demanda.status_fluxo}
                </Badge>
              </div>
              <div>
                <span className="text-[10px] uppercase text-gray-400 block">Diagnóstico</span>
                <Badge
                  variant={getDiagnosticoBadgeVariant(demanda.resultado_diagnostico)}
                  size="sm"
                >
                  {formatDiagnosticoLabel(demanda.resultado_diagnostico)}
                </Badge>
              </div>
              <div>
                <span className="text-[10px] uppercase text-gray-400 block">
                  Pendência HUB/HEADEND
                </span>
                <Badge
                  variant={getPendenciaBadgeVariant(demanda.status_pendencia_fibra)}
                  size="sm"
                >
                  {demanda.status_pendencia_fibra}
                </Badge>
              </div>
              <div>
                <span className="text-[10px] uppercase text-gray-400 block">Prioridade</span>
                <Badge variant={getPrioridadeBadgeVariant(demanda.prioridade)} size="sm">
                  {demanda.prioridade}
                </Badge>
              </div>
            </div>

            {permissions.canAssumir && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleAssumir}
                isLoading={assuming}
                leftIcon={<UserCheck className="w-4 h-4" />}
              >
                Assumir Demanda
              </Button>
            )}
          </div>

          {/* Informações Operacionais e Snapshot RX */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg border border-gray-200 bg-white space-y-1.5">
              <div className="text-[11px] font-bold uppercase text-gray-500 flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-[#E2231A]" />
                Dados do Encaminhamento
              </div>
              <div>
                <span className="text-gray-500">Encaminhado por:</span>{' '}
                <strong>{demanda.encaminhado_por?.nome_completo || '—'}</strong>
              </div>
              <div>
                <span className="text-gray-500">Responsável atual:</span>{' '}
                <strong>
                  {demanda.solicitante_responsavel?.nome_completo || 'Aguardando atribuição'}
                </strong>
              </div>
              <div>
                <span className="text-gray-500">Incidente SGO:</span>{' '}
                <span className="font-mono font-semibold text-blue-700">
                  {demanda.incidente_sgo || 'Sem SGO (Proativo)'}
                </span>
              </div>
              <div className="flex items-center gap-1 text-gray-600">
                <Clock className="w-3.5 h-3.5 text-gray-400" />
                Tempo desde encaminhamento:{' '}
                <strong>
                  {formatElapsedWaitTime(demanda.encaminhado_em, demanda.encerrado_em)}
                </strong>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-gray-200 bg-white space-y-1.5">
              <div className="text-[11px] font-bold uppercase text-gray-500">
                Snapshot Óptico RX (No Encaminhamento)
              </div>
              <div>
                <span className="text-gray-500">Portas RX:</span>{' '}
                <strong className="text-red-700">
                  {snap.portas_offline_critico ?? '—'}/{snap.total_portas_rx ?? '—'} (
                  {snap.percentual_offline ?? 100}% OFF • {snap.status_receptor || 'CRÍTICO'})
                </strong>
              </div>
              <div>
                <span className="text-gray-500">Potência / Média:</span>{' '}
                <span className="font-mono">
                  {typeof snap.pior_potencia === 'number'
                    ? `${snap.pior_potencia.toFixed(2)} dBm`
                    : '—'}{' '}
                  / Méd{' '}
                  {typeof snap.media_potencia === 'number'
                    ? `${snap.media_potencia.toFixed(2)} dBm`
                    : '—'}
                </span>
              </div>
              <div>
                <span className="text-gray-500">CMTS:</span>{' '}
                <span className="font-mono text-[11px]">
                  {(demanda.cmts_list || []).join(', ') || '—'}
                </span>
              </div>
              <div>
                <span className="text-gray-500">Ciclo da Ocorrência:</span>{' '}
                <span className="font-mono text-[11px] text-gray-600">
                  {demanda.ciclo_alarme}
                </span>
              </div>
            </div>
          </div>

          {/* Motivo e Observação do COP */}
          <div className="p-3 rounded-lg bg-amber-50/60 border border-amber-200 text-xs space-y-1">
            <div className="font-bold text-amber-900">Motivo do Encaminhamento:</div>
            <p className="text-gray-800 whitespace-pre-wrap">{demanda.motivo_encaminhamento}</p>
            {demanda.observacao_cop && (
              <div className="pt-1.5 mt-1.5 border-t border-amber-200/70">
                <span className="font-semibold text-amber-900">Observação COP: </span>
                <span className="text-gray-800 whitespace-pre-wrap">
                  {demanda.observacao_cop}
                </span>
              </div>
            )}
          </div>

          {/* Diagnóstico Técnico já registrado (se houver) */}
          {demanda.diagnostico_tecnico && (
            <div className="p-3.5 rounded-lg bg-blue-50/60 border border-blue-200 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-blue-900 uppercase text-[11px]">
                  Diagnóstico Técnico Registrado
                </span>
                <Badge
                  variant={getDiagnosticoBadgeVariant(demanda.resultado_diagnostico)}
                  size="sm"
                >
                  {demanda.resultado_diagnostico}
                </Badge>
              </div>
              <p className="text-gray-900 whitespace-pre-wrap">{demanda.diagnostico_tecnico}</p>
              {demanda.acoes_realizadas && (
                <div>
                  <span className="font-semibold text-gray-700">Ações realizadas: </span>
                  <span className="text-gray-800">{demanda.acoes_realizadas}</span>
                </div>
              )}
              {demanda.previsao_normalizacao && (
                <div>
                  <span className="font-semibold text-gray-700">
                    Previsão de normalização:{' '}
                  </span>
                  <strong>{formatRxDateTime(demanda.previsao_normalizacao)}</strong>
                </div>
              )}
            </div>
          )}

          {/* Formulário de Diagnóstico Técnico (quando assumida / em análise) */}
          {permissions.canAnalisar && (
            <DiagnosticoFibraForm demanda={demanda} onSuccess={loadDetalhes} />
          )}

          {/* Painel de Acompanhamento de Pendência de Fibra */}
          {permissions.canAtualizarPendencia && (
            <PendenciaFibraPanel
              demanda={demanda}
              canResolveFinal={permissions.canGerenciarCop}
              onSuccess={loadDetalhes}
            />
          )}

          {/* Ações gerenciais do Analista COP Rede */}
          {permissions.canGerenciarCop && (
            <AcoesCopDemandaPanel demanda={demanda} onSuccess={loadDetalhes} />
          )}

          {/* Slot extensível */}
          {renderExtraActions &&
            renderExtraActions({ demanda, permissions, reload: loadDetalhes })}

          {/* Evidências / Anexos */}
          <div className="p-3.5 rounded-lg border border-gray-200 bg-white space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-600 flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5" />
                Evidências e Anexos ({anexos.length})
              </span>
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-gray-300 bg-gray-50 hover:bg-gray-100 text-xs font-semibold text-gray-700 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#E2231A]" />
                {uploading ? 'Enviando...' : 'Anexar Evidência'}
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.xlsx,.csv,.txt"
                  disabled={uploading}
                  onChange={handleUploadAnexo}
                  className="hidden"
                />
              </label>
            </div>

            {anexos.length === 0 ? (
              <p className="text-xs text-gray-400">Nenhuma evidência anexada ainda.</p>
            ) : (
              <div className="space-y-1.5">
                {anexos.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-gray-50 border border-gray-200 text-xs"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <FileText className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      <span className="truncate font-medium text-gray-800">
                        {a.nome_arquivo}
                      </span>
                      <span className="text-[10px] text-gray-400 whitespace-nowrap">
                        ({(a.tamanho_bytes / 1024).toFixed(0)} KB)
                      </span>
                    </div>
                    {a.signed_url && (
                      <a
                        href={a.signed_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#E2231A] font-semibold hover:underline shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Baixar
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Registrar Observação */}
          <form
            onSubmit={handleAddObservacao}
            className="p-3.5 rounded-lg border border-gray-200 bg-white space-y-2"
          >
            <label className="text-xs font-bold uppercase tracking-wider text-gray-600 flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5" />
              Registrar Observação no Histórico
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={obsText}
                onChange={(e) => setObsText(e.target.value)}
                placeholder="Adicionar anotação técnica ou atualização operacional..."
                className="flex-1 px-3 py-2 text-xs border border-gray-300 rounded-md focus:border-[#E2231A] focus:outline-none focus:ring-1 focus:ring-[#E2231A]"
              />
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                isLoading={savingObs}
                disabled={obsText.trim().length < 3}
              >
                Registrar
              </Button>
            </div>
          </form>

          {/* Histórico Completo */}
          <div className="p-3.5 rounded-lg border border-gray-200 bg-white space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-gray-600 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" />
              Histórico e Auditoria ({historico.length})
            </div>
            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
              {historico.map((h) => (
                <div
                  key={h.id}
                  className="p-2 rounded bg-gray-50 border border-gray-200 text-[11px] space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge variant="neutral" size="sm" className="text-[10px] font-mono">
                        {h.tipo_evento}
                      </Badge>
                      <Badge
                        variant={h.origem === 'WHATSAPP' ? 'success' : 'info'}
                        size="sm"
                        className="text-[10px]"
                      >
                        {h.origem}
                      </Badge>
                      <span className="font-semibold text-gray-900">{h.usuario_nome}</span>
                      <span className="text-[10px] text-gray-400">({h.perfil})</span>
                    </div>
                    <span className="text-[10px] text-gray-400">
                      {formatRxDateTime(h.created_at)}
                    </span>
                  </div>
                  {h.observacao && (
                    <p className="text-gray-700 whitespace-pre-wrap">{h.observacao}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
