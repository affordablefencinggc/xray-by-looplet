#!/bin/bash
# B-13: the two expected-red layers (the plain-words fix of the BCF panel and of the location dialog), then the look-only runs at 390x844 and 820x1180 for those two modules.
# Server: vite dev on 127.0.0.1:8128. HEAD 74297fffa, src clean.
cd "$(dirname "$0")"
URL=http://127.0.0.1:8128/
node b13-modules.mjs $URL red-bcf-plain-words --expect-red=bcf-plain-words --only=bcf > red-bcf-plain-words.log 2>&1; echo "exit $?" >> red-bcf-plain-words.log
node b13-modules.mjs $URL red-location-plain-words --expect-red=location-plain-words --only=location > red-location-plain-words.log 2>&1; echo "exit $?" >> red-location-plain-words.log
node b13-modules.mjs $URL look-phone --look --viewport=phone --only=bcf,location > look-phone.log 2>&1; echo "exit $?" >> look-phone.log
node b13-modules.mjs $URL look-tablet2 --look --viewport=tablet2 --only=bcf,location > look-tablet2.log 2>&1; echo "exit $?" >> look-tablet2.log
echo ALL-DONE > red.done
