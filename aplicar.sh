#!/usr/bin/env bash
# Rode na raiz do fittrack-evolution: bash aplicar.sh /caminho/da/pasta-descompactada
set -e
SRC="${1:-.}"
rm -f src/lib/lovable-error-reporting.ts
cp -r "$SRC"/{src,public,README.md,AGENTS.md,bunfig.toml} .
echo "Ok. Agora: bun run build && git add -A && git commit -m 'chore: remove resquícios do Lovable, novos ícones PWA e README'"
