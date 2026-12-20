#!/usr/bin/env bash
# Extrai e instala os bots (bots/rimuru.zip e bots/nazuna.zip) em .bots/ durante o build da API.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$ROOT/.bots"
for t in rimuru nazuna; do
  if [ -f "$ROOT/bots/$t.zip" ]; then
    echo "==> Preparando $t"
    rm -rf "$ROOT/.bots/$t" && mkdir -p "$ROOT/.bots/$t"
    unzip -q -o "$ROOT/bots/$t.zip" -d "$ROOT/.bots/$t"
    (cd "$ROOT/.bots/$t" && npm install --omit=dev --no-audit --no-fund)
  else
    echo "AVISO: bots/$t.zip nao encontrado; esse bot nao estara disponivel."
  fi
done
