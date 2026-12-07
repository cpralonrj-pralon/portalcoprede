import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { RxActor } from '@/lib/rx-demandas/service';

export async function resolveAuthenticatedRxActor(): Promise<
  | { actor: RxActor; admin: ReturnType<typeof createAdminClient> }
  | { error: NextResponse }
> {
  const supabase = createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      error: NextResponse.json({ error: 'Não autenticado.' }, { status: 401 }),
    };
  }

  const admin = createAdminClient();
  const { data: profile, error: profileErr } = await admin
    .from('profiles')
    .select('id, nome_completo, email, perfil, status')
    .eq('id', user.id)
    .single();

  if (profileErr || !profile) {
    return {
      error: NextResponse.json(
        { error: 'Perfil do usuário não encontrado.' },
        { status: 403 }
      ),
    };
  }

  if (profile.status !== 'ativo') {
    return {
      error: NextResponse.json(
        { error: 'Usuário sem permissão ativa no Portal COP Rede.' },
        { status: 403 }
      ),
    };
  }

  return {
    admin,
    actor: profile as RxActor,
  };
}
