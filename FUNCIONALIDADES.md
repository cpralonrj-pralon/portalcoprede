# PORTAL COP REDE — Documentação de Funcionalidades

## 1. Visão Geral do Projeto

O **PORTAL COP REDE** é uma plataforma web corporativa desenvolvida para centralizar, controlar e monitorar as operações técnicas da equipe **COP Rede**. O sistema combina:

- **Gestão completa de Solicitações Operacionais** (abertura, triagem, tratamento, controle de SLA, anexos, comentários e auditoria);
- **Monitoramento em Tempo Real de Nodes com RX Alarmado (100% OFF Crítico)** integrado aos dados de Headend óptico e Incidentes SGO, com acompanhamento de tratativas;
- **Painéis gerenciais, relatórios e exportação de dados** (Excel/CSV);
- **Serviço de monitoramento reativo do banco de dados a cada 10 segundos** para captura de eventos e integração futura com chamadas/APIs externas.

---

## 2. Acesso, Autenticação e Perfis de Permissão

O acesso ao portal é protegido por autenticação corporativa (Supabase Auth) e controle rigoroso de permissões no banco de dados (**Row Level Security — RLS**).

### Fluxos de Acesso
- **Login (`/login`)**: autenticação por e-mail corporativo e senha.
- **Cadastro com Aprovação (`/cadastro`)**: novos usuários informam nome, e-mail, matrícula, área, regional, cidade (com opção de selecionar uma cidade existente ou informar manualmente uma nova cidade/UF) e telefone. O cadastro nasce com status **Pendente** até aprovação de um Administrador.
- **Recuperação de Senha (`/esqueci-senha` e `/redefinir-senha`)**: fluxo completo de redefinição de senha via e-mail.
- **Telas de Controle (`/aguardando-aprovacao` e `/acesso-negado`)**: bloqueiam o acesso ao portal enquanto o usuário estiver pendente, rejeitado ou bloqueado.

### Perfis de Usuário
| Perfil | Permissões Principais |
| :--- | :--- |
| **Solicitante** | Abre novas solicitações, acompanha apenas os próprios chamados, lê/envia comentários públicos, anexa evidências, acessa o Monitor RX e pode cancelar solicitações ainda não iniciadas (`Nova` ou `Aguardando Triagem`). |
| **Analista COP** | Visualiza toda a fila operacional, assume e trata solicitações, altera status, registra comentários públicos e **comentários internos** (ocultos para solicitantes), conclui chamados com solução técnica, acessa **Relatórios** e realiza acompanhamento no **Monitor RX Alarmado**. |
| **Administrador** | Acesso completo ao sistema, incluindo aprovação/bloqueio de usuários, gestão de perfis, cadastro de cidades, rotas, tipos de problema, regras de SLA e visualização dos logs de auditoria. |

---

## 3. Visão Geral — Dashboard (`/portal/dashboard`)

Painel inicial com visão executiva da operação:
- **Cards de KPIs**: total de solicitações, demandas abertas/em andamento, concluídas, demandas **Com Impacto** e status geral de **SLA** (Dentro do Prazo, Próximo do Vencimento e Fora do Prazo).
- **Gráficos interativos (Recharts)**: distribuição por status, prioridade, cidades e volume operacional.
- **Acompanhamento rápido**: atalho direto para demandas recentes e críticas.

---

## 4. Gestão de Solicitações Operacionais

### 4.1. Nova Solicitação (`/portal/solicitacoes/nova`)
Formulário validado (React Hook Form + Zod) com regras operacionais automáticas:
- **Protocolo Automático**: gerado no servidor no formato sequencial anual `COP-ANO-000001`.
- **Dados de Rede e Localização**:
  - **Cidade**: lista de cidades ativas;
  - **Node**: preenchimento obrigatório com conversão automática para maiúsculas;
  - **Metragem estimada**: valor numérico em metros;
  - **Rota Operacional**: campo de **escrita livre obrigatório** (reutiliza ou registra automaticamente a rota na base para compatibilidade com relatórios e histórico).
- **Classificação do Problema e Impacto**:
  - **Tipo do Problema**: lista configurável (ao escolher *"Outros"*, abre campo obrigatório para detalhamento);
  - **Impacto**:
    - `Com Impacto`: exige quantidade estimada de clientes afetados (`> 0`) e restringe prioridade para `Alta` ou `Crítica`;
    - `Sem Impacto`: permite `Baixa`, `Média`, `Alta` ou `Crítica` (quando `Crítica` sem impacto, exige justificativa operacional detalhada).
