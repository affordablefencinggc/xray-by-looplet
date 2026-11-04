"""An observation, not a check: what ezdxf's audit REPAIRED (as opposed to reported as errors) in the DXF files the journey exported, and the layer colour and linetype of every layer.

The reader's own check (read_i01_export.py, id 'audit') is 'zero errors'. ezdxf also lists 'fixes': things it quietly put right so that it could read the file. This prints both, for each file given.
Usage: python -I audit_fixes.py <file.dxf> [<file.dxf> ...]
"""
import sys

import ezdxf

for path in sys.argv[1:]:
    doc = ezdxf.readfile(path)
    auditor = doc.audit()
    print(path.replace("\\", "/").split("/proof/growth/")[-1])
    print("  audit errors: %d" % len(auditor.errors))
    print("  audit fixes: %d" % len(auditor.fixes))
    for fix in auditor.fixes:
        print("    - " + fix.message)
    rows = open(path, encoding="utf8").read().splitlines()
    pairs = [(rows[i].strip(), rows[i + 1]) for i in range(0, len(rows) - 1, 2)]
    raw, in_table = [], False
    for i, (code, value) in enumerate(pairs):
        if code == "2" and value == "LAYER" and pairs[i - 1] == ("0", "TABLE"):
            in_table = True
        elif in_table and code == "0" and value == "ENDTAB":
            break
        elif in_table and code == "2":
            raw.append(value)
    print("  layer names in the file's own LAYER table (before ezdxf adds its own): " + ", ".join(raw))
    for layer in doc.layers:
        print("  layer %-12s colour %s linetype %-11s frozen %-5s locked %-5s on %s" % (layer.dxf.name, layer.dxf.color, layer.dxf.linetype, layer.is_frozen(), layer.is_locked(), layer.is_on()))
