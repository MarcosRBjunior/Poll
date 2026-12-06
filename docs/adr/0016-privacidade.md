# 0016. Privacidade (D-16)

- **Status:** aceita
- **Data:** 19/10/2026

## Contexto

Comentários são públicos (ADR 0010) e alguém pode escrever dados pessoais neles.

## Decisão

Anônimo por padrão. O formulário avisa que os comentários ficam públicos e pede para não escrever dados pessoais. Há uma página de privacidade simples (T14).

## Consequências

Os logs nunca guardam respostas nem dados pessoais (ADR 0017). IP e cookie só em hash (ADR 0005).
