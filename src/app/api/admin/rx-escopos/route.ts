import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  normalizeRxText,
  normalizeWhatsappPhone,
  toWhatsappJid,
} from '@/lib/rx-demandas/normalizacao';

export const dynamic = 'force-dynamic';

async function assertAdmin() {
  const supabase = createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: NextResponse.json({ error: 'Não autenticado.' }, { status: 401 }) };
  }

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('id, perfil, status, nome_completo')
    .eq('id', user.id)
    .single();

  if (!profile || profile.status !== 'ativo' || profile.perfil !== 'administrador') {
    return {
      error: NextResponse.json(
        { error: 'Acesso restrito a administradores ativos.' },
        { status: 403 }
      ),
    };
  }

  return { admin, profile };
}

function isMissingTableError(error: any): boolean {
  const code = String(error?.code || '');
  const msg = String(error?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

export async function GET() {
  const check = await assertAdmin();
  if ('error' in check) return check.error;
  const { admin } = check;

  try {
    const [
      regRes,
      usrRegRes,
      usrCidRes,
      usrWppRes,
      profilesRes,
      cidadesRes,
    ] = await Promise.all([
      admin.from('rx_regionais').select('*').order('codigo'),
      admin
        .from('rx_usuario_regionais')
        .select(
          '*, regional:rx_regionais(*), usuario:profiles(id, nome_completo, email, perfil, status)'
        )
        .order('created_at', { ascending: false }),
      admin
        .from('rx_usuario_cidades')
        .select('*, usuario:profiles(id, nome_completo, email, perfil, status)')
        .order('cidade_nome'),
      admin
        .from('rx_usuario_whatsapp')
        .select('*, usuario:profiles(id, nome_completo, email, perfil, status)')
        .order('created_at', { ascending: false }),
      admin
        .from('profiles')
        .select('id, nome_completo, email, matricula, regional, perfil, status, telefone')
        .order('nome_completo'),
      admin.from('cidades').select('id, nome, uf, ativo').eq('ativo', true).order('nome'),
    ]);

    if (
      isMissingTableError(regRes.error) ||
      isMissingTableError(usrRegRes.error) ||
      isMissingTableError(usrCidRes.error) ||
      isMissingTableError(usrWppRes.error)
    ) {
      return NextResponse.json({
        schemaReady: false,
        message:
          'As tabelas do módulo RX ainda não foram criadas no Supabase. Execute os scripts supabase/rx_tratativas_schema.sql e supabase/rx_tratativas_seed.sql no SQL Editor.',
        regionais: [],
        usuarioRegionais: [],
        usuarioCidades: [],
        usuarioWhatsapp: [],
        usuarios: profilesRes.data || [],
        cidades: cidadesRes.data || [],
      });
    }

    if (regRes.error) throw regRes.error;
    if (usrRegRes.error) throw usrRegRes.error;
    if (usrCidRes.error) throw usrCidRes.error;
    if (usrWppRes.error) throw usrWppRes.error;

    return NextResponse.json({
      schemaReady: true,
      regionais: regRes.data || [],
      usuarioRegionais: usrRegRes.data || [],
      usuarioCidades: usrCidRes.data || [],
      usuarioWhatsapp: usrWppRes.data || [],
      usuarios: profilesRes.data || [],
      cidades: cidadesRes.data || [],
    });
  } catch (err: any) {
    console.error('Erro em GET /api/admin/rx-escopos:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao carregar escopos RX.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const check = await assertAdmin();
  if ('error' in check) return check.error;
  const { admin } = check;

  try {
    const body = await request.json();
    const action = String(body.action || '');

    if (action === 'upsert_regional') {
      const codigo = normalizeRxText(body.codigo);
      const nome = String(body.nome || '').trim();
      const ufs = Array.isArray(body.ufs)
        ? body.ufs
            .map((u: string) => normalizeRxText(u).slice(0, 2))
            .filter((u: string) => u.length === 2)
        : String(body.ufs || '')
            .split(/[,;\s]+/)
            .map((u) => normalizeRxText(u).slice(0, 2))
            .filter((u) => u.length === 2);
      const gruposHeadend = Array.isArray(body.grupos_headend)
        ? body.grupos_headend.map((g: string) => String(g).trim()).filter(Boolean)
        : String(body.grupos_headend || '')
            .split(/[,;]+/)
            .map((g) => g.trim())
            .filter(Boolean);
      const whatsappGrupoJid = String(body.whatsapp_grupo_jid || '').trim() || null;
      const whatsappGrupoNome = String(body.whatsapp_grupo_nome || '').trim() || null;
      const ativo = body.ativo !== false;

      if (!codigo || !nome) {
        return NextResponse.json(
          { error: 'Código e nome da regional são obrigatórios.' },
          { status: 400 }
        );
      }

      if (body.id) {
        const { data, error } = await admin
          .from('rx_regionais')
          .update({
            codigo,
            nome,
            ufs,
            grupos_headend: gruposHeadend,
            whatsapp_grupo_jid: whatsappGrupoJid,
            whatsapp_grupo_nome: whatsappGrupoNome,
            ativo,
          })
          .eq('id', body.id)
          .select('*')
          .single();

        if (error) throw error;
        return NextResponse.json({ success: true, regional: data });
      }

      const { data, error } = await admin
        .from('rx_regionais')
        .upsert(
          {
            codigo,
            nome,
            ufs,
            grupos_headend: gruposHeadend,
            whatsapp_grupo_jid: whatsappGrupoJid,
            whatsapp_grupo_nome: whatsappGrupoNome,
            ativo,
          },
          { onConflict: 'codigo' }
        )
        .select('*')
        .single();

      if (error) throw error;
      return NextResponse.json({ success: true, regional: data });
    }

    if (action === 'add_usuario_regional') {
      const usuarioId = String(body.usuario_id || '').trim();
      const regionalId = String(body.regional_id || '').trim();
      if (!usuarioId || !regionalId) {
        return NextResponse.json(
          { error: 'Selecione o usuário e a regional.' },
          { status: 400 }
        );
      }

      const { data, error } = await admin
        .from('rx_usuario_regionais')
        .upsert(
          {
            usuario_id: usuarioId,
            regional_id: regionalId,
            ativo: true,
          },
          { onConflict: 'usuario_id,regional_id' }
        )
        .select(
          '*, regional:rx_regionais(*), usuario:profiles(id, nome_completo, email, perfil, status)'
        )
        .single();

      if (error) throw error;
      return NextResponse.json({ success: true, vinculo: data });
    }

    if (action === 'add_usuario_cidade') {
      const usuarioId = String(body.usuario_id || '').trim();
      const cidadeId = body.cidade_id ? String(body.cidade_id).trim() : null;
      let cidadeNome = String(body.cidade_nome || '').trim();
      let uf = normalizeRxText(body.uf).slice(0, 2);

      if (cidadeId && (!cidadeNome || !uf)) {
        const { data: cid } = await admin
          .from('cidades')
          .select('nome, uf')
          .eq('id', cidadeId)
          .single();
        if (cid) {
          cidadeNome = cid.nome;
          uf = normalizeRxText(cid.uf).slice(0, 2);
        }
      }

      if (!usuarioId || !cidadeNome || uf.length !== 2) {
        return NextResponse.json(
          { error: 'Informe usuário, nome da cidade e UF (2 letras).' },
          { status: 400 }
        );
      }

      const cidadeNormalizada = normalizeRxText(cidadeNome);

      const { data, error } = await admin
        .from('rx_usuario_cidades')
        .upsert(
          {
            usuario_id: usuarioId,
            cidade_id: cidadeId,
            cidade_nome: cidadeNome,
            cidade_normalizada: cidadeNormalizada,
            uf,
            ativo: true,
          },
          { onConflict: 'usuario_id,cidade_normalizada,uf' }
        )
        .select('*, usuario:profiles(id, nome_completo, email, perfil, status)')
        .single();

      if (error) throw error;
      return NextResponse.json({ success: true, vinculo: data });
    }

    if (action === 'upsert_usuario_whatsapp') {
      const usuarioId = String(body.usuario_id || '').trim();
      const rawPhone = String(body.whatsapp_numero || '').trim();
      const rawJid = String(body.whatsapp_jid || '').trim();

      const whatsappNumero = normalizeWhatsappPhone(rawPhone || rawJid);
      const whatsappJid = toWhatsappJid(rawJid || rawPhone);

      if (!usuarioId || !whatsappNumero || !whatsappJid) {
        return NextResponse.json(
          { error: 'Informe o usuário e um número WhatsApp válido (com DDD).' },
          { status: 400 }
        );
      }

      const { data, error } = await admin
        .from('rx_usuario_whatsapp')
        .upsert(
          {
            usuario_id: usuarioId,
            whatsapp_numero: whatsappNumero,
            whatsapp_jid: whatsappJid,
            ativo: true,
          },
          { onConflict: 'whatsapp_jid' }
        )
        .select('*, usuario:profiles(id, nome_completo, email, perfil, status)')
        .single();

      if (error) throw error;
      return NextResponse.json({ success: true, vinculo: data });
    }

    return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 });
  } catch (err: any) {
    console.error('Erro em POST /api/admin/rx-escopos:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao salvar configuração RX.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const check = await assertAdmin();
  if ('error' in check) return check.error;
  const { admin } = check;

  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');
    const id = searchParams.get('id');

    if (!type || !id) {
      return NextResponse.json(
        { error: 'Informe type e id para exclusão.' },
        { status: 400 }
      );
    }

    const tableMap: Record<string, string> = {
      usuario_regional: 'rx_usuario_regionais',
      usuario_cidade: 'rx_usuario_cidades',
      usuario_whatsapp: 'rx_usuario_whatsapp',
    };

    if (type === 'regional') {
      const { error } = await admin
        .from('rx_regionais')
        .update({ ativo: false })
        .eq('id', id);
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    const tableName = tableMap[type];
    if (!tableName) {
      return NextResponse.json({ error: 'Tipo de vínculo inválido.' }, { status: 400 });
    }

    const { error } = await admin.from(tableName).delete().eq('id', id);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('Erro em DELETE /api/admin/rx-escopos:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao remover vínculo.' },
      { status: 500 }
    );
  }
}
