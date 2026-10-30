# D-12 cross-sheet reference re-check - incomplete harness

The unchanged D-12 harness did not pass at tree
6e0e80e59a6df5ef1da1c8dca5604f1c576c8629. It stops on desktop at its
storage assertion: Cannot read properties of undefined (reading 'sort').
The old reader expects a references array at the top level; current
references are stored under the sheet record. Three desktop captures
were opened and read. They show the saved reference and a superseded
target warning, then the historical issue. The run stopped before a
tablet pass. See browser/d12-cross-sheet-references.json and
tests/d12-wave37-final.log.

D-12 stays partial; these captures are not a full row re-proof. The
assertion's storage path needs an updated independent check. No register
edit or promotion is proposed.
