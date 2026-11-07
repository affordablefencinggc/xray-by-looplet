#!/bin/sh
# The assistant group (NCC cases unchanged + the mixed-batch checks) green at both sizes, then the hook removed (expected red) at both sizes.
cd "$(dirname "$0")"
for v in desktop tablet; do echo "=== green $v"; node i13-imports.mjs --viewport=$v --group=assistant 2>&1 | tail -4; done
for v in desktop tablet; do echo "=== red hook-removed $v"; node i13-imports.mjs --viewport=$v --expect-red=assistant-batch-hook-removed 2>&1 | tail -4; done
echo "ALL DONE"
