# Combined-commit source, type and local web build gates

On 4 December 2026, DANIELS tested the clean, fully materialised source at `b10e553afdd6913485b98a468ea839dc686cb71a`. The stock source suite passed on its second run, with worker capacity adjusted to the local CPU allowance. TypeScript and the local production web build both passed on their first runs.

| Gate | Exit | Recorded output |
| --- | ---: | --- |
| `node scripts/run-src-tests.mjs`, default worker fan-out | 1 | 16 batches, 6,497 tests, 6,495 pass, 1 fail, 1 skipped. The 2 MB reply timing assertion reported 1,553 ms against its 1,500 ms limit. |
| `node node_modules/typescript/bin/tsc --noEmit` | 0 | No diagnostics. |
| `npm run build` | 0 | Client, SSR and deployment-bundle stages completed. The migrator reported that DATABASE_URL was unset and skipped. |
| Focused baseline suite, then focused combined-commit suite | 0 each | 27/27 in each. The timing test took 378 ms on the baseline and 367 ms on the combined commit. |
| `node scripts/run-src-tests.mjs`, five available logical processors | 0 | 16 batches, 6,497 tests, 6,496 pass, 0 fail, 1 skipped. The timing test took 409 ms. |

Every child ran under a Windows Job Object with ENABLE and HARD_CAP flags (5), CPU rate 2,000 (20%). The launcher created the process suspended, queried the quota, checked its membership, then resumed it. The retry also restricted the process affinity mask to five CPUs. A separate probe confirmed both Node and its child reported five available CPUs. Both stock runs used the same command, manifest, checkout and assertions. Each job recorded zero remaining processes.

The focused baseline control ran the exact tracked test and implementation files from `2025f4beb2c31ba4068c1ba89d31d4cb9f7cca3e`. Their blobs, and the package descriptor, were identical to the combined commit. The only skipped source test was the opt-in real Python bridge in `src/lib/sourceGeometry.server.test.ts`, which requires `XRAY_SOURCE_ENGINE_TESTS=1`.

The web build used the existing project dependencies, a credential-free child environment and an empty npm user config. It emitted Node DEP0190, ineffective dynamic-import warnings and a warning about chunks larger than 500 kB. The evidence covers a local web build. Native packaging, live database migration, installation and deployment have separate acceptance criteria.

The [machine summary](../../../../../xray-finish-line-gate-evidence-20261204/summary.json) maps all seven invocations to their raw log and resource-receipt SHA-256 values on this machine. Its SHA-256 is `2b19498c70bff6f5ee365752b41923ad01e6b95a7e1f60d06f04389cedfb7e3f`. Raw logs are retained beside it. [Initial source run](../../../../../xray-finish-line-gate-evidence-20261204/source.log) | [Source retry](../../../../../xray-finish-line-gate-evidence-20261204/source-affinity.log) | [Build log](../../../../../xray-finish-line-gate-evidence-20261204/web.log)
