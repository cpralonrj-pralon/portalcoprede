import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { Profile } from '@/types/database';

export async function getCurrentProfile(): Promise<Profile> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('*, cidade:cidades(*)')
    .eq('id', user.id)
    .single();

  if (error || !profile) {
    // Se o perfil ainda não existe na tabela profiles (ex: trigger recém executado ou falhou),
    // cria um perfil básico inicial
    const { data: newProfile } = await supabase
      .from('profiles')
      .upsert({
        id: user.id,
        nome_completo: user.user_metadata?.nome_completo || user.email?.split('@')[0] || 'Usuário COP',
        email: user.email || '',
        matricula: user.user_metadata?.matricula || 'PENDENTE',
        area: user.user_metadata?.area || 'Operações',
        regional: user.user_metadata?.regional || 'Sudeste',
        perfil: 'solicitante',
        status: 'pendente',
      })
      .select('*, cidade:cidades(*)')
      .single();

    if (newProfile) {
      if (newProfile.status === 'pendente') {
        redirect('/aguardando-aprovacao');
      }
      return newProfile;
    }

    redirect('/login');
  }

  // Verificar status do usuário
  if (profile.status === 'pendente') {
    redirect('/aguardando-aprovacao');
  }

  if (profile.status === 'bloqueado' || profile.status === 'rejeitado') {
    redirect('/acesso-negado');
  }

  return profile as Profile;
}

export async function requireAdmin(): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (profile.perfil !== 'administrador') {
    redirect('/acesso-negado');
  }
  return profile;
}

export async function requireAnalistaOrAdmin(): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (profile.perfil !== 'analista' && profile.perfil !== 'administrador') {
    redirect('/acesso-negado');
  }
  return profile;
}
