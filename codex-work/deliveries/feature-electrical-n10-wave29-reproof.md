# N-10 wave-29 recheck delivery

Branch: `feature/electrical-n10-wave29-reproof`
Clone: `C:\repos\xray-engine-codex-b-n13`
Requested integration base and tested product code pin: `7683fbe5d2223dae570a744277ac999d5ba56e5d`.

## Row disposition

N-10 remains partial and unchecked; this is a proof-only recheck. No product source, test, package manifest, lockfile, test manifest, coverage file or register file changed. The existing implementation is at `f04a118f2fd692dcab6a9f1edf1a96555f5d81e1`. No register change is proposed.

## Evidence and gates

- Focused N-10 tests: 94/94.
- Expected-red browser run against the no-N-10 review baseline: 17/17 checks at 1280x800 and 17/17 at 834x1112; two captures; zero browser errors.
- Current integration green browser run: 97/97 at 1280x800 and 88/88 at 834x1112; twelve captures; zero browser errors. All fourteen successful-run captures are opened and described in `proof/growth/2026-10-30-electrical-n10-wave29-reproof/h1/capture-review.md`.
- Headless source tests: 5,601 passed, 1 skipped, 0 failed of 5,602.
- Exact `npx tsc --noEmit`: exit 0.
- Planning suites: 34/34.
- `npm run build`: exit 0 under a verified 20 percent Windows Job Object CPU hard cap; DATABASE_URL was not set, so migration was skipped; zero active build child processes after exit.
- Default proof expiry: 20/20 verified rows current, 0 expired; 36 partial proof pins remain stale. Register expiry: 54/54 ticked rows current, 0 expired. No ticked row expired.
- N-10 hand calculation from supplied synthetic values: F-01 is 2.5 x 0.2 + 2 x 0.05 = 0.60 dB; F-02 is 2.5 x 0.2 + 1 x 0.05 = 0.55 dB. A duplicate S-01 makes F-01 ambiguous and its budget is withheld; F-02 remains calculated.

The proof uses invented records and user-entered operands. It does not verify an installed route, actual devices or splices, optical measurements, a licensed attenuation source, standards, safety, compliance or qualified design review. The MVA phone frame (390x844) and tablet frame (820x1180) showed Read-Only Mode; feature behavior in those frames is unverified. Direct tablet 834x1112 passed. The desktop result table compresses its columns and wraps source references heavily; this layout issue is recorded for follow-up.

No package was installed. This clone had an unrelated pre-existing N-05 proof directory with 90 files on disk (10 non-ignored entries in git status); it was preserved byte-for-byte and not staged.

The chief owns all register changes and re-gates the pushed branch. The final branch tip is in the DELIVERED line in `C:\repos\xray-coordination\codex-outbox.md`. Jev review remains pending in the register until Daniel says a model receipt counts.