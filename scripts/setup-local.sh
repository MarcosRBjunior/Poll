#!/usr/bin/env bash
# Ambiente local completo em um comando (npm run setup): Postgres do projeto, Supabase local
# (login, API e uma caixa de e-mail de teste) e um .env pronto. Requer Docker.
#
# Depois: npm run dev → entre em /login com admin@poll.test; o código chega na caixa de
# teste em http://127.0.0.1:54324. Com o administrador criado, npm run db:seed.
set -euo pipefail

SUPABASE="${SUPABASE_BIN:-npx -y supabase@3.5.0}"
ADMIN_EMAIL="admin@poll.test"
DB_URL="postgresql://poll:poll@localhost:5440/poll"

npm run db:up
$SUPABASE start -x vector,postgres-meta,supavisor,imgproxy >/dev/null
eval "$($SUPABASE status -o env | grep -E '^(API_URL|PUBLISHABLE_KEY)=')"

if [ -f .env ]; then
  echo ".env já existe: não foi alterado. Para o Supabase local, use:"
  echo "  NEXT_PUBLIC_SUPABASE_URL=$API_URL"
  echo "  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$PUBLISHABLE_KEY"
else
  cat >.env <<ENV
DATABASE_URL=$DB_URL
DIRECT_URL=$DB_URL
NEXT_PUBLIC_SUPABASE_URL=$API_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$PUBLISHABLE_KEY
ADMIN_EMAIL=$ADMIN_EMAIL
RESPONDENT_KEY_SECRET=$(openssl rand -hex 32)
ENV
  echo ".env criado para o ambiente local."
fi

npx prisma migrate deploy

cat <<MSG

Pronto. Agora:
  1. npm run dev
  2. Abra http://localhost:3000/login e entre com $ADMIN_EMAIL
  3. O código chega em http://127.0.0.1:54324 (caixa de e-mail de teste)
  4. npm run db:seed  (cria as pesquisas iniciais)
Para desligar o Supabase local: $SUPABASE stop
MSG
