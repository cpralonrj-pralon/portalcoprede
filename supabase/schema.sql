/*
  PORTAL COP REDE - SUPABASE POSTGRESQL SCHEMA & RLS POLICIES
*/

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. ENUMS & DOMAINS
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('solicitante', 'analista', 'administrador');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE user_status AS ENUM ('pendente', 'ativo', 'bloqueado', 'rejeitado');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE solicitacao_status AS ENUM (
        'Nova',
        'Aguardando Triagem',
        'Em Análise',
        'Em Tratamento',
        'Aguardando Informação',
        'Concluída',
        'Cancelada',
        'Rejeitada',
        'Duplicada',
        'Encaminhada'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE solicitacao_impacto AS ENUM ('Com Impacto', 'Sem Impacto');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE solicitacao_prioridade AS ENUM ('Baixa', 'Média', 'Alta', 'Crítica');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 3. CIDADES
CREATE TABLE IF NOT EXISTS public.cidades (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome TEXT NOT NULL UNIQUE,
    uf VARCHAR(2) NOT NULL DEFAULT 'SP',
    ativo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

-- 4. ROTAS
CREATE TABLE IF NOT EXISTS public.rotas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cidade_id UUID NOT NULL REFERENCES public.cidades(id) ON DELETE RESTRICT,
    nome TEXT NOT NULL,
    codigo TEXT,
    ativo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

-- 5. TIPOS DE PROBLEMA
CREATE TABLE IF NOT EXISTS public.tipos_problema (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome TEXT NOT NULL UNIQUE,
    descricao TEXT,
    sla_padrao_horas INTEGER DEFAULT 24,
    ativo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

-- 6. CONFIGURACOES SLA
CREATE TABLE IF NOT EXISTS public.configuracoes_sla (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    prioridade TEXT NOT NULL CHECK (prioridade IN ('Baixa', 'Média', 'Alta', 'Crítica')),
    impacto TEXT NOT NULL CHECK (impacto IN ('Com Impacto', 'Sem Impacto')),
    tipo_problema_id UUID REFERENCES public.tipos_problema(id) ON DELETE CASCADE,
    horas NUMERIC(6,2) NOT NULL,
    tipo_contagem TEXT NOT NULL DEFAULT 'corridas' CHECK (tipo_contagem IN ('corridas', 'uteis')),
    percentual_alerta NUMERIC(5,2) NOT NULL DEFAULT 80.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    CONSTRAINT uq_config_sla UNIQUE (prioridade, impacto, tipo_problema_id)
);

-- 7. PROFILES (Extende auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    nome_completo TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    matricula TEXT NOT NULL,
    area TEXT NOT NULL,
    regional TEXT NOT NULL,
    cidade_id UUID REFERENCES public.cidades(id) ON DELETE SET NULL,
    telefone TEXT,
    perfil TEXT NOT NULL DEFAULT 'solicitante' CHECK (perfil IN ('solicitante', 'analista', 'administrador')),
    status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'ativo', 'bloqueado', 'rejeitado')),
    ultimo_acesso TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

-- 8. SEQUENCIA DE PROTOCOLO ANUAL
CREATE TABLE IF NOT EXISTS public.protocolo_seq (
    ano INTEGER PRIMARY KEY,
    ultimo_valor INTEGER NOT NULL DEFAULT 0
);

-- Funcao segura para obter proximo protocolo
CREATE OR REPLACE FUNCTION public.gerar_protocolo()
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
    
    INSERT INTO public.protocolo_seq (ano, ultimo_valor)
    VALUES (ano_atual, 1)
    ON CONFLICT (ano)
    DO UPDATE SET ultimo_valor = public.protocolo_seq.ultimo_valor + 1
    RETURNING ultimo_valor INTO proximo_val;

    protocolo_gerado := 'COP-' || ano_atual::TEXT || '-' || LPAD(proximo_val::TEXT, 6, '0');
    RETURN protocolo_gerado;
END;
$$;

-- 9. SOLICITACOES
CREATE TABLE IF NOT EXISTS public.solicitacoes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    protocolo TEXT UNIQUE NOT NULL,
    solicitante_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    responsavel_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    cidade_id UUID NOT NULL REFERENCES public.cidades(id) ON DELETE RESTRICT,
    node TEXT NOT NULL,
    metragem NUMERIC(10,2) NOT NULL CHECK (metragem >= 0),
    tipo_problema_id UUID NOT NULL REFERENCES public.tipos_problema(id) ON DELETE RESTRICT,
    problema_outro TEXT,
    rota_id UUID NOT NULL REFERENCES public.rotas(id) ON DELETE RESTRICT,
    impacto TEXT NOT NULL CHECK (impacto IN ('Com Impacto', 'Sem Impacto')),
    prioridade TEXT NOT NULL CHECK (prioridade IN ('Baixa', 'Média', 'Alta', 'Crítica')),
    clientes_impactados INTEGER NOT NULL DEFAULT 0 CHECK (clientes_impactados >= 0),
    descricao TEXT NOT NULL,
    contato TEXT,
    prazo_necessario TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'Nova' CHECK (
        status IN (
            'Nova',
            'Aguardando Triagem',
            'Em Análise',
            'Em Tratamento',
            'Aguardando Informação',
            'Concluída',
            'Cancelada',
            'Rejeitada',
            'Duplicada',
            'Encaminhada'
        )
    ),
    solucao TEXT,
    protocolo_duplicado TEXT,
    area_encaminhada TEXT,
    motivo_cancelamento TEXT,
    motivo_rejeicao TEXT,
    prazo_sla TIMESTAMPTZ,
    iniciado_em TIMESTAMPTZ,
    concluido_em TIMESTAMPTZ,
    cancelado_em TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

-- 10. COMENTARIOS
CREATE TABLE IF NOT EXISTS public.comentarios (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    solicitacao_id UUID NOT NULL REFERENCES public.solicitacoes(id) ON DELETE CASCADE,
    usuario_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    comentario TEXT NOT NULL,
    interno BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

-- 11. ANEXOS
CREATE TABLE IF NOT EXISTS public.anexos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    solicitacao_id UUID NOT NULL REFERENCES public.solicitacoes(id) ON DELETE CASCADE,
    comentario_id UUID REFERENCES public.comentarios(id) ON DELETE SET NULL,
    usuario_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    nome_arquivo TEXT NOT NULL,
    caminho_arquivo TEXT NOT NULL,
    tipo_arquivo TEXT NOT NULL,
    tamanho_bytes BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

-- 12. HISTORICO DE SOLICITACOES
CREATE TABLE IF NOT EXISTS public.historico_solicitacoes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    solicitacao_id UUID NOT NULL REFERENCES public.solicitacoes(id) ON DELETE CASCADE,
    usuario_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    acao TEXT NOT NULL,
    status_anterior TEXT,
    status_novo TEXT,
    valor_anterior JSONB,
    valor_novo JSONB,
    observacao TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

-- 13. NOTIFICACOES
CREATE TABLE IF NOT EXISTS public.notificacoes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    solicitacao_id UUID REFERENCES public.solicitacoes(id) ON DELETE CASCADE,
    titulo TEXT NOT NULL,
    mensagem TEXT NOT NULL,
    lida BOOLEAN NOT NULL DEFAULT false,
    link TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

-- 14. AVALIACOES
CREATE TABLE IF NOT EXISTS public.avaliacoes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    solicitacao_id UUID NOT NULL REFERENCES public.solicitacoes(id) ON DELETE CASCADE,
    usuario_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    nota INTEGER NOT NULL CHECK (nota >= 1 AND nota <= 5),
    comentario TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    CONSTRAINT uq_avaliacao_solicitacao UNIQUE (solicitacao_id)
);

-- 15. LOGS AUDITORIA
CREATE TABLE IF NOT EXISTS public.logs_auditoria (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    solicitacao_id UUID REFERENCES public.solicitacoes(id) ON DELETE SET NULL,
    acao TEXT NOT NULL,
    detalhes JSONB,
    ip TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

-- INDICES PARA ALTA PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_solicitacoes_protocolo ON public.solicitacoes(protocolo);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_solicitante ON public.solicitacoes(solicitante_id);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_responsavel ON public.solicitacoes(responsavel_id);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_status ON public.solicitacoes(status);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_cidade ON public.solicitacoes(cidade_id);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_node ON public.solicitacoes(node);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_rota ON public.solicitacoes(rota_id);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_impacto ON public.solicitacoes(impacto);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_prioridade ON public.solicitacoes(prioridade);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_prazo_sla ON public.solicitacoes(prazo_sla);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_created_at ON public.solicitacoes(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comentarios_solicitacao ON public.comentarios(solicitacao_id);
CREATE INDEX IF NOT EXISTS idx_anexos_solicitacao ON public.anexos(solicitacao_id);
CREATE INDEX IF NOT EXISTS idx_historico_solicitacao ON public.historico_solicitacoes(solicitacao_id);
CREATE INDEX IF NOT EXISTS idx_notificacoes_usuario ON public.notificacoes(usuario_id, lida);

-- TRIGGERS E FUNCOES AUTOMATICAS

CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('America/Sao_Paulo'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_cidades_updated_at ON public.cidades;
CREATE TRIGGER trg_cidades_updated_at BEFORE UPDATE ON public.cidades FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_rotas_updated_at ON public.rotas;
CREATE TRIGGER trg_rotas_updated_at BEFORE UPDATE ON public.rotas FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_tipos_problema_updated_at ON public.tipos_problema;
CREATE TRIGGER trg_tipos_problema_updated_at BEFORE UPDATE ON public.tipos_problema FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_config_sla_updated_at ON public.configuracoes_sla;
CREATE TRIGGER trg_config_sla_updated_at BEFORE UPDATE ON public.configuracoes_sla FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_solicitacoes_updated_at ON public.solicitacoes;
CREATE TRIGGER trg_solicitacoes_updated_at BEFORE UPDATE ON public.solicitacoes FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_comentarios_updated_at ON public.comentarios;
CREATE TRIGGER trg_comentarios_updated_at BEFORE UPDATE ON public.comentarios FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Trigger para definir protocolo e SLA ao criar solicitacao
CREATE OR REPLACE FUNCTION public.handle_nova_solicitacao()
RETURNS TRIGGER AS $$
DECLARE
    horas_sla NUMERIC(6,2);
BEGIN
    IF NEW.protocolo IS NULL OR NEW.protocolo = '' THEN
        NEW.protocolo := public.gerar_protocolo();
    END IF;

    NEW.node := UPPER(TRIM(NEW.node));

    IF NEW.prazo_sla IS NULL THEN
        SELECT horas INTO horas_sla
        FROM public.configuracoes_sla
        WHERE prioridade = NEW.prioridade
          AND impacto = NEW.impacto
          AND (tipo_problema_id IS NULL OR tipo_problema_id = NEW.tipo_problema_id)
        ORDER BY tipo_problema_id NULLS LAST
        LIMIT 1;

        IF horas_sla IS NULL THEN
            IF NEW.prioridade = 'Crítica' THEN horas_sla := 2;
            ELSIF NEW.prioridade = 'Alta' THEN horas_sla := 4;
            ELSIF NEW.prioridade = 'Média' THEN horas_sla := 12;
            ELSE horas_sla := 24;
            END IF;
        END IF;

        NEW.prazo_sla := timezone('America/Sao_Paulo'::text, now()) + (horas_sla || ' hours')::INTERVAL;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_solicitacoes_before_insert ON public.solicitacoes;
CREATE TRIGGER trg_solicitacoes_before_insert
BEFORE INSERT ON public.solicitacoes
FOR EACH ROW
EXECUTE FUNCTION public.handle_nova_solicitacao();

-- Trigger para registrar criacao no historico
CREATE OR REPLACE FUNCTION public.handle_solicitacao_after_insert()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.historico_solicitacoes (
        solicitacao_id,
        usuario_id,
        acao,
        status_anterior,
        status_novo,
        valor_novo,
        observacao
    ) VALUES (
        NEW.id,
        NEW.solicitante_id,
        'Criação da Solicitação',
        NULL,
        NEW.status,
        jsonb_build_object(
            'protocolo', NEW.protocolo,
            'prioridade', NEW.prioridade,
            'impacto', NEW.impacto,
            'node', NEW.node,
            'metragem', NEW.metragem
        ),
        'Solicitação registrada com sucesso no sistema'
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_solicitacoes_after_insert ON public.solicitacoes;
CREATE TRIGGER trg_solicitacoes_after_insert
AFTER INSERT ON public.solicitacoes
FOR EACH ROW
EXECUTE FUNCTION public.handle_solicitacao_after_insert();

-- Trigger para registrar alteracoes no historico
CREATE OR REPLACE FUNCTION public.handle_solicitacao_after_update()
RETURNS TRIGGER AS $$
DECLARE
    current_uid UUID;
BEGIN
    current_uid := auth.uid();

    IF OLD.status IS DISTINCT FROM NEW.status THEN
        IF NEW.status = 'Em Tratamento' AND OLD.iniciado_em IS NULL THEN
            NEW.iniciado_em := timezone('America/Sao_Paulo'::text, now());
        ELSIF NEW.status = 'Concluída' AND OLD.concluido_em IS NULL THEN
            NEW.concluido_em := timezone('America/Sao_Paulo'::text, now());
        ELSIF NEW.status = 'Cancelada' AND OLD.cancelado_em IS NULL THEN
            NEW.cancelado_em := timezone('America/Sao_Paulo'::text, now());
        END IF;

        INSERT INTO public.historico_solicitacoes (
            solicitacao_id,
            usuario_id,
            acao,
            status_anterior,
            status_novo,
            observacao
        ) VALUES (
            NEW.id,
            current_uid,
            'Mudança de Status',
            OLD.status,
            NEW.status,
            COALESCE(NEW.solucao, NEW.motivo_cancelamento, NEW.motivo_rejeicao, 'Status alterado para ' || NEW.status)
        );
    END IF;

    IF OLD.responsavel_id IS DISTINCT FROM NEW.responsavel_id THEN
        INSERT INTO public.historico_solicitacoes (
            solicitacao_id,
            usuario_id,
            acao,
            status_anterior,
            status_novo,
            valor_anterior,
            valor_novo,
            observacao
        ) VALUES (
            NEW.id,
            current_uid,
            'Alteração de Responsável',
            OLD.status,
            NEW.status,
            jsonb_build_object('responsavel_id', OLD.responsavel_id),
            jsonb_build_object('responsavel_id', NEW.responsavel_id),
            'Responsável técnico atualizado'
        );
    END IF;

    IF OLD.prioridade IS DISTINCT FROM NEW.prioridade THEN
        INSERT INTO public.historico_solicitacoes (
            solicitacao_id,
            usuario_id,
            acao,
            valor_anterior,
            valor_novo,
            observacao
        ) VALUES (
            NEW.id,
            current_uid,
            'Alteração de Prioridade',
            jsonb_build_object('prioridade', OLD.prioridade),
            jsonb_build_object('prioridade', NEW.prioridade),
            'Prioridade reclassificada de ' || OLD.prioridade || ' para ' || NEW.prioridade
        );
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_solicitacoes_after_update ON public.solicitacoes;
CREATE TRIGGER trg_solicitacoes_after_update
BEFORE UPDATE ON public.solicitacoes
FOR EACH ROW
EXECUTE FUNCTION public.handle_solicitacao_after_update();

-- Sincronizacao automatica do novo usuario com a tabela profiles
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (
        id,
        nome_completo,
        email,
        matricula,
        area,
        regional,
        cidade_id,
        telefone,
        perfil,
        status
    ) VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'nome_completo', 'Usuário COP'),
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'matricula', 'PENDENTE'),
        COALESCE(NEW.raw_user_meta_data->>'area', 'Operações'),
        COALESCE(NEW.raw_user_meta_data->>'regional', 'Sudeste'),
        (NEW.raw_user_meta_data->>'cidade_id')::UUID,
        NEW.raw_user_meta_data->>'telefone',
        'solicitante',
        'pendente'
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();

-- ROW LEVEL SECURITY (RLS) POLICIES

ALTER TABLE public.cidades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rotas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tipos_problema ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.configuracoes_sla ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.solicitacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comentarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anexos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historico_solicitacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notificacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.avaliacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.logs_auditoria ENABLE ROW LEVEL SECURITY;

-- Helper functions
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT perfil FROM public.profiles WHERE id = auth.uid() AND status = 'ativo';
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE id = auth.uid() AND perfil = 'administrador' AND status = 'ativo'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_analista_or_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE id = auth.uid() AND perfil IN ('analista', 'administrador') AND status = 'ativo'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_user_active()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE id = auth.uid() AND status = 'ativo'
    );
$$;

-- POLICIES: CIDADES
DROP POLICY IF EXISTS "cidades_select_policy" ON public.cidades;
CREATE POLICY "cidades_select_policy" ON public.cidades
    FOR SELECT TO authenticated
    USING (ativo = true OR public.is_analista_or_admin());

DROP POLICY IF EXISTS "cidades_admin_all" ON public.cidades;
CREATE POLICY "cidades_admin_all" ON public.cidades
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- POLICIES: ROTAS
DROP POLICY IF EXISTS "rotas_select_policy" ON public.rotas;
CREATE POLICY "rotas_select_policy" ON public.rotas
    FOR SELECT TO authenticated
    USING (ativo = true OR public.is_analista_or_admin());

DROP POLICY IF EXISTS "rotas_admin_all" ON public.rotas;
CREATE POLICY "rotas_admin_all" ON public.rotas
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- POLICIES: TIPOS DE PROBLEMA
DROP POLICY IF EXISTS "tipos_problema_select_policy" ON public.tipos_problema;
CREATE POLICY "tipos_problema_select_policy" ON public.tipos_problema
    FOR SELECT TO authenticated
    USING (ativo = true OR public.is_analista_or_admin());

DROP POLICY IF EXISTS "tipos_problema_admin_all" ON public.tipos_problema;
CREATE POLICY "tipos_problema_admin_all" ON public.tipos_problema
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- POLICIES: CONFIGURACOES SLA
DROP POLICY IF EXISTS "config_sla_select_policy" ON public.configuracoes_sla;
CREATE POLICY "config_sla_select_policy" ON public.configuracoes_sla
    FOR SELECT TO authenticated
    USING (true);

DROP POLICY IF EXISTS "config_sla_admin_all" ON public.configuracoes_sla;
CREATE POLICY "config_sla_admin_all" ON public.configuracoes_sla
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- POLICIES: PROFILES
DROP POLICY IF EXISTS "profiles_select_own_or_staff" ON public.profiles;
CREATE POLICY "profiles_select_own_or_staff" ON public.profiles
    FOR SELECT TO authenticated
    USING (
        id = auth.uid() 
        OR public.is_analista_or_admin()
    );

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
    FOR UPDATE TO authenticated
    USING (id = auth.uid())
    WITH CHECK (
        id = auth.uid() 
        AND perfil = (SELECT perfil FROM public.profiles WHERE id = auth.uid())
        AND status = (SELECT status FROM public.profiles WHERE id = auth.uid())
    );

DROP POLICY IF EXISTS "profiles_admin_update" ON public.profiles;
CREATE POLICY "profiles_admin_update" ON public.profiles
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- POLICIES: SOLICITACOES
DROP POLICY IF EXISTS "solicitacoes_select_policy" ON public.solicitacoes;
CREATE POLICY "solicitacoes_select_policy" ON public.solicitacoes
    FOR SELECT TO authenticated
    USING (
        public.is_user_active() AND (
            solicitante_id = auth.uid()
            OR public.is_analista_or_admin()
        )
    );

DROP POLICY IF EXISTS "solicitacoes_insert_policy" ON public.solicitacoes;
CREATE POLICY "solicitacoes_insert_policy" ON public.solicitacoes
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_user_active()
        AND solicitante_id = auth.uid()
        AND status = 'Nova'
    );

DROP POLICY IF EXISTS "solicitacoes_update_solicitante" ON public.solicitacoes;
CREATE POLICY "solicitacoes_update_solicitante" ON public.solicitacoes
    FOR UPDATE TO authenticated
    USING (
        public.is_user_active()
        AND solicitante_id = auth.uid()
        AND status IN ('Nova', 'Aguardando Triagem')
    )
    WITH CHECK (
        public.is_user_active()
        AND solicitante_id = auth.uid()
        AND status IN ('Nova', 'Aguardando Triagem', 'Cancelada')
    );

DROP POLICY IF EXISTS "solicitacoes_update_staff" ON public.solicitacoes;
CREATE POLICY "solicitacoes_update_staff" ON public.solicitacoes
    FOR UPDATE TO authenticated
    USING (public.is_analista_or_admin())
    WITH CHECK (public.is_analista_or_admin());

-- POLICIES: COMENTARIOS
DROP POLICY IF EXISTS "comentarios_select_policy" ON public.comentarios;
CREATE POLICY "comentarios_select_policy" ON public.comentarios
    FOR SELECT TO authenticated
    USING (
        public.is_user_active() AND (
            public.is_analista_or_admin()
            OR (
                interno = false
                AND EXISTS (
                    SELECT 1 FROM public.solicitacoes
                    WHERE public.solicitacoes.id = public.comentarios.solicitacao_id
                      AND public.solicitacoes.solicitante_id = auth.uid()
                )
            )
        )
    );

DROP POLICY IF EXISTS "comentarios_insert_policy" ON public.comentarios;
CREATE POLICY "comentarios_insert_policy" ON public.comentarios
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_user_active()
        AND usuario_id = auth.uid()
        AND (
            public.is_analista_or_admin()
            OR (
                interno = false
                AND EXISTS (
                    SELECT 1 FROM public.solicitacoes
                    WHERE public.solicitacoes.id = solicitacao_id
                      AND public.solicitacoes.solicitante_id = auth.uid()
                )
            )
        )
    );

-- POLICIES: ANEXOS
DROP POLICY IF EXISTS "anexos_select_policy" ON public.anexos;
CREATE POLICY "anexos_select_policy" ON public.anexos
    FOR SELECT TO authenticated
    USING (
        public.is_user_active() AND (
            public.is_analista_or_admin()
            OR EXISTS (
                SELECT 1 FROM public.solicitacoes
                WHERE public.solicitacoes.id = public.anexos.solicitacao_id
                  AND public.solicitacoes.solicitante_id = auth.uid()
            )
        )
    );

DROP POLICY IF EXISTS "anexos_insert_policy" ON public.anexos;
CREATE POLICY "anexos_insert_policy" ON public.anexos
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_user_active()
        AND usuario_id = auth.uid()
        AND (
            public.is_analista_or_admin()
            OR EXISTS (
                SELECT 1 FROM public.solicitacoes
                WHERE public.solicitacoes.id = solicitacao_id
                  AND public.solicitacoes.solicitante_id = auth.uid()
            )
        )
    );

