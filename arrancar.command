#!/bin/bash
cd "$(dirname "$0")"

# ── Backup automático (1x por dia) ───────────────────────────
BACKUP_DIR=~/Documents/CashBoard/backups
mkdir -p "$BACKUP_DIR"
TODAY_BACKUP="$BACKUP_DIR/cashboard-$(date +%Y%m%d).db"
if [ ! -f "$TODAY_BACKUP" ]; then
  cp ~/.cashboard/cashboard.db "$TODAY_BACKUP" 2>/dev/null
fi
find "$BACKUP_DIR" -name "cashboard-*.db" -mtime +30 -delete

# ── Build condicional ──────────────────────────────────────
BUILD_ID=~/Documents/CashBoard/.next/BUILD_ID
LAST_SRC=$(find ~/Documents/CashBoard/app ~/Documents/CashBoard/components ~/Documents/CashBoard/lib -name "*.tsx" -o -name "*.ts" 2>/dev/null | xargs stat -f "%m" 2>/dev/null | sort -n | tail -1)
LAST_BUILD=$(stat -f "%m" "$BUILD_ID" 2>/dev/null || echo 0)

if [ ! -f "$BUILD_ID" ] || [ "$LAST_SRC" -gt "$LAST_BUILD" ]; then
  echo "🔨 Código alterado — a compilar..."
  /usr/local/bin/pnpm build 2>&1 | grep -v "baseline-browser-mapping" | grep -v "width(-1) and height(-1)" | grep -v "please check the style" | grep -v "or add a minWidth" | grep -v "height and width"
else
  echo "✅ Build atualizado — a arrancar diretamente..."
fi

# ── Arrancar Electron ──────────────────────────────────────
~/Documents/CashBoard/node_modules/.bin/electron ~/Documents/CashBoard
