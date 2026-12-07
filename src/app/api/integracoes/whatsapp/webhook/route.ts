import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyIntegrationSecret } from '@/lib/whatsapp/security';
import { processIncomingWhatsAppWebhook } from '@/lib/whatsapp/bot-engine';

export const dynamic = 'force-dynamic';

/**
 * POST /api/integracoes/whatsapp/webhook
 * Recebe mensagens da Evolution API (direto ou via n8n), valida o segredo de integração,
 * autentica o participante WhatsApp vinculado ao Portal, verifica escopo regional/cidade,
 * gerencia contexto isolado e executa os serviços unificados de Tratativas RX.
 */
export async function POST(request: Request) {
  const secretCheck = verifyIntegrationSecret(request);
  if (!secretCheck.valid) {
    return NextResponse.json(
      {
        error: secretCheck.configured
          ? 'Webhook não autorizado: segredo inválido.'
          : 'WHATSAPP_INTEGRATION_SECRET não configurada no servidor.',
      },
      { status: 401 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const rawBody = await request.json();
    const autoReply =
      searchParams.get('autoReply') === 'true' || rawBody?.auto_reply === true;

    const admin = createAdminClient();
    const result = await processIncomingWhatsAppWebhook(admin, rawBody, {
      autoReply,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (err: any) {
    console.error('Erro em POST /api/integracoes/whatsapp/webhook:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao processar webhook WhatsApp.' },
      { status: 500 }
    );
  }
}
