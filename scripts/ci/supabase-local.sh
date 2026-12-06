#!/usr/bin/env bash
# Supabase local para os testes de login de verdade (só login e API, configurado em
# supabase/config.jsonc). Sobe os containers, cria o administrador e o usuário comum com senha
# e exporta as variáveis que os testes leem.
#
# No GitHub Actions as variáveis vão para $GITHUB_ENV. Fora dele, as linhas saem na tela para
# colar no .env.test.local:  bash scripts/ci/supabase-local.sh
#
# As chaves são as de demonstração que a CLI gera para todo projeto local: não são segredo.
set -euo pipefail

SUPABASE="${SUPABASE_BIN:-supabase}"
ADMIN_EMAIL="admin@poll.test"
USER_EMAIL="usuario@poll.test"
PASSWORD="$(openssl rand -hex 16)"

$SUPABASE start -x vector,postgres-meta,supavisor,imgproxy,mailpit >/dev/null
eval "$($SUPABASE status -o env | grep -E '^(API_URL|PUBLISHABLE_KEY|SECRET_KEY)=')"

create_user() {
  curl -fsS -X POST "$API_URL/auth/v1/admin/users" \
    -H "apikey: $SECRET_KEY" -H "Authorization: Bearer $SECRET_KEY" \
    -H "content-type: application/json" \
    -d "{\"email\":\"$1\",\"password\":\"$PASSWORD\",\"email_confirm\":true}" >/dev/null
}
create_user "$ADMIN_EMAIL"
create_user "$USER_EMAIL"

vars="TEST_SUPABASE_URL=$API_URL
TEST_SUPABASE_PUBLISHABLE_KEY=$PUBLISHABLE_KEY
TEST_ADMIN_EMAIL=$ADMIN_EMAIL
TEST_ADMIN_PASSWORD=$PASSWORD
TEST_USER_EMAIL=$USER_EMAIL
TEST_USER_PASSWORD=$PASSWORD
NEXT_PUBLIC_SUPABASE_URL=$API_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$PUBLISHABLE_KEY
ADMIN_EMAIL=$ADMIN_EMAIL"

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "::add-mask::$PASSWORD"
  echo "$vars" >>"$GITHUB_ENV"
  echo "Supabase local pronto em $API_URL com dois usuários de teste."
else
  echo "$vars"
fi
