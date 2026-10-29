"""Independent DXF reader for the I-14 proof: ezdxf (not X-Ray's dxf-parser) reads the file and reports what it holds,
including what the X-Ray report says another CAD application will not see (dimension entities, line types other than continuous, colours)."""
import json, sys
import ezdxf

doc = ezdxf.readfile(sys.argv[1])
msp = doc.modelspace()
kinds = {}
for e in msp:
    kinds[e.dxftype()] = kinds.get(e.dxftype(), 0) + 1
layer_linetypes = {layer.dxf.name: layer.dxf.linetype for layer in doc.layers}
entity_linetypes = sorted({e.dxf.get("linetype", "BYLAYER") for e in msp})
resolved = sorted({layer_linetypes.get(e.dxf.layer, "?") if e.dxf.get("linetype", "BYLAYER") == "BYLAYER" else e.dxf.get("linetype") for e in msp})
colours = sorted({e.dxf.get("color", 256) for e in msp} | {layer.dxf.color for layer in doc.layers})
print(json.dumps({
    "reader": "ezdxf " + ezdxf.__version__,
    "insunits": doc.header.get("$INSUNITS"),
    "entityTypes": kinds,
    "linetypesDeclared": sorted(lt.dxf.name for lt in doc.linetypes),
    "entityLinetypes": entity_linetypes,
    "resolvedLinetypes": resolved,
    "colours": colours,
    "entityLayers": sorted({e.dxf.layer for e in msp}),
    "auditErrors": len(doc.audit().errors),
}))
