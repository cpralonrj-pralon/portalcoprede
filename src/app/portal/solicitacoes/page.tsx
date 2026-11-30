import React from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getCurrentProfile } from '@/lib/auth/get-profile';
import { SolicitacoesTable } from '@/components/solicitacoes/SolicitacoesTable';
import { Button } from '@/components/ui/Button';
import { PlusCircle } from 'lucide-react';
import { Solicitacao } from '@/types/database';

export default async function SolicitacoesPage() {
  const profile = await getCurrentProfile();
  const supabase = createClient();

  // Busca dados respeitando RLS do Supabase
  let query = supabase
    .from('solicitacoes')
    .select(
      `
      *,
      cidade:cidades(*),
      tipo_problema:tipos_problema(*),
      rota:rotas(*),
      solicitante:profiles!solicitacoes_solicitante_id_fkey(*),
      responsavel:profiles!solicitacoes_responsavel_id_fkey(*)
    `
    )
    .order('created_at', { ascending: false });

  // Se solicitante, filtra apenas as próprias (a RLS no banco já garante, mas fazemos explícito também)
  if (profile.perfil === 'solicitante') {
    query = query.eq('solicitante_id', profile.id);
  }

  const [
    { data: solicitacoes, error },
    { data: cidades },
    { data: tiposProblema },
    { data: rotas },
  ] = await Promise.all([
    query,
    supabase.from('cidades').select('*').eq('ativo', true).order('nome'),
    supabase.from('tipos_problema').select('*').eq('ativo', true).order('nome'),
    supabase.from('rotas').select('*').eq('ativo', true).order('nome'),
  ]);

  if (error) {
    console.error('Erro ao buscar solicitações:', error);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-2 border-b border-gray-200">
        <div>
          <h1 className="text-2xl font-bold text-[#101828]">Central de Solicitações</h1>
          <p className="text-xs text-[#667085]">
            {profile.perfil === 'solicitante'
              ? 'Acompanhe o andamento e status das suas solicitações abertas'
              : 'Gerencie a fila operacional, triagem e tratamento técnico de demandas da COP Rede'}
          </p>
        </div>

        <Link href="/portal/solicitacoes/nova">
          <Button variant="primary" leftIcon={<PlusCircle className="w-4 h-4" />}>
            Nova Solicitação
          </Button>
        </Link>
      </div>

      <SolicitacoesTable
        initialSolicitacoes={(solicitacoes as unknown as Solicitacao[]) || []}
        profile={profile}
        cidades={cidades || []}
        tiposProblema={tiposProblema || []}
        rotas={rotas || []}
      />
    </div>
  );
}
