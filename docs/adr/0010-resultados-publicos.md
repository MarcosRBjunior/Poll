# 0010. Resultados públicos (D-10)

- **Status:** aceita
- **Data:** 19/10/2026

## Contexto

Mostrar o resultado a quem respondeu dá retorno e graça ao projeto, mas não pode expor ninguém.

## Decisão

Números, gráficos e comentários de pesquisa publicada ou encerrada são públicos. A tabela individual e o CSV são só do administrador, assim como o painel de tendências. Nunca se expõe quem respondeu (RN-23).

## Consequências

A API pública não devolve id, e-mail nem cookie; respostas com login são idênticas às anônimas. Os testes CT-16 e de privacidade de logs garantem isso.