- **Descrição, Contato e Anexos**: upload de múltiplos arquivos (PDF, PNG, JPG, JPEG, XLSX, CSV, TXT — até 10 MB por arquivo) salvos com segurança no Supabase Storage.
- **Integração com o Monitor RX**: aceita pré-preenchimento automático via parâmetros de URL (`node`, `cidade`, `descricao`) ao clicar em **Abrir COP** a partir de um alarme RX.

### 4.2. Fila de Solicitações (`/portal/solicitacoes`)
- Listagem completa com busca por protocolo, node, descrição e filtros por status, prioridade, impacto, cidade e responsável.
- Indicador visual de **SLA** em tempo real:
  - **Dentro do Prazo** (`< 80%` do tempo consumido);
  - **Próximo do Prazo** (`>= 80%` e `<= 100%`);
  - **Fora do Prazo** (`> 100%` vencido).
- Exportação da fila filtrada para **Excel (.xlsx)** e **CSV (.csv)**.

### 4.3. Detalhes e Tratamento (`/portal/solicitacoes/[id]`)
Todas as ações operacionais são processadas por APIs seguras no servidor (`/api/solicitacoes/action` e `/api/solicitacoes/anexo`):
- **Ações disponíveis**: Assumir Solicitação, Atribuir/Reatribuir Analista, Alterar Status (`Nova`, `Aguardando Triagem`, `Em Análise`, `Em Tratamento`, `Aguardando Informação`, `Encaminhada`, `Duplicada`, `Rejeitada`, `Cancelada`, `Concluída`), Concluir (exigindo preenchimento da **Solução Técnica**), Cancelar e Reabrir.
- **Comentários**: diferenciação entre comentários públicos (visíveis ao solicitante) e comentários internos (restritos à equipe COP).
- **Anexos**: envio de novas evidências durante o atendimento e download via URL assinada.
- **Linha do Tempo (Histórico)**: registro automático de todas as transições de status e ações executadas.

---

## 5. Monitor RX Alarmado — 100% OFF Crítico (`/portal/monitor-rx`)

Módulo dedicado ao monitoramento proativo de quedas ópticas de retorno (RX), integrado em tempo real à base sincronizada pelo projeto **Dados SGO + NW** (`headend_tx_rx`, `sgo_incidentes` e `sync_status`) e cruzado com a base do **Portal COP Rede**.

### 5.1. Regras de Filtragem e Correlação
- **Filtro Estrito 100% OFF + Crítico**:
  - Analisa todas as portas ópticas do tipo `RX`;
  - Agrupa as portas pelo **Node base** (ex.: `VPEM-1`, `VPEM-2`, `VPEM-3`, `VPEM-4` → `VPEM`);
  - Exibe **exclusivamente** os nodes/portas em que **100% das portas RX estão `offline`** e com **`status_receptores = CRITICO`**.
- **Correlação com Incidentes SGO**:
  - Cruza o node (match exato e por node base) com os incidentes abertos no SGO;
  - Exclui automaticamente ocorrências contendo `#PROBLEMA DE SEGURANÇA PUBLICA#` no sumário;
  - Identifica tanto os nodes **Com Correlação SGO** (exibindo ID `INM...`, status, tempo aberto, SLA, grupo, causas, TOA e sumário) quanto os **Sem Ticket SGO (Proativo)**.
- **Correlação com o Portal COP Rede**:
  - Verifica automaticamente se já existe solicitação aberta no Portal COP para o mesmo node (exibindo link direto para o protocolo `COP-...`) ou disponibiliza o atalho **Abrir COP** com o formulário pré-preenchido.

### 5.2. Acompanhamento de Eventos (Tratamento)
Permite controlar o que já foi tratado pela equipe e o que ainda está pendente:
- **Status de Tratamento por Node**:
  - `Sem Tratamento` (pendente de ação);
  - `Em Tratamento` (em andamento pela equipe);
  - `Tratado` (já endereçado/tratado).
- **Barra de Acompanhamento Clicável**: mostra a contagem em tempo real de cada status e filtra a tabela em 1 clique.
- **Card/Modal de Detalhes**: ao clicar em qualquer linha da tabela, abre o card completo contendo:
  - **Alteração do Status de Tratamento** (`Sem Tratamento`, `Em Tratamento`, `Tratado`);
  - **Campo de Observação Operacional**;
  - **Botão Salvar Acompanhamento** (grava no Supabase via `POST /api/monitor-rx/acompanhamento` e atualiza a tela instantaneamente);
  - **Histórico de Tratamento** (data/hora, operador responsável, status aplicado e observação registrada);
  - Tabela detalhada de todas as portas RX offline do node (CMTS, porta, potência dBm, média dBm, desvio Δ e OBS) e lista completa dos incidentes SGO correlacionados.

