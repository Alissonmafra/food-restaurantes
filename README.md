# Food — plataforma para restaurantes

> Cópia pública do projeto: domínios, endereços, nomes e exemplos são fictícios (example.com, 203.0.113.x).
> Nenhuma chave, senha ou dado de cliente está aqui: tudo isso vai no `.env`, que não entra no Git.

Sistema único para agências que atendem restaurantes. Cada restaurante ganha:

- **Cardápio digital** (QR da mesa), com importação por link, texto, prints ou IA
- **Página de links** e **site** com fotos, seções e IA
- **Página do salão**: cardápio, Wi-Fi e avaliação num QR só, com **display de acrílico em PDF**
- **Wi-Fi com cadastro** (nome e WhatsApp, LGPD)
- **Reservas** com confirmação pelo WhatsApp, horários por dia e datas fechadas
- **Marmita do dia** com pedido pronto no WhatsApp
- **Avaliação interna (NPS)** com convite para o Google e brinde opcional
- **Base de clientes** unificada, **relatório** com UTM e **marketplaces** (iFood)
- **Central de Ajuda**, Atlas e manuais gerados automaticamente com dados de exemplo

## Como rodar

Requer Node.js 22.13 ou mais novo.

```sh
cp .env.example .env        # preencha DOMAIN e SESSION_SECRET
npm install
npm run dev                 # http://localhost:3000/painel
```

Com o banco vazio, o sistema cria o primeiro administrador com `ADMIN_EMAIL` e `ADMIN_PASSWORD` do `.env`. Para produção há um `Dockerfile` e um `docker-compose.yml` (Traefik).

## Ajuda e documentação

- `npm run ajuda` gera a Central de Ajuda, o Atlas e os manuais em PDF (Playwright).
- `node scripts/guia-cliente/gerar.mjs` gera o guia do restaurante (PDF e vídeo; precisa de ffmpeg).
- `node scripts/rastreamento/gerar.mjs` gera o guia de rastreamento (Google Tag Manager).
