#!/usr/bin/env bash
# Durante o build da API: baixa yt-dlp e ffmpeg (usados pelos comandos de download) e instala os bots em .bots/.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="$ROOT/.bin"
mkdir -p "$ROOT/.bots" "$BIN"

case "$(uname -m)" in
  aarch64|arm64) YTDLP_FILE="yt-dlp_linux_aarch64"; FFMPEG_ARCH="arm64" ;;
  *)             YTDLP_FILE="yt-dlp_linux";         FFMPEG_ARCH="amd64" ;;
esac

if [ ! -x "$BIN/yt-dlp" ]; then
  echo "==> Baixando yt-dlp"
  if curl -fsSL -o "$BIN/yt-dlp" "https://github.com/yt-dlp/yt-dlp/releases/latest/download/$YTDLP_FILE"; then
    chmod +x "$BIN/yt-dlp"
  else
    echo "AVISO: nao foi possivel baixar o yt-dlp; downloads do YouTube nao funcionarao."
    rm -f "$BIN/yt-dlp"
  fi
fi

if [ ! -x "$BIN/ffmpeg" ]; then
  echo "==> Baixando ffmpeg"
  TMP="$(mktemp -d)"
  if curl -fsSL -o "$TMP/ff.tar.xz" "https://johnvansickle.com/ffmpeg/releases/ffmpeg-release-$FFMPEG_ARCH-static.tar.xz" \
     && tar -xJf "$TMP/ff.tar.xz" -C "$TMP" --strip-components=1 --wildcards '*/ffmpeg'; then
    cp "$TMP/ffmpeg" "$BIN/ffmpeg" && chmod +x "$BIN/ffmpeg"
  else
    echo "AVISO: nao foi possivel baixar o ffmpeg; comandos de audio/video podem falhar."
  fi
  rm -rf "$TMP"
fi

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
