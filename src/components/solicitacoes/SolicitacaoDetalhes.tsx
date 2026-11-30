'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  Solicitacao,
  Profile,
  Comentario,
  Anexo,
  HistoricoSolicitacao,
  SolicitacaoStatus,
} from '@/types/database';
import {
  formatDateTime,
  calculateSLA,
  getStatusColor,
  getPriorityColor,
} from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Select } from '@/components/ui/Select';
import { toast } from 'sonner';
import {
  Clock,
  ArrowLeft,
  UserCheck,
  CheckCircle,
  XCircle,
  AlertTriangle,
  RotateCcw,
  MessageSquare,
  Paperclip,
  History,
  Shield,
  Send,
  Download,
  Lock,
  Eye,
  Building,
  MapPin,
  Cpu,
  Layers,
  Phone,
  FileText,
  HelpCircle,
  ExternalLink,
} from 'lucide-react';

interface SolicitacaoDetalhesProps {
  solicitacao: Solicitacao;
  profile: Profile;
  analistas: Profile[];
}

export function SolicitacaoDetalhes({
  solicitacao: initialSolicitacao,
  profile,
  analistas,
}: SolicitacaoDetalhesProps) {
  const router = useRouter();
  const supabase = createClient();
  const [solicitacao, setSolicitacao] = useState<Solicitacao>(initialSolicitacao);

  // Estados de comentários
  const [comentarios, setComentarios] = useState<Comentario[]>(solicitacao.comentarios || []);
  const [novoComentario, setNovoComentario] = useState('');
  const [isComentarioInterno, setIsComentarioInterno] = useState(false);
  const [enviandoComentario, setEnviandoComentario] = useState(false);

  // Estados de anexos
  const [anexos, setAnexos] = useState<Anexo[]>(solicitacao.anexos || []);
  const [uploadingAnexo, setUploadingAnexo] = useState(false);

  // Modais de ação operacional
  const [modalStatusOpen, setModalStatusOpen] = useState(false);
  const [novoStatus, setNovoStatus] = useState<SolicitacaoStatus>('Em Tratamento');
  const [statusObservacao, setStatusObservacao] = useState('');

  const [modalConcluirOpen, setModalConcluirOpen] = useState(false);
  const [solucaoTexto, setSolucaoTexto] = useState('');

  const [modalCancelarOpen, setModalCancelarOpen] = useState(false);
  const [motivoCancelamento, setMotivoCancelamento] = useState('');

  const [modalAtribuirOpen, setModalAtribuirOpen] = useState(false);
  const [novoResponsavelId, setNovoResponsavelId] = useState('');

  const [actionLoading, setActionLoading] = useState(false);

  const isStaff = profile.perfil === 'analista' || profile.perfil === 'administrador';
  const isAdmin = profile.perfil === 'administrador';
  const isSolicitante = profile.perfil === 'solicitante';
  const isOwnRequest = solicitacao.solicitante_id === profile.id;

  const sla = calculateSLA(solicitacao);
  const statusColor = getStatusColor(solicitacao.status);
  const priorityColor = getPriorityColor(solicitacao.prioridade);

  // Pode cancelar: Solicitante (somente se não tiver iniciado tratamento) ou Staff
  const podeCancelar =
    (isSolicitante && isOwnRequest && ['Nova', 'Aguardando Triagem'].includes(solicitacao.status)) ||
    (isStaff && !['Concluída', 'Cancelada'].includes(solicitacao.status));

  // Pode concluir: Staff e não concluída/cancelada
  const podeConcluir = isStaff && !['Concluída', 'Cancelada'].includes(solicitacao.status);

  // Pode reabrir: somente Administrador em concluídas/canceladas
  const podeReabrir = isAdmin && ['Concluída', 'Cancelada'].includes(solicitacao.status);

  // Assumir solicitação
  const handleAssumir = async () => {
    setActionLoading(true);
    try {
      const res = await fetch('/api/solicitacoes/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assumir',
          solicitacaoId: solicitacao.id,
          responsavelId: profile.id,
          currentStatus: solicitacao.status,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao assumir solicitação');

      toast.success('Você assumiu esta solicitação com sucesso.');
      setSolicitacao((prev) => ({
        ...prev,
        responsavel_id: profile.id,
        responsavel: profile,
        status: prev.status === 'Nova' ? 'Aguardando Triagem' : prev.status,
      }));
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao assumir solicitação.');
    } finally {
      setActionLoading(false);
    }
  };

  // Atribuir para analista
  const handleAtribuir = async () => {
    if (!novoResponsavelId) return;
    setActionLoading(true);
    try {
      const res = await fetch('/api/solicitacoes/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'atribuir',
          solicitacaoId: solicitacao.id,
          responsavelId: novoResponsavelId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao reatribuir solicitação');

      const resp = analistas.find((a) => a.id === novoResponsavelId);
      toast.success('Responsável atualizado com sucesso.');
      setSolicitacao((prev) => ({
        ...prev,
        responsavel_id: novoResponsavelId,
        responsavel: resp || null,
      }));
      setModalAtribuirOpen(false);
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao reatribuir solicitação.');
    } finally {
      setActionLoading(false);
    }
  };

  // Mudar Status Genérico
  const handleAlterarStatus = async () => {
    setActionLoading(true);
    try {
      const res = await fetch('/api/solicitacoes/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'alterar_status',
          solicitacaoId: solicitacao.id,
          novoStatus,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao alterar status');

      toast.success(`Status atualizado para ${novoStatus}.`);
      setSolicitacao((prev) => ({ ...prev, status: novoStatus }));
      setModalStatusOpen(false);
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao alterar status.');
    } finally {
      setActionLoading(false);
    }
  };

  // Concluir com solução
  const handleConcluir = async () => {
    if (!solucaoTexto.trim()) {
      toast.error('É obrigatório registrar a descrição da solução técnica para concluir.');
      return;
    }

    setActionLoading(true);
    try {
      const res = await fetch('/api/solicitacoes/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'concluir',
          solicitacaoId: solicitacao.id,
          solucao: solucaoTexto.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao concluir solicitação');

      toast.success('Solicitação concluída com sucesso!');
      setSolicitacao((prev) => ({
        ...prev,
        status: 'Concluída',
        solucao: solucaoTexto.trim(),
        concluido_em: new Date().toISOString(),
      }));
      setModalConcluirOpen(false);
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao concluir solicitação.');
    } finally {
      setActionLoading(false);
    }
  };

  // Cancelar solicitação
  const handleCancelar = async () => {
    if (!motivoCancelamento.trim()) {
      toast.error('Informe o motivo do cancelamento.');
      return;
    }

    setActionLoading(true);
    try {
      const res = await fetch('/api/solicitacoes/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'cancelar',
          solicitacaoId: solicitacao.id,
          motivo: motivoCancelamento.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao cancelar solicitação');

      toast.success('Solicitação cancelada com sucesso.');
      setSolicitacao((prev) => ({
        ...prev,
        status: 'Cancelada',
        motivo_cancelamento: motivoCancelamento.trim(),
        cancelado_em: new Date().toISOString(),
      }));
      setModalCancelarOpen(false);
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao cancelar solicitação.');
    } finally {
      setActionLoading(false);
    }
  };

  // Reabrir (Admin)
  const handleReabrir = async () => {
    setActionLoading(true);
    try {
      const res = await fetch('/api/solicitacoes/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reabrir',
          solicitacaoId: solicitacao.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao reabrir solicitação');

      toast.success('Solicitação reaberta com sucesso.');
      setSolicitacao((prev) => ({
        ...prev,
        status: 'Em Análise',
        concluido_em: null,
        cancelado_em: null,
      }));
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao reabrir solicitação.');
    } finally {
      setActionLoading(false);
    }
  };

  // Enviar novo comentário
  const handleEnviarComentario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoComentario.trim()) return;

    setEnviandoComentario(true);
    try {
      const res = await fetch('/api/solicitacoes/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'comentario',
          solicitacaoId: solicitacao.id,
          usuarioId: profile.id,
          comentario: novoComentario.trim(),
          interno: isStaff ? isComentarioInterno : false,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao registrar comentário');

      setComentarios((prev) => [...prev, json.data as Comentario]);
      setNovoComentario('');
      toast.success('Comentário registrado com sucesso.');
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao registrar comentário.');
    } finally {
      setEnviandoComentario(false);
    }
  };

  // Upload adicional de anexo
  const handleUploadAnexo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];

    if (file.size > 10 * 1024 * 1024) {
      toast.error('Arquivo excede 10 MB.');
      return;
    }

    setUploadingAnexo(true);
    try {
      const fd = new FormData();
      fd.append('solicitacaoId', solicitacao.id);
      fd.append('usuarioId', profile.id);
      fd.append('file', file);

      const res = await fetch('/api/solicitacoes/anexo', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao enviar anexo');

      setAnexos((prev) => [...prev, json.anexo as Anexo]);
      toast.success('Anexo incluído com sucesso.');
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao enviar anexo.');
    } finally {
      setUploadingAnexo(false);
    }
  };

  // Download seguro via URL assinada
  const handleDownloadAnexo = async (caminho: string, nomeArquivo: string) => {
    try {
      const { data, error } = await supabase.storage
        .from('solicitacoes-anexos')
        .createSignedUrl(caminho, 120); // 2 minutos de validade

      if (error || !data) {
        toast.error('Não foi possível gerar link assinado para download.');
        return;
      }

      window.open(data.signedUrl, '_blank');
    } catch {
      toast.error('Erro ao baixar arquivo.');
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Barra de Navegação e Topo */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <Link href="/portal/solicitacoes">
            <Button variant="secondary" size="sm" leftIcon={<ArrowLeft className="w-4 h-4" />}>
              Voltar
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold font-mono text-[#E2231A]">
                {solicitacao.protocolo}
              </h1>
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${statusColor.bg} ${statusColor.text} ${statusColor.border}`}
              >
                {solicitacao.status}
              </span>
            </div>
            <p className="text-xs text-gray-500">
              Aberta em {formatDateTime(solicitacao.created_at)} por{' '}
              <span className="font-semibold text-gray-800">
                {solicitacao.solicitante?.nome_completo || 'Colaborador'}
              </span>
            </p>
          </div>
        </div>

        {/* Botões de Ação Operacional */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Assumir atividade */}
          {isStaff && solicitacao.responsavel_id !== profile.id && !['Concluída', 'Cancelada'].includes(solicitacao.status) && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleAssumir}
              isLoading={actionLoading}
              leftIcon={<UserCheck className="w-4 h-4" />}
            >
              Assumir Solicitação
            </Button>
          )}

          {/* Atribuir a outro */}
          {isAdmin && !['Concluída', 'Cancelada'].includes(solicitacao.status) && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setModalAtribuirOpen(true)}
              leftIcon={<Layers className="w-4 h-4" />}
            >
              Reatribuir
            </Button>
          )}

          {/* Mudar Status */}
          {isStaff && !['Concluída', 'Cancelada'].includes(solicitacao.status) && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setModalStatusOpen(true)}
              leftIcon={<RotateCcw className="w-4 h-4" />}
            >
              Alterar Status
            </Button>
          )}

          {/* Concluir */}
          {podeConcluir && (
            <Button
              variant="success"
              size="sm"
              onClick={() => setModalConcluirOpen(true)}
              leftIcon={<CheckCircle className="w-4 h-4" />}
            >
              Concluir com Solução
            </Button>
          )}

          {/* Cancelar */}
          {podeCancelar && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => setModalCancelarOpen(true)}
              leftIcon={<XCircle className="w-4 h-4" />}
            >
              Cancelar
            </Button>
          )}

          {/* Reabrir (Admin) */}
          {podeReabrir && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleReabrir}
              isLoading={actionLoading}
              leftIcon={<RotateCcw className="w-4 h-4" />}
            >
              Reabrir Solicitação
            </Button>
          )}
        </div>
      </div>

      {/* Grid Principal: Detalhes + Barra Lateral SLA */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Coluna Principal (2/3) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Card 1: Resumo e Dados Operacionais */}
          <Card className="border-[#D0D5DD]">
            <CardHeader className="pb-3 mb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#E2231A]" />
                Dados Operacionais da Rede
              </CardTitle>
            </CardHeader>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-2.5 rounded-md bg-gray-50 border border-gray-100">
                <span className="text-gray-400 block uppercase text-[10px] font-semibold">Cidade</span>
                <span className="font-bold text-gray-900 text-sm">{solicitacao.cidade?.nome || '-'}</span>
                <span className="text-gray-500 text-[10px] block">{solicitacao.cidade?.uf}</span>
              </div>

              <div className="p-2.5 rounded-md bg-gray-50 border border-gray-100">
                <span className="text-gray-400 block uppercase text-[10px] font-semibold">Node</span>
                <span className="font-bold text-[#E2231A] text-sm">{solicitacao.node}</span>
              </div>

              <div className="p-2.5 rounded-md bg-gray-50 border border-gray-100">
                <span className="text-gray-400 block uppercase text-[10px] font-semibold">Metragem</span>
                <span className="font-bold text-gray-900 text-sm">{solicitacao.metragem} m</span>
              </div>

              <div className="p-2.5 rounded-md bg-gray-50 border border-gray-100 sm:col-span-2">
                <span className="text-gray-400 block uppercase text-[10px] font-semibold">Rota</span>
                <span className="font-semibold text-gray-900">{solicitacao.rota?.nome || '-'}</span>
                {solicitacao.rota?.codigo && (
                  <span className="text-gray-400 text-[10px] block font-mono">
                    Código: {solicitacao.rota.codigo}
                  </span>
                )}
              </div>

              <div className="p-2.5 rounded-md bg-gray-50 border border-gray-100">
                <span className="text-gray-400 block uppercase text-[10px] font-semibold">Impacto</span>
                {solicitacao.impacto === 'Com Impacto' ? (
                  <span className="font-bold text-red-600 block">
                    COM IMPACTO ({solicitacao.clientes_impactados} clientes)
                  </span>
                ) : (
                  <span className="font-semibold text-gray-600 block">Sem Impacto</span>
                )}
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-gray-100">
              <span className="text-gray-400 block uppercase text-[10px] font-semibold mb-1">
                Problema Identificado
              </span>
              <p className="text-sm font-semibold text-gray-900">
                {solicitacao.tipo_problema?.nome}
              </p>
              {solicitacao.problema_outro && (
                <p className="text-xs text-gray-600 mt-1 italic bg-amber-50 p-2 rounded border border-amber-200">
                  Especificação: {solicitacao.problema_outro}
                </p>
              )}
            </div>

            <div className="mt-4 pt-4 border-t border-gray-100">
              <span className="text-gray-400 block uppercase text-[10px] font-semibold mb-1">
                Descrição Detalhada da Ocorrência
              </span>
              <p className="text-xs sm:text-sm text-gray-800 bg-gray-50/80 p-3 rounded-md border border-gray-200 whitespace-pre-wrap leading-relaxed">
                {solicitacao.descricao}
              </p>
            </div>

            {/* Solução registrada (quando houver) */}
            {solicitacao.solucao && (
              <div className="mt-4 pt-4 border-t border-gray-100">
                <div className="p-3 bg-green-50 rounded-md border border-green-200">
                  <span className="text-green-800 block uppercase text-[10px] font-bold mb-1 flex items-center gap-1">
                    <CheckCircle className="w-3.5 h-3.5" />
                    Solução Técnica Aplicada
                  </span>
                  <p className="text-xs sm:text-sm text-green-900 whitespace-pre-wrap">
                    {solicitacao.solucao}
                  </p>
                  {solicitacao.concluido_em && (
                    <span className="text-[10px] text-green-700 block mt-2">
                      Concluído em: {formatDateTime(solicitacao.concluido_em)}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Motivo de Cancelamento ou Rejeição */}
            {solicitacao.motivo_cancelamento && (
              <div className="mt-4 pt-4 border-t border-gray-100">
                <div className="p-3 bg-gray-100 rounded-md border border-gray-300 text-xs">
                  <span className="text-gray-700 block font-bold mb-1">Motivo do Cancelamento:</span>
                  <p className="text-gray-800">{solicitacao.motivo_cancelamento}</p>
                </div>
              </div>
            )}
          </Card>

          {/* Card 2: Anexos e Evidências */}
          <Card className="border-[#D0D5DD]">
            <CardHeader className="pb-3 mb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <Paperclip className="w-4 h-4 text-[#E2231A]" />
                Anexos ({anexos.length})
              </CardTitle>
            </CardHeader>

            {anexos.length === 0 ? (
              <p className="text-xs text-gray-500 py-3 text-center">
                Nenhum arquivo anexado a esta solicitação.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {anexos.map((anexo) => (
                  <div
                    key={anexo.id}
                    className="flex items-center justify-between p-3 rounded-md border border-gray-200 bg-white hover:bg-gray-50 transition-colors text-xs"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <FileText className="w-4 h-4 text-gray-400 shrink-0" />
                      <div className="truncate">
                        <span className="font-semibold text-gray-800 block truncate">
                          {anexo.nome_arquivo}
                        </span>
                        <span className="text-[10px] text-gray-400">
                          {(anexo.tamanho_bytes / 1024).toFixed(1)} KB • {formatDateTime(anexo.created_at)}
                        </span>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDownloadAnexo(anexo.caminho_arquivo, anexo.nome_arquivo)}
                      className="h-8 w-8 p-0"
                      title="Download seguro"
                    >
                      <Download className="w-4 h-4 text-blue-600" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {/* Inclusão de novo anexo */}
            {!['Concluída', 'Cancelada'].includes(solicitacao.status) && (
              <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-end">
                <label className="cursor-pointer">
                  <input
                    type="file"
                    className="hidden"
                    onChange={handleUploadAnexo}
                    disabled={uploadingAnexo}
                  />
                  <span className="inline-flex items-center px-3 py-1.5 border border-gray-300 rounded-md text-xs font-medium text-gray-700 bg-white hover:bg-gray-50">
                    <Paperclip className="w-3.5 h-3.5 mr-1" />
                    {uploadingAnexo ? 'Enviando anexo...' : 'Adicionar Anexo'}
                  </span>
                </label>
              </div>
            )}
          </Card>

          {/* Card 3: Comentários e Histórico de Interações */}
          <Card className="border-[#D0D5DD]">
            <CardHeader className="pb-3 mb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#E2231A]" />
                Comentários e Interações ({comentarios.length})
              </CardTitle>
            </CardHeader>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {comentarios.length === 0 ? (
                <p className="text-xs text-gray-500 py-4 text-center">
                  Nenhum comentário registrado ainda.
                </p>
              ) : (
                comentarios.map((c) => {
                  const isInterno = c.interno;
                  return (
                    <div
                      key={c.id}
                      className={`p-3.5 rounded-lg border text-xs leading-relaxed ${
                        isInterno
                          ? 'bg-amber-50/70 border-amber-300 text-amber-950'
                          : 'bg-white border-gray-200 text-gray-800'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-gray-100">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-gray-900">
                            {c.usuario?.nome_completo || 'Colaborador'}
                          </span>
                          {isInterno && (
                            <span className="inline-flex items-center gap-1 bg-amber-200 text-amber-800 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase">
                              <Lock className="w-2.5 h-2.5" /> Comentário Interno COP
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400">
                          {formatDateTime(c.created_at)}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap">{c.comentario}</p>
                    </div>
                  );
                })
              )}
            </div>

            {/* Formulário de Novo Comentário */}
            {!['Concluída', 'Cancelada'].includes(solicitacao.status) && (
              <form onSubmit={handleEnviarComentario} className="mt-4 pt-4 border-t border-gray-100 space-y-3">
                <Textarea
                  rows={2}
                  placeholder="Escreva um comentário ou atualização sobre esta demanda..."
                  value={novoComentario}
                  onChange={(e) => setNovoComentario(e.target.value)}
                />

                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                  {/* Toggle para comentário interno (Somente Staff) */}
                  {isStaff ? (
                    <label className="flex items-center gap-2 text-xs text-amber-900 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={isComentarioInterno}
                        onChange={(e) => setIsComentarioInterno(e.target.checked)}
                        className="rounded border-amber-400 text-[#E2231A] focus:ring-[#E2231A]"
                      />
                      <span className="flex items-center gap-1">
                        <Lock className="w-3 h-3 text-amber-600" />
                        Comentário Interno (Visível apenas para equipe COP Rede)
                      </span>
                    </label>
                  ) : <div />}

                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={enviandoComentario}
                    leftIcon={<Send className="w-3.5 h-3.5" />}
                  >
                    Publicar Comentário
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>

        {/* Coluna Lateral (1/3): SLA, Responsável e Histórico */}
        <div className="space-y-6">
          {/* Card SLA */}
          <Card className="border-[#D0D5DD]">
            <CardHeader className="pb-3 mb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#E2231A]" />
                Controle de SLA
              </CardTitle>
            </CardHeader>

            <div className="space-y-4 text-xs">
              <div>
                <span className="text-gray-400 block text-[10px] uppercase font-semibold">
                  Situação Atual
                </span>
                <div className="mt-1 flex items-center justify-between">
                  <span
                    className={`inline-flex items-center px-2 py-1 rounded text-xs font-bold ${sla.badgeBg} ${sla.badgeText}`}
                  >
                    {sla.label}
                  </span>
                  <span className="font-mono text-gray-500 font-bold">
                    {sla.percentualConsumido}% consumido
                  </span>
                </div>
              </div>

              {/* Barra de Progresso do SLA */}
              <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
                <div
                  className={`h-2 transition-all duration-500 ${
                    sla.percentualConsumido > 100
                      ? 'bg-red-600'
                      : sla.percentualConsumido >= 80
                      ? 'bg-amber-500'
                      : 'bg-green-600'
                  }`}
                  style={{ width: `${Math.min(100, sla.percentualConsumido)}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-100">
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase">Tempo Aberto</span>
                  <span className="font-semibold text-gray-800">{sla.tempoDecorrido}</span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase">Tempo Restante</span>
                  <span className={`font-semibold ${sla.colorClass}`}>{sla.tempoRestante}</span>
                </div>
              </div>

              <div className="pt-2 border-t border-gray-100">
                <span className="text-gray-400 block text-[10px] uppercase">Prazo Limite SLA</span>
                <span className="font-mono font-medium text-gray-800">
                  {formatDateTime(solicitacao.prazo_sla)}
                </span>
              </div>
            </div>
          </Card>

          {/* Card Responsável e Solicitante */}
          <Card className="border-[#D0D5DD]">
            <CardHeader className="pb-3 mb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <Building className="w-4 h-4 text-[#E2231A]" />
                Envolvidos
              </CardTitle>
            </CardHeader>

            <div className="space-y-4 text-xs">
              <div>
                <span className="text-gray-400 block text-[10px] uppercase font-semibold">
                  Analista Responsável
                </span>
                {solicitacao.responsavel ? (
                  <div className="mt-1">
                    <span className="font-bold text-gray-900 text-sm block">
                      {solicitacao.responsavel.nome_completo}
                    </span>
                    <span className="text-gray-500 text-[11px] block">
                      {solicitacao.responsavel.email}
                    </span>
                  </div>
                ) : (
                  <span className="text-amber-600 font-semibold italic mt-1 block">
                    Aguardando atribuição pela equipe COP
                  </span>
                )}
              </div>

              <div className="pt-3 border-t border-gray-100">
                <span className="text-gray-400 block text-[10px] uppercase font-semibold">
                  Solicitante
                </span>
                <span className="font-bold text-gray-900 block mt-1">
                  {solicitacao.solicitante?.nome_completo}
                </span>
                <span className="text-gray-500 block text-[11px]">
                  Área: {solicitacao.solicitante?.area} • {solicitacao.solicitante?.regional}
                </span>
                {solicitacao.contato && (
                  <span className="text-gray-600 block text-[11px] mt-1 font-mono">
                    <Phone className="w-3 h-3 inline mr-1 text-gray-400" />
                    {solicitacao.contato}
                  </span>
                )}
              </div>
            </div>
          </Card>

          {/* Card Linha do Tempo / Histórico de Auditoria */}
          <Card className="border-[#D0D5DD]">
            <CardHeader className="pb-3 mb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <History className="w-4 h-4 text-[#E2231A]" />
                Linha do Tempo
              </CardTitle>
            </CardHeader>

            <div className="relative pl-4 space-y-4 border-l-2 border-gray-200 text-xs">
              {(solicitacao.historico || []).length === 0 ? (
                <p className="text-gray-400 italic">Nenhum evento registrado.</p>
              ) : (
                solicitacao.historico?.map((h) => (
                  <div key={h.id} className="relative">
                    <div className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-[#E2231A] ring-4 ring-white" />
                    <div>
                      <span className="font-bold text-gray-900 block">{h.acao}</span>
                      <span className="text-[10px] text-gray-400 block">
                        {formatDateTime(h.created_at)}
                      </span>
                      {h.status_anterior && h.status_novo && (
                        <div className="mt-1 text-[11px] text-gray-600">
                          De <span className="font-medium text-gray-700">{h.status_anterior}</span> para{' '}
                          <span className="font-bold text-gray-900">{h.status_novo}</span>
                        </div>
                      )}
                      {h.observacao && (
                        <p className="text-[11px] text-gray-500 mt-1 italic">{h.observacao}</p>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Modal Concluir */}
      <Modal
        isOpen={modalConcluirOpen}
        onClose={() => setModalConcluirOpen(false)}
        title="Conclusão da Solicitação"
        description="Registre a solução técnica aplicada para encerrar o protocolo operacional."
      >
        <div className="space-y-4">
          <Textarea
            label="Descrição da Solução Técnica"
            required
            rows={4}
            placeholder="Descreva a fusão realizada, atenuação final aferida (dBm), caixas de emenda trocadas e retorno da rota..."
            value={solucaoTexto}
            onChange={(e) => setSolucaoTexto(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalConcluirOpen(false)}>
              Voltar
            </Button>
            <Button
              variant="success"
              onClick={handleConcluir}
              isLoading={actionLoading}
              leftIcon={<CheckCircle className="w-4 h-4" />}
            >
              Confirmar Conclusão
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Cancelar */}
      <Modal
        isOpen={modalCancelarOpen}
        onClose={() => setModalCancelarOpen(false)}
        title="Cancelar Solicitação"
        description="Informe obrigatoriamente a justificativa para o cancelamento."
      >
        <div className="space-y-4">
          <Textarea
            label="Justificativa do Cancelamento"
            required
            rows={3}
            placeholder="Informe o motivo pelo qual esta demanda está sendo cancelada..."
            value={motivoCancelamento}
            onChange={(e) => setMotivoCancelamento(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalCancelarOpen(false)}>
              Voltar
            </Button>
            <Button
              variant="danger"
              onClick={handleCancelar}
              isLoading={actionLoading}
              leftIcon={<XCircle className="w-4 h-4" />}
            >
              Confirmar Cancelamento
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Alterar Status */}
      <Modal
        isOpen={modalStatusOpen}
        onClose={() => setModalStatusOpen(false)}
        title="Alterar Status da Demanda"
        description="Defina o novo estágio de tratamento da solicitação."
      >
        <div className="space-y-4">
          <Select
            label="Novo Status"
            value={novoStatus}
            onChange={(e) => setNovoStatus(e.target.value as SolicitacaoStatus)}
            options={[
              { value: 'Aguardando Triagem', label: 'Aguardando Triagem' },
              { value: 'Em Análise', label: 'Em Análise' },
              { value: 'Em Tratamento', label: 'Em Tratamento' },
              { value: 'Aguardando Informação', label: 'Aguardando Informação' },
              { value: 'Encaminhada', label: 'Encaminhada' },
              { value: 'Duplicada', label: 'Duplicada' },
              { value: 'Rejeitada', label: 'Rejeitada' },
            ]}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalStatusOpen(false)}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={handleAlterarStatus} isLoading={actionLoading}>
              Atualizar Status
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Atribuir Analista */}
      <Modal
        isOpen={modalAtribuirOpen}
        onClose={() => setModalAtribuirOpen(false)}
        title="Reatribuir Solicitação"
        description="Selecione o analista COP que ficará responsável pelo atendimento."
      >
        <div className="space-y-4">
          <Select
            label="Analista Técnico"
            value={novoResponsavelId}
            onChange={(e) => setNovoResponsavelId(e.target.value)}
            options={analistas.map((a) => ({
              value: a.id,
              label: `${a.nome_completo} (${a.email})`,
            }))}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalAtribuirOpen(false)}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={handleAtribuir} isLoading={actionLoading}>
              Salvar Atribuição
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
