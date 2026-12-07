import { NextResponse } from 'next/server';
import * as z from 'zod';
import { resolveAuthenticatedRxActor } from '@/lib/rx-demandas/auth-actor';
import {
  RxServiceError,
  atualizarPendenciaFibraRx,
} from '@/lib/rx-demandas/service';

export const dynamic = 'force-dynamic';

const pendenciaSchema = z.object({
  status_pendencia_fibra: z.enum([
    'Pendência Aberta',
    'Em Tratamento de Campo',
    'Aguardando Validação COP',
    'Resolvida',
  ]),
  observacao: z
    .string()
    .trim()
    .min(3, 'Informe a atualização da pendência (mínimo 3 caracteres).'),
  previsao_normalizacao: z.string().trim().optional().nullable(),
});

export async function POST(
  request: Request,
  context: { params: { id: string } }
) {
  const auth = await resolveAuthenticatedRxActor();
  if ('error' in auth) return auth.error;

  try {
    const raw = await request.json();
    const parsed = pendenciaSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            'Dados inválidos para atualização de pendência.',
        },
        { status: 400 }
      );
    }

    const demanda = await atualizarPendenciaFibraRx(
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
    console.error('Erro em POST /api/rx-demandas/[id]/pendencia:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao atualizar pendência de fibra.' },
      { status: 500 }
    );
  }
}
