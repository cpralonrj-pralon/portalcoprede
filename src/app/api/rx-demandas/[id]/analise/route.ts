import { NextResponse } from 'next/server';
import * as z from 'zod';
import { resolveAuthenticatedRxActor } from '@/lib/rx-demandas/auth-actor';
import {
  RxServiceError,
  registrarDiagnosticoRx,
} from '@/lib/rx-demandas/service';

export const dynamic = 'force-dynamic';

const analiseSchema = z.object({
  resultado_diagnostico: z.enum([
    'Fibra Confirmada',
    'Fibra Descartada',
    'Análise Inconclusiva',
  ]),
  diagnostico_tecnico: z
    .string()
    .trim()
    .min(5, 'Informe o diagnóstico técnico obrigatório (mínimo 5 caracteres).'),
  acoes_realizadas: z.string().trim().optional().nullable(),
  observacao_solicitante: z.string().trim().optional().nullable(),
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
    const parsed = analiseSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            'Dados inválidos para registro do diagnóstico.',
        },
        { status: 400 }
      );
    }

    const demanda = await registrarDiagnosticoRx(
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
    console.error('Erro em POST /api/rx-demandas/[id]/analise:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao registrar diagnóstico técnico.' },
      { status: 500 }
    );
  }
}