DROP POLICY IF EXISTS "anexos_delete_policy" ON public.anexos;
CREATE POLICY "anexos_delete_policy" ON public.anexos
    FOR DELETE TO authenticated
    USING (
        public.is_admin()
        OR (usuario_id = auth.uid() AND public.is_analista_or_admin())
    );

-- POLICIES: HISTORICO
DROP POLICY IF EXISTS "historico_select_policy" ON public.historico_solicitacoes;
CREATE POLICY "historico_select_policy" ON public.historico_solicitacoes
    FOR SELECT TO authenticated
    USING (
        public.is_user_active() AND (
            public.is_analista_or_admin()
            OR EXISTS (
                SELECT 1 FROM public.solicitacoes
                WHERE public.solicitacoes.id = public.historico_solicitacoes.solicitacao_id
                  AND public.solicitacoes.solicitante_id = auth.uid()
            )
        )
    );

DROP POLICY IF EXISTS "historico_insert_policy" ON public.historico_solicitacoes;
CREATE POLICY "historico_insert_policy" ON public.historico_solicitacoes
    FOR INSERT TO authenticated
    WITH CHECK (true);

-- POLICIES: NOTIFICACOES
DROP POLICY IF EXISTS "notificacoes_select_policy" ON public.notificacoes;
CREATE POLICY "notificacoes_select_policy" ON public.notificacoes
    FOR SELECT TO authenticated
    USING (usuario_id = auth.uid());

