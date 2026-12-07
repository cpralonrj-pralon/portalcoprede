import { NextResponse } from 'next/server';
import { resolveAuthenticatedRxActor } from '@/lib/rx-demandas/auth-actor';
import { RxServiceError, assumirDemandaRx } from '@/lib/rx-demandas/service';

export const dynamic = 'force-dynamic';

export async function POST(
  _request: Request,
  context: { params: { id: string } }
) {
  const auth = await resolveAuthenticatedRxActor();
  if ('error' in auth) return auth.error;

  try {
    const demanda = await assumirDemandaRx(
      auth.admin,
      auth.actor,
      context.params.id,
      'PORTAL'
    );

    return NextResponse.json({
      success: true,
      demanda,
    });
  } catch (err: any) {
    if (err instanceof RxServiceError) {
      return NextResponse.json(
        { error: err.message, ...(err.details || {}) },
        { status: err.statusCode }
      );
    }
    console.error('Erro em POST /api/rx-demandas/[id]/assumir:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao assumir demanda RX.' },
      { status: 500 }
    );
  }
}
