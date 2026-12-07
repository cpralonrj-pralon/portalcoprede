import { NextResponse } from 'next/server';
import { resolveAuthenticatedRxActor } from '@/lib/rx-demandas/auth-actor';
import {
  RxServiceError,
  obterDemandaRxDetalhes,
} from '@/lib/rx-demandas/service';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: { id: string } }
) {
  const auth = await resolveAuthenticatedRxActor();
  if ('error' in auth) return auth.error;

  try {
    const detalhes = await obterDemandaRxDetalhes(
      auth.admin,
      auth.actor,
      context.params.id
    );

    const d = detalhes.demanda;
    const isStaff =
      auth.actor.perfil === 'analista' || auth.actor.perfil === 'administrador';
    const isResponsavel = d.solicitante_responsavel_id === auth.actor.id;

    return NextResponse.json({
      ...detalhes,
      permissions: {
        canAssumir: d.status_fluxo === 'Aguardando Solicitante',
        canAnalisar:
          (isResponsavel || isStaff) &&
          (d.status_fluxo === 'Em Análise' ||
            d.status_fluxo === 'Aguardando Informações'),
        canAtualizarPendencia:
          (isResponsavel || isStaff) &&
          d.resultado_diagnostico === 'Fibra Confirmada' &&
          d.status_pendencia_fibra !== 'Resolvida' &&
          d.status_fluxo !== 'Encerrada' &&
          d.status_fluxo !== 'Cancelada',
        canGerenciarCop: isStaff,
      },
    });
  } catch (err: any) {
    if (err instanceof RxServiceError) {
      return NextResponse.json(
        { error: err.message, ...(err.details || {}) },
        { status: err.statusCode }
      );
    }
    console.error('Erro em GET /api/rx-demandas/[id]:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao carregar demanda RX.' },
      { status: 500 }
    );
  }
}
