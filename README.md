# Poll — Criador de Enquetes

O administrador monta pesquisas sem escrever código, qualquer pessoa responde por link (com ou sem login) e as respostas viram números, gráficos e um painel de tendências por grupo de pesquisas.

**No ar:** https://poll-chi-six.vercel.app · Projeto 07 do Portfólio Boost Program · Especificação completa em [`docs/spec.md`](docs/spec.md)

| Vitrine                                                   | Responder (360 px)                                                   |
| --------------------------------------------------------- | -------------------------------------------------------------------- |
| ![Vitrine com as pesquisas abertas](docs/img/vitrine.png) | ![Formulário de resposta no celular](docs/img/responder-celular.png) |

| Resultados com 10 mil respostas                              | Construtor em modo restrito                                             |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| ![Resultados públicos com gráficos](docs/img/resultados.png) | ![Construtor de pesquisas com preview ao vivo](docs/img/construtor.png) |

## O que dá para fazer

- **Responder** pesquisas por link, sem cadastro. O rascunho sobrevive a um recarregamento, e um envio por pessoa é garantido por cookie, por conta e por limite de IP.
- **Ver resultados públicos**: total, respostas por dia, percentuais, média e mediana nas escalas e comentários. Ninguém vê quem respondeu.
- **Criar e editar pesquisas** (administrador) com quatro tipos de pergunta e preview ao vivo. Com respostas, a edição fica restrita para não corromper os dados.
- **Gerenciar**: publicar, encerrar, reabrir, excluir, tabela individual e CSV que abre direto no Excel.
- **Comparar pesquisas** de um mesmo grupo no painel de tendências.
- **Pedir uma pesquisa** (usuário com conta); o administrador aceita e cria a partir do pedido.

## Stack

| Camada      | Escolha                                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------------- |
| App         | Next.js 16 (App Router), React 19, TypeScript estrito, TailwindCSS                                                  |
| Formulários | React Hook Form + Zod (o mesmo schema valida no navegador e no servidor)                                            |
| Dados       | Prisma 7 + Prisma Postgres                                                                                          |
| Login       | Supabase Auth: GitHub ou código de 6 dígitos por e-mail (entregue pelo Brevo)                                       |
| Gráficos    | Chart.js via `react-chartjs-2`, carregado só nas telas de resultado                                                 |
| Testes      | Vitest + Testing Library (unidade, integração, API com Postgres real), Playwright + axe (E2E em desktop e a 360 px) |
| Entrega     | Vercel; GitHub Actions com lint, tipos, testes, build, E2E, `npm audit` e gitleaks                                  |

## Decisões

Cada decisão tem um ADR curto em [`docs/adr/`](docs/adr/README.md). As principais:

- **Supabase só para login** ([0001](docs/adr/0001-login-supabase-auth.md)): todo o domínio fica no Prisma Postgres. Código por e-mail em vez de link, porque filtros de e-mail institucional abriam o link antes da pessoa.
- **Anônimo por padrão, sem expor ninguém** ([0002](docs/adr/0002-respondente-anonimo.md), [0010](docs/adr/0010-resultados-publicos.md)): IP e cookie só em hash, API pública sem identificadores e logs sem dados pessoais ([0017](docs/adr/0017-logs-json-sem-sentry.md)).
- **Edição restrita com respostas** ([0006](docs/adr/0006-edicao-restrita.md)): corrigir e acrescentar pode; remover arquiva; trocar o tipo é bloqueado. `version` impede sobrescrever edição concorrente.
- **Poucas queries por tela** ([0003](docs/adr/0003-banco-prisma-postgres.md), [0018](docs/adr/0018-pool-de-conexoes.md)): resultados agregados no banco, com conexões em pool. Com 10 mil respostas, o p95 do servidor ficou em 237 ms ([`docs/carga.md`](docs/carga.md)).

## Arquitetura

`app/` (rotas e páginas) → `features/*/service.ts` (regras) → `features/*/repository.ts` (único lugar com Prisma) → banco. Diagramas em [`docs/diagrams/`](docs/diagrams/): [arquitetura](docs/diagrams/arquitetura.md), [modelo de dados](docs/diagrams/modelo-de-dados.md) e [fluxos de resposta e login](docs/diagrams/fluxos.md). Os estados de pesquisa, envio e solicitação, com invariantes e as corridas já corrigidas, estão em [`docs/estados.md`](docs/estados.md).

```mermaid
flowchart LR
  N[Navegador] --> P[proxy.ts] --> A["app/ e /api/v1"] --> S[service.ts] --> R[repository.ts] --> D[(Prisma Postgres)]
  N -- login --> SA[Supabase Auth] --> B[Brevo]
  A -- "getClaims()" --> SA
```

## Rodando localmente

Requer Node 24+ e Docker. Tudo roda na sua máquina, inclusive o login: sem conta em nenhum serviço.

```bash
npm install
npm run setup     # Postgres e Supabase local (Docker), .env pronto e migrações
npm run dev       # http://localhost:3000
```

Para entrar como administrador, use `admin@poll.test` em `/login`; o código chega na caixa de e-mail de teste em http://127.0.0.1:54324. Depois do primeiro login, `npm run db:seed` cria as pesquisas iniciais. Para desligar o Supabase local: `npx supabase@3.5.0 stop`.

Os testes usam o banco `poll_test` do mesmo Postgres. Para os testes de sessão real, `SUPABASE_BIN="npx supabase@3.5.0" bash scripts/ci/supabase-local.sh` cria os dois usuários de teste e imprime as variáveis `TEST_*` para o `.env.test.local`; sem elas, esses testes são pulados localmente. No CI o mesmo script roda em cada execução, sem secrets.

Em produção, o Supabase precisa de um SMTP próprio (o envio padrão do plano gratuito não deixa editar os modelos e só manda para a equipe), com os modelos "Magic Link" e "Confirm signup" mostrando só `{{ .Token }}`.

## Comandos

| Comando                                                    | O que faz                                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `npm run setup`                                            | Ambiente local completo (Docker)                                               |
| `npm run dev`                                              | Servidor de desenvolvimento                                                    |
| `npm run lint` · `npm run typecheck` · `npm run format`    | ESLint, checagem de tipos e Prettier                                           |
| `npm test` · `npm run test:coverage`                       | Unidade, integração e API (Vitest), com ou sem cobertura                       |
| `npm run test:e2e` · `npm run test:e2e:prod`               | Playwright, contra o servidor de desenvolvimento ou contra o build de produção |
| `npm run db:up` · `npm run db:migrate` · `npm run db:seed` | Postgres local, migrações e seed                                               |
| `npm run load:seed` · `npm run load:run`                   | Teste de carga ([`docs/carga.md`](docs/carga.md))                              |

`GET /api/health` responde `200 { "status": "ok" }`, ou `503` se o banco não responder.
