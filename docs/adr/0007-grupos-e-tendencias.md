# 0007. Grupo explícito e três métricas de tendência (D-07)

- **Status:** aceita
- **Data:** 19/10/2026

## Contexto

O painel de tendências precisa saber quais pesquisas comparar. Inferir por título ou por tema é frágil.

## Decisão

Cada pesquisa tem 0 ou 1 grupo, escolhido pelo administrador. A tendência de um grupo mostra a participação por período, as opções mais escolhidas e a evolução do percentual de uma opção.

## Consequências

Comparação previsível e fácil de explicar. Excluir um grupo não apaga as pesquisas; elas ficam sem grupo.
