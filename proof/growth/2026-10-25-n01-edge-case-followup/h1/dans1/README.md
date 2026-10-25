# N-01 post-merge DANS1 web build

Run ID: `202610251342`.

Source commit: `571bffc530d53b9a6bf5b33935e9c8bf1299ffbd`.

Host: `DANS1`, 16 logical processors. The maintained worker and resource-policy SHA-256 values were `f7b1a9144baf0e0c950ea02caa5c3ce29149aaad12722b898fe84ff97770aabb` and `4486fd205df8657855951bc0a9780879da209589d87cf0182e4a5875002538b5`.

The worker ran with `-WebOnly`. Its dependency install (`npm ci --ignore-scripts --no-audit --no-fund`), typecheck, focused tests (150/150), and production web build all exited 0 at High priority with 16 workers. `completion.json`, `results.json`, `worker.log`, and each step's standard output and error are retained here. The test and build logs transliterate terminal glyphs to ASCII; outcomes, warnings, counts, and file contents are retained. `completion.json` records 24 emitted production assets with names, byte lengths, and SHA-256 values.

Transfer evidence is retained in `transfer.json`, `source-manifest.json`, and `native-manifest.json`. The archives were 316546048 bytes of web source (1512 files), 11962880 bytes of native source (140 files), and 106974720 bytes of Node runtime. Their SHA-256 values are recorded in `transfer.json`; DANS1 independently rechecked each archive digest before extraction and verified all 1652 source-file hashes.

The build did not deploy or install the application. Native packaging and hardware qualification were not run in this web-only pass. The web build emitted a Node child-process deprecation warning, a GLTFLoader dynamic-import warning, and a chunk-size warning; all build steps exited 0. The database migration script skipped migration because `DATABASE_URL` was absent; N-01 adds no database changes.
