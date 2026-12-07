import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyIntegrationSecret } from '@/lib/whatsapp/security';
import {
  acknowledgeOutboxEvent,
  dispatchPendingOutboxEvents,
  fetchPendingOutboxEvents,
} from '@/lib/whatsapp/outbox';

export const dynamic = 'force-dynamic';

async function authorizeOutboxCaller(request: Request): Promise<
  | { ok: true; via: 'secret' | 'admin' }
  | { ok: false; response: NextResponse }
> {
  // 1. Verificar segredo de integração (chamadas do n8n / automações)
  const secretCheck = verifyIntegrationSecret(request);
  if (secretCheck.valid) {
    return { ok: true, via: 'secret' };
  }

  // 2. Fallback: permitir Administrador autenticado no Portal inspecionar/despachar
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const admin = createAdminClient();
      const { data: profile } = await admin
        .from('profiles')
        .select('perfil, status')
        .eq('id', user.id)
        .single();
      if (profile?.status === 'ativo' && profile?.perfil === 'administrador') {
        return { ok: true, via: 'admin' };
      }
    }
  } catch {
    // Segue para erro 401
  }

  return {
    ok: false,
    response: NextResponse.json(
      {
        error: secretCheck.configured
          ? 'Segredo de integração inválido ou ausente.'
          : 'WHATSAPP_INTEGRATION_SECRET não configurada no servidor.',
      },
      { status: 401 }
    ),
  };
}

/**
 * GET /api/integracoes/whatsapp/outbox?limit=20&peek=false
 * Consumido pelo workflow do n8n para buscar eventos pendentes da fila persistente.
 */
export async function GET(request: Request) {
  const auth = await authorizeOutboxCaller(request);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '20', 10);
    const peek = searchParams.get('peek') === 'true';

    const admin = createAdminClient();
    const events = await fetchPendingOutboxEvents(admin, {
      limit: isNaN(limit) ? 20 : limit,
      claim: !peek,
    });

    const defaultGroupJid = (process.env.WHATSAPP_DEFAULT_GROUP_JID || '').trim() || null;

    return NextResponse.json({
      success: true,
      count: events.length,
      events: events.map((ev) => ({
        ...ev,
        destino_efetivo_jid: ev.destino_grupo_jid || defaultGroupJid,
      })),
    });
  } catch (err: any) {
    console.error('Erro em GET /api/integracoes/whatsapp/outbox:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao ler fila outbox WhatsApp.' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/integracoes/whatsapp/outbox
 * - action: 'ack'      -> confirma entrega (success: true/false, provider_message_id, error)
 * - action: 'dispatch' -> dispara envio ativo via provedor configurado (Evolution API / n8n Webhook)
 */
export async function POST(request: Request) {
  const auth = await authorizeOutboxCaller(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const action = String(body.action || 'ack');
    const admin = createAdminClient();

    if (action === 'ack') {
      const eventId = String(body.event_id || '').trim();
      if (!eventId) {
        return NextResponse.json(
          { error: 'Campo event_id é obrigatório para confirmação (ack).' },
          { status: 400 }
        );
      }

      const updated = await acknowledgeOutboxEvent(admin, {
        eventId,
        success: Boolean(body.success),
        providerMessageId: body.provider_message_id || null,
        errorMessage: body.error || null,
      });

      if (!updated) {
        return NextResponse.json(
          { error: 'Evento não encontrado na outbox.' },
          { status: 404 }
        );
      }

      return NextResponse.json({ success: true, event: updated });
    }

    if (action === 'dispatch') {
      const limit = parseInt(String(body.limit || '20'), 10);
      const summary = await dispatchPendingOutboxEvents(
        admin,
        isNaN(limit) ? 20 : limit
      );
      return NextResponse.json({ success: true, ...summary });
    }

    return NextResponse.json(
      { error: 'Ação inválida. Use "ack" ou "dispatch".' },
      { status: 400 }
    );
  } catch (err: any) {
    console.error('Erro em POST /api/integracoes/whatsapp/outbox:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao processar outbox WhatsApp.' },
      { status: 500 }
    );
  }
}
