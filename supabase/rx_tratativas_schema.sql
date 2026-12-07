/*
  PORTAL COP REDE - MODULO GESTAO DE TRATATIVAS RX E INTEGRACAO WHATSAPP
  Script idempotente e nao destrutivo para execucao no SQL Editor do Supabase Principal.
  NAO remove nem altera tabelas existentes.
*/

-- 1. FUNCAO DE NORMALIZACAO CANONICA (SEM ACENTOS / MAIUSCULAS)
CREATE OR REPLACE FUNCTION public.normalize_rx_text(input_text TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT regexp_replace(
        trim(
            translate(
                upper(COALESCE(input_text, '')),
                'ÁÀÂÃÄÅÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
                'AAAAAAEEEEIIIIOOOOOUUUUCN'
            )
        ),
        '\s+',
        ' ',
        'g'
    );
$$;

-- 2. CATALOGO DE REGIONAIS (ADMINISTRÁVEL PELO PORTAL)
CREATE TABLE IF NOT EXISTS public.rx_regionais (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    codigo TEXT NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    ufs TEXT[] NOT NULL DEFAULT '{}',
    grupos_headend TEXT[] NOT NULL DEFAULT '{}',
    whatsapp_grupo_jid TEXT,
    whatsapp_grupo_nome TEXT,
    ativo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_rx_regionais_codigo ON public.rx_regionais(codigo);
CREATE INDEX IF NOT EXISTS idx_rx_regionais_ativo ON public.rx_regionais(ativo);

-- 3. VINCULO FLEXIVEL USUARIO <-> REGIONAIS (N:N)
CREATE TABLE IF NOT EXISTS public.rx_usuario_regionais (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    regional_id UUID NOT NULL REFERENCES public.rx_regionais(id) ON DELETE CASCADE,
    ativo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    CONSTRAINT uq_rx_usuario_regional UNIQUE (usuario_id, regional_id)
);

CREATE INDEX IF NOT EXISTS idx_rx_usr_reg_usuario ON public.rx_usuario_regionais(usuario_id);
CREATE INDEX IF NOT EXISTS idx_rx_usr_reg_regional ON public.rx_usuario_regionais(regional_id);

-- 4. VINCULO FLEXIVEL USUARIO <-> CIDADES (N:N)
CREATE TABLE IF NOT EXISTS public.rx_usuario_cidades (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    cidade_id UUID REFERENCES public.cidades(id) ON DELETE SET NULL,
    cidade_nome TEXT NOT NULL,
    cidade_normalizada TEXT NOT NULL,
    uf VARCHAR(2) NOT NULL,
    ativo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    CONSTRAINT uq_rx_usuario_cidade UNIQUE (usuario_id, cidade_normalizada, uf)
);

CREATE INDEX IF NOT EXISTS idx_rx_usr_cid_usuario ON public.rx_usuario_cidades(usuario_id);
CREATE INDEX IF NOT EXISTS idx_rx_usr_cid_norm_uf ON public.rx_usuario_cidades(cidade_normalizada, uf);

-- 5. VINCULO USUARIO <-> WHATSAPP (AUTENTICACAO DO BOT)
CREATE TABLE IF NOT EXISTS public.rx_usuario_whatsapp (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    whatsapp_numero TEXT NOT NULL,
    whatsapp_jid TEXT NOT NULL UNIQUE,
    ativo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    CONSTRAINT uq_rx_usuario_whatsapp_num UNIQUE (whatsapp_numero)
);

CREATE INDEX IF NOT EXISTS idx_rx_usr_wpp_usuario ON public.rx_usuario_whatsapp(usuario_id);
CREATE INDEX IF NOT EXISTS idx_rx_usr_wpp_jid ON public.rx_usuario_whatsapp(whatsapp_jid);

-- 6. SEQUENCIA ANUAL DE PROTOCOLO RX (RX-ANO-000001)
CREATE TABLE IF NOT EXISTS public.rx_protocolo_seq (
    ano INTEGER PRIMARY KEY,
    ultimo_valor INTEGER NOT NULL DEFAULT 0
);

CREATE OR REPLACE FUNCTION public.gerar_proximo_protocolo_rx()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    ano_atual INTEGER;
    proximo_val INTEGER;
    protocolo_gerado TEXT;
BEGIN
    ano_atual := EXTRACT(YEAR FROM timezone('America/Sao_Paulo'::text, now()))::INTEGER;

    INSERT INTO public.rx_protocolo_seq (ano, ultimo_valor)
    VALUES (ano_atual, 1)
    ON CONFLICT (ano)
    DO UPDATE SET ultimo_valor = public.rx_protocolo_seq.ultimo_valor + 1
    RETURNING ultimo_valor INTO proximo_val;

    protocolo_gerado := 'RX-' || ano_atual::TEXT || '-' || LPAD(proximo_val::TEXT, 6, '0');
    RETURN protocolo_gerado;
END;
$$;

-- 7. TABELA PRINCIPAL: DEMANDAS RX (TRATATIVAS DE FIBRA)
CREATE TABLE IF NOT EXISTS public.rx_demandas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    protocolo TEXT NOT NULL UNIQUE,
    ocorrencia_chave TEXT NOT NULL,
    ciclo_alarme TEXT NOT NULL,
    node TEXT NOT NULL,
    cidade TEXT NOT NULL,
    cidade_normalizada TEXT NOT NULL,
    uf VARCHAR(2) NOT NULL,
    regional_id UUID REFERENCES public.rx_regionais(id) ON DELETE SET NULL,
    regional_codigo TEXT NOT NULL,
    regional_nome TEXT NOT NULL,
    grupo_headend TEXT,
    cluster TEXT,
    cmts_list TEXT[] NOT NULL DEFAULT '{}',
    incidente_sgo TEXT,
    status_rx_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    prioridade TEXT NOT NULL DEFAULT 'Alta' CHECK (
        prioridade IN ('Baixa', 'Média', 'Alta', 'Crítica')
    ),
    motivo_encaminhamento TEXT NOT NULL,
    observacao_cop TEXT,
    encaminhado_por_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    encaminhado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    solicitante_responsavel_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    assumido_em TIMESTAMPTZ,

    /* SEPARACAO CONCEITUAL DOS 3 ESTADOS */
    status_fluxo TEXT NOT NULL DEFAULT 'Aguardando Solicitante' CHECK (
        status_fluxo IN (
            'Aguardando Solicitante',
            'Em Análise',
            'Aguardando Informações',
            'Diagnóstico Devolvido ao COP',
            'Em Acompanhamento',
            'Resolvida',
            'Encerrada',
            'Cancelada'
        )
    ),
    resultado_diagnostico TEXT NOT NULL DEFAULT 'Pendente' CHECK (
        resultado_diagnostico IN (
            'Pendente',
            'Fibra Confirmada',
            'Fibra Descartada',
            'Análise Inconclusiva'
        )
    ),
    status_pendencia_fibra TEXT NOT NULL DEFAULT 'Sem Pendência' CHECK (
        status_pendencia_fibra IN (
            'Sem Pendência',
            'Pendência Aberta',
            'Em Tratamento de Campo',
            'Aguardando Validação COP',
            'Resolvida'
        )
    ),

    diagnostico_tecnico TEXT,
    acoes_realizadas TEXT,
    observacao_solicitante TEXT,
    diagnostico_registrado_em TIMESTAMPTZ,
    diagnostico_devolvido_em TIMESTAMPTZ,
    previsao_normalizacao TIMESTAMPTZ,
    pendencia_resolvida_em TIMESTAMPTZ,
    encerrado_em TIMESTAMPTZ,
    encerrado_por_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    motivo_cancelamento TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

-- Indice parcial unico: impede demandas duplicadas para a mesma ocorrencia RX ativa,
-- mas permite novo encaminhamento quando o mesmo node tiver um novo ciclo de alarme ou apos encerramento.
CREATE UNIQUE INDEX IF NOT EXISTS uq_rx_demandas_ocorrencia_ativa
    ON public.rx_demandas(ocorrencia_chave)
    WHERE status_fluxo NOT IN ('Resolvida', 'Encerrada', 'Cancelada');

CREATE INDEX IF NOT EXISTS idx_rx_demandas_protocolo ON public.rx_demandas(protocolo);
CREATE INDEX IF NOT EXISTS idx_rx_demandas_node ON public.rx_demandas(node);
CREATE INDEX IF NOT EXISTS idx_rx_demandas_regional ON public.rx_demandas(regional_id, regional_codigo);
CREATE INDEX IF NOT EXISTS idx_rx_demandas_cidade_uf ON public.rx_demandas(cidade_normalizada, uf);
CREATE INDEX IF NOT EXISTS idx_rx_demandas_status_fluxo ON public.rx_demandas(status_fluxo);
CREATE INDEX IF NOT EXISTS idx_rx_demandas_resultado ON public.rx_demandas(resultado_diagnostico);
CREATE INDEX IF NOT EXISTS idx_rx_demandas_pendencia ON public.rx_demandas(status_pendencia_fibra);
CREATE INDEX IF NOT EXISTS idx_rx_demandas_responsavel ON public.rx_demandas(solicitante_responsavel_id);
CREATE INDEX IF NOT EXISTS idx_rx_demandas_encaminhado_em ON public.rx_demandas(encaminhado_em DESC);
CREATE INDEX IF NOT EXISTS idx_rx_demandas_sgo ON public.rx_demandas(incidente_sgo);

-- 8. HISTORICO E AUDITORIA COMPLETA DAS DEMANDAS RX
CREATE TABLE IF NOT EXISTS public.rx_demandas_historico (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    demanda_id UUID NOT NULL REFERENCES public.rx_demandas(id) ON DELETE CASCADE,
    tipo_evento TEXT NOT NULL,
    usuario_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    usuario_nome TEXT NOT NULL,
    perfil TEXT NOT NULL,
    origem TEXT NOT NULL DEFAULT 'PORTAL' CHECK (
        origem IN ('PORTAL', 'WHATSAPP', 'AUTOMACAO')
    ),
    valor_anterior JSONB,
    valor_novo JSONB,
    observacao TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_rx_hist_demanda ON public.rx_demandas_historico(demanda_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rx_hist_tipo ON public.rx_demandas_historico(tipo_evento);

-- 9. ANEXOS / EVIDENCIAS DAS DEMANDAS RX
CREATE TABLE IF NOT EXISTS public.rx_demandas_anexos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    demanda_id UUID NOT NULL REFERENCES public.rx_demandas(id) ON DELETE CASCADE,
    usuario_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    nome_arquivo TEXT NOT NULL,
    caminho_arquivo TEXT NOT NULL,
    tipo_arquivo TEXT NOT NULL,
    tamanho_bytes BIGINT NOT NULL,
    origem TEXT NOT NULL DEFAULT 'PORTAL' CHECK (
        origem IN ('PORTAL', 'WHATSAPP', 'AUTOMACAO')
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_rx_anexos_demanda ON public.rx_demandas_anexos(demanda_id);

-- 10. FILA PERSISTENTE DE EVENTOS PARA NOTIFICACAO EXTERNA (N8N / WHATSAPP)
CREATE TABLE IF NOT EXISTS public.rx_eventos_outbox (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key TEXT NOT NULL UNIQUE,
    demanda_id UUID NOT NULL REFERENCES public.rx_demandas(id) ON DELETE CASCADE,
    protocolo TEXT NOT NULL,
    tipo_evento TEXT NOT NULL,
    regional_id UUID REFERENCES public.rx_regionais(id) ON DELETE SET NULL,
    regional_codigo TEXT,
    destino_grupo_jid TEXT,
    mensagem_formatada TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'PENDENTE' CHECK (
        status IN ('PENDENTE', 'PROCESSANDO', 'ENVIADO', 'ERRO', 'CANCELADO')
    ),
    tentativas INTEGER NOT NULL DEFAULT 0,
    max_tentativas INTEGER NOT NULL DEFAULT 5,
    ultimo_erro TEXT,
    proxima_tentativa_em TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    enviado_em TIMESTAMPTZ,
    provider_message_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_rx_outbox_status_prox ON public.rx_eventos_outbox(status, proxima_tentativa_em);
CREATE INDEX IF NOT EXISTS idx_rx_outbox_demanda ON public.rx_eventos_outbox(demanda_id);

-- 11. CONTROLE DE CONTEXTO DE CONVERSAS DO BOT WHATSAPP
CREATE TABLE IF NOT EXISTS public.rx_whatsapp_contextos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_jid TEXT NOT NULL,
    participante_jid TEXT NOT NULL,
    usuario_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    demanda_id UUID REFERENCES public.rx_demandas(id) ON DELETE CASCADE,
    protocolo TEXT,
    etapa TEXT NOT NULL,
    dados_parciais JSONB NOT NULL DEFAULT '{}'::jsonb,
    ultima_interacao_em TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    expira_em TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    CONSTRAINT uq_rx_wpp_contexto_participante UNIQUE (grupo_jid, participante_jid)
);

CREATE INDEX IF NOT EXISTS idx_rx_wpp_ctx_expira ON public.rx_whatsapp_contextos(expira_em);

-- 12. LOG E IDEMPOTENCIA DE MENSAGENS RECEBIDAS DO WHATSAPP
CREATE TABLE IF NOT EXISTS public.rx_whatsapp_mensagens_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_message_id TEXT NOT NULL UNIQUE,
    grupo_jid TEXT NOT NULL,
    participante_jid TEXT NOT NULL,
    usuario_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    protocolo TEXT,
    conteudo TEXT,
    comando_interpretado TEXT,
    resultado TEXT NOT NULL,
    resposta_enviada TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_rx_wpp_log_created ON public.rx_whatsapp_mensagens_log(created_at DESC);

-- 13. TRIGGERS DE UPDATED_AT (REUTILIZANDO public.handle_updated_at EXISTENTE)
DROP TRIGGER IF EXISTS trg_rx_regionais_updated_at ON public.rx_regionais;
CREATE TRIGGER trg_rx_regionais_updated_at
    BEFORE UPDATE ON public.rx_regionais
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_rx_usr_wpp_updated_at ON public.rx_usuario_whatsapp;
CREATE TRIGGER trg_rx_usr_wpp_updated_at
    BEFORE UPDATE ON public.rx_usuario_whatsapp
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_rx_demandas_updated_at ON public.rx_demandas;
CREATE TRIGGER trg_rx_demandas_updated_at
    BEFORE UPDATE ON public.rx_demandas
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_rx_outbox_updated_at ON public.rx_eventos_outbox;
CREATE TRIGGER trg_rx_outbox_updated_at
    BEFORE UPDATE ON public.rx_eventos_outbox
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 14. FUNCAO AUXILIAR DE AUTORIZACAO REGIONAL/CIDADE PARA RLS
CREATE OR REPLACE FUNCTION public.usuario_pode_acessar_demanda_rx(
    p_regional_id UUID,
    p_regional_codigo TEXT,
    p_cidade_norm TEXT,
    p_uf TEXT,
    p_responsavel_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT
        public.is_user_active()
        AND (
            public.is_analista_or_admin()
            OR (p_responsavel_id IS NOT NULL AND p_responsavel_id = auth.uid())
            OR EXISTS (
                SELECT 1
                FROM public.rx_usuario_regionais ur
                JOIN public.rx_regionais r ON r.id = ur.regional_id
                WHERE ur.usuario_id = auth.uid()
                  AND ur.ativo = true
                  AND r.ativo = true
                  AND (
                      (p_regional_id IS NOT NULL AND ur.regional_id = p_regional_id)
                      OR (p_regional_codigo IS NOT NULL AND upper(r.codigo) = upper(p_regional_codigo))
                      OR (p_uf IS NOT NULL AND upper(p_uf) = ANY(r.ufs))
                  )
            )
            OR EXISTS (
                SELECT 1
                FROM public.rx_usuario_cidades uc
                WHERE uc.usuario_id = auth.uid()
                  AND uc.ativo = true
                  AND uc.cidade_normalizada = public.normalize_rx_text(p_cidade_norm)
                  AND upper(uc.uf) = upper(COALESCE(p_uf, ''))
            )
        );
$$;

-- 15. FUNCAO ATOMICA PARA ASSUMIR DEMANDA RX (EVITA ATRIBUICAO SIMULTANEA)
CREATE OR REPLACE FUNCTION public.assumir_demanda_rx_atomico(
    p_demanda_id UUID,
    p_usuario_id UUID
)
RETURNS SETOF public.rx_demandas
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    UPDATE public.rx_demandas
       SET solicitante_responsavel_id = p_usuario_id,
           assumido_em = timezone('America/Sao_Paulo'::text, now()),
           status_fluxo = 'Em Análise',
           updated_at = timezone('America/Sao_Paulo'::text, now())
     WHERE id = p_demanda_id
       AND status_fluxo = 'Aguardando Solicitante'
       AND solicitante_responsavel_id IS NULL
    RETURNING *;
END;
$$;

-- 16. ROW LEVEL SECURITY (RLS) EM TODAS AS NOVAS TABELAS
ALTER TABLE public.rx_regionais ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rx_usuario_regionais ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rx_usuario_cidades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rx_usuario_whatsapp ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rx_protocolo_seq ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rx_demandas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rx_demandas_historico ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rx_demandas_anexos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rx_eventos_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rx_whatsapp_contextos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rx_whatsapp_mensagens_log ENABLE ROW LEVEL SECURITY;

-- Policies: rx_regionais
DROP POLICY IF EXISTS "rx_regionais_select_auth" ON public.rx_regionais;
CREATE POLICY "rx_regionais_select_auth" ON public.rx_regionais
    FOR SELECT TO authenticated
    USING (public.is_user_active());

DROP POLICY IF EXISTS "rx_regionais_admin_all" ON public.rx_regionais;
CREATE POLICY "rx_regionais_admin_all" ON public.rx_regionais
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Policies: rx_usuario_regionais
DROP POLICY IF EXISTS "rx_usr_reg_select_own_or_staff" ON public.rx_usuario_regionais;
CREATE POLICY "rx_usr_reg_select_own_or_staff" ON public.rx_usuario_regionais
    FOR SELECT TO authenticated
    USING (usuario_id = auth.uid() OR public.is_analista_or_admin());

DROP POLICY IF EXISTS "rx_usr_reg_admin_all" ON public.rx_usuario_regionais;
CREATE POLICY "rx_usr_reg_admin_all" ON public.rx_usuario_regionais
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Policies: rx_usuario_cidades
DROP POLICY IF EXISTS "rx_usr_cid_select_own_or_staff" ON public.rx_usuario_cidades;
CREATE POLICY "rx_usr_cid_select_own_or_staff" ON public.rx_usuario_cidades
    FOR SELECT TO authenticated
    USING (usuario_id = auth.uid() OR public.is_analista_or_admin());

DROP POLICY IF EXISTS "rx_usr_cid_admin_all" ON public.rx_usuario_cidades;
CREATE POLICY "rx_usr_cid_admin_all" ON public.rx_usuario_cidades
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Policies: rx_usuario_whatsapp
DROP POLICY IF EXISTS "rx_usr_wpp_select_own_or_admin" ON public.rx_usuario_whatsapp;
CREATE POLICY "rx_usr_wpp_select_own_or_admin" ON public.rx_usuario_whatsapp
    FOR SELECT TO authenticated
    USING (usuario_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "rx_usr_wpp_admin_all" ON public.rx_usuario_whatsapp;
CREATE POLICY "rx_usr_wpp_admin_all" ON public.rx_usuario_whatsapp
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Policies: rx_demandas
DROP POLICY IF EXISTS "rx_demandas_select_escopo" ON public.rx_demandas;
CREATE POLICY "rx_demandas_select_escopo" ON public.rx_demandas
    FOR SELECT TO authenticated
    USING (
        public.usuario_pode_acessar_demanda_rx(
            regional_id,
            regional_codigo,
            cidade_normalizada,
            uf,
            solicitante_responsavel_id
        )
    );

DROP POLICY IF EXISTS "rx_demandas_insert_cop" ON public.rx_demandas;
CREATE POLICY "rx_demandas_insert_cop" ON public.rx_demandas
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_analista_or_admin()
        AND encaminhado_por_id = auth.uid()
    );

DROP POLICY IF EXISTS "rx_demandas_update_cop" ON public.rx_demandas;
CREATE POLICY "rx_demandas_update_cop" ON public.rx_demandas
    FOR UPDATE TO authenticated
    USING (public.is_analista_or_admin())
    WITH CHECK (public.is_analista_or_admin());

DROP POLICY IF EXISTS "rx_demandas_update_solicitante" ON public.rx_demandas;
CREATE POLICY "rx_demandas_update_solicitante" ON public.rx_demandas
    FOR UPDATE TO authenticated
    USING (
        public.is_user_active()
        AND public.usuario_pode_acessar_demanda_rx(
            regional_id,
            regional_codigo,
            cidade_normalizada,
            uf,
            solicitante_responsavel_id
        )
        AND (
            solicitante_responsavel_id IS NULL
            OR solicitante_responsavel_id = auth.uid()
        )
    )
    WITH CHECK (
        public.is_user_active()
        AND solicitante_responsavel_id = auth.uid()
    );

-- Policies: rx_demandas_historico
DROP POLICY IF EXISTS "rx_hist_select_escopo" ON public.rx_demandas_historico;
CREATE POLICY "rx_hist_select_escopo" ON public.rx_demandas_historico
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.rx_demandas d
            WHERE d.id = public.rx_demandas_historico.demanda_id
              AND public.usuario_pode_acessar_demanda_rx(
                  d.regional_id,
                  d.regional_codigo,
                  d.cidade_normalizada,
                  d.uf,
                  d.solicitante_responsavel_id
              )
        )
    );

-- Policies: rx_demandas_anexos
DROP POLICY IF EXISTS "rx_anexos_select_escopo" ON public.rx_demandas_anexos;
CREATE POLICY "rx_anexos_select_escopo" ON public.rx_demandas_anexos
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.rx_demandas d
            WHERE d.id = public.rx_demandas_anexos.demanda_id
              AND public.usuario_pode_acessar_demanda_rx(
                  d.regional_id,
                  d.regional_codigo,
                  d.cidade_normalizada,
                  d.uf,
                  d.solicitante_responsavel_id
              )
        )
    );

-- Policies: tabelas de integracao WhatsApp/Outbox (somente admin leitura; escrita via service_role)
DROP POLICY IF EXISTS "rx_outbox_select_admin" ON public.rx_eventos_outbox;
CREATE POLICY "rx_outbox_select_admin" ON public.rx_eventos_outbox
    FOR SELECT TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS "rx_wpp_ctx_select_admin" ON public.rx_whatsapp_contextos;
CREATE POLICY "rx_wpp_ctx_select_admin" ON public.rx_whatsapp_contextos
    FOR SELECT TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS "rx_wpp_log_select_admin" ON public.rx_whatsapp_mensagens_log;
CREATE POLICY "rx_wpp_log_select_admin" ON public.rx_whatsapp_mensagens_log
    FOR SELECT TO authenticated
    USING (public.is_admin());

-- Policies complementares de Storage (prefixo rx-demandas/{demanda_id}/...)
DROP POLICY IF EXISTS "storage_rx_demandas_select" ON storage.objects;
CREATE POLICY "storage_rx_demandas_select" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'solicitacoes-anexos'
        AND public.is_user_active()
        AND name LIKE 'rx-demandas/%'
        AND (
            public.is_analista_or_admin()
            OR EXISTS (
                SELECT 1 FROM public.rx_demandas d
                WHERE name LIKE ('rx-demandas/' || d.id::text || '/%')
                  AND public.usuario_pode_acessar_demanda_rx(
                      d.regional_id,
                      d.regional_codigo,
                      d.cidade_normalizada,
                      d.uf,
                      d.solicitante_responsavel_id
                  )
            )
        )
    );

DROP POLICY IF EXISTS "storage_rx_demandas_insert" ON storage.objects;
CREATE POLICY "storage_rx_demandas_insert" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'solicitacoes-anexos'
        AND public.is_user_active()
        AND name LIKE 'rx-demandas/%'
        AND (
            public.is_analista_or_admin()
            OR EXISTS (
                SELECT 1 FROM public.rx_demandas d
                WHERE name LIKE ('rx-demandas/' || d.id::text || '/%')
                  AND public.usuario_pode_acessar_demanda_rx(
                      d.regional_id,
                      d.regional_codigo,
                      d.cidade_normalizada,
                      d.uf,
                      d.solicitante_responsavel_id
                  )
            )
        )
    );
