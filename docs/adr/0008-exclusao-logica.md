# 0008. Exclusão lógica, sem restaurar (D-08)

- **Status:** aceita
- **Data:** 19/10/2026

## Contexto

Apagar uma pesquisa de verdade apagaria as respostas junto. Um botão de restaurar traria telas e regras a mais.

## Decisão

Excluir grava `Survey.deletedAt`. O link público passa a responder 404. Não há restauração.

## Consequências

Os dados continuam no banco para auditoria. Todas as consultas filtram `deletedAt`.
