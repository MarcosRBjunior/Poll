# 0001. Login pelo Supabase Auth (D-01)

- **Status:** aceita
- **Data:** 19/10/2026, revisto em 13/11/2026

## Contexto

O app precisa de login para o administrador e, opcionalmente, para quem responde e solicita pesquisas. Construir autenticação própria (senhas, recuperação, OAuth) gasta tempo e aumenta a superfície de ataque.

## Decisão

Usar o Supabase Auth só para login, com GitHub e código de 6 dígitos por e-mail. O `User` local espelha o usuário do Supabase com o mesmo id e é criado no primeiro login. Nenhum dado de domínio fica no Supabase. Até a F9 o e-mail levava um link; o filtro do e-mail institucional abria o link antes da pessoa e o invalidava, por isso virou código, que o navegador confere direto no Supabase (`POST /api/auth/complete` espelha o `User`).

## Consequências

Login, sessão e OAuth sem código próprio. O servidor valida a sessão com `getClaims()` em toda rota. O envio de e-mail depende de um SMTP próprio (ADR 0019). O domínio continua num só banco, o Prisma Postgres.
