# N-10 wave-29 browser recheck

Tested product pin: 7683fbe5d2223dae570a744277ac999d5ba56e5d. The delivery branch was created at that exact integration commit. N-10 remains partial and unchecked; no register state is proposed.

## Browser results

- Expected red against the no-N-10 review baseline cb536986c4137eb01f38643a32e10b5779ad7cc8: 17/17 checks at desktop 1280x800 and 17/17 at tablet 834x1112; 2 captures; 0 browser errors.
- Current integration green: 97/97 at desktop 1280x800 and 88/88 at tablet 834x1112; 12 captures; 0 browser errors.
- The green path enters typed ports, fibres and splices, imports fixed-header CSV records with physical source lines, calculates from the exact supplied operands, reloads the local draft, then adds a duplicate splice. F-01 is withheld after the duplicate; F-02 stays calculated.
- The MVA phone frame (390x844) and MVA tablet frame (820x1180) both show the existing Read-Only Mode lease, so N-10 behavior in those frames is unverified. No takeover was attempted. The direct 834x1112 tablet run passed.
- Every current expected-red and green capture is listed in capture-review.md and was opened and read. PNG hashes and dimensions are checked by verify-captures.mjs.

## Hand calculation

All numbers below come from synthetic supplied inputs: 2.5 km, 0.2 dB/km and 0.05 dB per splice.

- F-01: 2.5 x 0.2 = 0.50 dB; 2 x 0.05 = 0.10 dB; total 0.60 dB. With a repeated S-01 record, the budget is withheld as ambiguous.
- F-02: 2.5 x 0.2 = 0.50 dB; 1 x 0.05 = 0.05 dB; total 0.55 dB. It remains calculated after the duplicate is added.

## Visual observation

The desktop result table is compressed into a narrow central pane and long source references wrap heavily. On the 834x1112 tablet capture the table is readable with source text wrapped into tall rows. The calculation and duplicate finding are visible, but the desktop presentation needs a separate layout follow-up.

## Limits

No real network route, installed device, splice, optical measurement, licensed attenuation table, standard, installation, safety, compliance or qualified design review was checked. This does not establish production, native or hardware behavior.