### 5.3. Filtros, Visões e Exportação
- **Alternância de Visão**: **Por Node (Consolidado 100% OFF)** ou **Por Porta RX (100% OFF)**.
- **Filtro de Grupos com Múltipla Seleção**: permite marcar simultaneamente múltiplos **Grupos Headend (Regional)** e **Grupos SGO (Atendimento)**, com busca interna, contagem de nodes, botões *Selecionar todos / Limpar* e tags removíveis.
- **Demais Filtros**: busca livre (Node, CMTS, Cidade, Ticket SGO, Observação), tipo de correlação, UF, Cidade e checkbox para ocultar portas com aviso `"SEM COLETA / SEM PO"`.
- **Atualização e Exportação**: atualização automática a cada 5 minutos (desligável), botão manual **Atualizar** e **Exportar CSV** (compatível com Excel pt-BR, incluindo grupos e status/observação de tratamento).

---

## 6. Relatórios Operacionais (`/portal/relatorios`)

Disponível para **Analistas COP** e **Administradores**:
- Filtros por período, cidade, rota, tipo de problema, prioridade e status.
- Consolidação de volumetria por hora, turno, dia, cidade e desempenho de SLA.
- Exportação dos relatórios consolidados para Excel (`.xlsx`) e CSV (`.csv`).

---

## 7. Notificações e Meu Perfil (`/portal/notificacoes` e `/portal/perfil`)

- **Notificações**: alertas internos sobre criação e atualizações de solicitações, com contador no cabeçalho e marcação de leitura.
- **Meu Perfil**: visualização e atualização de dados cadastrais e alteração de senha do usuário logado.

---

## 8. Painel de Administração (`/portal/administracao`)

Área restrita ao perfil **Administrador**, dividida em 6 submódulos:
1. **Usuários (`/usuarios`)**: aprovação/reprovação de cadastros pendentes, bloqueio/desbloqueio e alteração de perfil (`Solicitante`, `Analista`, `Administrador`).
2. **Cidades (`/cidades`)**: cadastro, edição e ativação/inativação de cidades.
3. **Rotas (`/rotas`)**: gerenciamento de rotas vinculadas às cidades.
4. **Tipos de Problema (`/problemas`)**: catálogo de categorias técnicas e SLA padrão.
5. **Configuração de SLA (`/sla`)**: definição da matriz de horas de SLA por prioridade, impacto e tipo de problema.
6. **Auditoria (`/auditoria`)**: visualização dos registros de auditoria das operações realizadas no portal (incluindo acompanhamentos do Monitor RX).

---

## 9. Monitoramento Reativo do Banco de Dados (10s)

Serviço local em Node.js/TypeScript preparado para acompanhar alterações na tabela `solicitacoes` em tempo quase real e disparar integrações externas:

- **Arquivos**: `scripts/monitor.ts` e atalho Windows `iniciar_monitoramento.bat` (ou comando `npm run monitor`).
- **Funcionamento**:
  - Executa varredura a cada **10 segundos** no banco de dados Supabase;
  - Mantém baseline persistida localmente (`.monitor_cache.json`);
  - **Modo puramente reativo**: permanece silencioso quando não há mudanças e captura **somente** quando ocorre um **novo registro** (`[NOVO REGISTRO]`) ou **alteração de qualquer campo** em registro existente (`[ALTERAÇÃO DE REGISTRO]`), listando exatamente o valor anterior → valor novo;
  - Grava os eventos capturados em `dados_capturados_monitoramento.txt` para conferência/teste;
  - Possui a função `enviarParaChamada(eventos)` pronta para envio HTTP `POST` assim que o endpoint externo estiver definido.

---

## 10. Arquitetura Técnica e Deploy

- **Frontend / Backend**: Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Lucide Icons, Recharts, Sonner.
- **Banco de Dados e Storage**:
  - Supabase Principal (Portal COP Rede): tabelas de usuários/perfis, solicitações, comentários, anexos, histórico, notificações, cidades, rotas, problemas, SLA e auditoria;
  - Supabase Monitoramento (somente leitura): tabelas `headend_tx_rx`, `sgo_incidentes` e `sync_status` alimentadas pelo coletor `Dados SGO + NW`.
- **Hospedagem**: repositório versionado no GitHub (`main`) com deploy automatizado no **Railway** (Next.js na porta `3000`).
