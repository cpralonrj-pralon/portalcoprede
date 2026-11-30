import React from 'react';
import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth/get-profile';
import { SlaManager } from '@/components/administracao/SlaManager';
import { ConfiguracaoSLA } from '@/types/database';

export default async function SlaPage() {
  await requireAdmin();
  const supabase = createClient();

  const { data: configs } = await supabase
    .from('configuracoes_sla')
    .select('*, tipo_problema:tipos_problema(*)')
    .order('prioridade');

  return <SlaManager initialConfig={(configs as ConfiguracaoSLA[]) || []} />;
}
