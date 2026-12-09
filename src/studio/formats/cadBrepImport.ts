/**
 * Lazy-loaded B-Rep solid CAD (STEP .step/.stp, IGES .iges/.igs via OpenCASCADE WASM)
 * and Rhino 3D (.3dm via McNeel OpenNURBS rhino3dm WASM) importers.
 *
 * Zero initial bundle overhead: WASM modules are dynamically imported and fetched
 * only when a user opens one of these formats. Works 100% locally with zero external APIs.
 */

import * as THREE from "three";

interface OcctMesh {
  name?: string;
  color?: [number, number, number];
  attributes: {
    position: { array: number[] | Float32Array };
    normal?: { array: number[] | Float32Array };
  };
  index?: { array: number[] | Uint32Array };
}

interface OcctResult {
  success: boolean;
  meshes?: OcctMesh[];
}

interface OcctModule {
  ReadStepFile(bytes: Uint8Array, params: Record<string, unknown> | null): OcctResult;
  ReadIgesFile(bytes: Uint8Array, params: Record<string, unknown> | null): OcctResult;
}

let occtPromise: Promise<OcctModule> | null = null;

async function getOcct(): Promise<OcctModule> {
  if (!occtPromise) {
    occtPromise = (async () => {
      const mod = await import("occt-import-js");
      const factory = (mod.default ?? mod) as unknown as (cfg?: { locateFile?: (p: string) => string }) => Promise<OcctModule>;
      if (typeof window !== "undefined") {
        const wasmUrlMod = await import("occt-import-js/dist/occt-import-js.wasm?url");
        const wasmUrl = wasmUrlMod.default;
        return await factory({ locateFile: () => wasmUrl });
      }
      return await factory();
    })();
  }
  return occtPromise;
}

/**
 * Tessellates a STEP (.step/.stp) or IGES (.iges/.igs) B-Rep solid CAD file into a Three.js Group.
 * Converts millimetres (standard CAD length unit) to metres automatically when bounding box > 250 units.
 */
export async function parseStepOrIgesToThreeGroup(
  bytes: Uint8Array,
  ext: ".step" | ".stp" | ".iges" | ".igs",
  fileName: string,
): Promise<{ group: THREE.Group; warnings: string[] }> {
  const occt = await getOcct();
  const isIges = ext === ".iges" || ext === ".igs";
  const result = isIges ? occt.ReadIgesFile(bytes, null) : occt.ReadStepFile(bytes, null);
  if (!result?.success || !result.meshes?.length) {
    throw new Error(`Could not tessellate any solid or surface geometry from ${isIges ? "IGES" : "STEP"} file "${fileName}".`);
  }

  const group = new THREE.Group();
  group.name = fileName;
  const warnings: string[] = [];

  for (let idx = 0; idx < result.meshes.length; idx++) {
    const m = result.meshes[idx]!;
    const posArr = m.attributes?.position?.array;
    if (!posArr || posArr.length < 9) continue;

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.Float32BufferAttribute(posArr, 3));
    if (m.attributes.normal?.array && m.attributes.normal.array.length === posArr.length) {
      geom.setAttribute("normal", new THREE.Float32BufferAttribute(m.attributes.normal.array, 3));
    }
    if (m.index?.array && m.index.array.length >= 3) {
      geom.setIndex(Array.from(m.index.array));
    }
    if (!geom.getAttribute("normal")) geom.computeVertexNormals();

    const rgb = m.color;
    const color = rgb
      ? new THREE.Color(
          rgb[0] > 1 ? rgb[0] / 255 : rgb[0],
          rgb[1] > 1 ? rgb[1] / 255 : rgb[1],
          rgb[2] > 1 ? rgb[2] / 255 : rgb[2],
        )
      : new THREE.Color(0x9aa6b2);

    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.42,
      metalness: 0.35,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = m.name?.trim() || `${isIges ? "IGES" : "STEP"} Solid ${idx + 1}`;
    mesh.userData = { category: m.name?.trim() || (isIges ? "IGES Solid" : "STEP Solid") };
    group.add(mesh);
  }

  if (!group.children.length) {
    throw new Error(`No renderable triangle meshes were produced from ${fileName}.`);
  }

  // OpenCASCADE returns geometry in millimetres by default for STEP/IGES; normalise to metres if CAD-scale
  const rawBox = new THREE.Box3().setFromObject(group);
  const maxDim = rawBox.isEmpty() ? 0 : Math.max(rawBox.max.x - rawBox.min.x, rawBox.max.y - rawBox.min.y, rawBox.max.z - rawBox.min.z);
  if (maxDim > 250) {
    group.scale.setScalar(0.001);
    group.updateMatrixWorld(true);
    warnings.push("Converted STEP/IGES coordinates from millimetres to metres for 3D takeoff.");
  }

  return { group, warnings };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
