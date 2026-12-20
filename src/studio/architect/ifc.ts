import {
  validateProject,
  unit,
  add,
  mul,
  wallThickness,
  type Point,
  type ArchitectProject,
} from "./model.ts";
import { wallOutline, rectangle, roofFaces, roofTrims, stairFootprint, type Polygon } from "./geometry.ts";
import { wallTrueLength } from "./curvedWall.ts";
import { resolveServicePoint } from "./servicePoints.ts";

/** The stable 22-character GlobalId string already used for this X-Ray entity in IFC export. */
export function ifcGlobalId(seed: string) {
  let a = 0xcbf29ce484222325n,
    b = 0x84222325cbf29ce4n;
  for (const c of seed) {
    a = BigInt.asUintN(64, (a ^ BigInt(c.charCodeAt(0))) * 0x100000001b3n);
    b = BigInt.asUintN(64, (b ^ BigInt(c.charCodeAt(0))) * 0x100000001b3n);
  }
  let n = (a << 64n) | b,
    s = "";
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
  for (let i = 0; i < 22; i++) {
    s = chars[Number(n & 63n)] + s;
    n >>= 6n;
  }
  return s;
}

/** Pier footings imported as slabs (e.g. Revit LT Floor:PIER) export as IfcFooting (#203). */
export function isPierFootingSlab(slab: { name: string; material: string }): boolean {
  return /\b(pier|footing|pile|stump|pad\s*footing|bored\s*pier)\b/i.test(`${slab.name} ${slab.material}`);
}

function rotatedRectRing(cx: number, cy: number, width: number, length: number, angleDeg = 0): Point[] {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = width / 2;
  const hl = length / 2;
  const corners: Point[] = [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]];
  return corners.map(([dx, dy]) => [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos]);
}

function ellipseRing(cx: number, cy: number, rx: number, ry: number, segments = 24): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
}

