# Second, independent implementation of the line amounts used by p11-rerun.mjs.
# Reads a JSON list of [rate, quantity] text pairs on stdin and prints each line amount in cents (text) as Python's decimal module
# rounds it, half up. The harness compares this with its own BigInt reader before the browser opens.
import json
import sys
from decimal import ROUND_HALF_UP, Decimal, getcontext

getcontext().prec = 100
pairs = json.load(sys.stdin)
print(json.dumps([str((Decimal(rate) * Decimal(quantity) * 100).quantize(Decimal(1), rounding=ROUND_HALF_UP)) for rate, quantity in pairs]))
