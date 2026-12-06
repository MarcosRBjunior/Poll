# 0017. Logs em JSON sem dados pessoais, sem Sentry

- **Status:** aceita
- **Data:** 12/11/2026 (F9B)

## Contexto

Era preciso investigar erros em produção (US-8.2) sem gravar respostas nem dados pessoais. Um serviço externo como o Sentry seria mais um lugar com dados e mais uma conta.

## Decisão

O logger escreve uma linha JSON por evento, com `requestId`, e remove chaves sensíveis (e-mail, IP, cookie, token, código, respostas) antes de escrever. Erros de página saem com o mesmo `digest` mostrado na tela de erro. `SENTRY_DSN` fica opcional e não é usado.

## Consequências

Os logs da Vercel bastam para achar um erro pelo código mostrado ao usuário. Um teste de API falha se algum dado pessoal aparecer no log.
