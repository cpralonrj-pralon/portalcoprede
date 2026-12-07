/*
  PORTAL COP REDE - SEED INICIAL DE REGIONAIS RX
  Regionais oficiais: CO, MG, NO, NE, RJ, ES, BA, SE.
  Script idempotente (ON CONFLICT DO UPDATE) editavel pelo Painel de Administracao.
*/

INSERT INTO public.rx_regionais (codigo, nome, ufs, grupos_headend, ativo)
VALUES
    ('CO', 'Regional Centro-Oeste', ARRAY['DF', 'GO', 'MS', 'MT', 'TO'], ARRAY['Grupo Centro-Oeste'], true),
    ('MG', 'Regional Minas Gerais', ARRAY['MG'], ARRAY['Grupo MG'], true),
    ('NO', 'Regional Norte', ARRAY['AM', 'PA', 'AP', 'RR', 'RO', 'AC', 'MA'], ARRAY['Grupo Norte'], true),
    ('NE', 'Regional Nordeste', ARRAY['CE', 'PE', 'PB', 'RN', 'AL', 'PI'], ARRAY['Grupo Nordeste'], true),
    ('RJ', 'Regional Rio de Janeiro', ARRAY['RJ'], ARRAY['Grupo Rio e ES'], true),
    ('ES', 'Regional Espírito Santo', ARRAY['ES'], ARRAY['Grupo Rio e ES'], true),
    ('BA', 'Regional Bahia', ARRAY['BA'], ARRAY['Grupo Nordeste'], true),
    ('SE', 'Regional Sergipe', ARRAY['SE'], ARRAY['Grupo Nordeste'], true)
ON CONFLICT (codigo) DO UPDATE SET
    nome = EXCLUDED.nome,
    ufs = EXCLUDED.ufs,
    grupos_headend = EXCLUDED.grupos_headend,
    ativo = true;
