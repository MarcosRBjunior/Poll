# 0004. Quatro tipos de pergunta (D-04)

- **Status:** aceita
- **Data:** 19/10/2026

## Contexto

Mais tipos significam mais componentes, validações e gráficos. O tema do projeto (ferramentas e entretenimento) cabe em poucos formatos.

## Decisão

Só `SINGLE_CHOICE`, `MULTIPLE_CHOICE`, `SHORT_TEXT` e `LONG_TEXT`. Sim/não e escala são escolha única com valores numéricos nas opções. Não há "Outro, qual?".

## Consequências

Um componente e uma regra de validação por tipo, compartilhados entre o formulário público e o preview do construtor. Média e mediana saem dos valores numéricos das opções (RN-16).
