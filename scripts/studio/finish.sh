#!/bin/bash
# After the queue: convert everything that is rendered, list it, commit and push.
cd "$(dirname "$0")/../.."
node scripts/studio/cut.mjs; node scripts/studio/develop.mjs props; node scripts/studio/develop.mjs products
echo "missing photographs:"; for s in kind-necklace kind-bracelet kind-bag-charm kind-phone-strap $(node -p "require('./src/data/products.json').products.filter(p=>p.image==='render').flatMap(p=>[p.slug+'-1',p.slug+'-2']).join(' ')"); do [ -f public/studio/products/$s.webp ] || echo "  $s"; done
git add -A scripts/studio public/studio src/necklace/sprites.json; git commit -m "Studio: finished renders" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"; git pull -q --rebase && git-github push
