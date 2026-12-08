#!/bin/sh
# Envia o código para o VPS e reconstrói o container. Uso: ./deploy/deploy.sh
# Antes, se alguma tela mudou, refaz a Central de Ajuda (uns 4 min). Para publicar mesmo com a ajuda desatualizada: FORCAR=1 ./deploy/deploy.sh
set -e
cd "$(dirname "$0")/.."
npm run -s ajuda:conferir || [ "$FORCAR" = 1 ] || npm run -s ajuda || { echo "A ajuda tem problemas (acima). Corrija ajuda-conteudo.js ou scripts/ajuda/telas.mjs, ou use FORCAR=1."; exit 1; }
KEY=~/.ssh/minha_vps
HOST=root@203.0.113.10
rsync -az --delete -e "ssh -i $KEY" --exclude node_modules --exclude data --exclude .env --exclude docker-compose.domains.yml --exclude .git ./ $HOST:/root/compose/food/
ssh -i $KEY $HOST 'cd /root/compose/food && chmod +x deploy/*.sh && [ -f docker-compose.domains.yml ] || printf "services:\n  app:\n    {}\n" > docker-compose.domains.yml; docker compose up -d --build && docker image prune -f >/dev/null'
