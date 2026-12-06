# 0018. Pool de conexões do Prisma Postgres

- **Status:** aceita
- **Data:** 13/11/2026 (F9C)

## Contexto

No teste de carga, as conexões diretas esgotaram o limite do plano gratuito (10, com 5 reservadas): 40 respostas 500 e a migração do deploy seguinte falhou.

## Decisão

O app usa `DATABASE_URL_POOLED` (host `pooled.db.prisma.io`) quando ela existe, com no máximo 3 conexões por instância e 5 s de ociosidade. Migrações continuam na URL direta.

## Consequências

Com 3 conexões simultâneas, o p95 do servidor ficou em 233 ms no envio e 237 ms na API de resultados (`docs/carga.md`). Cache de resultados ficou de fora: o envio precisa aparecer no resultado na hora (CT-13).
