# 0002. Respondente anônimo por padrão, com login opcional (D-02)

- **Status:** aceita
- **Data:** 19/10/2026

## Contexto

Exigir conta afasta quem só quer responder. Por outro lado, quem tem conta quer responder uma vez só, de qualquer navegador.

## Decisão

O envio aceita sessão ou não. Com sessão, grava `SurveyResponse.userId`.

## Consequências

Responder não exige cadastro. O controle de duplicidade muda conforme há ou não login (ADR 0005). A API pública nunca devolve quem respondeu (ADR 0010).
