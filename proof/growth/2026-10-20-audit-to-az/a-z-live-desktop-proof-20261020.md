# A–Z live desktop browser proof — 2026-10-20

**Result:** PASS for the tested A–Z index interactions. This is browser evidence for the index UI; it does not accept audit findings or complete the 375-item checklist.

**Source commit:** `5259caa2e5599f44dd80815fe10c4551218df926`
**Scenario:** `proof/growth/2026-10-20-audit-to-az/a-z-live-desktop.scenario.json`
**Runner:** Fast CDP, 29 planned operations / 29 completed, zero browser errors. The same-checkout temporary preview was `http://127.0.0.1:8091/industry-coverage/index.html`; the existing 8080 preview was left running.

## Checked behavior

- Initial page showed 375/375 requirement rows and 68/68 profile options and records.
- Search for `roof` narrowed to 6 rows and the live count matched.
- Profile `IND-01` showed 199 applicable requirements.
- Category A showed 14 rows; combining A with the `gap` assessment state showed 2.
- Reset restored all 375 rows and cleared the filters.
- A, R, and Z category navigation set the matching location hash and showed the selected category.
- The browser error count was 0. All four screenshots below were visually inspected and show the A–Z index without project-source imagery.

At capture, the interface reported 10 checklist items with full acceptance evidence and 187 marked as Post-V1 backlog. The browser run did not change checklist state. The audit crosswalk remains scope mapping, with 61 uncovered acceptance points; that mapping is not implementation acceptance.

## Captures

Stored beside the runner report in `proof/growth/2026-10-20-audit-to-az/evidence/a-z-live-desktop-20261020/`:

- `desktop-a-z-controls-initial.png` — initial index and totals; SHA-256 `cfd434d1238513643c8622159829ccb20ba87fbced7a6808eeb744916f0c4d5d`
- `desktop-search-roof-filter.png` — search result and count; SHA-256 `fb8e47683b7e4f2fd47cb89ebfd0927ac011160f594a1a77264a2d9d006821b0`
- `desktop-category-and-state-filter.png` — combined A and gap filters; SHA-256 `ec0f9bfc4a5dbc777e55296c59a675869d23b7ca97e9aaa6a4509389f2fc6c2b`
- `desktop-z-category-navigation.png` — Z section navigation; SHA-256 `630fdc1b62c3bcb4c6cfbed970303f2b5f353007f82866d89fc2ac1c20582e46`

The runner's raw `browser-results.json` remains alongside the screenshots in the shared worktree (SHA-256 `c5edf32599a02c02f52ad5c79c474a3868e5cba34170e1ef05cbec9d9be7f868`). The scenario SHA-256 is `26b0571ace515d938ddf9c349e16502f84ddd9970a4579597d94832cb941db4e`.

## Limits

This was a desktop-only dev-preview interaction check. It did not verify production or deployment behavior, test tablet breakpoints, assess every requirement's acceptance criteria, or close the full audit-to-A–Z scope. The browser used a temporary loopback preview because the guarded runner would not attach to the existing wildcard-bound 8080 listener.
