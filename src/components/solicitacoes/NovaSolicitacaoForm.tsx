'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { createClient } from '@/lib/supabase/client';
import { Profile, Cidade, Rota, TipoProblema } from '@/types/database';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Upload,
  File,
  X,
  CheckCircle,
  HelpCircle,
  Paperclip,
} from 'lucide-react';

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

const solicitacaoSchema = z
  .object({
    cidade_id: z.string().min(1, 'Selecione uma cidade ativa.'),
    node: z
      .string()
      .min(2, 'O Node deve ter ao menos 2 caracteres.')
      .transform((val) => val.trim().toUpperCase()),
    metragem: z.coerce
      .number({ invalid_type_error: 'Informe uma metragem válida.' })
      .min(0, 'A metragem não pode ser negativa.'),
    tipo_problema_id: z.string().min(1, 'Selecione o tipo do problema.'),
    problema_outro: z.string().optional(),
    rota_id: z.string().min(1, 'Selecione uma rota.'),
    impacto: z.enum(['Com Impacto', 'Sem Impacto']),
    prioridade: z.enum(['Baixa', 'Média', 'Alta', 'Crítica']),
    clientes_impactados: z.coerce
      .number({ invalid_type_error: 'Informe a quantidade de clientes.' })
      .min(0, 'Não pode ser negativo.')
      .default(0),
    descricao: z.string().min(10, 'A descrição detalhada deve ter ao menos 10 caracteres.'),
    contato: z.string().optional(),
    prazo_necessario: z.string().optional(),
    justificativa_critica: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    // Se "Com Impacto", clientes_impactados é obrigatório e > 0
    if (data.impacto === 'Com Impacto' && data.clientes_impactados <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['clientes_impactados'],
        message: 'Para solicitações com impacto, informe a quantidade estimada de clientes afetados.',
      });
    }

    // Se Sem Impacto e Prioridade Crítica, exige justificativa
    if (data.impacto === 'Sem Impacto' && data.prioridade === 'Crítica' && (!data.justificativa_critica || data.justificativa_critica.length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['justificativa_critica'],
        message: 'Prioridade Crítica sem impacto exige uma justificativa operacional detalhada.',
      });
    }
  });

type SolicitacaoFormValues = z.infer<typeof solicitacaoSchema>;

interface NovaSolicitacaoFormProps {
  profile: Profile;
  cidades: Cidade[];
  tiposProblema: TipoProblema[];
  rotas: Rota[];
}

export function NovaSolicitacaoForm({
  profile,
  cidades,
  tiposProblema,
  rotas,
}: NovaSolicitacaoFormProps) {
  const router = useRouter();
  const supabase = createClient();

  const [selectedCidade, setSelectedCidade] = useState<string>(cidades[0]?.id || '');
  const [filteredRotas, setFilteredRotas] = useState<Rota[]>([]);
  const [isOutroProblema, setIsOutroProblema] = useState<boolean>(false);
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<SolicitacaoFormValues>({
    resolver: zodResolver(solicitacaoSchema),
    defaultValues: {
      cidade_id: cidades[0]?.id || '',
      impacto: 'Sem Impacto',
      prioridade: 'Média',
      clientes_impactados: 0,
      metragem: 0,
      contato: profile.telefone || profile.email,
    },
  });

  const watchImpacto = watch('impacto');
  const watchPrioridade = watch('prioridade');
  const watchTipoProblema = watch('tipo_problema_id');

  // Filtrar rotas por cidade selecionada
  useEffect(() => {
    if (selectedCidade) {
      const related = rotas.filter((r) => r.cidade_id === selectedCidade && r.ativo);
      setFilteredRotas(related.length > 0 ? related : rotas.filter((r) => r.ativo));
      if (related.length > 0) {
        setValue('rota_id', related[0].id);
      }
    }
  }, [selectedCidade, rotas, setValue]);

  // Verificar se tipo de problema é "Outros"
  useEffect(() => {
    const selected = tiposProblema.find((tp) => tp.id === watchTipoProblema);
    if (selected && selected.nome.toLowerCase().includes('outro')) {
      setIsOutroProblema(true);
    } else {
      setIsOutroProblema(false);
    }
  }, [watchTipoProblema, tiposProblema]);

  // Regra visual de impacto
  useEffect(() => {
    if (watchImpacto === 'Com Impacto') {
      if (watchPrioridade === 'Baixa') {
        setValue('prioridade', 'Alta');
      }
    } else {
      setValue('clientes_impactados', 0);
    }
  }, [watchImpacto, watchPrioridade, setValue]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const incomingFiles = Array.from(e.target.files);
    const validFiles: File[] = [];

    for (const f of incomingFiles) {
      if (!ALLOWED_MIME_TYPES.includes(f.type)) {
        toast.error(`Arquivo ${f.name} possui tipo não permitido.`);
        continue;
      }
      if (f.size > MAX_FILE_SIZE_BYTES) {
        toast.error(`Arquivo ${f.name} excede o limite máximo de 10 MB.`);
        continue;
      }
      validFiles.push(f);
    }

    setFiles((prev) => [...prev, ...validFiles]);
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const onSubmit = async (data: SolicitacaoFormValues) => {
    setSubmitting(true);
    try {
      // 1. Inserir a solicitação no Supabase (o trigger gera o protocolo seguro automaticamente)
      const { data: novaSolicitacao, error: insertError } = await supabase
        .from('solicitacoes')
        .insert({
          solicitante_id: profile.id,
          cidade_id: data.cidade_id,
          node: data.node,
          metragem: data.metragem,
          tipo_problema_id: data.tipo_problema_id,
          problema_outro: isOutroProblema ? data.problema_outro : null,
          rota_id: data.rota_id,
          impacto: data.impacto,
          prioridade: data.prioridade,
          clientes_impactados: data.impacto === 'Com Impacto' ? data.clientes_impactados : 0,
          descricao:
            data.prioridade === 'Crítica' && data.impacto === 'Sem Impacto' && data.justificativa_critica
              ? `${data.descricao}\n\n[JUSTIFICATIVA PRIORIDADE CRÍTICA]: ${data.justificativa_critica}`
              : data.descricao,
          contato: data.contato || null,
          prazo_necessario: data.prazo_necessario ? new Date(data.prazo_necessario).toISOString() : null,
          status: 'Nova',
        })
        .select('*')
        .single();

      if (insertError || !novaSolicitacao) {
        throw new Error(insertError?.message || 'Erro ao registrar solicitação no banco.');
      }

      // 2. Upload seguro de anexos (se houver)
      if (files.length > 0) {
        for (const file of files) {
          const fileExt = file.name.split('.').pop();
          const uniqueId = crypto.randomUUID();
          const cleanFileName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
          const storagePath = `solicitacoes/${novaSolicitacao.id}/${uniqueId}-${cleanFileName}`;

          const { error: uploadError } = await supabase.storage
            .from('solicitacoes-anexos')
            .upload(storagePath, file, {
              cacheControl: '3600',
              upsert: false,
            });

          if (!uploadError) {
            await supabase.from('anexos').insert({
              solicitacao_id: novaSolicitacao.id,
              usuario_id: profile.id,
              nome_arquivo: file.name,
              caminho_arquivo: storagePath,
              tipo_arquivo: file.type || fileExt || 'application/octet-stream',
              tamanho_bytes: file.size,
            });
          } else {
            console.error('Erro ao subir anexo:', uploadError);
          }
        }
      }

      // 3. Criar notificação para equipe operacional
      await supabase.from('notificacoes').insert({
        usuario_id: profile.id,
        solicitacao_id: novaSolicitacao.id,
        titulo: `Solicitação ${novaSolicitacao.protocolo} Criada`,
        mensagem: `Sua solicitação no Node ${novaSolicitacao.node} foi aberta com prioridade ${novaSolicitacao.prioridade}.`,
        link: `/portal/solicitacoes/${novaSolicitacao.id}`,
      });

      toast.success(
        `Solicitação ${novaSolicitacao.protocolo} cadastrada com sucesso!`,
        { duration: 5000 }
      );

      // Redireciona diretamente para a página de detalhes da solicitação
      router.push(`/portal/solicitacoes/${novaSolicitacao.id}`);
      router.refresh();
    } catch (err: unknown) {
      console.error(err);
      toast.error('Erro ao cadastrar solicitação. Verifique os campos.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="border-[#D0D5DD] shadow-md max-w-4xl mx-auto">
      <CardHeader className="pb-4 mb-4">
        <div>
          <CardTitle className="text-xl text-[#101828]">Abertura de Nova Solicitação</CardTitle>
          <CardDescription>
            Preencha os dados operacionais da demanda com precisão para agilizar a triagem e atendimento pela equipe COP Rede.
          </CardDescription>
        </div>
      </CardHeader>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Seção 1: Localização e Infraestrutura */}
        <div>
          <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 pb-1 border-b border-gray-100 flex items-center gap-1.5">
            1. Dados de Rede e Localização
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Cidade"
              required
              {...register('cidade_id')}
              error={errors.cidade_id?.message}
              onChange={(e) => {
                setSelectedCidade(e.target.value);
                setValue('cidade_id', e.target.value);
              }}
              options={cidades
                .filter((c) => c.ativo)
                .map((c) => ({
                  value: c.id,
                  label: `${c.nome} - ${c.uf}`,
                }))}
            />

            <Input
              label="Node"
              required
              placeholder="Ex: SPO-NDA-01"
              {...register('node')}
              error={errors.node?.message}
              helperText="Converte automaticamente para maiúsculas"
            />

            <Input
              label="Metragem estimada"
              required
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              rightAddon={<span className="font-semibold text-gray-600">m</span>}
              {...register('metragem')}
              error={errors.metragem?.message}
            />
          </div>

          <div className="mt-4">
            <Select
              label="Rota Operacional"
              required
              {...register('rota_id')}
              error={errors.rota_id?.message}
              options={filteredRotas.map((r) => ({
                value: r.id,
                label: r.codigo ? `${r.codigo} - ${r.nome}` : r.nome,
              }))}
            />
          </div>
        </div>

        {/* Seção 2: Classificação Operacional e Impacto */}
        <div>
          <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 pb-1 border-b border-gray-100 flex items-center gap-1.5">
            2. Classificação do Problema e Impacto
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Qual o problema?"
              required
              {...register('tipo_problema_id')}
              error={errors.tipo_problema_id?.message}
              options={tiposProblema
                .filter((tp) => tp.ativo)
                .map((tp) => ({
                  value: tp.id,
                  label: tp.nome,
                }))}
            />

            <Select
              label="Classificação de Impacto"
              required
              {...register('impacto')}
              error={errors.impacto?.message}
              options={[
                { value: 'Sem Impacto', label: 'Sem Impacto na Operação' },
                { value: 'Com Impacto', label: 'COM IMPACTO (Afeta Clientes/Serviço)' },
              ]}
            />
          </div>

          {/* Campo condicional para problema "Outros" */}
          {isOutroProblema && (
            <div className="mt-3 p-3 bg-gray-50 rounded-md border border-gray-200 animate-in fade-in">
              <Input
                label="Descreva o problema específico"
                required
                placeholder="Especifique a natureza da anomalia identificada"
                {...register('problema_outro')}
                error={errors.problema_outro?.message}
              />
            </div>
          )}

          {/* Alerta e campos quando "Com Impacto" */}
          {watchImpacto === 'Com Impacto' && (
            <div className="mt-4 p-4 rounded-lg bg-red-50 border border-red-200 animate-in fade-in">
              <div className="flex items-start gap-2 mb-3">
                <AlertTriangle className="w-5 h-5 text-[#E2231A] shrink-0 mt-0.5" />
                <div>
                  <h5 className="text-sm font-bold text-[#E2231A]">
                    Atenção: Solicitação com Impacto Operacional
                  </h5>
                  <p className="text-xs text-red-700">
                    Demandas com impacto geram alarme prioritário na central COP Rede. É obrigatório informar a estimativa de clientes afetados.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Quantidade estimada de clientes afetados"
                  required
                  type="number"
                  min="1"
                  placeholder="Ex: 150"
                  {...register('clientes_impactados')}
                  error={errors.clientes_impactados?.message}
                />

                <Select
                  label="Prioridade Obrigatória"
                  required
                  {...register('prioridade')}
                  error={errors.prioridade?.message}
                  options={[
                    { value: 'Alta', label: 'Alta (SLA 4h)' },
                    { value: 'Crítica', label: 'Crítica (SLA 2h)' },
                  ]}
                />
              </div>
            </div>
          )}

          {/* Quando "Sem Impacto", opções normais de prioridade */}
          {watchImpacto === 'Sem Impacto' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
              <Select
                label="Prioridade Operacional"
                required
                {...register('prioridade')}
                error={errors.prioridade?.message}
                options={[
                  { value: 'Baixa', label: 'Baixa (SLA 24h)' },
                  { value: 'Média', label: 'Média (SLA 12h)' },
                  { value: 'Alta', label: 'Alta (SLA 8h)' },
                  { value: 'Crítica', label: 'Crítica (Requer justificativa)' },
                ]}
              />

              <Input
                label="Prazo Necessário Desejado (Opcional)"
                type="datetime-local"
                {...register('prazo_necessario')}
                error={errors.prazo_necessario?.message}
              />
            </div>
          )}

          {/* Justificativa caso Sem Impacto + Prioridade Crítica */}
          {watchImpacto === 'Sem Impacto' && watchPrioridade === 'Crítica' && (
            <div className="mt-3 p-3 bg-amber-50 rounded-md border border-amber-200 animate-in fade-in">
              <Input
                label="Justificativa para Prioridade Crítica sem impacto direto"
                required
                placeholder="Ex: Risco iminente de rompimento em rodovia ou obra civil urgente"
                {...register('justificativa_critica')}
                error={errors.justificativa_critica?.message}
              />
            </div>
          )}
        </div>

        {/* Seção 3: Descrição e Contato */}
        <div>
          <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 pb-1 border-b border-gray-100 flex items-center gap-1.5">
            3. Descrição Detalhada e Contato
          </h4>

          <div className="space-y-4">
            <Textarea
              label="Descrição Detalhada da Solicitação"
              required
              rows={4}
              placeholder="Descreva minuciosamente o ponto de referência, km da rodovia, postes envolvidos, sintomas ópticos observados e instruções de acesso..."
              {...register('descricao')}
              error={errors.descricao?.message}
            />

            <Input
              label="Contato Direto do Solicitante (Telefone / Teams)"
              placeholder="Telefone, celular ou canal de comunicação rápida"
              {...register('contato')}
              error={errors.contato?.message}
            />
          </div>
        </div>

        {/* Seção 4: Inclusão de Anexos */}
        <div>
          <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 pb-1 border-b border-gray-100 flex items-center gap-1.5">
            4. Anexos e Evidências
          </h4>

          <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-[#E2231A] transition-colors bg-gray-50/50">
            <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-gray-700">
              Arraste arquivos ou clique para selecionar
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Formatos aceitos: PDF, PNG, JPG, JPEG, XLSX, CSV, TXT (Máx. 10 MB por arquivo)
            </p>
            <input
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.xlsx,.csv,.txt"
              className="hidden"
              id="file-upload"
              onChange={handleFileChange}
            />
            <label htmlFor="file-upload" className="inline-block mt-3">
              <span className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-xs text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 cursor-pointer">
                <Paperclip className="w-3.5 h-3.5 mr-1.5" />
                Selecionar do computador
              </span>
            </label>
          </div>

          {files.length > 0 && (
            <div className="mt-3 space-y-2">
              <span className="text-xs font-semibold text-gray-700">
                Arquivos selecionados ({files.length}):
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {files.map((file, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-2.5 rounded-md border border-gray-200 bg-white text-xs shadow-2xs"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <File className="w-4 h-4 text-gray-400 shrink-0" />
                      <span className="truncate font-medium text-gray-800">{file.name}</span>
                      <span className="text-gray-400 text-[10px] whitespace-nowrap">
                        ({(file.size / (1024 * 1024)).toFixed(2)} MB)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFile(idx)}
                      className="text-gray-400 hover:text-red-600 p-1 rounded"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Rodapé e Ação de Envio */}
        <div className="pt-4 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={() => router.back()}
            disabled={submitting}
          >
            Cancelar
          </Button>

          <Button
            type="submit"
            variant="primary"
            className="w-full sm:w-auto px-8"
            isLoading={submitting}
            leftIcon={<CheckCircle className="w-4 h-4" />}
          >
            Cadastrar Solicitação
          </Button>
        </div>
      </form>
    </Card>
  );
}
