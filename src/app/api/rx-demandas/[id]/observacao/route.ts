import { NextResponse } from 'next/server';
import { resolveAuthenticatedRxActor } from '@/lib/rx-demandas/auth-actor';
import {
  RxServiceError,
  adicionarObservacaoDemandaRx,
} from '@/lib/rx-demandas/service';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: { id: string } }
) {
  const auth = await resolveAuthenticatedRxActor();
  if ('error' in auth) return auth.error;

  try {
    const body = await request.json();
    const entry = await adicionarObservacaoDemandaRx(
      auth.admin,
      auth.actor,
      context.params.id,
      String(body.observacao || ''),
      'PORTAL'
    );

    return NextResponse.json({ success: true, historico: entry }, { status: 201 });
  } catch (err: any) {
    if (err instanceof RxServiceError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    console.error('Erro em POST /api/rx-demandas/[id]/observacao:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao registrar observação.' },
      { status: 500 }
    );
  }
}
