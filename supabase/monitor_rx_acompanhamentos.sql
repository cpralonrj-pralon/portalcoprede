/*
  PORTAL COP REDE - TABELA DE ACOMPANHAMENTO DO MONITOR RX ALARMADO
  Opcional: o sistema ja persiste automaticamente no historico de auditoria,
  mas voce pode executar este script no SQL Editor do Supabase para manter
  tambem uma tabela dedicada de estado atual por Node.
*/

CREATE TABLE IF NOT EXISTS public.monitor_rx_acompanhamentos (
    base_node TEXT PRIMARY KEY,
    status_tratamento TEXT NOT NULL DEFAULT 'Sem Tratamento' CHECK (
        status_tratamento IN ('Sem Tratamento', 'Em Tratamento', 'Tratado')
    ),
    observacao TEXT NOT NULL DEFAULT '',
    atualizado_por_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    atualizado_por_nome TEXT,
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('America/Sao_Paulo'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_monitor_rx_acomp_status
    ON public.monitor_rx_acompanhamentos(status_tratamento);

CREATE INDEX IF NOT EXISTS idx_monitor_rx_acomp_updated
    ON public.monitor_rx_acompanhamentos(updated_at DESC);

ALTER TABLE public.monitor_rx_acompanhamentos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated read monitor_rx_acompanhamentos"
    ON public.monitor_rx_acompanhamentos;
CREATE POLICY "Authenticated read monitor_rx_acompanhamentos"
    ON public.monitor_rx_acompanhamentos
    FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Service full monitor_rx_acompanhamentos"
    ON public.monitor_rx_acompanhamentos;
CREATE POLICY "Service full monitor_rx_acompanhamentos"
    ON public.monitor_rx_acompanhamentos
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);
