# PORTAL COP REDE — Central de Solicitações Operacionais

Portal web corporativo de alta confiabilidade desenvolvido para controle, triagem, tratamento e governança operacional de solicitações técnicas da **COP Rede**.

---

## 1. Visão Geral da Arquitetura

- **Framework**: Next.js 14 com App Router, Server Components e Server Actions
- **Linguagem**: TypeScript (Strict Mode)
- **Estilização**: Tailwind CSS com identidade corporativa (Vermelho `#E2231A`, Hover `#B91C1C`, Fundo `#F4F6F9`) e fonte Inter
- **Banco de Dados**: Supabase PostgreSQL com Row Level Security (RLS) estrita
- **Autenticação**: Supabase Auth com fluxo de aprovação de novos cadastros
- **Armazenamento**: Supabase Storage privado (`solicitacoes-anexos`) com URLs assinadas temporárias
- **Validação de Dados**: Zod + React Hook Form
- **Indicadores e Gráficos**: Recharts
- **Notificações**: Sonner + Tabela de notificações em tempo real
- **Exportação de Dados**: XLSX e CSV com suporte a UTF-8

---

## 2. Estrutura de Pastas

```text
├── src/
│   ├── app/                                # Rotas e páginas do App Router
│   │   ├── (auth)/
│   │   │   ├── login/                      # Tela de login corporativo
│   │   │   ├── cadastro/                   # Cadastro com triagem/pendência
│   │   │   ├── esqueci-senha/              # Solicitação de recuperação
│   │   │   ├── redefinir-senha/            # Atualização de nova senha
│   │   │   ├── aguardando-aprovacao/       # Tela para usuário pendente
│   │   │   └── acesso-negado/              # Tela para usuário bloqueado/não autorizado
│   │   ├── portal/
│   │   │   ├── layout.tsx                  # Layout autenticado com Header e Sidebar
│   │   │   ├── dashboard/                  # Visão Geral com KPIs e gráficos Recharts
│   │   │   ├── solicitacoes/               # Tabela responsiva de chamados com filtros
│   │   │   │   ├── nova/                   # Formulário completo com validação Zod
│   │   │   │   └── [id]/                   # Detalhes, SLA, Comentários, Anexos, Timeline
│   │   │   ├── relatorios/                 # Relatórios por hora, turno, dia e exportação
│   │   │   ├── notificacoes/               # Central de notificações
│   │   │   ├── perfil/                     # Edição de dados e senha
│   │   │   └── administracao/              # Painel restrito a Administradores
│   │   │       ├── usuarios/               # Gestão, aprovação e bloqueio de usuários
│   │   │       ├── cidades/                # Cadastro e ativação de cidades
│   │   │       ├── rotas/                  # Cadastro de rotas vinculadas a cidades
│   │   │       ├── problemas/              # Gestão de tipos de problemas e SLA padrão
│   │   │       ├── sla/                    # Matriz de SLA por prioridade e impacto
│   │   │       └── auditoria/              # Logs de auditoria do sistema
│   │   ├── globals.css                     # Estilos globais e tokens Tailwind
│   │   ├── layout.tsx                      # Root layout com Toaster e Inter Font
│   │   ├── not-found.tsx                   # Página 404 personalizada
│   │   └── error.tsx                       # Página de tratamento de erro
│   ├── components/
│   │   ├── ui/                             # Componentes base (Button, Input, Select, Modal, Card, Badge)
│   │   ├── layout/                         # Header, Sidebar, PortalLayout
│   │   ├── solicitacoes/                   # Formulários, Tabelas, Detalhes e Modais
│   │   ├── dashboard/                      # DashboardView e gráficos
│   │   ├── relatorios/                     # RelatoriosView e totalizações
│   │   └── administracao/                  # Gestores de usuários, cidades, rotas e SLA
│   ├── lib/
│   │   ├── supabase/                       # Clientes Browser, Server, Admin e Middleware
│   │   ├── auth/                           # Helpers de autenticação e perfis (get-profile)
│   │   └── utils.ts                        # Cálculo de SLA, formatação pt-BR e exportação XLSX/CSV
│   ├── types/
│   │   └── database.ts                     # Interfaces TypeScript tipadas do Supabase
│   └── middleware.ts                       # Proteção de rotas e sincronização de sessão
├── supabase/
│   ├── schema.sql                          # Migrations completas, tabelas, triggers e RLS
│   └── seed.sql                            # Dados iniciais para demonstração e setup
├── tests/
│   └── critical-flows.test.ts              # Testes automatizados dos fluxos críticos
├── .env.example                            # Modelo de variáveis de ambiente
└── package.json
```

