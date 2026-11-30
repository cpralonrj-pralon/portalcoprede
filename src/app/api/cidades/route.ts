import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const supabase = createAdminClient();
    const { data: cidades, error } = await supabase
      .from('cidades')
      .select('*')
      .eq('ativo', true)
      .order('nome');

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ cidades: cidades || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Erro ao carregar cidades' }, { status: 500 });
  }
}