DROP POLICY IF EXISTS "notificacoes_update_policy" ON public.notificacoes;
CREATE POLICY "notificacoes_update_policy" ON public.notificacoes
    FOR UPDATE TO authenticated
    USING (usuario_id = auth.uid())
    WITH CHECK (usuario_id = auth.uid());

-- POLICIES: AVALIACOES
DROP POLICY IF EXISTS "avaliacoes_select_policy" ON public.avaliacoes;
CREATE POLICY "avaliacoes_select_policy" ON public.avaliacoes
    FOR SELECT TO authenticated
    USING (
        public.is_analista_or_admin()
        OR usuario_id = auth.uid()
    );

DROP POLICY IF EXISTS "avaliacoes_insert_policy" ON public.avaliacoes;
CREATE POLICY "avaliacoes_insert_policy" ON public.avaliacoes
    FOR INSERT TO authenticated
    WITH CHECK (
        usuario_id = auth.uid()
        AND EXISTS (
            SELECT 1 FROM public.solicitacoes
            WHERE public.solicitacoes.id = solicitacao_id
              AND public.solicitacoes.solicitante_id = auth.uid()
              AND public.solicitacoes.status = 'Concluída'
        )
    );

-- POLICIES: LOGS AUDITORIA
DROP POLICY IF EXISTS "logs_auditoria_select_policy" ON public.logs_auditoria;
CREATE POLICY "logs_auditoria_select_policy" ON public.logs_auditoria
    FOR SELECT TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS "logs_auditoria_insert_policy" ON public.logs_auditoria;
