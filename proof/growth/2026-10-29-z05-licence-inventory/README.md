# Z-05 Dependency and license inventory (w-lifecycle, 2026-10-29 and 2026-10-30)

Row: **Z-05 Dependency and license inventory** - Bundled components carry required notices and versions. Register state before
this work: gap ("There is no dependency and licence inventory with required notices").

## What was wrong (measured)

- There was no inventory. Nothing listed the production packages the web app ships, their versions or licences, and no licence or
  notice text was carried with the app.
- While building it, three faults of the first version were found and fixed (each test first, red, green, red again):
  - the notices file read as mojibake in a browser (the CC0 notice's dash came out as three characters) because a development
    server sends .txt with no charset: `browser/z05-notices-c1cdc742-before-bom.json` is that measured failure; fixed by a UTF-8 byte
    order mark (`ec2cd346`);
  - an independent cross-check against `npm ls --omit=dev` found six production packages missing from the inventory (lockfile
    `devOptional`: @types/node, @types/react, @types/react-dom, undici-types, crossws, csstype), which npm installs with production
    (`a25c1f68`);
  - two optional packages that install on every system (@napi-rs/canvas, pg-cloudflare) were called "Platform binary installed by
    pdfjs-dist / pg; its licence and notice are that package's", which is false for @napi-rs/canvas (MIT, under Apache-2.0
    pdfjs-dist). Only packages the lockfile marks for some systems (os or cpu), or packages bundled inside one, are now described
    through the package that installs them, and a platform package whose licence differs from its parent's is listed under Needs
    review (none does in this lockfile) (`94e1c80e`).

## What changed

- `scripts/licence-inventory.mjs` (new): builds the inventory from package-lock.json, node_modules and public/, writes
  `public/third-party-notices.txt` (the notice texts, UTF-8 with a BOM) and `public/third-party-inventory.json`; `--check` exits 1 when
  the shipped files are not current. Every production package with its version and licence; the licence and notice files each
  package carries (and those of libraries it vendors); a README licence section and the standard MIT text where a package has no
  licence file; platform packages described from the lockfile so the file is the same on every operating system; every file under
  public/ accounted for as made for X-Ray, a third-party group with its licence files (pdf.js decoders and fonts, Tesseract OCR,
  the CC0 walkthrough arms), or named under Needs review.
- `src/studio/AboutBuildSection.tsx`: Settings > About this build links "Third-party software notices" (underlined, link colour).
- Code commits: `6cb40a28` (inventory), `f0688310` (link style), `c1cdc742` (public/ accounted), `ec2cd346` (BOM), `a25c1f68`
  (devOptional packages), `94e1c80e` (platform packages).
