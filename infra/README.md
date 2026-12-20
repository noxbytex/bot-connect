# Infra do BOT CONNECT (Oracle Cloud)

1. Crie a conta e a maquina (veja o guia no chat/README principal).
2. Entre no servidor por SSH e rode:
   ```
   git clone https://github.com/noxbytex/bot-connect.git
   cd bot-connect/infra
   bash setup.sh
   exit
   ```
3. Entre de novo por SSH e suba o banco:
   ```
   cd bot-connect/infra
   cp .env.example .env
   nano .env          # troque a senha
   docker compose up -d
   docker compose ps  # o banco deve aparecer como "healthy"
   ```
4. Backup manual: `bash backup.sh` (agende com cron quando a API estiver no ar).

Seguranca: o banco escuta so em 127.0.0.1. Nao abra a porta 5432 no firewall da Oracle.
