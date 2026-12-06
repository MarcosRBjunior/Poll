# 0013. Só o administrador cria pesquisas (D-13)

- **Status:** aceita
- **Data:** 19/10/2026

## Contexto

Deixar qualquer conta criar pesquisas traria moderação, limites por criador e spam.

## Decisão

Só o e-mail em `ADMIN_EMAIL` tem papel `ADMIN`. Usuários com conta solicitam pesquisas (até 3 por dia) e o administrador decide (RF-21, RF-22, RN-22).

## Consequências

Uma checagem de papel no servidor em toda rota de gestão; quem não é administrador recebe 404, nunca 403. As solicitações seguem `PENDING` → `IN_REVIEW` → `ACCEPTED` → `DONE`, ou `REJECTED`.
