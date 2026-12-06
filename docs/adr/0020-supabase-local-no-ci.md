# 0020. Supabase local no CI

- **Status:** aceita
- **Data:** 06/12/2026

## Contexto

Os testes de sessão real usavam um projeto Supabase só de teste, que pausava por inatividade e ocupava uma das 2 vagas do plano gratuito. PRs do Dependabot não recebem secrets e ficavam vermelhos.

## Decisão

O CI sobe o Supabase da CLI só com login e API (`supabase/config.jsonc`), cria os dois usuários de teste em `scripts/ci/supabase-local.sh` e exporta as variáveis `TEST_*`.

## Consequências

Nenhum secret e nenhum projeto na nuvem para testar. Cada execução começa limpa. O CI ganha cerca de um minuto para subir os containers.