let rhinoPromise: Promise<any> | null = null;

async function getRhino3dm(): Promise<any> {
  if (!rhinoPromise) {
    rhinoPromise = (async () => {
      const mod = await import("rhino3dm/rhino3dm.module.min.js");
      const factory = (mod.default ?? mod) as unknown as (cfg?: { locateFile?: (p: string) => string }) => Promise<any>;
      if (typeof window !== "undefined") {
        const wasmUrlMod = await import("rhino3dm/rhino3dm.wasm?url");
        const wasmUrl = wasmUrlMod.default;
        return await factory({ locateFile: () => wasmUrl });
      }
      return await factory();
    })();
  }
  return rhinoPromise;
}

function rhinoUnitScaleToMetres(unitSystem: any): number {
  const val = typeof unitSystem === "number" ? unitSystem : unitSystem?.value;
  switch (val) {
    case 2: return 0.001; // Millimeters
    case 3: return 0.01;  // Centimeters
    case 4: return 1.0;   // Meters
    case 5: return 1000;  // Kilometers
    case 8: return 0.0254; // Inches
    case 9: return 0.3048; // Feet
    case 10: return 1609.344; // Miles
    default: return 1.0;
  }
}

function rhinoMeshToThreeGeometry(rhinoMesh: any, scale: number): THREE.BufferGeometry | null {
  const verts = rhinoMesh.vertices();
  const faces = rhinoMesh.faces();
  if (!verts || !faces || verts.count === 0 || faces.count === 0) return null;

  const positions = new Float32Array(verts.count * 3);
  for (let i = 0; i < verts.count; i++) {
    const pt = verts.get(i);
    // Rhino is Z-up right-handed; map (x, y, z) -> Three (x, z, -y)
    positions[i * 3] = pt[0] * scale;
    positions[i * 3 + 1] = pt[2] * scale;
    positions[i * 3 + 2] = -pt[1] * scale;
  }

  const indices: number[] = [];
  for (let f = 0; f < faces.count; f++) {
    const face = faces.get(f);
    indices.push(face[0], face[1], face[2]);
    if (face[2] !== face[3]) {
      indices.push(face[0], face[2], face[3]);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Parses a Rhino 3D (.3dm) OpenNURBS archive into a Three.js Group with layer colours,
 * Brep/Extrusion render meshes, Mesh objects, PointClouds, and Curves.
 */
export async function parseRhino3dmToThreeGroup(
  bytes: Uint8Array,
  fileName: string,
): Promise<{ group: THREE.Group; warnings: string[] }> {
  const rhino = await getRhino3dm();
  const doc = rhino.File3dm.fromByteArray(bytes);
  if (!doc) {
    throw new Error(`Could not open "${fileName}" as a valid Rhino 3D (.3dm) OpenNURBS file.`);
  }

  const group = new THREE.Group();
  group.name = fileName;
  const warnings: string[] = [];

  try {
    const scale = rhinoUnitScaleToMetres(doc.settings().modelUnitSystem);
    const layers = doc.layers();
    const layerInfo = new Map<number, { name: string; color: THREE.Color }>();
    for (let i = 0; i < layers.count; i++) {
      const layer = layers.get(i);
      const c = layer.color;
      const color = c ? new THREE.Color(c.r / 255, c.g / 255, c.b / 255) : new THREE.Color(0x9fb0b8);
      layerInfo.set(layer.index, { name: layer.name || `Layer ${i + 1}`, color });
      layer.delete?.();
    }

    const objects = doc.objects();
    let skippedUnmeshedBreps = 0;

    for (let i = 0; i < objects.count; i++) {
      const obj = objects.get(i);
      const geomObj = obj.geometry();
      const attrs = obj.attributes();
      const layer = layerInfo.get(attrs.layerIndex) ?? { name: "Rhino Layer", color: new THREE.Color(0xb8afa0) };
      const objName = attrs.name || layer.name || `Rhino Object ${i + 1}`;
      const objType = geomObj?.objectType;

      if (objType === rhino.ObjectType.Mesh) {
        const tg = rhinoMeshToThreeGeometry(geomObj, scale);
        if (tg) {
          const mesh = new THREE.Mesh(
            tg,
            new THREE.MeshStandardMaterial({ color: layer.color, roughness: 0.62, metalness: 0.12, side: THREE.DoubleSide }),
          );
          mesh.name = objName;
          mesh.userData = { category: layer.name };
          group.add(mesh);
        }
      } else if (objType === rhino.ObjectType.Brep) {
        const faces = geomObj.faces();
        let addedAny = false;
        for (let f = 0; f < faces.count; f++) {
          const face = faces.get(f);
          const rm = face.getMesh(rhino.MeshType.Any);
          if (rm) {
            const tg = rhinoMeshToThreeGeometry(rm, scale);
            if (tg) {
              const mesh = new THREE.Mesh(
                tg,
                new THREE.MeshStandardMaterial({ color: layer.color, roughness: 0.58, metalness: 0.15, side: THREE.DoubleSide }),
              );
              mesh.name = objName;
              mesh.userData = { category: layer.name };
              group.add(mesh);
              addedAny = true;
            }
            rm.delete?.();
          }
          face.delete?.();
        }
        if (!addedAny) skippedUnmeshedBreps++;
      } else if (objType === rhino.ObjectType.Extrusion) {
        const rm = geomObj.getMesh(rhino.MeshType.Any);
        if (rm) {
          const tg = rhinoMeshToThreeGeometry(rm, scale);
          if (tg) {
            const mesh = new THREE.Mesh(
              tg,
              new THREE.MeshStandardMaterial({ color: layer.color, roughness: 0.58, metalness: 0.15, side: THREE.DoubleSide }),
            );
            mesh.name = objName;
            mesh.userData = { category: layer.name };
            group.add(mesh);
          }
          rm.delete?.();
        } else {
          skippedUnmeshedBreps++;
        }
      } else if (objType === rhino.ObjectType.PointSet) {
        const count = geomObj.count;
        if (count > 0) {
          const pos = new Float32Array(count * 3);
          for (let p = 0; p < count; p++) {
            const item = geomObj.get(p);
            const pt = item.location;
            pos[p * 3] = pt[0] * scale;
            pos[p * 3 + 1] = pt[2] * scale;
            pos[p * 3 + 2] = -pt[1] * scale;
            item.delete?.();
          }
          const pg = new THREE.BufferGeometry();
          pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
          group.add(new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.08, color: layer.color })));
        }
      } else if (objType === rhino.ObjectType.Curve) {
        const dom = geomObj.domain;
        const steps = 24;
        const pts: number[] = [];
        for (let s = 0; s <= steps; s++) {
          const t = dom[0] + ((dom[1] - dom[0]) * s) / steps;
          const pt = geomObj.pointAt(t);
          pts.push(pt[0] * scale, pt[2] * scale, -pt[1] * scale);
        }
        if (pts.length >= 6) {
          const lg = new THREE.BufferGeometry();
          lg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
          const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: layer.color }));
          line.name = objName;
          group.add(line);
        }
      }

      geomObj?.delete?.();
      attrs?.delete?.();
      obj?.delete?.();
    }

    if (skippedUnmeshedBreps > 0) {
      warnings.push(
        `${skippedUnmeshedBreps} Rhino NURBS Brep/Extrusion object(s) had no cached render mesh. Save the file from Rhino in Shaded view (not SaveSmall) so render meshes are embedded.`,
      );
    }
    if (!group.children.length) {
      throw new Error(
        skippedUnmeshedBreps > 0
          ? `Found ${skippedUnmeshedBreps} NURBS object(s) without cached render meshes in "${fileName}". Re-save from Rhino in Shaded view without SaveSmall.`
          : `No 3D meshes, curves, or point clouds were found in "${fileName}".`,
      );
    }
    return { group, warnings };
  } finally {
    doc.delete?.();
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */
