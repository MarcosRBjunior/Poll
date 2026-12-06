# 0003. Banco no Prisma Postgres (D-03)

- **Status:** aceita
- **Data:** 19/10/2026

## Contexto

O projeto usa Prisma como ORM e roda na Vercel. Era preciso um Postgres gerenciado, com plano gratuito e banco separado para os previews.

## Decisão

Usar o Prisma Postgres: URL com pool para o app (`DATABASE_URL_POOLED`), URL direta para migrações (`DIRECT_URL`) e um banco por ambiente. Cada consulta conta como operação, então os resultados são agregados em poucas queries.

## Consequências

Integração direta com o Prisma 7 e com a Vercel. O limite de conexões diretas do plano gratuito exigiu o pool (ADR 0018). O serviço de resultados foi escrito para agregar no banco, não no app.
