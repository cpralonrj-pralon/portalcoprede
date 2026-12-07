import { NextResponse } from 'next/server';
import { resolveAuthenticatedRxActor } from '@/lib/rx-demandas/auth-actor';
import {
  RxServiceError,
  assertActorCanAccessDemanda,
  findDemandaByIdOrProtocolo,
  registrarHistoricoRx,
} from '@/lib/rx-demandas/service';

export const dynamic = 'force-dynamic';

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'text/plain',
];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export async function POST(
  request: Request,
  context: { params: { id: string } }
) {
  const auth = await resolveAuthenticatedRxActor();
  if ('error' in auth) return auth.error;

  try {
    const demanda = await findDemandaByIdOrProtocolo(
      auth.admin,
      context.params.id
    );
    if (!demanda) {
      throw new RxServiceError('Demanda RX não encontrada.', 404);
    }

    await assertActorCanAccessDemanda(auth.admin, auth.actor, demanda);

    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json(
        { error: 'Selecione um arquivo válido para anexar.' },
        { status: 400 }
      );
    }

    if (file.type && !ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json(
        {
          error:
            'Tipo de arquivo não permitido. Use PDF, PNG, JPG, XLSX, CSV ou TXT.',
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'O arquivo excede o limite máximo de 10 MB.' },
        { status: 400 }
      );
    }

    const uniqueId = crypto.randomUUID();
    const cleanFileName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
    const storagePath = `rx-demandas/${demanda.id}/${uniqueId}-${cleanFileName}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await auth.admin.storage
      .from('solicitacoes-anexos')
      .upload(storagePath, buffer, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      });

    if (uploadError) {
      throw new RxServiceError(
        `Erro ao enviar evidência ao Storage: ${uploadError.message}`,
        500
      );
    }

    const { data: insertedAnexo, error: dbErr } = await auth.admin
      .from('rx_demandas_anexos')
      .insert({
        demanda_id: demanda.id,
        usuario_id: auth.actor.id,
        nome_arquivo: file.name,
        caminho_arquivo: storagePath,
        tipo_arquivo: file.type || 'application/octet-stream',
        tamanho_bytes: file.size,
        origem: 'PORTAL',
      })
      .select('*')
      .single();

    if (dbErr || !insertedAnexo) {
      throw new RxServiceError(
        dbErr?.message || 'Erro ao registrar anexo no banco.',
        500
      );
    }

    await registrarHistoricoRx(auth.admin, {
      demandaId: demanda.id,
      tipoEvento: 'EVIDENCIA_ANEXADA',
      actor: auth.actor,
      origem: 'PORTAL',
      valorNovo: { nome_arquivo: file.name, tamanho_bytes: file.size },
      observacao: `Evidência anexada: ${file.name}`,
    });

    const { data: signed } = await auth.admin.storage
      .from('solicitacoes-anexos')
      .createSignedUrl(storagePath, 3600);

    return NextResponse.json(
      {
        success: true,
        anexo: {
          ...insertedAnexo,
          signed_url: signed?.signedUrl || null,
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    if (err instanceof RxServiceError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    console.error('Erro em POST /api/rx-demandas/[id]/anexos:', err);
    return NextResponse.json(
      { error: err.message || 'Erro ao anexar evidência.' },
      { status: 500 }
    );
  }
}
