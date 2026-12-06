# Checklist de produção (US-9.2)

Produção: https://poll-chi-six.vercel.app · Conferido em 06/12/2026, pela CLI da Vercel e pela API de gestão do Supabase (só nomes e configurações, nunca valores secretos).

## 1. Variáveis de ambiente (Vercel, Production)

| Variável | Situação |
| --- | --- |
| `DATABASE_URL`, `DATABASE_URL_POOLED`, `DIRECT_URL` | ✅ Presentes e sensíveis. O app usa a com pool (ADR 0018); as migrações usam a direta |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | ✅ Presentes. São públicas por natureza (vão para o navegador) |
| `ADMIN_EMAIL` | ✅ Presente |
| `RESPONDENT_KEY_SECRET` | ✅ Presente e sensível |
| `DATABASE_POSTGRES_URL`, `DATABASE_PRISMA_DATABASE_URL` | ℹ️ Criadas pela integração do Prisma Postgres; o app não as lê |
| `SENTRY_DSN`, `RATE_LIMIT_REDIS_URL` | ➖ Opcionais, não usadas (ADR 0017; o limite por IP usa o banco) |

Nenhuma chave de serviço do Supabase no app e nada secreto com prefixo `NEXT_PUBLIC_`. O app não sobe se faltar uma obrigatória (`src/lib/env.ts`).

## 2. Supabase Auth (projeto de produção)

| Item | Situação |
| --- | --- |
| URL do site | ✅ `https://poll-chi-six.vercel.app` |
| URLs de retorno permitidas | ✅ Produção (`/api/auth/callback`), previews do time (`https://poll-*-marcosdev-ribeiro.vercel.app/api/auth/callback`) e `http://localhost:3000/api/auth/callback` |
| Provedores | ✅ GitHub e e-mail |
| E-mail | ✅ SMTP do Brevo (ADR 0019), até 30 e-mails por hora |
| Código | ✅ 6 dígitos, válido por 10 minutos; os modelos "Magic Link" e "Confirm signup" mostram só o código, sem link |
| Hibernação | ✅ O workflow `keepalive.yml` acessa o app e o Supabase uma vez por dia |

A entrada de `localhost` serve para desenvolver contra o Supabase de produção. Quem usa `npm run setup` (Supabase local) não precisa dela; pode sair quando ninguém mais desenvolver assim.

## 3. Banco (Prisma Postgres)

| Item | Situação |
| --- | --- |
| Banco separado por ambiente | ✅ Produção e Preview em bancos diferentes (ADR 0003) |
| Pool de conexões | ✅ `pooled.db.prisma.io`, no máximo 3 conexões por instância (ADR 0018) |
| SSL | ✅ As URLs do Prisma Postgres exigem TLS. O aviso do driver `pg` sobre `sslmode` não apareceu nos últimos 200 registros de produção |
| Migrações | ✅ `prisma migrate deploy` no build da Vercel (`npm run vercel-build`), com a URL direta |
| Backups | ⬜ **Conferir no painel** do Prisma Postgres (console.prisma.io → projeto → Backups): a política depende do plano e não aparece pela CLI |
| Usuário do app sem permissão de alterar tabelas | ⚠️ **Limitação aceita.** O Prisma Postgres entrega um único usuário por banco, que o app e as migrações compartilham. O risco é mitigado porque só `repository.ts` fala com o banco, sempre pelo Prisma (sem SQL montado com texto do usuário) |

## 4. Domínio e entrega

| Item | Situação |
| --- | --- |
| Domínio | ✅ `poll-chi-six.vercel.app`, com HTTPS da Vercel. Não há domínio próprio; para usar um, cadastrar na Vercel e atualizar a URL do site e as URLs de retorno no Supabase |
| Runtime | ✅ Node.js 24 |
| Cabeçalhos e CSP | ✅ CSP, `frame-ancestors 'none'`, `nosniff` e `Referrer-Policy`, conferidos no CI (F9A) |
| CI | ✅ Lint, tipos, testes com Postgres e Supabase locais, build, E2E em desktop e a 360 px, `npm audit` e gitleaks a cada PR |
| Dependências | ✅ `npm audit` sem vulnerabilidades; Dependabot ativo (TypeScript 7 adiado até o Next.js suportar) |

## 5. Contas e chaves

| Item | Situação |
| --- | --- |
| Chaves de acesso pessoais do Supabase usadas na construção (`poll-restore`, `poll-cli`, `poll-smtp`) | ⬜ **Revogar** em supabase.com/dashboard/account/tokens |
| Projeto Supabase `poll-test` | ⬜ Pausado e sem uso desde que o CI passou a usar o Supabase local (ADR 0020). Pode ser apagado |
| Secrets `TEST_*` do GitHub | ⬜ Sem uso pelo mesmo motivo. Podem ser apagados |
| Verificação em duas etapas na Vercel | ⬜ Recomendada |

Legenda: ✅ conferido · ⬜ ação do dono do projeto · ⚠️ limitação aceita · ℹ️ informativo · ➖ não se aplica
