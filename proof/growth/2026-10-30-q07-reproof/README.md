# Q-07 partial behavior re-check

The unchanged Q-07 harness passed at tree
6e0e80e59a6df5ef1da1c8dca5604f1c576c8629 on desktop 1280x800 and tablet
834x1112, with zero browser errors and six captures. All six were opened
and read. Two synthetic exports record matching SHA-256 prefixes, revision
2 is current, an edit makes both stale, a new DXF is current, and the old
exports stay stale after reload. The web build says DWG conversion is
desktop-only. Details are in browser/q07-cad-exports.json and
tests/q07-wave37-final.log.

Q-07 remains partial. This is one synthetic design/export journey and does
not establish a full drawing/model/quantity consistency audit or compare
export contents against every project source. No row promotion proposed.
