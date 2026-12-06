# Fluxos principais

## Responder uma pesquisa

```mermaid
sequenceDiagram
  actor P as Pessoa
  participant N as Navegador
  participant A as POST /api/v1/public/surveys/:slug/responses
  participant S as responses/service.ts
  participant D as Prisma Postgres

  P->>N: preenche (rascunho salvo no navegador)
  N->>A: respostas + idempotencyKey (cookie poll_rid)
  A->>A: confere Origin, tamanho (64 KB) e limite por IP
  A->>S: envio validado pelo schema Zod
  S->>D: estrutura atual da pesquisa
  S->>S: RN-04 a RN-08 (status, perguntas e opções ativas)
  S->>D: grava tudo numa transação (respondentKey em hash)
  alt já respondeu (conta ou cookie)
    S-->>A: 409
  else ok
    S-->>A: 201
  end
  A-->>N: resultado ou erro no formato único
```

## Login por código

```mermaid
sequenceDiagram
  actor P as Pessoa
  participant N as Navegador
  participant SA as Supabase Auth
  participant B as Brevo
  participant C as POST /api/auth/complete

  P->>N: e-mail
  N->>SA: signInWithOtp
  SA->>B: e-mail com código de 6 dígitos
  B-->>P: código
  P->>N: código
  N->>SA: verifyOtp (cria a sessão em cookie)
  N->>C: next
  C->>SA: getClaims()
  C->>C: espelha o User (ADMIN se for o ADMIN_EMAIL)
  C-->>N: redirectTo
```
