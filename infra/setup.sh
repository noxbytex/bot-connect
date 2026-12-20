#!/usr/bin/env bash
# Prepara um servidor Ubuntu (Oracle Cloud) para o BOT CONNECT.
# Uso: bash setup.sh
set -euo pipefail

echo "==> Atualizando o sistema"
sudo apt-get update -y
sudo apt-get upgrade -y
sudo apt-get install -y ca-certificates curl git ufw unattended-upgrades

echo "==> Instalando o Docker"
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sudo sh
fi
sudo usermod -aG docker "$USER"

echo "==> Criando 2 GB de swap (se ainda nao existir)"
if ! swapon --show | grep -q swapfile; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

echo "==> Atualizacoes de seguranca automaticas"
sudo dpkg-reconfigure -f noninteractive unattended-upgrades

echo
echo "Pronto. Saia e entre de novo no servidor (exit, depois ssh) para o Docker funcionar sem sudo."
docker --version || true
