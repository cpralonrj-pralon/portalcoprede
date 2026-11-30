import React from 'react';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentProfile } from '@/lib/auth/get-profile';
import { SolicitacaoDetalhes } from '@/components/solicitacoes/SolicitacaoDetalhes';
import { Solicitacao, Profile } from '@/types/database';

export default async function SolicitacaoDetalhesPage({
  params,
}: {
  params: { id: string };
}) {
  const profile = await getCurrentProfile();
  const supabase = createClient();

  // Busca solicitação com relacionamentos
  const { data: solicitacao, error } = await supabase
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
    .eq('id', params.id)
    .single();

  if (error || !solicitacao) {
    notFound();
  }

  // Se o solicitante tentar acessar a solicitação de outro, RLS bloqueia, mas checamos também:
  if (profile.perfil === 'solicitante' && solicitacao.solicitante_id !== profile.id) {
    redirect('/acesso-negado');
  }

  // Busca comentários (RLS já oculta interno=true para solicitante)
  const { data: comentarios } = await supabase
    .from('comentarios')
    .select('*, usuario:profiles(*)')
    .eq('solicitacao_id', params.id)
    .order('created_at', { ascending: true });

  // Busca anexos
  const { data: anexos } = await supabase
    .from('anexos')
    .select('*, usuario:profiles(*)')
    .eq('solicitacao_id', params.id)
    .order('created_at', { ascending: true });

  // Busca histórico da timeline
  const { data: historico } = await supabase
    .from('historico_solicitacoes')
    .select('*, usuario:profiles(*)')
    .eq('solicitacao_id', params.id)
    .order('created_at', { ascending: false });

  // Busca lista de analistas ativos para reatribuição se staff
  let analistas: Profile[] = [];
  if (profile.perfil === 'administrador' || profile.perfil === 'analista') {
    const { data: staffData } = await supabase
      .from('profiles')
      .select('*')
      .in('perfil', ['analista', 'administrador'])
      .eq('status', 'ativo')
      .order('nome_completo');
    analistas = (staffData as Profile[]) || [];
  }

  const completeSolicitacao = {
    ...solicitacao,
    comentarios: comentarios || [],
    anexos: anexos || [],
    historico: historico || [],
  } as unknown as Solicitacao;

  return (
    <SolicitacaoDetalhes
      solicitacao={completeSolicitacao}
      profile={profile}
      analistas={analistas}
    />
  );
}
