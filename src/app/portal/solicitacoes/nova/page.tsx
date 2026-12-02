import React from 'react';
import { createClient } from '@/lib/supabase/server';
import { getCurrentProfile } from '@/lib/auth/get-profile';
import { NovaSolicitacaoForm } from '@/components/solicitacoes/NovaSolicitacaoForm';

interface NovaSolicitacaoPageProps {
  searchParams?: {
    node?: string;
    cidade?: string;
    descricao?: string;
  };
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export default async function NovaSolicitacaoPage({
  searchParams,
}: NovaSolicitacaoPageProps) {
  const profile = await getCurrentProfile();
  const supabase = createClient();

  const [{ data: cidades }, { data: tiposProblema }, { data: rotas }] = await Promise.all([
    supabase.from('cidades').select('*').eq('ativo', true).order('nome'),
    supabase.from('tipos_problema').select('*').eq('ativo', true).order('nome'),
    supabase.from('rotas').select('*').eq('ativo', true).order('nome'),
  ]);

  let initialCidadeId: string | undefined;
  if (searchParams?.cidade && cidades && cidades.length > 0) {
    const target = normalizeText(searchParams.cidade);
    const matched = cidades.find((c) => normalizeText(c.nome) === target);
    if (matched) initialCidadeId = matched.id;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between pb-2 border-b border-gray-200">
        <div>
          <h1 className="text-2xl font-bold text-[#101828]">Nova Solicitação</h1>
          <p className="text-xs text-[#667085]">
            Cadastre uma nova demanda operacional para a equipe COP Rede
          </p>
        </div>
      </div>

      <NovaSolicitacaoForm
        profile={profile}
        cidades={cidades || []}
        tiposProblema={tiposProblema || []}
        rotas={rotas || []}
        initialNode={searchParams?.node}
        initialCidadeId={initialCidadeId}
        initialDescricao={searchParams?.descricao}
      />
    </div>
  );
}