---

## 3. Modelo de Permissões e Perfis

O sistema possui 3 perfis implementados no banco através de **Row Level Security**:

1. **Solicitante**:
   - Cria solicitações vinculadas ao seu usuário autenticado;
   - Visualiza apenas as próprias solicitações;
   - Visualiza apenas comentários públicos;
   - Pode cancelar a solicitação apenas se o tratamento ainda não tiver iniciado (`Nova` ou `Aguardando Triagem`);
   - Não pode alterar o analista responsável nem o próprio perfil de acesso.

2. **Analista COP**:
   - Visualiza todas as solicitações da fila operacional;
   - Pode assumir solicitações para si ou alterar o status;
   - Registra comentários públicos e **comentários internos** (protegidos por RLS);
   - Registra solução técnica e conclui chamados;
   - Acessa a central de relatórios operacionais.

3. **Administrador**:
   - Possui acesso total e irrestrito;
   - Aprova ou reprova novos colaboradores cadastrados;
   - Bloqueia e altera perfis de acesso;
   - Reabre solicitações concluídas;
   - Gerencia cidades, rotas, tipos de problema e matriz de SLA;
   - Consulta logs de auditoria do sistema.

---

## 4. Instruções para Criação do Banco no Supabase

1. Crie um projeto no [Supabase](https://supabase.com).
2. Acesse o **SQL Editor** do projeto.
3. Copie e execute o conteúdo de [`supabase/schema.sql`](./supabase/schema.sql):
   - Cria as tabelas (`profiles`, `solicitacoes`, `historico_solicitacoes`, `comentarios`, `anexos`, `cidades`, `rotas`, `tipos_problema`, `configuracoes_sla`, `notificacoes`, `logs_auditoria`);
   - Configura o gerador seguro de protocolo anual (`COP-ANO-000001`);
   - Ativa todos os triggers de cálculo automático de SLA e histórico de auditoria;
   - Ativa todas as políticas de Row Level Security (RLS);
   - Cria o bucket privado de armazenamento `solicitacoes-anexos`.
4. Copie e execute o conteúdo de [`supabase/seed.sql`](./supabase/seed.sql) para inserir as cidades, rotas, tipos de falha e configurações padrão de SLA.

---

## 5. Como Definir o Primeiro Administrador

Ao subir o projeto pela primeira vez:
1. Acesse a tela `/cadastro` e realize o cadastro com seu e-mail corporativo.
2. O cadastro ficará no status `pendente`.
3. No **SQL Editor** do Supabase, execute o seguinte comando seguro:

```sql
UPDATE public.profiles
SET perfil = 'administrador', status = 'ativo'
WHERE email = 'seu-email@empresa.com.br';
```

4. Agora faça login em `/login`. Você terá acesso irrestrito ao sistema e ao menu **Administração** para aprovar os próximos usuários.

---

## 6. Configuração e Execução Local

### Pré-requisitos
- Node.js 18+ (testado no Node.js v24 LTS)
- npm ou yarn

### Passo a Passo

1. Instale as dependências:
   ```bash
   npm install
   ```

2. Configure as variáveis de ambiente:
   Crie o arquivo `.env.local` na raiz com base no `.env.example`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=sua-chave-anon-publica
   SUPABASE_SERVICE_ROLE_KEY=sua-chave-service-role-privada
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   ```

3. Inicie o servidor de desenvolvimento:
   ```bash
   npm run dev
   ```

4. Acesse no navegador:
   `http://localhost:3000`

---

## 7. Execução dos Testes Automatizados

Para rodar os testes unitários das regras de negócio, SLA, permissões RLS e validações de fluxo:

```bash
npx tsx --test tests/critical-flows.test.ts
```

Para validar a integridade de compilação e TypeScript:

```bash
npm run build
```

---

## 8. Publicação em Produção

O projeto está 100% pronto para deploy na **Vercel** ou em containers Docker corporativos:

1. Suba o repositório no GitHub/GitLab.
2. Na Vercel, importe o repositório.
3. Configure as variáveis de ambiente no painel:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_APP_URL`
4. Clique em **Deploy**. O build executará sem qualquer intervenção manual.
