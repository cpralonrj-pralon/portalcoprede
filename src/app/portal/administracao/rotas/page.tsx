import React from 'react';
import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth/get-profile';
import { RotasManager } from '@/components/administracao/RotasManager';
import { Rota, Cidade } from '@/types/database';

export default async function RotasPage() {
  await requireAdmin();
  const supabase = createClient();

  const [{ data: rotas }, { data: cidades }] = await Promise.all([
    supabase.from('rotas').select('*, cidade:cidades(*)').order('nome'),
    supabase.from('cidades').select('*').order('nome'),
  ]);

  return (
    <RotasManager
      initialRotas={(rotas as Rota[]) || []}
      cidades={(cidades as Cidade[]) || []}
    />
  );
}