export function exportIfc(project: ArchitectProject) {
  const p = validateProject(project),
    lines: string[] = [],
    put = (s: string) => {
      lines.push(`#${lines.length + 1}=${s};`);
      return "#" + lines.length;
    },
    str = (s: string) =>
      "'" +
      s
        .replace(/\\/g, "\\\\")
        .replace(/'/g, "''")
        .replace(
          /[^\x20-\x7e]/g,
          (c) => "\\X2\\" + c.charCodeAt(0).toString(16).padStart(4, "0").toUpperCase() + "\\X0\\",
        ) +
      "'",
    num = (n: number) => (Number.isInteger(n) ? n + "." : String(Number(n.toFixed(6)))),
    guid = (seed: string) => str(ifcGlobalId(seed)),
    point = (v: number[]) => put("IFCCARTESIANPOINT((" + v.map(num).join(",") + "))"),
    dir = (v: number[]) => put("IFCDIRECTION((" + v.map(num).join(",") + "))"),
    axis = (v: number[]) => put(`IFCAXIS2PLACEMENT3D(${point(v)},$,$)`),
    origin = axis([0, 0, 0]),
    placement = put(`IFCLOCALPLACEMENT($,${origin})`),
    z = dir([0, 0, 1]),
    context = put(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,0.00001,${origin},$)`),
    lengthUnit = put("IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)"),
    areaUnit = put("IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)"),
    volumeUnit = put("IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)"),
    units = put(`IFCUNITASSIGNMENT((${lengthUnit},${areaUnit},${volumeUnit}))`),
    root = put(`IFCPROJECT(${guid(p.id)},$,${str(p.name)},$,$,$,$,(${context}),${units})`),
    site = put(`IFCSITE(${guid(p.id + "site")},$,'Site',$,$,${placement},$,$,.ELEMENT.,$,$,$,$,$)`),
    building = put(
      `IFCBUILDING(${guid(p.id + "building")},$,${str(p.name)},$,$,${placement},$,$,.ELEMENT.,$,$,$)`,
    );
  const aggregate = (a: string, b: string[], seed: string) =>
    put(`IFCRELAGGREGATES(${guid(seed)},$,$,$,${a},(${b.join(",")}))`);
  aggregate(root, [site], p.id + "project-site");
  aggregate(site, [building], p.id + "site-building");
  const levels = new Map(
    p.levels.map((l) => [
      l.id,
      put(
        `IFCBUILDINGSTOREY(${guid(l.id)},$,${str(l.name)},$,$,${placement},$,$,.ELEMENT.,${num(l.elevation)})`,
      ),
    ]),
  );
  aggregate(building, [...levels.values()], p.id + "levels");
  const contained = new Map(p.levels.map((l) => [l.id, [] as string[]]));
  const polyline = (ring: Point[]) => {
    const pts =
      ring.length > 1 && ring[0][0] === ring.at(-1)![0] && ring[0][1] === ring.at(-1)![1]
        ? ring.slice(0, -1)
        : ring;
    const refs = pts.map((v) => point([v[0], -v[1]]));
    return put(`IFCPOLYLINE((${[...refs, refs[0]].join(",")}))`);
  };
  const solid = (rings: Polygon, bottom: number, height: number) => {
    const outer = polyline(rings[0]),
      profile =
        rings.length > 1
          ? put(
              `IFCARBITRARYPROFILEDEFWITHVOIDS(.AREA.,$,${outer},(${rings.slice(1).map(polyline).join(",")}))`,
            )
          : put(`IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,${outer})`);
    return put(`IFCEXTRUDEDAREASOLID(${profile},${axis([0, 0, bottom])},${z},${num(height)})`);
  };
  const shape = (items: string[], type = "SweptSolid") => {
    const rep = put(`IFCSHAPEREPRESENTATION(${context},'Body',${str(type)},(${items.join(",")}))`);
    return put(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
  };
  const walls = new Map<string, string>();
  for (const w of p.walls.filter((item) => item.lifecycle?.status !== "demolished")) {
    const base = p.levels.find((l) => l.id === w.levelId)!.elevation,
      geometry = shape(wallOutline(w, p).map((r) => solid(r, base, w.height))),
      ref = put(
        `IFCWALL(${guid(w.id)},$,${str(w.name)},'Authored layered wall',$,${placement},${geometry},${str(w.id)},.NOTDEFINED.)`,
      );
    walls.set(w.id, ref);
    contained.get(w.levelId)!.push(ref);
    const layers = w.layers.map((l) => {
        const material = put(`IFCMATERIAL(${str(l.name)},${str(l.kind)},$)`);
        return put(
          `IFCMATERIALLAYER(${material},${num(l.thickness)},${l.kind === "void" ? ".T." : ".F."},${str(l.name)},$,$,$)`,
        );
      }),
      set = put(`IFCMATERIALLAYERSET((${layers.join(",")}),${str(w.name + " layers")},$)`),
      usage = put(
        `IFCMATERIALLAYERSETUSAGE(${set},.AXIS2.,.POSITIVE.,${num(-wallThickness(w) / 2)},$)`,
      );
    put(`IFCRELASSOCIATESMATERIAL(${guid(w.id + "layers")},$,$,$,(${ref}),${usage})`);
    // Pset_WallCommon + Qto_WallBaseQuantities (Finding #76; uses exact arc length for curved walls)
    const wallLenMm = wallTrueLength(w);
    const wallThickMm = wallThickness(w);
    const isExternal = /ext|brick|cladding|cavity|veneer/i.test(w.name) || wallThickMm >= 140;
    const isLoadBearing = isExternal || /load|struct|stud|masonry|concrete/i.test(w.name);
    const pExt = put(`IFCPROPERTYSINGLEVALUE('IsExternal',$,IFCBOOLEAN(${isExternal ? ".T." : ".F."}),$)`);
    const pLoad = put(`IFCPROPERTYSINGLEVALUE('LoadBearing',$,IFCBOOLEAN(${isLoadBearing ? ".T." : ".F."}),$)`);
    const pset = put(`IFCPROPERTYSET(${guid(w.id + "pset")},$,'Pset_WallCommon',$,(${pExt},${pLoad}))`);
    put(`IFCRELDEFINESBYPROPERTIES(${guid(w.id + "pset-rel")},$,$,$,(${ref}),${pset})`);
    const qLen = put(`IFCQUANTITYLENGTH('Length',$,$,${num(wallLenMm)},$)`);
    const qWid = put(`IFCQUANTITYLENGTH('Width',$,$,${num(wallThickMm)},$)`);
    const qHgt = put(`IFCQUANTITYLENGTH('Height',$,$,${num(w.height)},$)`);
    const qArea = put(`IFCQUANTITYAREA('GrossSideArea',$,$,${num((wallLenMm / 1000) * (w.height / 1000))},$)`);
    const qto = put(`IFCELEMENTQUANTITY(${guid(w.id + "qto")},$,'Qto_WallBaseQuantities',$,$,(${qLen},${qWid},${qHgt},${qArea}))`);
    put(`IFCRELDEFINESBYPROPERTIES(${guid(w.id + "qto-rel")},$,$,$,(${ref}),${qto})`);
  }
  const doorOperation = (o: ArchitectProject["openings"][number]): string => {
    switch (o.openingType) {
      case "double":
        return ".DOUBLE_DOOR_SINGLE_SWING.";
      case "sliding":
      case "cavity-slider":
        return ".SLIDING_TO_RIGHT.";
      case "stacker":
        return ".DOUBLE_DOOR_SLIDING.";
      case "bifold":
        return ".FOLDING_TO_RIGHT.";
      case "garage-sectional":
        return ".USERDEFINED.";
      case "cased-opening":
        return ".NOTDEFINED.";
      default:
        return o.hinge === "right" ? ".SINGLE_SWING_RIGHT." : ".SINGLE_SWING_LEFT.";
    }
  };
  const windowPartition = (o: ArchitectProject["openings"][number]): string => {
    switch (o.openingType) {
      case "sliding-window":
      case "bifold-window":
        return ".DOUBLE_PANEL_HORIZONTAL.";
      default:
        return ".SINGLE_PANEL.";
    }
  };
  // Retained apertures (kind === "void") and legacy demolished fixtures in a retained wall still carry
  // lifecycle.status === "demolished" for alteration traceability; skip only openings whose host wall is demolished.
  for (const o of p.openings) {
    const w = p.walls.find((w) => w.id === o.wallId && w.lifecycle?.status !== "demolished");
    if (!w) continue;
    const d = unit(w.a, w.b),
      a = add(w.a, mul(d, o.offset - o.width / 2)),
      b = add(w.a, mul(d, o.offset + o.width / 2)),
      base = p.levels.find((l) => l.id === w.levelId)!.elevation + o.sill,
      t = wallThickness(w) / 2,
      geom = shape(rectangle(a, b, -t - 1, t + 1).map((r) => solid(r, base, o.height))),
      opening = put(
        `IFCOPENINGELEMENT(${guid(o.id + "void")},$,${str(o.tag + " opening")},$,$,${placement},${geom},$,.OPENING.)`,
      );
    put(`IFCRELVOIDSELEMENT(${guid(o.id + "void-rel")},$,$,$,${walls.get(w.id)},${opening})`);
    if (o.kind === "void") continue; // Unfilled aperture: no IFC door/window or fill relationship.
    const fillGeom = shape(rectangle(a, b, -20, 20).map((r) => solid(r, base, o.height))),
      opEnum = o.kind === "door" ? `.DOOR.,${doorOperation(o)}` : `.WINDOW.,${windowPartition(o)}`,
      fill = put(
        `${o.kind === "door" ? "IFCDOOR" : "IFCWINDOW"}(${guid(o.id)},$,${str(o.tag)},${str(o.openingType ? `${o.openingType} opening` : "Nominal opening envelope; hardware unspecified")},$,${placement},${fillGeom},${str(o.id)},${num(o.height)},${num(o.width)},${opEnum},$)`,
      );
    put(`IFCRELFILLSELEMENT(${guid(o.id + "fill-rel")},$,$,$,${opening},${fill})`);
    contained.get(w.levelId)!.push(fill);
  }
  for (const s of p.slabs.filter((item) => item.lifecycle?.status !== "demolished")) {
    const bottom = p.levels.find((l) => l.id === s.levelId)!.elevation + s.offset - s.thickness,
      geom = shape([solid([s.points], bottom, s.thickness)]),
      ref = isPierFootingSlab(s)
        ? put(
            `IFCFOOTING(${guid(s.id)},$,${str(s.name)},${str(s.material)},$,${placement},${geom},${str(s.id)},.PAD_FOOTING.)`,
          )
        : put(
            `IFCSLAB(${guid(s.id)},$,${str(s.name)},${str(s.material)},$,${placement},${geom},${str(s.id)},.FLOOR.)`,
          );
    contained.get(s.levelId)!.push(ref);
  }
  for (const col of (p.columns ?? []).filter((item) => item.lifecycle?.status !== "demolished")) {
    const level = p.levels.find((l) => l.id === col.levelId);
    if (!level) continue;
    const ring =
      col.shape === "round"
        ? ellipseRing(col.center[0], col.center[1], col.widthMm / 2, col.depthMm / 2)
        : rotatedRectRing(col.center[0], col.center[1], col.widthMm, col.depthMm);
    const geom = shape([solid([ring], level.elevation, col.heightMm)]);
    const ref = put(
      `IFCCOLUMN(${guid(col.id)},$,${str(col.name)},${str(col.material || col.shape)},$,${placement},${geom},${str(col.id)},.COLUMN.)`,
    );
    contained.get(col.levelId)!.push(ref);
  }
  for (const beam of (p.beams ?? []).filter((item) => item.lifecycle?.status !== "demolished")) {
    const level = p.levels.find((l) => l.id === beam.levelId);
    if (!level) continue;
    // H-05: beam.elevationMm is beam soffit/bottom above level elevation (matches parametricTower.ts & designedScene.ts).
    const base = level.elevation + beam.elevationMm;
    const halfW = beam.widthMm / 2;
    const geom = shape(rectangle(beam.a, beam.b, -halfW, halfW).map((r) => solid(r, base, beam.depthMm)));
    const ref = put(
      `IFCBEAM(${guid(beam.id)},$,${str(beam.name)},${str(beam.material)},$,${placement},${geom},${str(beam.id)},.BEAM.)`,
    );
    contained.get(beam.levelId)!.push(ref);
  }
  for (const bal of (p.balustrades ?? []).filter((item) => item.lifecycle?.status !== "demolished")) {
    const level = p.levels.find((l) => l.id === bal.levelId);
    if (!level) continue;
    const base = level.elevation + (bal.offsetMm ?? 0);
    const geom = shape(rectangle(bal.a, bal.b, -25, 25).map((r) => solid(r, base, bal.heightMm)));
    const ref = put(
      `IFCRAILING(${guid(bal.id)},$,${str(bal.name)},${str(`${bal.style} balustrade`)},$,${placement},${geom},${str(bal.id)},.BALUSTRADE.)`,
    );
    contained.get(bal.levelId)!.push(ref);
  }
  // S2: Building service points exported with proper IFC4 classes (IfcPipeSegment / IfcElectricDistributionBoard / IfcFlowTerminal)
  for (const sp of (p.servicePoints ?? []).filter((item) => item.lifecycle?.status !== "demolished")) {
    const level = p.levels.find((l) => l.id === sp.levelId) ?? p.levels[0];
    if (!level) continue;
    const r = resolveServicePoint(p, sp);
    const ring =
      sp.type === "downpipe" || sp.type === "hot-water-unit" || sp.type === "garden-tap"
        ? ellipseRing(r.position[0], r.position[1], Math.max(40, r.widthMm / 2), Math.max(40, r.depthMm / 2))
        : rotatedRectRing(r.position[0], r.position[1], Math.max(80, r.widthMm), Math.max(80, r.depthMm), (Math.atan2(r.tangent[1], r.tangent[0]) * 180) / Math.PI);
    const geom = shape([solid([ring], r.baseZMm, Math.max(80, r.meshHeightMm))]);
    const desc = `${sp.sizeSpec || r.meta.defaultSizeSpec}${sp.supplierReference ? ` · ${sp.supplierReference}` : ""}`;
    const ref =
      r.meta.ifcClass === "IFCPIPESEGMENT"
        ? put(`IFCPIPESEGMENT(${guid(sp.id)},$,${str(`${sp.name} (${sp.tag})`)},${str(desc)},${str(sp.type)},${placement},${geom},${str(sp.id)},${r.meta.ifcPredefinedType})`)
        : r.meta.ifcClass === "IFCELECTRICDISTRIBUTIONBOARD"
          ? put(`IFCELECTRICDISTRIBUTIONBOARD(${guid(sp.id)},$,${str(`${sp.name} (${sp.tag})`)},${str(desc)},${str(sp.type)},${placement},${geom},${str(sp.id)},${r.meta.ifcPredefinedType})`)
          : put(`IFCFLOWTERMINAL(${guid(sp.id)},$,${str(`${sp.name} (${sp.tag})`)},${str(desc)},${str(sp.type)},${placement},${geom},${str(sp.id)})`);
    const bucket = contained.get(level.id);
    if (bucket) bucket.push(ref);
  }
  // S4: Structural footings/piers (IfcFooting) & roof trusses (IfcMember)
  for (const ft of (p.footings ?? []).filter((item) => item.lifecycle?.status !== "demolished")) {
    const level = p.levels.find((l) => l.id === ft.levelId) ?? p.levels[0];
    if (!level) continue;
    const topZ = level.elevation - 100;
    const baseZ = topZ - ft.heightMm;
    let polys: Polygon[] = [];
    if ((ft.kind === "strip-footing" || ft.kind === "edge-beam") && ft.a && ft.b) {
      polys = rectangle(ft.a, ft.b, -ft.widthMm / 2, ft.widthMm / 2);
    } else if (ft.center) {
      polys = [
        ft.shape === "round" || ft.kind === "pier-footing"
          ? [ellipseRing(ft.center[0], ft.center[1], ft.widthMm / 2, ft.widthMm / 2)]
          : [rotatedRectRing(ft.center[0], ft.center[1], ft.widthMm, ft.depthMm, 0)],
      ];
    }
    if (!polys.length) continue;
    const geom = shape(polys.map((r) => solid(r, baseZ, ft.heightMm)));
    const predefined = ft.kind === "pier-footing" ? ".PILE_CAP." : ft.kind === "pad-footing" ? ".PAD_FOOTING." : ".STRIP_FOOTING.";
    const desc = `${ft.widthMm}×${ft.heightMm} mm · ${ft.concreteGrade ?? "N25 (25 MPa)"}${ft.reinforcement ? ` · ${ft.reinforcement}` : ""}`;
    const ref = put(`IFCFOOTING(${guid(ft.id)},$,${str(`${ft.name} (${ft.tag})`)},${str(desc)},${str(ft.kind)},${placement},${geom},${str(ft.id)},${predefined})`);
    const bucket = contained.get(level.id);
    if (bucket) bucket.push(ref);
  }
  for (const tr of (p.trusses ?? []).filter((item) => item.lifecycle?.status !== "demolished")) {
    const level = p.levels.find((l) => l.id === tr.levelId) ?? p.levels[0];
    if (!level) continue;
    const baseZ = level.elevation + tr.elevationMm;
    const geom = shape(rectangle(tr.a, tr.b, -22.5, 22.5).map((r) => solid(r, baseZ, 90)));
    const desc = `${tr.kind} truss · ${tr.pitchDeg}° @ ${tr.spacingMm} mm crs · ${tr.material ?? "MGP10 pine"}`;
    const ref = put(`IFCMEMBER(${guid(tr.id)},$,${str(`${tr.name} (${tr.tag})`)},${str(desc)},${str(tr.kind)},${placement},${geom},${str(tr.id)},.CHORD.)`);
    const bucket = contained.get(level.id);
    if (bucket) bucket.push(ref);
  }
  for (const sky of (p.skylights ?? []).filter((item) => item.lifecycle?.status !== "demolished")) {
    const level = p.levels.find((l) => l.id === sky.levelId);
    if (!level) continue;
    const hostRoof = sky.roofId
      ? p.roofs.find((r) => r.id === sky.roofId)
      : p.roofs.find((r) => r.levelId === sky.levelId);
    const base = level.elevation + (hostRoof ? hostRoof.offset : level.height);
    const ring = rotatedRectRing(sky.center[0], sky.center[1], sky.width, sky.length, sky.angleDeg ?? 0);
    const geom = shape([solid([ring], base, 120)]);
    const ref = put(
      `IFCWINDOW(${guid(sky.id)},$,${str(sky.tag)},${str(sky.typeMark ? `${sky.typeMark} ${sky.kind}` : sky.kind)},$,${placement},${geom},${str(sky.id)},${num(sky.length)},${num(sky.width)},.SKYLIGHT.,.SINGLE_PANEL.,$)`,
    );
    contained.get(sky.levelId)!.push(ref);
  }
  for (const stair of (p.stairs ?? []).filter((item) => item.lifecycle?.status !== "demolished")) {
    const level = p.levels.find((l) => l.id === stair.levelId);
    if (!level) continue;
    // H-05: Use real stairFootprint(stair) so L/U-shaped fire-isolated stairs export their true 2-flight enclosure!
    const ring = stairFootprint(stair);
    const geom = shape([solid([ring], level.elevation, stair.riseMm)]);
    const stairEnum =
      stair.layout === "L"
        ? ".QUARTER_TURN_STAIR."
        : stair.layout === "U"
          ? ".HALF_TURN_STAIR."
          : ".STRAIGHT_RUN_STAIR.";
    const ref = put(
      `IFCSTAIR(${guid(stair.id)},$,${str(stair.name)},${str(stair.stairKind ? `${stair.stairKind} ${stair.layout} stair${stair.fireRating ? ` (FRL ${stair.fireRating})` : ""}` : `${stair.layout} stair`)},$,${placement},${geom},${str(stair.id)},${stairEnum})`,
    );
    contained.get(stair.levelId)!.push(ref);
  }
  for (const el of (p.elevators ?? []).filter((item) => item.lifecycle?.status !== "demolished")) {
    const level = p.levels.find((l) => l.id === el.levelId);
    if (!level) continue;
    const sorted = [...p.levels].sort((a, b) => a.elevation - b.elevation);
    const end = el.toLevelId ? sorted.find((l) => l.id === el.toLevelId) : sorted[sorted.length - 1];
    const pitMm = Math.max(0, el.pitDepthMm ?? 1500);
    const topElev = end && end.elevation >= level.elevation ? end.elevation + end.height : level.elevation + level.height;
    const totalHeight = Math.max(2400, topElev - level.elevation + (el.overrunMm ?? 3800) + pitMm);
    const ring = rotatedRectRing(el.center[0], el.center[1], el.shaftWidthMm, el.shaftDepthMm, el.angleDeg ?? 0);
    // H-05: Extrude lift shaft starting from pit bottom (level.elevation - pitDepthMm) through full overrun.
    const ref_geom = shape([solid([ring], level.elevation - pitMm, totalHeight)]);
    const ref = put(
      `IFCTRANSPORTELEMENT(${guid(el.id)},$,${str(`${el.tag} ${el.name}`)},${str(`${el.kind} elevator shaft (${el.shaftWidthMm}x${el.shaftDepthMm} mm, pit ${pitMm} mm)`)},$,${placement},${ref_geom},${str(el.id)},.ELEVATOR.)`,
    );
    contained.get(el.levelId)!.push(ref);
  }
  for (const r of p.roofs.filter((item) => item.lifecycle?.status !== "demolished")) {
    const base = p.levels.find((l) => l.id === r.levelId)!.elevation + r.offset,
      faces = roofFaces(r).map((f) => {
        const pts = f.points.map((pt, i) => point([pt[0], -pt[1], base + f.heights[i]])),
          loop = put(`IFCPOLYLOOP((${pts.join(",")}))`),
          bound = put(`IFCFACEOUTERBOUND(${loop},.T.)`);
        return put(`IFCFACE((${bound}))`);
      }),
      trimShells = roofTrims(r).map((t) => {
        const refs = t.faces.map((face) => {
          const pts = face.map((pt) => point([pt[0], -pt[2], base + pt[1]])),
            loop = put(`IFCPOLYLOOP((${pts.join(",")}))`),
            bound = put(`IFCFACEOUTERBOUND(${loop},.T.)`);
          return put(`IFCFACE((${bound}))`);
        });
        return put(`IFCCLOSEDSHELL((${refs.join(",")}))`);
      }),
      shell = put(`IFCOPENSHELL((${faces.join(",")}))`),
      surface = put(`IFCFACEBASEDSURFACEMODEL((${[shell, ...trimShells].join(",")}))`),
      geom = shape([surface], "SurfaceModel"),
      pitchedEdges = r.edges.filter((edge) => !edge.gable && edge.pitch > 0.1),
      gableEdges = r.edges.filter((edge) => edge.gable),
      roofEnum =
        pitchedEdges.length === 0
          ? ".FLAT_ROOF."
          : pitchedEdges.length === 1
            ? ".SHED_ROOF."
            : gableEdges.length > 0
              ? ".GABLE_ROOF."
              : ".HIP_ROOF.",
      ref = put(
        `IFCROOF(${guid(r.id)},$,${str(r.name)},'Roof surface; build-up unspecified',$,${placement},${geom},${str(r.id)},${roofEnum})`,
      );
    contained.get(r.levelId)!.push(ref);
  }
  // Emit IfcSpace for every authored room tag (Finding #76)
  const spacesByLevel = new Map<string, string[]>();
  for (const room of p.roomTags) {
    const level = p.levels.find((l) => l.id === room.levelId);
    if (!level) continue;
    const spaceRef = put(
      `IFCSPACE(${guid(room.id)},$,${str(room.name)},'Authored room space',$,${placement},$,${str(room.name)},.ELEMENT.,.INTERNAL.,$)`,
    );
    const list = spacesByLevel.get(room.levelId) ?? [];
    list.push(spaceRef);
    spacesByLevel.set(room.levelId, list);
  }
  for (const [levelId, spaceRefs] of spacesByLevel) {
    const storey = levels.get(levelId);
    if (storey && spaceRefs.length) aggregate(storey, spaceRefs, levelId + "-spaces");
  }
  for (const [level, refs] of contained)
    if (refs.length)
      put(
        `IFCRELCONTAINEDINSPATIALSTRUCTURE(${guid(level + "containment")},$,$,$,(${refs.join(",")}),${levels.get(level)})`,
      );
  return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [DesignTransferView]'),'2;1');\nFILE_NAME(${str(p.name + ".ifc")},'${new Date().toISOString()}',('X-Ray'),('Looplet'),'X-Ray architect','X-Ray','Design review required');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n${lines.join("\n")}\nENDSEC;\nEND-ISO-10303-21;\n`;
}
