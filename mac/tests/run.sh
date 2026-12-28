#!/bin/bash
# Builds the test tool and runs every check: the rules (all 12 modes, three sets of rides), the Mac-only parts, sound, and a picture of every screen.
set -euo pipefail; cd "$(dirname "$0")/../.."; O=${OUT:-$(mktemp -d)}; mkdir -p "$O"; OUT=$O mac/build.sh check >/dev/null
for n in 1 2 3; do { cat mac/tests/rules.js js/test.js; echo "RUN([$((n*2+9)),$((n*11)),$((n*17+3))]);"; } > "$O/rules$n.js"; done
for f in native sound screens; do sed "s|OUTD|'$O'|g" mac/tests/$f.js > "$O/$f.js"; done
ids=(); for f in rules1 rules2 rules3 native sound screens; do size="640 400"; [ $f = screens ] && size="1280 800"; perl -e 'alarm 150; exec @ARGV' "$O/check" "$O/$f.js" $size > "$O/$f.txt" 2>&1 & ids+=($!); done
bad=0; for i in "${ids[@]}"; do wait $i || bad=1; done
for f in rules1 rules2 rules3 native sound; do echo "$f: $(grep '^{' "$O/$f.txt" | cut -c1-900)"; grep -i "problem:\|crash\|^faults [1-9]" "$O/$f.txt" || true; done; echo "Pictures: $O"; exit $bad
