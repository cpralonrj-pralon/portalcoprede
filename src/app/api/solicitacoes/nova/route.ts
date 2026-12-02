import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();

    const solicitante_id = formData.get('solicitante_id') as string;
    const cidade_id = formData.get('cidade_id') as string;
    const node = formData.get('node') as string;
    const metragem = parseFloat(formData.get('metragem') as string);
    const tipo_problema_id = formData.get('tipo_problema_id') as string;
    const problema_outro = formData.get('problema_outro') as string | null;
    const rota_id = (formData.get('rota_id') as string | null)?.trim() || '';
    const rota_nome = (formData.get('rota_nome') as string | null)?.trim() || '';
    const impacto = formData.get('impacto') as string;
    const prioridade = formData.get('prioridade') as string;
    const clientes_impactados = parseInt((formData.get('clientes_impactados') as string) || '0', 10);
    const descricao = formData.get('descricao') as string;
    const contato = formData.get('contato') as string | null;
    const prazo_necessario = formData.get('prazo_necessario') as string | null;

    if (
      !solicitante_id ||
      !cidade_id ||
      !node ||
      isNaN(metragem) ||
      !tipo_problema_id ||
      (!rota_id && !rota_nome) ||
      !impacto ||
      !prioridade ||
      !descricao
    ) {
      return NextResponse.json({ error: 'Preencha todos os campos obrigatórios.' }, { status: 400 });
    }

    const admin = createAdminClient();

    // Resolver ou criar a rota operacional informada livremente pelo usuário
    let resolvedRotaId = rota_id;
    if (!resolvedRotaId && rota_nome) {
      const { data: existingRotas } = await admin
        .from('rotas')
        .select('id')
        .eq('cidade_id', cidade_id)
        .eq('nome', rota_nome)
        .limit(1);

      if (existingRotas && existingRotas.length > 0) {
        resolvedRotaId = existingRotas[0].id;
      } else {
        const { data: createdRota, error: rotaError } = await admin
          .from('rotas')
          .insert({
            cidade_id,
            nome: rota_nome,
            ativo: true,
          })
          .select('id')
          .single();

        if (rotaError || !createdRota) {
          console.error('Erro ao registrar rota operacional:', rotaError);
          return NextResponse.json(
            { error: rotaError?.message || 'Erro ao registrar rota operacional.' },
            { status: 500 }
          );
        }

        resolvedRotaId = createdRota.id;
      }
    }

    // 1. Inserir a solicitação com client administrativo (bypassa RLS de forma segura)
    const { data: novaSolicitacao, error: insertError } = await admin
      .from('solicitacoes')
      .insert({
        solicitante_id,
        cidade_id,
        node: node.trim().toUpperCase(),
        metragem,
        tipo_problema_id,
        problema_outro: problema_outro || null,
        rota_id: resolvedRotaId,
        impacto,
        prioridade,
        clientes_impactados,
        descricao,
        contato: contato || null,
        prazo_necessario: prazo_necessario ? new Date(prazo_necessario).toISOString() : null,
        status: 'Nova',
      })
      .select('*, cidade:cidades(*), rota:rotas(*), tipo_problema:tipos_problema(*)')
      .single();

    if (insertError || !novaSolicitacao) {
      console.error('Erro ao inserir solicitação:', insertError);
      return NextResponse.json({ error: insertError?.message || 'Erro ao registrar solicitação' }, { status: 500 });
    }

    // 2. Processar uploads de arquivos anexados (se houver)
    const files = formData.getAll('files') as File[];
    if (files && files.length > 0) {
      for (const file of files) {
        if (!file || typeof file.arrayBuffer !== 'function') continue;

        const uniqueId = crypto.randomUUID();
        const cleanFileName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
        const storagePath = `solicitacoes/${novaSolicitacao.id}/${uniqueId}-${cleanFileName}`;

        const buffer = Buffer.from(await file.arrayBuffer());

        const { error: uploadError } = await admin.storage
          .from('solicitacoes-anexos')
          .upload(storagePath, buffer, {
            contentType: file.type || 'application/octet-stream',
            upsert: false,
          });

        if (!uploadError) {
          await admin.from('anexos').insert({
            solicitacao_id: novaSolicitacao.id,
            usuario_id: solicitante_id,
            nome_arquivo: file.name,
            caminho_arquivo: storagePath,
            tipo_arquivo: file.type || 'application/octet-stream',
            tamanho_bytes: file.size,
          });
        } else {
          console.error('Erro ao enviar anexo:', uploadError);
        }
      }
    }

    // 3. Criar notificação interna
    await admin.from('notificacoes').insert({
      usuario_id: solicitante_id,
      solicitacao_id: novaSolicitacao.id,
      titulo: `Solicitação ${novaSolicitacao.protocolo} Criada`,
      mensagem: `Demanda cadastrada no Node ${novaSolicitacao.node} com prioridade ${novaSolicitacao.prioridade}.`,
      link: `/portal/solicitacoes/${novaSolicitacao.id}`,
    });

    return NextResponse.json({ success: true, solicitacao: novaSolicitacao });
  } catch (err: any) {
    console.error('Exceção ao criar solicitação:', err);
    return NextResponse.json({ error: err.message || 'Erro interno no servidor' }, { status: 500 });
  }
}
