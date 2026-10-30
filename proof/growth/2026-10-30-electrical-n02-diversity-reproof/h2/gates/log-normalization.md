# Gate log normalization

- New proof text is ASCII. Raw console logs that contained Unicode status marks or arrows were moved without editing to `C:\Users\danie\AppData\Local\Temp\codex-b-n02-diagnostics-2026-10-30\ascii-normalization-raw`.
- The committed source-test and planning logs replace status icons with `PASS`, `SUITE` and `INFO`; other Unicode characters are represented as ASCII `\uXXXX` escapes.
- The four direct browser-run `preview.stdout.log` files replace the Vite arrow with `->`. Their four SHA-256 manifests were recomputed after normalization. Screenshot bytes and hashes did not change.
- The build stdout uses the same ASCII conversion. `build-process.json` records the unmodified process exit code, command, CPU cap and migration status.
- No application source was changed by log normalization.

