import React from 'react';
import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth/get-profile';
import { UsuariosManager } from '@/components/administracao/UsuariosManager';
import { Profile } from '@/types/database';

export default async function UsuariosPage() {
  const currentProfile = await requireAdmin();
  const supabase = createClient();

  const { data: users, error } = await supabase
    .from('profiles')
    .select('*, cidade:cidades(*)')
    .order('created_at', { ascending: false });

  return (
    <UsuariosManager
      initialUsers={(users as Profile[]) || []}
      currentProfile={currentProfile}
    />
  );
}
