# 0011. Download em CSV (D-11)

- **Status:** aceita
- **Data:** 19/10/2026

## Contexto

O administrador precisa levar as respostas para uma planilha. Excel em pt-BR abre CSV com `;` e precisa de BOM para acentos.

## Decisão

CSV com separador `;`, UTF-8 com BOM. Células que começam com `=`, `+`, `-` ou `@` são neutralizadas (RN-18).

## Consequências

Abre direto no Excel sem importar. Não há injeção de fórmula (CT-12).
