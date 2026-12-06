# 0009. Abrir e encerrar só manualmente (D-09)

- **Status:** aceita
- **Data:** 19/10/2026

## Contexto

Datas agendadas e limite de respostas exigem tarefas agendadas e casos de borda (fuso, corrida no último envio).

## Decisão

O administrador publica, encerra e reabre manualmente. Não há datas nem limite de respostas. Os status seguem `DRAFT` → `PUBLISHED` ↔ `CLOSED`, e uma pesquisa com respostas nunca volta a `DRAFT` (RN-15).

## Consequências

Nenhum job agendado. Pesquisa encerrada responde 409 a novos envios (RN-04).
