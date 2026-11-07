#!/bin/bash
# The unchanged r12-federation.mjs has an identity-read race of its own (it waits until both model identities are 64 hex characters, which is already true for the model that was loaded
# BEFORE Caroline is chosen, then reads them): the same file also fails on the integration tip's panel (diagnosis-tip-version-of-controls/, 3 of 4 runs failed at tablet there). It is
# repeated, unchanged, until one run passes at both sizes; every failed attempt is kept under its own name.
cd "$(dirname "$0")"
n=6
while [ $n -le 14 ]; do
  node r12-federation.mjs http://127.0.0.1:8128/ > r12-federation-green.log 2>&1; echo "exit $?" >> r12-federation-green.log
  if tail -1 r12-federation-green.log | grep -q "exit 0"; then echo "attempt $n PASSED" > federation.done; exit 0; fi
  mv r12-federation-green.log r12-federation-attempt$n-FAIL.log; mv r12-green.json r12-green-attempt$n-FAIL-identity-race.json
  n=$((n+1))
done
echo "no pass in 9 attempts" > federation.done
