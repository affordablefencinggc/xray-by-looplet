import * as T from "three";
import { addWorkstations } from "./officeWorkstations.ts";
import { addSuite } from "./officeSuite.ts";
import { addLounge, addPlant } from "./officeLounge.ts";

type Point = [number, number, number];
type Item = { matrix: T.Matrix4; colour: string };
export type OfficeKit = {
  box(
    colour: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw?: number,
  ): void;
  cylinder(colour: string, x: number, y: number, z: number, diameter: number, height: number): void;
  rod(colour: string, a: Point, b: Point, diameter: number): void;
  shadow(x: number, z: number, rx: number, rz: number, opacity: number): void;
  glass(x: number, y: number, z: number, w: number, h: number, d: number): void;
  oval(
    colour: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw?: number,
  ): void;
  leaf(colour: string, a: Point, b: Point, width: number): void;
};

// One tapered, cambered blade. A separate instance transform bends each plant's crown outwards.
function leafGeometry() {
  const vertex: number[] = [],
    indices: number[] = [];
  for (let j = 0; j <= 7; j++) {
    const f = j / 7,
      v = Math.sin(Math.PI * f);
    for (const i of [-1, 0, 1])
      vertex.push(i * 0.5 * Math.pow(v, 0.72), f - 0.5, v * (0.16 - Math.abs(i) * 0.045));
    if (j < 7)
      for (const i of [j * 3, j * 3 + 1]) indices.push(i, i + 1, i + 3, i + 3, i + 1, i + 4);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(vertex, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Only one selected storey ever needs a furnished interior. Reuse its GPU buffers when
// the user changes floors. The fixture, design model and take-off never receive these parts.
export function createInterior(ctx: CanvasRenderingContext2D) {
  const interior = new T.Group();
  const boxes: Item[] = [],
    cylinders: Item[] = [],
    ovals: Item[] = [],
    panes: Item[] = [],
    leaves: Item[] = [],
    lit: Item[] = [],
    timber: Item[] = [],
    round: Item[] = [];
  function at(cx: number, cz: number): OfficeKit {
    const block = (
      list: Item[],
      colour: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      yaw = 0,
    ) => {
      const matrix = new T.Matrix4()
        .makeRotationY(yaw)
        .scale(new T.Vector3(w, h, d))
        .setPosition(x + cx, y, z + cz);
      list.push({ matrix, colour });
    };
    return {
      box: (...args) =>
        block(
          args[0] === "#fff4ce"
            ? lit
            : ["#e8c399", "#e4be90", "#e8c79c"].includes(args[0])
              ? timber
              : boxes,
          ...args,
        ),
      oval: (...args) => block(ovals, ...args),
      cylinder: (colour, x, y, z, diameter, height) =>
        block(diameter > 0.16 ? round : cylinders, colour, x, y, z, diameter, height, diameter),
      glass: (x, y, z, w, h, d) => block(panes, "#9edbe0", x, y, z, w, h, d),
      rod(colour, a, b, diameter) {
        const start = new T.Vector3(...a),
          end = new T.Vector3(...b);
        const delta = end.clone().sub(start);
        const q = new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          delta.clone().normalize(),
        );
        const matrix = new T.Matrix4().compose(
          start.lerp(end, 0.5).add(new T.Vector3(cx, 0, cz)),
          q,
          new T.Vector3(diameter, delta.length(), diameter),
        );
        cylinders.push({ matrix, colour });
      },
      leaf(colour, a, b, width) {
        const start = new T.Vector3(...a),
          end = new T.Vector3(...b);
        const y = end.clone().sub(start),
          len = y.length();
        y.normalize();
        const x = new T.Vector3(-y.z, 0, y.x);
        if (x.lengthSq() < 1e-8) x.set(1, 0, 0);
        x.normalize();
        const z = x.clone().cross(y);
        const matrix = new T.Matrix4()
          .makeBasis(x, y, z)
          .scale(new T.Vector3(width, len, len))
          .setPosition(start.lerp(end, 0.5).add(new T.Vector3(cx, 0, cz)));
        leaves.push({ matrix, colour });
      },
      shadow(x, z, rx, rz, opacity) {
        ctx.save();
        ctx.translate((x + cx) * 100, (z + cz) * 100);
        ctx.scale(rx * 100, rz * 100);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        g.addColorStop(0, "#101723");
        g.addColorStop(0.56, "#1017249c");
        g.addColorStop(1, "#10172400");
        ctx.globalAlpha = opacity;
        ctx.fillStyle = g;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
      },
    };
  }
  const kit = at(0, 0);
  addWorkstations(at(4.02, 2.04));
  addWorkstations(at(4.02, 5.91));
  addSuite(kit);
  addLounge(kit);
  // End-grain joinery, louvres, planters, stacks of sample binders and integrated lights.
  kit.box("#654635", 0.72, 0.43, 4, 0.6, 0.86, 5.4);
  kit.box("#e8c79c", 0.72, 0.88, 4, 0.68, 0.055, 5.48);
  for (let i = 0; i < 12; i++) {
    const z = 1.53 + i * 0.45;
    kit.box(i % 2 ? "#bf885c" : "#bc8054", 1.035, 0.45, z, 0.023, 0.736, 0.443);
    kit.box("#38291f", 1.052, 0.754, z, 0.038, 0.018, 0.18);
    kit.shadow(0.8, z, 0.6, 0.5, 0.6);
  }
  for (const z of [2.12, 5.88]) {
    for (let i = 0; i < 16; i++) {
      const h = 0.38 + 0.28 * (1 + Math.cos(i * 1.43)) * 0.5;
      kit.box(i % 3 ? "#cf965c" : "#ab754a", 0.319, 1.79, z - 0.72 + i * 0.095, 0.107, 2.8, 0.042);
      if (i < 7)
        kit.box(
          ["#d6c39e", "#334856", "#c18052", "#273844"][i % 4],
          0.784,
          0.91 + h * 0.29,
          z - 0.35 + i * 0.056,
          0.25,
          h * 0.58,
          0.053,
        );
    }
    kit.box("#9b6a40", 0.597, 1.54, z, 0.48, 0.046, 1.55);
    lit.push({
      colour: "#ffdf9b",
      matrix: new T.Matrix4().makeScale(0.026, 0.028, 1.49).setPosition(0.782, 1.513, z),
    });
  }
  for (const [x, z, height] of [
    [0.86, 0.89, 1.69],
    [0.89, 7.21, 1.72],
    [11.22, 1.03, 1.47],
    [7.32, 7.28, 1.48],
    [7.56, 0.85, 1.42],
  ]) {
    addPlant(kit, x, z, height);
  }
  // Pendant luminaires sit below the service zone. Nothing connects to a routed terminal.
  for (const z of [1.62, 5.82]) {
    for (const x of [2.22, 5.76]) kit.rod("#373635", [x, 2.31, z], [x, 3.22, z], 0.009);
    kit.box("#34312d", 4, 2.307, z, 3.89, 0.046, 0.089);
    lit.push({
      colour: "#fff2c9",
      matrix: new T.Matrix4().makeScale(3.87, 0.033, 0.086).setPosition(4, 2.271, z),
    });
  }
  const matt = new T.MeshPhongMaterial({ specular: 0x161310, shininess: 28 });
  const batch = (rows: Item[], geometry: T.BufferGeometry, material: T.Material, shadow = true) => {
    if (!rows.length) {
      geometry.dispose();
      return;
    }
    const mesh = new T.InstancedMesh(geometry, material, rows.length);
    rows.forEach(({ matrix, colour }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new T.Color(colour));
    });
    mesh.castShadow = mesh.receiveShadow = shadow;
    interior.add(mesh);
  };
  const veneer = document.createElement("canvas");
  veneer.width = 512;
  veneer.height = 256;
  const grain = veneer.getContext("2d")!;
  grain.fillStyle = "#fffaef";
  grain.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 340; i++) {
    grain.strokeStyle = i % 2 ? "#6b482117" : "#9d6d3115";
    grain.lineWidth = 0.72;
    const y = i * 0.8;
    grain.beginPath();
    grain.moveTo(0, y);
    for (let j = 0; j <= 512; j += 8)
      grain.lineTo(j, y + Math.sin(i / 30 + j / 183) * 7 + Math.sin(j * 0.042 + i / 29) * 1.42);
    grain.stroke();
  }
  const maple = new T.CanvasTexture(veneer);
  maple.colorSpace = T.SRGBColorSpace;
  maple.anisotropy = 4;
  batch(
    timber,
    new T.BoxGeometry(),
    new T.MeshPhongMaterial({ map: maple, shininess: 26, specular: 0x211a13 }),
  );
  batch(round, new T.CylinderGeometry(0.5, 0.5, 1, 40), matt);
  batch(boxes, new T.BoxGeometry(), matt);
  batch(cylinders, new T.CylinderGeometry(0.5, 0.5, 1, 14), matt);
  batch(ovals, new T.SphereGeometry(0.5, 16, 10), matt);
  batch(
    leaves,
    leafGeometry(),
    new T.MeshPhongMaterial({ side: T.DoubleSide, specular: 0x16231c, shininess: 9 }),
  );
  batch(
    panes,
    new T.BoxGeometry(),
    new T.MeshPhongMaterial({
      transparent: true,
      opacity: 0.19,
      depthWrite: false,
      specular: 0xcee7ff,
    }),
    false,
  );
  batch(lit, new T.BoxGeometry(), new T.MeshBasicMaterial(), false);
  return interior;
}
