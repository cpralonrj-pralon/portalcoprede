import React from 'react';
import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth/get-profile';
import { CidadesManager } from '@/components/administracao/CidadesManager';
import { Cidade } from '@/types/database';

export default async function CidadesPage() {
  await requireAdmin();
  const supabase = createClient();

  const { data: cidades } = await supabase
    .from('cidades')
    .select('*')
    .order('nome');

  return <CidadesManager initialCidades={(cidades as Cidade[]) || []} />;
}
