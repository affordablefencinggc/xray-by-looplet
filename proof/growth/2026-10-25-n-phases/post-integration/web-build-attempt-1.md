# Capped web build, attempt 1

- Host: DANIELS.
- Source commit: 8513aec0ccadfdc192265ab5e3da30f90dabe6fd.
- Command: node scripts/with-app-env.mjs vite build.
- CPU limit: Windows Job Object hard cap, 20 percent; rate 2000 was read back before resume.
- Result: exit code 1. The wrapper could not resolve `vite` because a direct Node invocation did not add `node_modules/.bin` to PATH.
- Correction: prepended this clone's `node_modules/.bin` to PATH before starting the wrapped command. No source files or dependency lockfiles changed.
- The corrected second run is recorded in `web-build-cap.json` and its stdout/stderr logs.