- Tests: `scripts/licence-inventory.test.mjs` (7 tests, fixture node_modules plus the real repository's current check). NOT in any
  runner yet: `node --test scripts/licence-inventory.test.mjs` (the chief decides where to register it; scripts tests are listed in
  package.json "test", which workers do not edit).

## Evidence

All on this machine (Windows, node v24.19.0), commit named in each file.

- `green-checks.log`: at `94e1c80e`, `node scripts/licence-inventory.mjs --check` exit 0 ("462 packages, 3 asset groups, 8 needing
  review") and `node proof/growth/2026-10-29-z05-licence-inventory/z05-crosscheck.mjs` exit 0.
- `z05-crosscheck.json` (own code; it does not use the inventory script for these counts):
  - npm's own tree (`npm ls --omit=dev --all --json`, read only) has 398 production packages; every one is in the inventory
    with the same version, and every package the inventory reads from node_modules is in npm's tree. The inventory lists 462:
    393 read from node_modules and 67 platform packages described from the lockfile (other operating systems' binaries).
  - 401 notice files the inventory names exist where the lockfile installs those packages, and each one's full text is in the
    shipped notices file.
  - public/: 134 files git tracks or would add; the inventory counts 134, each rule's count matches the folder, no file is
    uncovered.
  - 38 of the 39 pdf.js and Tesseract files served from public/ are byte for byte the same as a file of the installed package
    (pdfjs-dist 6.3.289, tesseract.js, tesseract.js-core; the two renamed licence files included). The 39th, `public/ocr/eng.traineddata`,
    comes from no installed package (see Limits).
- `z05-red.json`, `z05-red.log` (red runs, then green again):
  - red 1, a notice missing where the package is installed: `node_modules/class-variance-authority/LICENSE` (Apache-2.0) moved out
    of the package folder. The check exits 1 ("not current"), the cross-check exits 1 naming
    "class-variance-authority@0.7.1: LICENSE", and the inventory would list "class-variance-authority@0.7.1: Apache-2.0 asks for its
    notice to be carried; the package has no licence file". Put back, SHA-256 the same.
  - red 2, a notice text missing from the shipped file: that package's block cut from `public/third-party-notices.txt`. The check
    exits 1, the cross-check exits 1 naming the same notice. Put back byte for byte.
  - afterwards both exit 0.
- Browser, headless Chromium 151, fresh context per size, real clicks (`browser/z05-notices.mjs`):
  - green `browser/z05-notices.json` at `94e1c80e`, desktop 1280x800 and tablet 834x1112: Settings > About this build >
    Third-party software notices opens `/third-party-notices.txt` in a new tab (HTTP 200); first line "X-Ray by Looplet: third-party
    software notices"; "Packages: 462 production packages, of which 67 are optional platform packages ..."; the lockfile SHA-256 it
    was made from; react 19.2.8 | MIT, pdfjs-dist 6.3.289 | Apache-2.0, three 0.185.1 | MIT, zod 4.5.4 | MIT; the CC0 dash and the
    MIT curly quotes read as written, no mojibake; the public/ section; 8 Needs review items at the top. 0 browser errors.
  - red `browser/z05-notices-red-desktop.json`, `-red-tablet.json` at `4c330c55` with `AboutBuildSection.tsx` put back to its version
    before this work (`6cb40a28^`): no notices link, both sizes fail waiting for it.
  - captures (all opened): `runs/desktop-1280x800/01-about-notices-link.png`, `02-notices-opened.png`, and the same at
    `runs/tablet-834x1112/`. 01 shows About with the underlined link (the dev server ran with this package's own 9 proof files
    uncommitted, and the "This copy" line above the link says so); 02 shows the notices file: title, lockfile hash, the 462 line,
    Needs review, the start of the inventory.

## Needs review (8 items the inventory names; decisions are Daniel's)

public/models/caroline (19 files), public/models/crown-wharf (13; its README says no redistribution licence is asserted),
public/models/ruffles (9), public/sources/thornton-connection-trial (4), public/sources/thornton-materials (11): drawing sets with no
recorded permission to redistribute; public/images/promo (7): origin not recorded; public/__grok (8): Grok hosting assets including
the Grok logo; public/X-Ray-by-Looplet-Setup.exe: the desktop installer, whose Rust crates and CAD engine are not in this web
inventory. OWNER-QUESTION below.

## Limits

- Web app only. The desktop (Tauri) build's Rust crates (src-tauri/Cargo.lock) and the bundled CAD engine
  (engine/cad/THIRD-PARTY-NOTICES.txt) are named, not inventoried. Fonts from Google Fonts are served by Google, not shipped.
- The inventory is conservative: it lists every production package in the lockfile, including build and server tools that never
  reach the browser bundle; it does not trace which packages end up in the built JavaScript.
- `public/ocr/eng.traineddata` (4,113,088 bytes) is not from an installed package; the inventory states Apache-2.0 (Tesseract's
  data licence) for the OCR group, but where this copy came from is not recorded (commit 51061bf9 does not say).
- Licence texts were read from node_modules on this Windows machine; platform packages for other systems are described from the
  lockfile only (their own licence files ship inside them).
- No legal review: "reviewed list" means the licences the script accepts (MIT, ISC, BSD, Apache-2.0, MPL-2.0, CC0, CC-BY-4.0 and
  others named in REVIEWED_LICENCES), not a lawyer's opinion. Jev review pending; this is not an approval.

## Proposed register wording

Z-05: gap -> partial. "Update 2026-10-30 (w-lifecycle; partial): the app now ships an inventory of every production package with its
version and licence, the licence and notice texts they carry, and every file served from public/ accounted for
(`public/third-party-notices.txt`, `public/third-party-inventory.json`, generated and checked by `scripts/licence-inventory.mjs`),
linked from Settings > About this build. Checked against npm's own tree, node_modules and public/ by an independent cross-check: 462
packages (393 read from node_modules, 67 platform packages from the lockfile), 401 notice files carried, 134 of 134 public/ files
counted, 38 of 39 pdf.js and Tesseract files byte-identical to the installed packages. Red when a package's licence file is missing
and when the shipped file lacks a notice; the notices open from About at desktop 1280x800 and tablet 834x1112 and read as written.
Code commits `6cb40a28`, `f0688310`, `c1cdc742`, `ec2cd346`, `a25c1f68`, `94e1c80e`. Proof:
`proof/growth/2026-10-29-z05-licence-inventory/README.md`. Still open: 8 public/ items need an owner decision (drawing sets with no
recorded permission, promo images, Grok assets, the desktop installer); the desktop build's Rust crates and CAD engine are not
inventoried; eng.traineddata's origin is not recorded; no legal review."
