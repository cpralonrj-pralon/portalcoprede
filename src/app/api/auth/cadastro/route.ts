import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      nome_completo,
      email,
      matricula,
      area,
      regional,
      cidade_id,
      nova_cidade_nome,
      nova_cidade_uf,
      telefone,
      senha,
    } = body;

    const admin = createAdminClient();

    let finalCidadeId = cidade_id;

    // Se o colaborador digitou uma nova cidade
    if (nova_cidade_nome && nova_cidade_nome.trim()) {
      const nomeTrim = nova_cidade_nome.trim();
      const ufTrim = (nova_cidade_uf || 'SP').trim().toUpperCase();

      // Verifica se já existe
      const { data: existingCidade } = await admin
        .from('cidades')
        .select('id')
        .ilike('nome', nomeTrim)
        .maybeSingle();

      if (existingCidade) {
        finalCidadeId = existingCidade.id;
      } else {
        const { data: newCidade, error: errCidade } = await admin
          .from('cidades')
          .insert({
            nome: nomeTrim,
            uf: ufTrim,
            ativo: true,
          })
          .select('id')
          .single();

        if (errCidade) {
          console.error('Erro ao cadastrar nova cidade:', errCidade);
        } else if (newCidade) {
          finalCidadeId = newCidade.id;
        }
      }
    }

    // Criação do usuário via Supabase Auth Admin
    const { data: authData, error: authError } = await admin.auth.admin.createUser({
      email,
      password: senha,
      email_confirm: true, // Já confirma o e-mail para acesso corporativo
      user_metadata: {
        nome_completo,
        matricula,
        area,
        regional,
        cidade_id: finalCidadeId || null,
        telefone,
      },
    });

    if (authError) {
      if (authError.message.includes('already been registered') || authError.message.includes('already registered')) {
        return NextResponse.json({ error: 'Este e-mail já possui cadastro no sistema.' }, { status: 400 });
      }
      return NextResponse.json({ error: authError.message }, { status: 400 });
    }

    if (authData.user) {
      // Garante inserção do profile com status 'pendente'
      await admin.from('profiles').upsert({
        id: authData.user.id,
        nome_completo,
        email,
        matricula,
        area,
        regional,
        cidade_id: finalCidadeId || null,
        telefone,
        perfil: 'solicitante',
        status: 'pendente',
      });
    }

    return NextResponse.json({ success: true, user: authData.user });
  } catch (err: any) {
    console.error('Erro no cadastro:', err);
    return NextResponse.json({ error: err.message || 'Erro ao processar cadastro' }, { status: 500 });
  }
}
