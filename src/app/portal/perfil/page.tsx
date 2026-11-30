'use client';

import React, { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Profile } from '@/types/database';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { toast } from 'sonner';
import { User, Shield, Lock, CheckCircle, Phone, Building } from 'lucide-react';

export default function PerfilPage() {
  const supabase = createClient();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  // Form profile
  const [nomeCompleto, setNomeCompleto] = useState('');
  const [matricula, setMatricula] = useState('');
  const [area, setArea] = useState('');
  const [regional, setRegional] = useState('');
  const [telefone, setTelefone] = useState('');

  // Form password
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');

  useEffect(() => {
    async function loadProfile() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data } = await supabase
          .from('profiles')
          .select('*, cidade:cidades(*)')
          .eq('id', user.id)
          .single();

        if (data) {
          setProfile(data as Profile);
          setNomeCompleto(data.nome_completo || '');
          setMatricula(data.matricula || '');
          setArea(data.area || '');
          setRegional(data.regional || '');
          setTelefone(data.telefone || '');
        }
      }
      setLoading(false);
    }
    loadProfile();
  }, [supabase]);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    setSavingProfile(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          nome_completo: nomeCompleto,
          matricula,
          area,
          regional,
          telefone,
        })
        .eq('id', profile.id);

      if (error) throw error;
      toast.success('Informações atualizadas com sucesso!');
    } catch {
      toast.error('Erro ao atualizar perfil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (novaSenha.length < 6) {
      toast.error('A nova senha deve ter no mínimo 6 caracteres.');
      return;
    }
    if (novaSenha !== confirmarSenha) {
      toast.error('As senhas não coincidem.');
      return;
    }

    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: novaSenha,
      });

      if (error) throw error;
      toast.success('Senha alterada com sucesso!');
      setNovaSenha('');
      setConfirmarSenha('');
    } catch {
      toast.error('Erro ao atualizar senha.');
    } finally {
      setSavingPassword(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-xs text-gray-500">Carregando perfil...</div>;
  }

  if (!profile) return null;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="pb-2 border-b border-gray-200">
        <h1 className="text-2xl font-bold text-[#101828]">Meu Perfil</h1>
        <p className="text-xs text-[#667085]">
          Gerencie suas credenciais corporativas e dados de contato
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Card Resumo Perfil */}
        <Card className="border-[#D0D5DD] p-6 text-center">
          <div className="w-20 h-20 rounded-full bg-[#E2231A] text-white text-2xl font-bold flex items-center justify-center mx-auto mb-3 shadow-sm">
            {profile.nome_completo ? profile.nome_completo.charAt(0).toUpperCase() : 'U'}
          </div>
          <h3 className="font-bold text-gray-900 text-base">{profile.nome_completo}</h3>
          <p className="text-xs text-gray-500">{profile.email}</p>

          <div className="mt-4 pt-4 border-t border-gray-100 flex flex-col gap-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-gray-400">Perfil:</span>
              <span className="font-bold text-gray-800 uppercase">{profile.perfil}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-400">Status:</span>
              <span className="font-semibold text-green-700 bg-green-50 px-2 py-0.5 rounded">
                {profile.status}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-400">Matrícula:</span>
              <span className="font-mono text-gray-800">{profile.matricula}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-400">Cidade:</span>
              <span className="text-gray-800">{profile.cidade?.nome || '-'}</span>
            </div>
          </div>
        </Card>

        {/* Card Formulário de Edição */}
        <div className="md:col-span-2 space-y-6">
          <Card className="border-[#D0D5DD]">
            <CardHeader className="pb-3 mb-4">
              <CardTitle className="text-base">Dados Pessoais e Operacionais</CardTitle>
            </CardHeader>
            <form onSubmit={handleUpdateProfile} className="space-y-4 text-xs">
              <Input
                label="Nome Completo"
                value={nomeCompleto}
                onChange={(e) => setNomeCompleto(e.target.value)}
                required
              />

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Matrícula"
                  value={matricula}
                  onChange={(e) => setMatricula(e.target.value)}
                  required
                />
                <Input
                  label="Telefone / Contato Teams"
                  value={telefone}
                  onChange={(e) => setTelefone(e.target.value)}
                  placeholder="(11) 99999-9999"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Área Operacional"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  required
                />
                <Input
                  label="Regional"
                  value={regional}
                  onChange={(e) => setRegional(e.target.value)}
                  required
                />
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" variant="primary" size="sm" isLoading={savingProfile}>
                  Salvar Informações
                </Button>
              </div>
            </form>
          </Card>

          {/* Card Alterar Senha */}
          <Card className="border-[#D0D5DD]">
            <CardHeader className="pb-3 mb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#E2231A]" />
                Segurança e Senha
              </CardTitle>
            </CardHeader>
            <form onSubmit={handleUpdatePassword} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Nova Senha"
                  type="password"
                  placeholder="Mínimo 6 dígitos"
                  value={novaSenha}
                  onChange={(e) => setNovaSenha(e.target.value)}
                  required
                />
                <Input
                  label="Confirmação da Nova Senha"
                  type="password"
                  placeholder="Repita a senha"
                  value={confirmarSenha}
                  onChange={(e) => setConfirmarSenha(e.target.value)}
                  required
                />
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" variant="secondary" size="sm" isLoading={savingPassword}>
                  Atualizar Senha
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
