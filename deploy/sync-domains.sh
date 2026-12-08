#!/bin/sh
# Cron no VPS (a cada 5 min): gera as rotas Traefik dos domínios próprios e recria o container só quando a lista muda.
set -e
cd /root/compose/food
DOMAINS=$(docker exec food_app node scripts/domains.js 2>/dev/null) || exit 0
TMP=$(mktemp)
{
  echo "# Gerado por deploy/sync-domains.sh — não editar"
  echo "services:"
  echo "  app:"
  if [ -n "$DOMAINS" ]; then
    echo "    labels:"
    i=0
    for d in $DOMAINS; do
      i=$((i+1))
      echo "      - traefik.http.routers.food-c$i.rule=Host(\`$d\`)"
      echo "      - traefik.http.routers.food-c$i.entrypoints=websecure"
      echo "      - traefik.http.routers.food-c$i.tls.certresolver=letsencryptresolver"
      echo "      - traefik.http.routers.food-c$i.service=food"
    done
  else
    echo "    {}"
  fi
} > "$TMP"
if ! cmp -s "$TMP" docker-compose.domains.yml; then
  mv "$TMP" docker-compose.domains.yml
  docker compose up -d
  echo "$(date '+%F %T') domínios: $(echo $DOMAINS | tr '\n' ' ')"
else
  rm -f "$TMP"
fi
