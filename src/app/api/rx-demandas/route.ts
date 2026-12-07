import { NextResponse } from 'next/server';
import * as z from 'zod';
import { resolveAuthenticatedRxActor } from '@/lib/rx-demandas/auth-actor';
import {
  RxServiceError,
  encaminharDemandaRx,
  listarDemandasRx,
} from '@/lib/rx-demandas/service';

export const dynamic = 'force-dynamic';

const encaminharSchema = z.object({
  node: z.string().trim().min(2, 'Informe o Node.'),
  cidade: z.string().trim().min(2, 'Informe a Cidade.'),
  uf: z.string().trim().length(2, 'Informe a UF (2 letras).'),
  regional_id: z.string().uuid().optional().nullable(),
  regional_codigo: z.string().trim().optional().nullable(),
  grupo_headend: z.string().trim().optional().nullable(),
  cluster: z.string().trim().optional().nullable(),
  cmts_list: z.array(z.string()).optional(),
  incidente_sgo: z.string().trim().optional().nullable(),
  ciclo_alarme: z.string().trim().optional().nullable(),
  status_rx_snapshot: z.record(z.unknown()).optional(),
  prioridade: z.enum(['Baixa', 'Média', 'Alta', 'Crítica']).default('Alta'),
  motivo_encaminhamento: z
    .string()
    .trim()
    .min(5, 'Informe o motivo do encaminhamento (mínimo 5 caracteres).'),
  observacao_cop: z.string().trim().optional().nullable(),
});

export async function GET(request: Request) {
  const auth = await resolveAuthenticatedRxActor();
  if ('error' in auth) return auth.error;

  try {
    const { searchParams } = new URL(request.url);
    const result = await listarDemandasRx(auth.admin, auth.actor, {
      regional: searchParams.get('regional'),
      cidade: searchParams.get('cidade'),
      status_fluxo: searchParams.get('status_fluxo'),
      resultado_diagnostico: searchParams.get('resultado_diagnostico'),
      status_pendencia_fibra: searchParams.get('status_pendencia_fibra'),
      prioridade: searchParams.get('prioridade'),
      node: searchParams.get('node'),
      protocolo: searchParams.get('protocolo'),
      incidente_sgo: searchParams.get('incidente_sgo'),
      responsavel_id: searchParams.get('responsavel_id'),
      search: searchParams.get('search'),
    });

    return NextResponse.json({
      ...result,
      currentUser: {
        id: auth.actor.id,
        nome_completo: auth.actor.nome_completo,
        perfil: auth.actor.perfil,
      },
    });
  } catch (err: any) {
    if (err instanceof RxServiceError) {
      return NextResponse.json(
        { error: err.message, ...(err.details || {}) },
        { status: err.statusCode }
      );
    }
    console.error('Erro em GET /api/rx-demandas:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao listar demandas RX.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await resolveAuthenticatedRxActor();
  if ('error' in auth) return auth.error;

  try {
    const raw = await request.json();
    const parsed = encaminharSchema.safeParse(raw);

    if (!parsed.success) {
      const firstMsg =
        parsed.error.issues[0]?.message || 'Dados inválidos para encaminhamento.';
      return NextResponse.json(
        { error: firstMsg, issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const result = await encaminharDemandaRx(auth.admin, auth.actor, {
      ...parsed.data,
      origem: 'PORTAL',
    });

    return NextResponse.json(
      {
        success: true,
        demanda: result.demanda,
        notificacoesEnviadas: result.notificacoesEnviadas,
      },
      { status: 201 }
    );
  } catch (err: any) {
    if (err instanceof RxServiceError) {
      return NextResponse.json(
        { error: err.message, ...(err.details || {}) },
        { status: err.statusCode }
      );
    }
    console.error('Erro em POST /api/rx-demandas:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao encaminhar demanda RX.' },
      { status: 500 }
    );
  }
}
