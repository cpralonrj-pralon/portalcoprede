import React from 'react';
import { createClient } from '@/lib/supabase/server';
import { requireAnalistaOrAdmin } from '@/lib/auth/get-profile';
import { RelatoriosView } from '@/components/relatorios/RelatoriosView';
import { Solicitacao } from '@/types/database';

export default async function RelatoriosPage() {
  const profile = await requireAnalistaOrAdmin();
  const supabase = createClient();

  const [
    { data: solicitacoes },
    { data: cidades },
    { data: tiposProblema },
    { data: rotas },
  ] = await Promise.all([
    supabase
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
      .order('created_at', { ascending: false }),
    supabase.from('cidades').select('*').order('nome'),
    supabase.from('tipos_problema').select('*').order('nome'),
    supabase.from('rotas').select('*').order('nome'),
  ]);

  return (
    <RelatoriosView
      solicitacoes={(solicitacoes as unknown as Solicitacao[]) || []}
      profile={profile}
      cidades={cidades || []}
      tiposProblema={tiposProblema || []}
      rotas={rotas || []}
    />
  );
}
