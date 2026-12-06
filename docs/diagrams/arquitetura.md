# Arquitetura

Monólito Next.js na Vercel. O Supabase cuida só do login; todo o domínio fica no Prisma Postgres.

```mermaid
flowchart LR
  subgraph Navegador
    UI["Páginas e formulários<br/>(React, RHF + Zod, Jotai só para a interface)"]
    Charts["Gráficos<br/>(Chart.js, só no navegador)"]
  end

  subgraph Vercel["Vercel (Next.js, App Router)"]
    Proxy["proxy.ts<br/>renova a sessão e guarda rotas"]
    App["app/<br/>páginas e /api/v1"]
    Service["features/*/service.ts<br/>regras de negócio"]
    Repo["features/*/repository.ts<br/>único lugar com Prisma"]
    Lib["lib/<br/>auth, http, logger, rate-limit"]
  end

  DB[("Prisma Postgres<br/>pesquisas, respostas, grupos")]
  Auth["Supabase Auth<br/>GitHub e código por e-mail"]
  SMTP["Brevo (SMTP)<br/>entrega o código"]

  UI --> Proxy --> App --> Service --> Repo --> DB
  App --> Lib
  UI -- "login e verificação do código" --> Auth
  Lib -- "getClaims()" --> Auth
  Auth --> SMTP
  UI --> Charts
```

Regra de dependência: `app/` → `service.ts` → `repository.ts` → banco. Componentes recebem dados por props e não falam com o banco.
