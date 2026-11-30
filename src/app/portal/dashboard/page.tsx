import React from 'react';
import { createClient } from '@/lib/supabase/server';
import { getCurrentProfile } from '@/lib/auth/get-profile';
import { DashboardView } from '@/components/dashboard/DashboardView';
import { Solicitacao } from '@/types/database';

export default async function DashboardPage() {
  const profile = await getCurrentProfile();
  const supabase = createClient();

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

  if (profile.perfil === 'solicitante') {
    query = query.eq('solicitante_id', profile.id);
  }

  const [{ data: solicitacoes }, { data: cidades }, { data: tiposProblema }] = await Promise.all([
    query,
    supabase.from('cidades').select('*').eq('ativo', true).order('nome'),
    supabase.from('tipos_problema').select('*').eq('ativo', true).order('nome'),
  ]);

  return (
    <DashboardView
      solicitacoes={(solicitacoes as unknown as Solicitacao[]) || []}
      profile={profile}
      cidades={cidades || []}
      tiposProblema={tiposProblema || []}
    />
  );
}
