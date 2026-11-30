import React from 'react';
import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth/get-profile';
import { ProblemasManager } from '@/components/administracao/ProblemasManager';
import { TipoProblema } from '@/types/database';

export default async function ProblemasPage() {
  await requireAdmin();
  const supabase = createClient();

  const { data: problemas } = await supabase
    .from('tipos_problema')
    .select('*')
    .order('nome');

  return <ProblemasManager initialProblemas={(problemas as TipoProblema[]) || []} />;
}
