#!/bin/sh
# v334 pre-publish guard (lesson of v277). Run before every push.
set -eu
cd "$(dirname "$0")/.."
fail=0
for f in catalog-loader.js sw.js supabase-sync.js; do
  node --check "$f" && echo "OK node --check $f" || fail=1
done
build=$(grep -o "synergy-sw-v[0-9]*" catalog-loader.js | head -1)
version=$(grep -o "synergy-sw-v[0-9]*" sw.js | head -1)
echo "build=$build version=$version"
[ "$build" = "$version" ] || { echo "FAIL build/version mismatch"; fail=1; }
page=$(wc -c < index.html); zip=$(wc -c < synergy-catalog-images-separated.zip)
echo "index.html=$page zip=$zip"
[ "$page" -lt 3000000 ] || { echo "FAIL page over 3MB"; fail=1; }
imgs=$(grep -o "data:image" index.html | wc -l)
echo "data:image count=$imgs"
[ "$imgs" -le 2 ] || { echo "FAIL embedded images"; fail=1; }
grep -q "queue.slice(-50)" supabase-sync.js && { echo "FAIL silent queue slice is back"; fail=1; } || echo "OK no silent queue slice"
[ "$fail" -eq 0 ] && echo "PREPUBLISH OK" || { echo "PREPUBLISH FAILED"; exit 1; }
