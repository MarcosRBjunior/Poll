# 0015. Gráficos com Chart.js (D-15)

- **Status:** aceita
- **Data:** 19/10/2026

## Contexto

Os resultados e o painel de tendências precisam de barras e linhas acessíveis, sem pesar nas outras telas.

## Decisão

Chart.js via `react-chartjs-2`, carregado só no navegador (`dynamic(..., { ssr: false })`) e só nas telas de resultado.

## Consequências

As outras páginas não baixam a biblioteca. Cada gráfico tem um botão que troca para uma tabela com os mesmos números, e o gráfico fica oculto para leitores de tela.
