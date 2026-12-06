# 0006. Edição com respostas em modo restrito (D-06)

- **Status:** aceita
- **Data:** 19/10/2026

## Contexto

Mudar uma pesquisa que já tem respostas pode invalidar os dados (trocar o tipo, apagar uma opção já escolhida). Proibir qualquer mudança impede corrigir um erro de digitação.

## Decisão

Com respostas, vale o modo restrito da RN-11: corrigir texto, adicionar e reordenar pode; remover vira `archivedAt`; trocar o tipo ou o valor numérico de uma opção responde 422. Salvar com `version` desatualizada responde 409 (RN-17).

## Consequências

As respostas antigas continuam coerentes com a estrutura. O construtor explica o que está bloqueado. Edição concorrente não sobrescreve sem aviso.