CREATE POLICY "logs_auditoria_insert_policy" ON public.logs_auditoria
    FOR INSERT TO authenticated
    WITH CHECK (true);

-- STORAGE BUCKET CONFIGURATION & RLS
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'solicitacoes-anexos',
    'solicitacoes-anexos',
    false,
    10485760,
    ARRAY[
        'application/pdf',
        'image/png',
        'image/jpeg',
        'image/jpg',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/csv',
        'text/plain'
    ]
)
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY[
        'application/pdf',
        'image/png',
        'image/jpeg',
        'image/jpg',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/csv',
        'text/plain'
    ];

DROP POLICY IF EXISTS "storage_objects_select" ON storage.objects;
CREATE POLICY "storage_objects_select" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'solicitacoes-anexos'
        AND public.is_user_active()
        AND (
            public.is_analista_or_admin()
            OR (
                EXISTS (
                    SELECT 1 FROM public.solicitacoes s
                    WHERE s.solicitante_id = auth.uid()
                      AND name LIKE ('solicitacoes/' || s.id::text || '/%')
                )
            )
        )
    );

DROP POLICY IF EXISTS "storage_objects_insert" ON storage.objects;
CREATE POLICY "storage_objects_insert" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'solicitacoes-anexos'
        AND public.is_user_active()
        AND (
            public.is_analista_or_admin()
            OR (
                EXISTS (
                    SELECT 1 FROM public.solicitacoes s
                    WHERE s.solicitante_id = auth.uid()
                      AND name LIKE ('solicitacoes/' || s.id::text || '/%')
                )
            )
        )
    );
