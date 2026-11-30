-- ====================================================================
-- DADOS INICIAIS (SEED) - PORTAL COP REDE
-- ====================================================================

-- 1. CIDADES
INSERT INTO public.cidades (id, nome, uf, ativo) VALUES
    ('11111111-1111-1111-1111-111111111101', 'São Paulo', 'SP', true),
    ('11111111-1111-1111-1111-111111111102', 'Campinas', 'SP', true),
    ('11111111-1111-1111-1111-111111111103', 'Santos', 'SP', true),
    ('11111111-1111-1111-1111-111111111104', 'Ribeirão Preto', 'SP', true),
    ('11111111-1111-1111-1111-111111111105', 'São José dos Campos', 'SP', true),
    ('11111111-1111-1111-1111-111111111106', 'Sorocaba', 'SP', true)
ON CONFLICT (nome) DO NOTHING;

-- 2. ROTAS
INSERT INTO public.rotas (cidade_id, nome, codigo, ativo) VALUES
    ('11111111-1111-1111-1111-111111111101', 'Anel Central - Sé/Paulista', 'ROTA-SP-001', true),
    ('11111111-1111-1111-1111-111111111101', 'Eixo Marginal Tietê - Lapa/Penha', 'ROTA-SP-002', true),
    ('11111111-1111-1111-1111-111111111101', 'Backbone Sul - Santo Amaro/Interlagos', 'ROTA-SP-003', true),
    ('11111111-1111-1111-1111-111111111101', 'Troncal Leste - Itaquera/Guianases', 'ROTA-SP-004', true),
    ('11111111-1111-1111-1111-111111111102', 'Anel Tecnológico - Barão Geraldo', 'ROTA-CPN-001', true),
    ('11111111-1111-1111-1111-111111111102', 'Eixo Anhanguera - Taquaral/Cambuí', 'ROTA-CPN-002', true),
    ('11111111-1111-1111-1111-111111111103', 'Orla Portuária - Gonzaga/Ponta da Praia', 'ROTA-STS-001', true),
    ('11111111-1111-1111-1111-111111111104', 'Eixo Norte-Sul - Boulevard/Jardim Paulista', 'ROTA-RBP-001', true),
    ('11111111-1111-1111-1111-111111111105', 'Dutra Tech - Aquarius/Centro', 'ROTA-SJC-001', true),
    ('11111111-1111-1111-1111-111111111106', 'Eixo Campolim - Centro', 'ROTA-SOR-001', true)
ON CONFLICT DO NOTHING;

-- 3. TIPOS DE PROBLEMA
INSERT INTO public.tipos_problema (id, nome, descricao, sla_padrao_horas, ativo) VALUES
    ('22222222-2222-2222-2222-222222222201', 'Rompimento de Fibra Óptica', 'Atenuação total ou rompimento mecânico no trecho de cabo', 4, true),
    ('22222222-2222-2222-2222-222222222202', 'Degradação / Atenuação Alta de Sinal', 'Potência óptica fora dos limiares de operação no node', 8, true),
    ('22222222-2222-2222-2222-222222222203', 'Avaria em Poste / Caixa de Emenda (CEO)', 'Impacto mecânico por veículo, vandalismo ou intempérie', 6, true),
    ('22222222-2222-2222-2222-222222222204', 'Falha de Transmissor Óptico / OLT', 'Equipamento ativo com alarmes críticos ou sem resposta SNMP', 2, true),
    ('22222222-2222-2222-2222-222222222205', 'Cabo Baixo / Risco à Segurança', 'Cabo caído em via pública oferecendo risco a pedestres e trânsito', 3, true),
    ('22222222-2222-2222-2222-222222222206', 'Reorganização / Remanejamento Preventivo', 'Obras civis na via ou solicitação de concessionária elétrica', 24, true),
    ('22222222-2222-2222-2222-222222222207', 'Outros', 'Outros problemas operacionais com descrição personalizada', 12, true)
ON CONFLICT (nome) DO NOTHING;

-- 4. CONFIGURACOES DE SLA
INSERT INTO public.configuracoes_sla (prioridade, impacto, horas, tipo_contagem, percentual_alerta) VALUES
    ('Crítica', 'Com Impacto', 2.00, 'corridas', 80.00),
    ('Alta', 'Com Impacto', 4.00, 'corridas', 80.00),
    ('Média', 'Com Impacto', 8.00, 'corridas', 80.00),
    ('Baixa', 'Com Impacto', 12.00, 'corridas', 80.00),
    ('Crítica', 'Sem Impacto', 4.00, 'corridas', 80.00),
    ('Alta', 'Sem Impacto', 8.00, 'corridas', 80.00),
    ('Média', 'Sem Impacto', 12.00, 'corridas', 80.00),
    ('Baixa', 'Sem Impacto', 24.00, 'corridas', 80.00)
ON CONFLICT (prioridade, impacto, tipo_problema_id) DO NOTHING;

-- ====================================================================
-- COMANDO SEGURO PARA TORNAR O PRIMEIRO USUÁRIO ADMINISTRADOR
-- ====================================================================
-- Após o primeiro usuário se cadastrar pelo formulário /cadastro:
-- Execute no Supabase SQL Editor:
--
-- UPDATE public.profiles
-- SET perfil = 'administrador', status = 'ativo'
-- WHERE email = 'seu-email-aqui@empresa.com.br';
-- ====================================================================
