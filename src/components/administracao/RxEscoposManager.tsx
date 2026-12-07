'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  RxRegional,
  RxUsuarioCidade,
  RxUsuarioRegional,
  RxUsuarioWhatsapp,
} from '@/types/rx-demandas';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { toast } from 'sonner';
import {
  MapPin,
  Users,
  MessageCircle,
  Plus,
  Trash2,
  Edit,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';

interface UserSummary {
  id: string;
  nome_completo: string;
  email: string;
  matricula: string;
  regional: string;
  perfil: string;
  status: string;
  telefone?: string | null;
}

interface CidadeSummary {
  id: string;
  nome: string;
  uf: string;
  ativo: boolean;
}

type AdminSubTab = 'regionais' | 'escopos' | 'whatsapp';

export function RxEscoposManager() {
  const [tab, setTab] = useState<AdminSubTab>('regionais');
  const [loading, setLoading] = useState(true);
  const [schemaReady, setSchemaReady] = useState(true);
  const [schemaMessage, setSchemaMessage] = useState<string | null>(null);

  const [regionais, setRegionais] = useState<RxRegional[]>([]);
  const [usuarioRegionais, setUsuarioRegionais] = useState<RxUsuarioRegional[]>([]);
  const [usuarioCidades, setUsuarioCidades] = useState<RxUsuarioCidade[]>([]);
  const [usuarioWhatsapp, setUsuarioWhatsapp] = useState<RxUsuarioWhatsapp[]>([]);
  const [usuarios, setUsuarios] = useState<UserSummary[]>([]);
  const [cidades, setCidades] = useState<CidadeSummary[]>([]);

  // Modal Regional
  const [regionalModalOpen, setRegionalModalOpen] = useState(false);
  const [editingRegional, setEditingRegional] = useState<RxRegional | null>(null);
  const [regCodigo, setRegCodigo] = useState('');
  const [regNome, setRegNome] = useState('');
  const [regUfs, setRegUfs] = useState('');
  const [regGrupos, setRegGrupos] = useState('');
  const [regWppJid, setRegWppJid] = useState('');
  const [regWppNome, setRegWppNome] = useState('');
  const [regAtivo, setRegAtivo] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form Vínculo Usuário <-> Regional
  const [vUserIdReg, setVUserIdReg] = useState('');
  const [vRegId, setVRegId] = useState('');

  // Form Vínculo Usuário <-> Cidade
  const [vUserIdCid, setVUserIdCid] = useState('');
  const [vCidSelectedId, setVCidSelectedId] = useState('');
  const [vCidManualNome, setVCidManualNome] = useState('');
  const [vCidManualUf, setVCidManualUf] = useState('');

  // Form Vínculo Usuário <-> WhatsApp
  const [vUserIdWpp, setVUserIdWpp] = useState('');
  const [vWppNumero, setVWppNumero] = useState('');
  const [vWppJid, setVWppJid] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/rx-escopos', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao carregar dados.');

      setSchemaReady(json.schemaReady !== false);
      setSchemaMessage(json.message || null);
      setRegionais(json.regionais || []);
      setUsuarioRegionais(json.usuarioRegionais || []);
      setUsuarioCidades(json.usuarioCidades || []);
      setUsuarioWhatsapp(json.usuarioWhatsapp || []);
      setUsuarios(json.usuarios || []);
      setCidades(json.cidades || []);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao carregar escopos RX.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openNewRegional = () => {
    setEditingRegional(null);
    setRegCodigo('');
    setRegNome('');
    setRegUfs('');
    setRegGrupos('');
    setRegWppJid('');
    setRegWppNome('');
    setRegAtivo(true);
    setRegionalModalOpen(true);
  };

  const openEditRegional = (r: RxRegional) => {
    setEditingRegional(r);
    setRegCodigo(r.codigo);
    setRegNome(r.nome);
    setRegUfs((r.ufs || []).join(', '));
    setRegGrupos((r.grupos_headend || []).join(', '));
    setRegWppJid(r.whatsapp_grupo_jid || '');
    setRegWppNome(r.whatsapp_grupo_nome || '');
    setRegAtivo(r.ativo);
    setRegionalModalOpen(true);
  };

  const handleSaveRegional = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/rx-escopos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert_regional',
          id: editingRegional?.id,
          codigo: regCodigo,
          nome: regNome,
          ufs: regUfs,
          grupos_headend: regGrupos,
          whatsapp_grupo_jid: regWppJid,
          whatsapp_grupo_nome: regWppNome,
          ativo: regAtivo,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao salvar regional.');
      toast.success('Regional salva com sucesso.');
      setRegionalModalOpen(false);
      await loadData();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddUsuarioRegional = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/rx-escopos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_usuario_regional',
          usuario_id: vUserIdReg,
          regional_id: vRegId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao vincular regional.');
      toast.success('Usuário vinculado à regional.');
      setVRegId('');
      await loadData();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddUsuarioCidade = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/rx-escopos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_usuario_cidade',
          usuario_id: vUserIdCid,
          cidade_id: vCidSelectedId || null,
          cidade_nome: vCidManualNome,
          uf: vCidManualUf,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao vincular cidade.');
      toast.success('Usuário vinculado à cidade.');
      setVCidSelectedId('');
      setVCidManualNome('');
      setVCidManualUf('');
      await loadData();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveUsuarioWhatsapp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/rx-escopos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert_usuario_whatsapp',
          usuario_id: vUserIdWpp,
          whatsapp_numero: vWppNumero,
          whatsapp_jid: vWppJid,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao vincular WhatsApp.');
      toast.success('WhatsApp vinculado ao usuário com sucesso.');
      setVWppNumero('');
      setVWppJid('');
      await loadData();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (type: string, id: string) => {
    try {
      const res = await fetch(
        `/api/admin/rx-escopos?type=${encodeURIComponent(type)}&id=${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao remover registro.');
      toast.success('Vínculo removido.');
      await loadData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const activeUsers = usuarios.filter((u) => u.status === 'ativo');

  return (
    <div className="space-y-4">
      {!schemaReady && (
        <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">Tabelas do módulo RX ainda não aplicadas no Supabase</p>
            <p>{schemaMessage}</p>
            <p className="font-mono text-[11px] bg-white/80 px-2 py-1 rounded border border-amber-200 inline-block">
              supabase/rx_tratativas_schema.sql → supabase/rx_tratativas_seed.sql
            </p>
          </div>
        </div>
      )}

      {/* Sub-abas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-md border border-gray-200 bg-white p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setTab('regionais')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
              tab === 'regionais'
                ? 'bg-[#E2231A] text-white'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            Regionais & Grupos WPP ({regionais.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('escopos')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
              tab === 'escopos'
                ? 'bg-[#E2231A] text-white'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Escopos de Solicitantes ({usuarioRegionais.length + usuarioCidades.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('whatsapp')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
              tab === 'whatsapp'
                ? 'bg-[#E2231A] text-white'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Usuários WhatsApp ({usuarioWhatsapp.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={loadData}
            isLoading={loading}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Atualizar
          </Button>
          {tab === 'regionais' && schemaReady && (
            <Button
              variant="primary"
              size="sm"
              onClick={openNewRegional}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Nova Regional
            </Button>
          )}
        </div>
      </div>

      {/* ABA 1: REGIONAIS */}
      {tab === 'regionais' && (
        <Card className="p-0 overflow-hidden border-[#D0D5DD]">
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-gray-200 text-xs">
              <thead className="bg-gray-50 text-gray-600 uppercase text-[10px] font-semibold">
                <tr>
                  <th className="px-4 py-3 text-left">Código</th>
                  <th className="px-4 py-3 text-left">Nome da Regional</th>
                  <th className="px-4 py-3 text-left">UFs</th>
                  <th className="px-4 py-3 text-left">Grupos Headend</th>
                  <th className="px-4 py-3 text-left">Grupo WhatsApp (JID)</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {regionais.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                      Nenhuma regional cadastrada.
                    </td>
                  </tr>
                ) : (
                  regionais.map((r) => (
                    <tr key={r.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-mono font-bold text-gray-900">
                        {r.codigo}
                      </td>
                      <td className="px-4 py-3 font-medium text-gray-900">{r.nome}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {(r.ufs || []).map((uf) => (
                            <Badge key={uf} variant="neutral" size="sm">
                              {uf}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {(r.grupos_headend || []).join(', ') || '—'}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-gray-600">
                        {r.whatsapp_grupo_jid ? (
                          <div>
                            <div>{r.whatsapp_grupo_nome || 'Grupo configurado'}</div>
                            <div className="text-[10px] text-gray-400">
                              {r.whatsapp_grupo_jid}
                            </div>
                          </div>
                        ) : (
                          <span className="text-gray-400 font-sans">Não vinculado</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Badge variant={r.ativo ? 'success' : 'neutral'} size="sm">
                          {r.ativo ? 'Ativa' : 'Inativa'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditRegional(r)}
                          leftIcon={<Edit className="w-3.5 h-3.5" />}
                        >
                          Editar
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* ABA 2: ESCOPOS DE SOLICITANTES (REGIONAIS E CIDADES) */}
      {tab === 'escopos' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Vínculo por Regional */}
          <Card className="border-[#D0D5DD] space-y-4">
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                Autorização por Regional (1 ou várias regionais)
              </h3>
              <p className="text-xs text-gray-500">
                Solicitantes vinculados a uma regional visualizam todas as demandas RX dessa regional.
              </p>
            </div>

            <form onSubmit={handleAddUsuarioRegional} className="space-y-3">
              <select
                value={vUserIdReg}
                onChange={(e) => setVUserIdReg(e.target.value)}
                required
                disabled={!schemaReady}
                className="w-full px-3 py-2 text-xs border border-gray-300 rounded-md bg-white"
              >
                <option value="">Selecione o usuário...</option>
                {activeUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nome_completo} ({u.perfil}) — {u.email}
                  </option>
                ))}
              </select>

              <div className="flex gap-2">
                <select
                  value={vRegId}
                  onChange={(e) => setVRegId(e.target.value)}
                  required
                  disabled={!schemaReady}
                  className="flex-1 px-3 py-2 text-xs border border-gray-300 rounded-md bg-white"
                >
                  <option value="">Selecione a regional...</option>
                  {regionais
                    .filter((r) => r.ativo)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.codigo} — {r.nome} ({(r.ufs || []).join('/')})
                      </option>
                    ))}
                </select>
                <Button type="submit" variant="primary" size="sm" isLoading={saving} disabled={!schemaReady}>
                  Vincular
                </Button>
              </div>
            </form>

            <div className="divide-y divide-gray-100 border border-gray-200 rounded-md overflow-hidden">
              {usuarioRegionais.length === 0 ? (
                <div className="p-4 text-center text-xs text-gray-500">
                  Nenhum vínculo usuário ↔ regional cadastrado.
                </div>
              ) : (
                usuarioRegionais.map((ur) => (
                  <div
                    key={ur.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 bg-white text-xs"
                  >
                    <div>
                      <span className="font-semibold text-gray-900">
                        {ur.usuario?.nome_completo || ur.usuario_id}
                      </span>{' '}
                      <Badge variant="info" size="sm" className="ml-1">
                        {ur.regional?.codigo || '—'}
                      </Badge>
                      <div className="text-[10px] text-gray-500">
                        {ur.usuario?.email} • {ur.regional?.nome}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete('usuario_regional', ur.id)}
                      className="p-1.5 text-gray-400 hover:text-red-600 rounded"
                      title="Remover vínculo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* Vínculo por Cidade */}
          <Card className="border-[#D0D5DD] space-y-4">
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                Autorização por Cidade Específica (1 ou várias cidades)
              </h3>
              <p className="text-xs text-gray-500">
                Permite conceder acesso granular a cidades específicas sem liberar toda a regional.
              </p>
            </div>

            <form onSubmit={handleAddUsuarioCidade} className="space-y-3">
              <select
                value={vUserIdCid}
                onChange={(e) => setVUserIdCid(e.target.value)}
                required
                disabled={!schemaReady}
                className="w-full px-3 py-2 text-xs border border-gray-300 rounded-md bg-white"
              >
                <option value="">Selecione o usuário...</option>
                {activeUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nome_completo} ({u.perfil}) — {u.email}
                  </option>
                ))}
              </select>

              <select
                value={vCidSelectedId}
                onChange={(e) => {
                  const id = e.target.value;
                  setVCidSelectedId(id);
                  const found = cidades.find((c) => c.id === id);
                  if (found) {
                    setVCidManualNome(found.nome);
                    setVCidManualUf(found.uf);
                  }
                }}
                disabled={!schemaReady}
                className="w-full px-3 py-2 text-xs border border-gray-300 rounded-md bg-white"
              >
                <option value="">Escolher cidade cadastrada (ou digite abaixo)...</option>
                {cidades.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome} - {c.uf}
                  </option>
                ))}
              </select>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={vCidManualNome}
                  onChange={(e) => setVCidManualNome(e.target.value)}
                  placeholder="Nome da cidade (ex: Niterói)"
                  required
                  disabled={!schemaReady}
                  className="flex-1 px-3 py-2 text-xs border border-gray-300 rounded-md"
                />
                <input
                  type="text"
                  value={vCidManualUf}
                  onChange={(e) => setVCidManualUf(e.target.value.toUpperCase().slice(0, 2))}
                  placeholder="UF"
                  maxLength={2}
                  required
                  disabled={!schemaReady}
                  className="w-16 px-2.5 py-2 text-xs border border-gray-300 rounded-md uppercase text-center"
                />
                <Button type="submit" variant="primary" size="sm" isLoading={saving} disabled={!schemaReady}>
                  Vincular
                </Button>
              </div>
            </form>

            <div className="divide-y divide-gray-100 border border-gray-200 rounded-md overflow-hidden">
              {usuarioCidades.length === 0 ? (
                <div className="p-4 text-center text-xs text-gray-500">
                  Nenhum vínculo usuário ↔ cidade cadastrado.
                </div>
              ) : (
                usuarioCidades.map((uc) => (
                  <div
                    key={uc.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 bg-white text-xs"
                  >
                    <div>
                      <span className="font-semibold text-gray-900">
                        {uc.usuario?.nome_completo || uc.usuario_id}
                      </span>{' '}
                      <Badge variant="neutral" size="sm" className="ml-1">
                        {uc.cidade_nome} ({uc.uf})
                      </Badge>
                      <div className="text-[10px] text-gray-500">{uc.usuario?.email}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete('usuario_cidade', uc.id)}
                      className="p-1.5 text-gray-400 hover:text-red-600 rounded"
                      title="Remover vínculo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {/* ABA 3: USUÁRIOS WHATSAPP */}
      {tab === 'whatsapp' && (
        <Card className="border-[#D0D5DD] space-y-4">
          <div>
            <h3 className="text-sm font-bold text-gray-900">
              Identificadores WhatsApp Autorizados para o Bot Interativo
            </h3>
            <p className="text-xs text-gray-500">
              Apenas colaboradores com vínculo ativo aqui (e autorizados na regional/cidade da demanda) poderão executar comandos via WhatsApp.
            </p>
          </div>

          <form
            onSubmit={handleSaveUsuarioWhatsapp}
            className="grid grid-cols-1 md:grid-cols-4 gap-3"
          >
            <select
              value={vUserIdWpp}
              onChange={(e) => {
                const uid = e.target.value;
                setVUserIdWpp(uid);
                const found = activeUsers.find((u) => u.id === uid);
                if (found?.telefone && !vWppNumero) {
                  setVWppNumero(found.telefone);
                }
              }}
              required
              disabled={!schemaReady}
              className="px-3 py-2 text-xs border border-gray-300 rounded-md bg-white"
            >
              <option value="">Selecione o usuário...</option>
              {activeUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome_completo} ({u.perfil})
                </option>
              ))}
            </select>

            <input
              type="text"
              value={vWppNumero}
              onChange={(e) => setVWppNumero(e.target.value)}
              placeholder="WhatsApp c/ DDD (ex: 5521999998888)"
              required
              disabled={!schemaReady}
              className="px-3 py-2 text-xs border border-gray-300 rounded-md"
            />

            <input
              type="text"
              value={vWppJid}
              onChange={(e) => setVWppJid(e.target.value)}
              placeholder="JID opcional (gerado auto se vazio)"
              disabled={!schemaReady}
              className="px-3 py-2 text-xs border border-gray-300 rounded-md font-mono"
            />

            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={saving}
              disabled={!schemaReady}
            >
              Salvar Vínculo WhatsApp
            </Button>
          </form>

          <div className="overflow-x-auto border border-gray-200 rounded-md">
            <table className="w-full divide-y divide-gray-200 text-xs">
              <thead className="bg-gray-50 text-gray-600 uppercase text-[10px] font-semibold">
                <tr>
                  <th className="px-4 py-2.5 text-left">Colaborador</th>
                  <th className="px-4 py-2.5 text-left">Perfil</th>
                  <th className="px-4 py-2.5 text-left">Número Normalizado</th>
                  <th className="px-4 py-2.5 text-left">WhatsApp JID</th>
                  <th className="px-4 py-2.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {usuarioWhatsapp.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                      Nenhum colaborador vinculado ao WhatsApp ainda.
                    </td>
                  </tr>
                ) : (
                  usuarioWhatsapp.map((w) => (
                    <tr key={w.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-gray-900">
                          {w.usuario?.nome_completo || w.usuario_id}
                        </div>
                        <div className="text-[10px] text-gray-500">{w.usuario?.email}</div>
                      </td>
                      <td className="px-4 py-2.5 uppercase text-[11px] font-medium text-gray-700">
                        {w.usuario?.perfil || '—'}
                      </td>
                      <td className="px-4 py-2.5 font-mono">{w.whatsapp_numero}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-gray-600">
                        {w.whatsapp_jid}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete('usuario_whatsapp', w.id)}
                          className="p-1.5 text-gray-400 hover:text-red-600 rounded"
                          title="Remover vínculo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Modal Criar/Editar Regional */}
      <Modal
        isOpen={regionalModalOpen}
        onClose={() => setRegionalModalOpen(false)}
        title={editingRegional ? `Editar Regional ${editingRegional.codigo}` : 'Cadastrar Nova Regional'}
        maxWidth="lg"
      >
        <form onSubmit={handleSaveRegional} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Código"
              required
              placeholder="Ex: RJ"
              value={regCodigo}
              onChange={(e) => setRegCodigo(e.target.value.toUpperCase())}
            />
            <div className="sm:col-span-2">
              <Input
                label="Nome da Regional"
                required
                placeholder="Ex: Regional Rio de Janeiro e ES"
                value={regNome}
                onChange={(e) => setRegNome(e.target.value)}
              />
            </div>
          </div>

          <Input
            label="UFs abrangidas (separadas por vírgula)"
            placeholder="Ex: RJ, ES"
            value={regUfs}
            onChange={(e) => setRegUfs(e.target.value.toUpperCase())}
          />

          <Input
            label="Grupos Headend associados (separados por vírgula)"
            placeholder="Ex: Grupo Rio e ES"
            value={regGrupos}
            onChange={(e) => setRegGrupos(e.target.value)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Nome do Grupo WhatsApp (Opcional)"
              placeholder="Ex: COP Rede x Fibra RJ"
              value={regWppNome}
              onChange={(e) => setRegWppNome(e.target.value)}
            />
            <Input
              label="JID do Grupo WhatsApp (Opcional)"
              placeholder="Ex: 120363000000000000@g.us"
              value={regWppJid}
              onChange={(e) => setRegWppJid(e.target.value)}
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={regAtivo}
              onChange={(e) => setRegAtivo(e.target.checked)}
              className="rounded border-gray-300 text-[#E2231A] focus:ring-[#E2231A]"
            />
            Regional ativa
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setRegionalModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              Salvar Regional
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
