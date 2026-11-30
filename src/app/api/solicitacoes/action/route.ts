import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action, solicitacaoId, ...params } = body;

    if (!action || !solicitacaoId) {
      return NextResponse.json({ error: 'Ação e ID da solicitação são obrigatórios.' }, { status: 400 });
    }

    const admin = createAdminClient();

    switch (action) {
      case 'assumir': {
        const { responsavelId } = params;
        const { data, error } = await admin
          .from('solicitacoes')
          .update({
            responsavel_id: responsavelId,
            status: params.currentStatus === 'Nova' ? 'Aguardando Triagem' : params.currentStatus,
          })
          .eq('id', solicitacaoId)
          .select('*, responsavel:profiles!solicitacoes_responsavel_id_fkey(*)')
          .single();

        if (error) throw error;
        return NextResponse.json({ success: true, data });
      }

      case 'atribuir': {
        const { responsavelId } = params;
        const { data, error } = await admin
          .from('solicitacoes')
          .update({
            responsavel_id: responsavelId,
          })
          .eq('id', solicitacaoId)
          .select('*, responsavel:profiles!solicitacoes_responsavel_id_fkey(*)')
          .single();

        if (error) throw error;
        return NextResponse.json({ success: true, data });
      }

      case 'alterar_status': {
        const { novoStatus } = params;
        const { data, error } = await admin
          .from('solicitacoes')
          .update({
            status: novoStatus,
          })
          .eq('id', solicitacaoId)
          .select('*')
          .single();

        if (error) throw error;
        return NextResponse.json({ success: true, data });
      }

      case 'concluir': {
        const { solucao } = params;
        const { data, error } = await admin
          .from('solicitacoes')
          .update({
            status: 'Concluída',
            solucao: solucao.trim(),
            concluido_em: new Date().toISOString(),
          })
          .eq('id', solicitacaoId)
          .select('*')
          .single();

        if (error) throw error;
        return NextResponse.json({ success: true, data });
      }

      case 'cancelar': {
        const { motivo } = params;
        const { data, error } = await admin
          .from('solicitacoes')
          .update({
            status: 'Cancelada',
            motivo_cancelamento: motivo.trim(),
            cancelado_em: new Date().toISOString(),
          })
          .eq('id', solicitacaoId)
          .select('*')
          .single();

        if (error) throw error;
        return NextResponse.json({ success: true, data });
      }

      case 'reabrir': {
        const { data, error } = await admin
          .from('solicitacoes')
          .update({
            status: 'Em Análise',
            concluido_em: null,
            cancelado_em: null,
          })
          .eq('id', solicitacaoId)
          .select('*')
          .single();

        if (error) throw error;
        return NextResponse.json({ success: true, data });
      }

      case 'comentario': {
        const { usuarioId, comentario, interno } = params;
        const { data, error } = await admin
          .from('comentarios')
          .insert({
            solicitacao_id: solicitacaoId,
            usuario_id: usuarioId,
            comentario: comentario.trim(),
            interno: !!interno,
          })
          .select('*, usuario:profiles(*)')
          .single();

        if (error) throw error;
        return NextResponse.json({ success: true, data });
      }

      default:
        return NextResponse.json({ error: 'Ação não reconhecida.' }, { status: 400 });
    }
  } catch (err: any) {
    console.error('Erro na ação da solicitação:', err);
    return NextResponse.json({ error: err.message || 'Erro ao processar ação' }, { status: 500 });
  }
}
