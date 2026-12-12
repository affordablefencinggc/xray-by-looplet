# Coordinate services in X-Ray

Open **Design → Sketch & redesign → Coordinate services** in the local preview. Choose **Study example → Calculate routes → 3D routes** to run an isolated example. Drag to orbit, scroll to zoom and choose Fit routes to reset. Use Plan and elevation for the vector overview. The current design and example have separate inputs. Changes recalculate only on request.

**Current design** uses your open architectural revision. Replace the starter coordinates, sizes and clearance with the intended zone, absolute terminal coordinates and obstruction data in whole millimetres. Include the vertical coordinate relative to the project datum. Size is the full X, Y and Z envelope, fixed to the project axes even after a bend. Earlier routes have priority. Unsaved changes stay in the panel only. Use **Review changes → Save routes to project** after a complete design calculation to keep one editable set. See [saved studies and waypoints](SERVICE-STUDIES.md). Download request.json for replay before leaving. Design-bound replay also needs the matching architectural JSON. Calculations do not write geometry, submit quotes, approve a design or contact an AI provider.

## Replay in Python

The coordinate command uses only the Python standard library. Run from `engine/python` using Python 3.12 and a fresh output directory. Leave off `--design` for an independent study.

```sh
python -B -m xray coordinate ../fixtures/cad/service-room.json --out study-output
python -B -m xray coordinate request.json --design design.json --out design-output
python -B -m unittest discover -s xray -p "test_service*.py" -v
```

The [study fixture](fixtures/cad/service-room.json) is an assumed 2,350 × 2,100 × 800 mm volume within a study-sized room. It has a beam exclusion box and four independent routes. It does not describe installed services. Expected centrelines are 1,950 mm HVAC, 2,240 mm plumbing, 2,100 mm electrical and 2,080 mm fire. These are spatial categories. No flow, capacity, electrical or fire design is implied.

| Inputs | Meaning |
| --- | --- |
| schema, units | `xray.services/v1`, `mm` |
| bounds | Two ordered XYZ corners, minimum then maximum. Z is up. The full envelope must stay inside. |
| clearance | Required axis separation between an envelope and each obstruction or earlier service. Equality is accepted. |
| bendCost | Optional nonnegative penalty in equivalent millimetres per turn. Does not change physical quantities. |
| obstacles | Explicit boxes with ID, minimum and maximum corners. |
| services | Ordered records with ID, trade, start, end and size. Optional `via` carries up to eight distinct intermediate XYZ points. Allowed trades are hvac, plumbing, electrical and fire. |
| design | Optional object with matching id and integer revision. Supply the actual `xray.architect/v1` record alongside. |

Use distinct case-insensitive IDs of up to 20 ASCII letters, numbers, hyphens or underscores, starting with a letter. XR- is reserved for model obstacles. Zone limits are 32 routes, 256 obstacles, 1,024 expanded exclusions per search and 125,000 grid points per search. The local HTTP bridge is available on the direct loopback Vite server and built preview with Python on PATH. It accepts one calculation at a time, with an 8 MiB request limit, 24 MiB response limit and 15 second deadline. The command line also works offline. Hosted and packaged desktop transport are outside this implementation.

## How to read the result

Python expands obstacles by half of each envelope size rounded up, plus clearance. A* searches along the axes using the terminal, boundary and obstacle planes. It minimises length plus a bend penalty for the current run. An independent pass checks every returned leg against the original bounds and occupied boxes. The next run sees all accepted earlier legs. Priority can make a later route infeasible even if another ordering would work. Change the order and compare the schedule.

| Output | Contents |
| --- | --- |
| report.json | SHA-256 values, source revision where supplied, blocked IDs, route points, bends, closest prior envelope, totals for routed work and output hashes. CLI input hashes cover file bytes. Browser hashes cover canonical JSON. |
| schedule.csv | Every requested route. A blocked route has no length and contributes nothing to totals. |
| sheet.svg | A3 plan and elevation fitted independently. Open as a vector drawing. Projections can overlap even when heights differ. |
| coordination.dxf | Editable 3D centreline LINE entities and obstacle wireframes on separate layers. Select mm if a legacy importer asks. |
| coordination.glb | Coloured axis-aligned envelope solids in metres with Y up and original mm metadata. These boxes are clearance aids. |

CLI exit 0 means every requested route was found. Exit 3 means incomplete, including partial outputs for review. With no solids there is no DXF or GLB. Exit 2 means an invalid request, resource limit or file error. Only use completed runs with a readable report and matching hashes. Existing directories are refused.

## Limits

Imported design obstacles are conservative wall, column, slab and beam boxes. Wall openings and slab voids remain solid. The current inspector and IFC writer disagree on the beam height datum, so the engine reserves both extents. Roof-attached walls require explicit geometry and are refused. Roofs, stairs, equipment and remaining categories require additional manual obstacles. Review the excluded lists in the report. The engine does not optimise all routes jointly or model fittings, slopes, headroom, installation sequencing, structural support or applicable standards. Outputs are for design review.
