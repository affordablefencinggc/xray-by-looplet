# N-05 lighting delivery

Branch: `feature/electrical-n05-lighting-reproof`.
Integration merged: `7ffa125d3ef542b6fa724e1fe6419f0ed91a7561` (wave 28). The merge had no conflicts and did not change the electrical module source files.

## Result

N-05 remains **partial**. The feature accepts an all-or-nothing user-supplied fixture CSV with fixed headers, line-level lumen sources, and a supplied table id, revision, and source. It calculates room-average lux from the supplied lumen method inputs and optionally compares the calculated result with a user-supplied measured average and inclusive tolerance. The results retain the user-provided provenance and distinguish within-tolerance, outside-tolerance, and unknown comparisons.

The visible result cards remain readable on narrow screens. All figures in proof are synthetic. No independent reference case was supplied or checked, so the acceptance sentence is not claimed complete.

## Commits

- H0 code: `9ebee99a9307b54ab2e984348d5f3046cad2c303`, `ffa4959a6fb8b3481e472f81975f5bf86a7c32d0`, and `2f6e58023edc0aaf96ef9d1e0f85fe0367d6847f`.
- Latest integration merge: `3fd33218997f5bdfd2db8cb0d1cca0243065990f`.
- H1 proof checkpoint: `7a67d47ae2965f5b3b3165f3b3b6f9baa8f85b61`.
- H2 merged-tip gates and pin-verifier: `ed0b4e53edcf533cf77397a23b39c7e60b5c415a`.
- Feature source code pin: `2f6e58023edc0aaf96ef9d1e0f85fe0367d6847f`.

## Verification

- Targeted tests were made red on the pinned baseline and both failed as expected; source was restored byte-for-byte. The final focused N-05 suites passed 105/105.
- Full source tests at the merged tip: 5,601 passed, 1 skipped, 0 failed (5,602 total). Planning/governance tests: 34/34. Exact `npx tsc --noEmit`: exit 0.
- Capped `npm run build`: exit 0 on DANIELS under a Windows Job Object 20 percent hard cap, applied and read back before resume. The database migration skipped because `DATABASE_URL` is unset.
- Browser proof: expected-red 2 captures against integration baseline `7ffa125d3ef542b6fa724e1fe6419f0ed91a7561` at 1280x800 and 834x1112; green 14 captures at 1280x800, 390x844 and 834x1112 with pointer events and reload persistence. Both counted runs had zero browser errors. All 16 counted captures were read; one screenshot from an excluded environment attempt was also read and documented.
- Proof expiry: 20 verified current / 0 expired; `--register` 53 ticked current / 0 expired. No ticked row expired. The register, coverage, and test manifest were not edited.
- H2 commit-pinned verifier: 9/9 assertions, including source pins, capture hashes, log hashes, gates and the stated partial limits.

Proof package: `proof/growth/2026-10-30-electrical-n05-lighting/`.

## Hand check and limits

The synthetic room calculation is `4 x 4,000 lm x 0.6 x 0.8 / 20 m2 = 384 lux`. Against supplied synthetic 390 lux, the difference is -6 lux. A tolerance of 6 lux is an inclusive match; a tolerance of 5 lux reports outside tolerance. The result is a room average, not a point-by-point layout. This feature does not provide photometry, uniformity, glare, emergency-lighting, recommended values, standards validation, an instrument reading, or a qualified review. It does not establish compliance, safety, or suitability. No production, native, or hardware claim is made.

The multi-view-audit side frames are documented as Read-Only Mode because the same project is active in the desktop page; I did not take over the session. The feature was separately exercised at direct phone and tablet viewport sizes. The first direct-Vite attempt had a local auth endpoint 404 because it bypassed the app-env wrapper; it was corrected by using `npm run dev`, and the counted red/green runs had zero browser errors.

## Decisions taken

- Keep this row partial because there is no independently checked reference case in the proof.
- Permit zero measured average or zero tolerance as explicit supplied values, but require the two optional inputs together.
- Preserve the old form shape by initializing new comparison fields as blank.
- Do not add catalogue values, standards defaults, or automatic measurements.
- Leave the register and its Jev review status unchanged; the register remains Jev review pending until Daniel says a Jev model receipt counts.
