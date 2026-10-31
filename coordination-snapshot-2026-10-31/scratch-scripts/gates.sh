cd /c/repos/xray-engine-b0
npx tsc --noEmit > /c/tmp/w40/tsc.log 2>&1; echo "tsc $?" > /c/tmp/w40/rc.txt
node scripts/run-src-tests.mjs > /c/tmp/w40/src.log 2>&1; echo "src $?" >> /c/tmp/w40/rc.txt
npm run build > /c/tmp/w40/build.log 2>&1; echo "build $?" >> /c/tmp/w40/rc.txt
node scripts/proof-expiry.mjs > /c/tmp/w40/exp.log 2>&1
node scripts/proof-expiry.mjs --register > /c/tmp/w40/expr.log 2>&1
echo done >> /c/tmp/w40/rc.txt
