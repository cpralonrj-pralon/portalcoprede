import { NextResponse } from 'next/server';
import * as z from 'zod';
import { resolveAuthenticatedRxActor } from '@/lib/rx-demandas/auth-actor';
import {
  RxServiceError,
  executarAcaoCopDemandaRx,
} from '@/lib/rx-demandas/service';

export const dynamic = 'force-dynamic';

const statusCopSchema = z.object({
  acao: z.enum([
    'SOLICITAR_INFORMACOES',
    'CONFIRMAR_RESOLUCAO',
    'ENCERRAR',
    'CANCELAR',
  ]),
  observacao: z.string().trim().optional().nullable(),
});

export async function POST(
  request: Request,
  context: { params: { id: string } }
) {
  const auth = await resolveAuthenticatedRxActor();
  if ('error' in auth) return auth.error;

  try {
    const raw = await request.json();
    const parsed = statusCopSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            'Ação inválida para alteração de status.',
        },
        { status: 400 }
      );
    }

    const demanda = await executarAcaoCopDemandaRx(
      auth.admin,
      auth.actor,
      context.params.id,
      {
        ...parsed.data,
        origem: 'PORTAL',
      }
    );

    return NextResponse.json({ success: true, demanda });
  } catch (err: any) {
    if (err instanceof RxServiceError) {
      return NextResponse.json(
        { error: err.message, ...(err.details || {}) },
        { status: err.statusCode }
      );
    }
    console.error('Erro em POST /api/rx-demandas/[id]/status:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao executar ação do COP.' },
      { status: 500 }
    );
  }
}
