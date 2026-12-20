# BOT CONNECT

Plataforma de hospedagem e gerenciamento de bots de WhatsApp (RIMURU e NAZUNA).

- `apps/web`: site (Next.js, Vercel)
- `apps/api`: API e gerenciador de bots (Node/TypeScript, Render)
- `bots/*.zip`: bots RIMURU e NAZUNA adaptados (ponte em `dados/src/botconnect`)
- `scripts/prepare-bots.sh`: extrai e instala os bots no build da API
- `infra`: apoio para servidor proprio (Docker/Postgres)

Variaveis da API: `DATABASE_URL`, `SESSION_SECRET` (obrigatoria), `MAX_RUNNING_BOTS` (padrao 1).
