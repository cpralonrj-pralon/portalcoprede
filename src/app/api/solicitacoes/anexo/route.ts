import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const solicitacaoId = formData.get('solicitacaoId') as string;
    const usuarioId = formData.get('usuarioId') as string;
    const file = formData.get('file') as File;

    if (!solicitacaoId || !usuarioId || !file) {
      return NextResponse.json({ error: 'Parâmetros incompletos.' }, { status: 400 });
    }

    const admin = createAdminClient();

    const uniqueId = crypto.randomUUID();
    const cleanFileName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
    const storagePath = `solicitacoes/${solicitacaoId}/${uniqueId}-${cleanFileName}`;

    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await admin.storage
      .from('solicitacoes-anexos')
      .upload(storagePath, buffer, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json({ error: uploadError.message }, { status: 500 });
    }

    const { data: anexo, error: dbError } = await admin
      .from('anexos')
      .insert({
        solicitacao_id: solicitacaoId,
        usuario_id: usuarioId,
        nome_arquivo: file.name,
        caminho_arquivo: storagePath,
        tipo_arquivo: file.type || 'application/octet-stream',
        tamanho_bytes: file.size,
      })
      .select('*, usuario:profiles(*)')
      .single();

    if (dbError) {
      return NextResponse.json({ error: dbError.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, anexo });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Erro ao processar anexo' }, { status: 500 });
  }
}
