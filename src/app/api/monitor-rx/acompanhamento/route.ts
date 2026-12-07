import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  MONITOR_RX_TRATAMENTO_STATUSES,
  MonitorRxTratamentoStatus,
} from '@/lib/monitor-rx';
import { saveAcompanhamento } from '@/lib/monitor-rx-tracking';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    }

    const body = await request.json();
    const baseNode = String(body.base_node || '')
      .trim()
      .toUpperCase();
    const statusTratamento = String(body.status_tratamento || '').trim();
    const observacao = String(body.observacao || '');
    const sgoIds = Array.isArray(body.sgo_ids)
      ? body.sgo_ids
          .map((id: unknown) => String(id || '').trim().toUpperCase())
          .filter(Boolean)
      : [];

    if (!baseNode || baseNode.length < 2) {
      return NextResponse.json(
        { error: 'Node inválido para acompanhamento.' },
        { status: 400 }
      );
    }

    if (
      !MONITOR_RX_TRATAMENTO_STATUSES.includes(
        statusTratamento as MonitorRxTratamentoStatus
      )
    ) {
      return NextResponse.json(
        {
          error:
            'Status inválido. Use: Sem Tratamento, Em Tratamento ou Tratado.',
        },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    // Buscar nome do perfil logado
    const { data: profile } = await admin
      .from('profiles')
      .select('nome_completo, email, status')
      .eq('id', user.id)
      .single();

    if (profile && profile.status !== 'ativo') {
      return NextResponse.json(
        { error: 'Usuário sem permissão ativa para atualizar acompanhamentos.' },
        { status: 403 }
      );
    }

    const userName =
      profile?.nome_completo || user.email || 'Operador COP Rede';
    const userEmail = profile?.email || user.email || '';

    const acompanhamento = await saveAcompanhamento(admin, {
      baseNode,
      statusTratamento: statusTratamento as MonitorRxTratamentoStatus,
      observacao,
      sgoIds,
      userId: user.id,
      userName,
      userEmail,
    });

    return NextResponse.json({
      success: true,
      acompanhamento,
    });
  } catch (err: any) {
    console.error('Erro em POST /api/monitor-rx/acompanhamento:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao salvar acompanhamento do evento.' },
      { status: 500 }
    );
  }
}
