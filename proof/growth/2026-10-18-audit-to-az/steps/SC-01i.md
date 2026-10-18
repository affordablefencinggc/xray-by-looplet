# SC-01i — Lock audit-reference positions without retaining source text

## Purpose

Protect the positional audit crosswalk from silent edits or reordering. Existing checks confirmed that every reference ID existed in the in-repo index, but did not compare the numbered acceptance text to the generalized source audit.

## Change

- Added a content-free lock with 109 reference IDs, section anchors, item positions, and SHA-256 digests of normalized item text.
- Added explicit generation and verification commands. The source audit is supplied with `--audit <path>` or `XRAY_GENERALIZED_AUDIT_PATH`; its path and contents are not written to the repository or output.
- Added synthetic regression tests for normalization, unchanged text, edits, reordering, missing anchors, and reference-order changes.
- Added the crosswalk and lock tests to the repository test command.

## Verification

- Synthetic unit suite: 6/6 passed.
- Combined professional-coverage regression suite: 21/21 passed.
- Current generalized audit: 109/109 positional references match the lock.
- Output reports only pass/fail, counts, and mismatched IDs. The manifest holds no audit prose, source path, or customer project material.
- `git diff --check` passes.

## Limits

This protects exact text and location, not the semantic accuracy of each mapping. A clean checkout needs a caller-provided copy of the generalized audit for an end-to-end source comparison. No A–Z row was newly checked.
