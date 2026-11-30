'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Profile, UserRole, UserStatus } from '@/types/database';
import { createClient } from '@/lib/supabase/client';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { formatDateTime } from '@/lib/utils';
import { toast } from 'sonner';
import {
  Search,
  CheckCircle,
  XCircle,
  Ban,
  Shield,
  UserCheck,
  Edit,
  Mail,
  Building,
} from 'lucide-react';

interface UsuariosManagerProps {
  initialUsers: Profile[];
  currentProfile: Profile;
}

export function UsuariosManager({ initialUsers, currentProfile }: UsuariosManagerProps) {
  const router = useRouter();
  const supabase = createClient();
  const [users, setUsers] = useState<Profile[]>(initialUsers);
  const [search, setSearch] = useState('');
  const [selectedRole, setSelectedRole] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');

  // Modal para editar perfil/cargo
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [newRole, setNewRole] = useState<UserRole>('solicitante');
  const [newStatus, setNewStatus] = useState<UserStatus>('ativo');
  const [loadingAction, setLoadingAction] = useState(false);

  const filteredUsers = users.filter((u) => {
    if (search) {
      const q = search.toLowerCase();
      const matchName = u.nome_completo.toLowerCase().includes(q);
      const matchEmail = u.email.toLowerCase().includes(q);
      const matchMatricula = u.matricula.toLowerCase().includes(q);
      if (!matchName && !matchEmail && !matchMatricula) return false;
    }
    if (selectedRole && u.perfil !== selectedRole) return false;
    if (selectedStatus && u.status !== selectedStatus) return false;
    return true;
  });

  const handleUpdateUserStatus = async (userId: string, status: UserStatus) => {
    setLoadingAction(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ status })
        .eq('id', userId);

      if (error) throw error;

      toast.success(`Status do usuário atualizado para ${status}.`);
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, status } : u))
      );
      router.refresh();
    } catch {
      toast.error('Erro ao atualizar status do usuário.');
    } finally {
      setLoadingAction(false);
    }
  };

  const handleSaveUserChanges = async () => {
    if (!editingUser) return;
    setLoadingAction(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          perfil: newRole,
          status: newStatus,
        })
        .eq('id', editingUser.id);

      if (error) throw error;

      toast.success('Perfil e status atualizados com sucesso!');
      setUsers((prev) =>
        prev.map((u) =>
          u.id === editingUser.id ? { ...u, perfil: newRole, status: newStatus } : u
        )
      );
      setEditingUser(null);
      router.refresh();
    } catch {
      toast.error('Erro ao atualizar usuário.');
    } finally {
      setLoadingAction(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 border-[#D0D5DD]">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            placeholder="Pesquisar por nome, e-mail ou matrícula..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftAddon={<Search className="w-4 h-4 text-gray-400" />}
          />

          <Select
            placeholder="Todos os Perfis"
            value={selectedRole}
            onChange={(e) => setSelectedRole(e.target.value)}
            options={[
              { value: 'solicitante', label: 'Solicitante' },
              { value: 'analista', label: 'Analista COP' },
              { value: 'administrador', label: 'Administrador' },
            ]}
          />

          <Select
            placeholder="Todos os Status"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            options={[
              { value: 'pendente', label: 'Pendente de Aprovação' },
              { value: 'ativo', label: 'Ativo' },
              { value: 'bloqueado', label: 'Bloqueado' },
              { value: 'rejeitado', label: 'Rejeitado' },
            ]}
          />
        </div>
      </Card>

      {/* Tabela de Usuários */}
      <Card className="border-[#D0D5DD] overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-xs">
            <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3 text-left">Colaborador</th>
                <th className="px-4 py-3 text-left">Matrícula / Área</th>
                <th className="px-4 py-3 text-left">Cidade / Regional</th>
                <th className="px-4 py-3 text-center">Perfil</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-left">Último Acesso</th>
                <th className="px-4 py-3 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 text-gray-700 bg-white">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-gray-500">
                    Nenhum usuário encontrado.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isPendente = u.status === 'pendente';
                  const isAtivo = u.status === 'ativo';

                  return (
                    <tr key={u.id} className="hover:bg-gray-50/80">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-gray-900">{u.nome_completo}</div>
                        <div className="text-[11px] text-gray-400">{u.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono font-medium">{u.matricula}</span>
                        <div className="text-[11px] text-gray-500">{u.area}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div>{u.cidade?.nome || '-'}</div>
                        <div className="text-[10px] text-gray-400">{u.regional}</div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            u.perfil === 'administrador'
                              ? 'bg-red-100 text-red-800'
                              : u.perfil === 'analista'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {u.perfil}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            u.status === 'ativo'
                              ? 'bg-green-100 text-green-800'
                              : u.status === 'pendente'
                              ? 'bg-amber-100 text-amber-800 animate-pulse'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-500">
                        {formatDateTime(u.ultimo_acesso)}
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          {isPendente && (
                            <>
                              <Button
                                variant="success"
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => handleUpdateUserStatus(u.id, 'ativo')}
                                title="Aprovar usuário"
                              >
                                <CheckCircle className="w-3.5 h-3.5 mr-1" /> Aprovar
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => handleUpdateUserStatus(u.id, 'rejeitado')}
                                title="Reprovar usuário"
                              >
                                <XCircle className="w-3.5 h-3.5 mr-1" /> Reprovar
                              </Button>
                            </>
                          )}

                          {!isPendente && isAtivo && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-red-600 hover:bg-red-50 text-[11px]"
                              onClick={() => handleUpdateUserStatus(u.id, 'bloqueado')}
                              title="Bloquear acesso"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </Button>
                          )}

                          {!isPendente && !isAtivo && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-green-600 hover:bg-green-50 text-[11px]"
                              onClick={() => handleUpdateUserStatus(u.id, 'ativo')}
                              title="Reativar acesso"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                            </Button>
                          )}

                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-gray-600 text-[11px]"
                            onClick={() => {
                              setEditingUser(u);
                              setNewRole(u.perfil);
                              setNewStatus(u.status);
                            }}
                            title="Editar perfil e permissões"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal Editar Usuário */}
      <Modal
        isOpen={!!editingUser}
        onClose={() => setEditingUser(null)}
        title="Gerenciar Permissões do Usuário"
        description={`Colaborador: ${editingUser?.nome_completo} (${editingUser?.email})`}
      >
        <div className="space-y-4">
          <Select
            label="Perfil de Acesso"
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as UserRole)}
            options={[
              { value: 'solicitante', label: 'Solicitante (Acesso básico)' },
              { value: 'analista', label: 'Analista COP (Tratamento de chamados)' },
              { value: 'administrador', label: 'Administrador (Acesso total)' },
            ]}
          />

          <Select
            label="Status da Conta"
            value={newStatus}
            onChange={(e) => setNewStatus(e.target.value as UserStatus)}
            options={[
              { value: 'ativo', label: 'Ativo' },
              { value: 'pendente', label: 'Pendente' },
              { value: 'bloqueado', label: 'Bloqueado' },
              { value: 'rejeitado', label: 'Rejeitado' },
            ]}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEditingUser(null)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              onClick={handleSaveUserChanges}
              isLoading={loadingAction}
            >
              Salvar Alterações
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
