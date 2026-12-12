import * as T from "three";

type Row = [T.Matrix4, string];
const lamps = [
  [0.22, 10.04],
  [9.91, 10.04],
  [14.11, 4.02],
  [14.11, -1.72],
  [-2.07, 3.2],
];
const gardens = [
  [-1.33, 8.71, 4.32],
  [2.27, 9.22, 3.43],
  [13.22, 7.48, 3.62],
  [13.25, 0.8, 4.61],
];
const gold = "#ffe3a1",
  steel = "#32455c",
  ink = "#142338",
  bronze = "#a47b54";

function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function pool(
  c: CanvasRenderingContext2D,
  x: number,
  z: number,
  w: number,
  d: number,
  colour: string,
) {
  c.save();
  c.translate(x, z);
  c.scale(w, d);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, colour);
  g.addColorStop(1, colour.slice(0, 7) + "00");
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

/** Dusk street vignette, independent of the synthetic routing study. Coordinates in metres. */
export function createPlaza(): T.Group {
  const group = new T.Group();
  group.name = "Illustrative plaza";
  let seed = 35813;
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const stone: Row[] = [],
    luminous: Row[] = [],
    glass: Row[] = [],
    stems: Row[] = [],
    leaves: Row[] = [],
    glow: Row[] = [];
  function part(
    rows: Row[],
    colour: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
  ) {
    rows.push([
      new T.Matrix4()
        .makeRotationY(yaw)
        .scale(new T.Vector3(w, h, d))
        .setPosition(x, y, z),
      colour,
    ]);
  }
  function halo(x: number, y: number, z: number, diameter: number) {
    for (const a of [0, Math.PI / 2]) part(glow, "#ffb659", x, y, z, diameter, diameter, 1, a);
  }
  function surface(w: number, d: number, y: number, map: T.Texture, fade = false) {
    const plane = new T.Mesh(
      new T.PlaneGeometry(w, d),
      new T.MeshBasicMaterial({ map, transparent: fade, depthWrite: !fade }),
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(6, y, 4);
    if (fade) plane.renderOrder = -3;
    group.add(plane);
  }

  // The wet asphalt carries broken amber reflections and cool window light.
  // A radial alpha mask lets the street disappear into the viewport backdrop.
  surface(
    32,
    32,
    -0.54,
    paint(1536, 1536, (c) => {
      c.setTransform(48, 0, 0, 48, 480, 576);
      c.fillStyle = "#101c2d";
      c.fillRect(-10, -12, 32, 32);
      c.fillStyle = "#7c889b77";
      for (let i = -9; i < 21; i += 3.6) {
        c.fillRect(i, 13.73, 1.81, 0.094);
        c.fillRect(17.65, i, 0.094, 1.81);
      }
      c.fillStyle = "#abb0ae7a";
      for (let i = 0; i < 7; i++) c.fillRect(3.93 + i * 0.68, 10.97, 0.355, 3.91);
      for (let i = 0; i < 13500; i++) {
        c.fillStyle = i % 2 ? "#738fac29" : "#00051844";
        c.fillRect(-9 + 30 * next(), -11 + 30 * next(), 0.05 + next() * 0.32, 0.025);
      }
      c.globalCompositeOperation = "lighter";
      for (const [x, z] of [
        ...lamps,
        [5.6, 9.76],
        [6.46, 9.76],
        [12.7, 10],
        [14, 5.9],
        [1.5, 10],
      ]) {
        c.save();
        c.translate(x, z);
        c.rotate(-0.61);
        const colour = z === 10 || z === 5.9 ? "#72bfff" : "#ffab51";
        pool(c, 0, 1.66, 1.26, 4.18, colour + "68");
        for (let i = 0; i < 240; i++) {
          const v = next() * 5,
            u = (next() + next() - 1) * (0.39 + v * 0.15);
          c.globalAlpha = (0.45 - 0.086 * v) * next();
          c.fillStyle = i % 4 ? colour : "#fff7dd";
          c.fillRect(u - 0.17, v, 0.04 + next() * 0.5, 0.015 + next() * 0.052);
        }
        c.restore();
      }
      c.globalCompositeOperation = "destination-in";
      const fade = c.createRadialGradient(6, 4, 8.6, 6, 4, 15.8);
      fade.addColorStop(0, "#000");
      fade.addColorStop(0.48, "#0009");
      fade.addColorStop(1, "#0000");
      c.fillStyle = fade;
      c.fillRect(-10, -12, 32, 32);
    }),
    true,
  );

  part(stone, "#596678", 6, -0.475, 4, 17, 0.14, 13);
  surface(
    17,
    13,
    -0.4,
    paint(1360, 1040, (c) => {
      c.setTransform(80, 0, 0, 80, 200, 200);
      c.fillStyle = "#324252";
      c.fillRect(-2.5, -2.5, 17, 13);
      const pavers = ["#6c7784", "#717d8c", "#697480", "#64707e", "#707782"];
      for (let j = 0; j < 26; j++)
        for (let i = -1; i < 18; i++) {
          c.fillStyle = pavers[Math.floor(next() * pavers.length)];
          c.fillRect(i - 2.5 + (j % 2) * 0.5, j * 0.5 - 2.5, 0.984, 0.484);
        }
      c.strokeStyle = "#bec2bb";
      c.lineWidth = 0.119;
      c.strokeRect(-2.425, -2.425, 16.85, 12.85);
      c.strokeStyle = "#415264";
      c.lineWidth = 0.053;
      c.strokeRect(-2.28, -2.28, 16.56, 12.56);
      c.shadowBlur = 59;
      c.shadowColor = "#08162b";
      c.fillStyle = "#0e1d2b";
      c.fillRect(-0.05, -0.05, 12.1, 8.1);
      c.shadowBlur = 0;
      for (const [x, z] of gardens) pool(c, x, z, 1.92, 1.68, "#0c1929f0");
      c.globalCompositeOperation = "screen";
      for (const [x, z] of lamps) {
        pool(c, x, z, 2.2, 2.06, "#ffb453cc");
        pool(c, x, z, 0.85, 0.85, "#ffdd91cc");
      }
      for (const x of [3.5, 4.28, 7.72, 8.5]) pool(c, x, 10.1, 0.63, 0.53, "#ffbd63dc");
      pool(c, 6, 9.42, 3.35, 2.14, "#ffd083eb");
      for (const z of [1.8, 5.69]) pool(c, 12.22, z, 1.28, 1.54, "#ffbf6acd");
    }),
  );

  for (const [x, z] of lamps) {
    part(stone, ink, x, -0.2, z, 0.16, 0.4, 0.16);
    part(stone, "#293345", x, 0.986, z, 0.079, 2.55, 0.079);
    part(stone, bronze, x, 2.252, z, 0.184, 0.076, 0.184);
    part(luminous, "#fff1c6", x, 2.485, z, 0.148, 0.42, 0.148);
    part(stone, ink, x, 2.717, z, 0.238, 0.058, 0.238);
    halo(x, 2.49, z, 1.88);
  }
  for (const x of [3.5, 4.28, 7.72, 8.5]) {
    part(stone, steel, x, -0.11, 10.1, 0.128, 0.58, 0.128);
    part(luminous, gold, x, 0.2, 10.1, 0.115, 0.101, 0.115);
    part(stone, ink, x, 0.264, 10.1, 0.143, 0.046, 0.143);
    halo(x, 0.21, 10.1, 0.81);
  }

  // Low stone planters. Branches support clusters of faceted leaves lit from the roots.
  for (const [x, z, h] of gardens) {
    const side = x > 12;
    const w = side ? 1.24 : 2.26,
      d = side ? 2.63 : 1.13;
    part(stone, "#344153", x, -0.24, z, w, 0.32, d);
    part(stone, "#839198", x, -0.051, z, w + 0.064, 0.079, d + 0.064);
    part(stone, "#362e29", x, -0.006, z, w - 0.145, 0.026, d - 0.145);
    part(luminous, "#fdab52", x, -0.32, z, w + 0.008, 0.021, d + 0.008);
    const branch = (a: T.Vector3, b: T.Vector3, diameter: number) => {
      const v = b.clone().sub(a);
      const rotation = new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        v.clone().normalize(),
      );
      stems.push([
        new T.Matrix4().compose(
          a.clone().lerp(b, 0.5),
          rotation,
          new T.Vector3(diameter, v.length(), diameter),
        ),
        "#926040",
      ]);
    };
    branch(new T.Vector3(x, 0, z), new T.Vector3(x, h * 0.64, z), 0.168);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4,
        r = (1 - i / 11) * 0.225 * h;
      const cx = x + Math.cos(a) * r,
        cz = z + Math.sin(a) * r;
      const y = h * (0.46 + i * 0.031 + next() * 0.073);
      branch(new T.Vector3(x, h * (0.33 + i * 0.018), z), new T.Vector3(cx, y, cz), 0.067);
      for (let j = 0; j < 4; j++) {
        const size = h * (0.152 + 0.114 * next());
        const shade =
          i < 4
            ? ["#c39b43", "#939341", "#617744", "#9e913b"]
            : ["#336553", "#416f51", "#507c52", "#729448"];
        part(
          leaves,
          shade[j],
          cx + next() * 0.41 - 0.205,
          y + next() * 0.23,
          cz + next() * 0.41 - 0.205,
          size,
          size * 1.09,
          size,
          a + j,
        );
      }
    }
    for (let i = 0; i < 23; i++) {
      const size = 0.19 + next() * 0.23;
      part(
        leaves,
        i % 2 ? "#526f47" : "#294c40",
        x + (next() - 0.5) * (w - 0.34),
        0.063,
        z + (next() - 0.5) * (d - 0.34),
        size,
        size,
        size,
        i,
      );
    }
    for (const direction of [-1, 1]) {
      const sx = x + (side ? 0 : direction * 0.46),
        sz = z + (side ? direction * 0.46 : 0.18);
      part(luminous, "#ffda88", sx, 0.155, sz, 0.099, 0.057, 0.099);
      halo(sx, 0.244, sz, 1.23);
    }
  }

  // Projecting portal. The last tread meets the tower datum at zero.
  for (let i = 0; i < 3; i++) {
    const z = 9.89 - i * 0.327,
      y = -0.4 + (i + 1) * 0.13333;
    part(stone, "#9c9990", 6, y - 0.07, z, 3.84 - i * 0.23, 0.14, 0.34);
    part(luminous, "#ffd695", 6, y - 0.046, z + 0.172, 3.65 - i * 0.23, 0.025, 0.01);
  }
  part(stone, "#746b63", 6, -0.201, 8.532, 3.38, 0.4, 1.092);
  for (const side of [-1, 1]) {
    part(glass, "#b8dbef", 6 + side * 1.58, 1.11, 8.545, 0.032, 2.22, 1.09);
    for (const offset of [0.92, 1.58])
      part(stone, bronze, 6 + side * offset, 1.124, 9.09, 0.071, 2.25, 0.085);
    part(glass, "#8fb1c9", 6 + side * 0.795, 1.11, 9.09, 1.562, 2.22, 0.028);
    part(stone, gold, 6 + side * 0.131, 1.05, 9.142, 0.048, 0.86, 0.064);
    part(luminous, gold, 6 + side * 1.51, 1.1, 9.117, 0.027, 2.2, 0.022);
  }
  part(stone, ink, 6, 2.5, 8.765, 3.94, 0.56, 1.636);
  part(luminous, "#ffcf78", 6, 2.222, 8.765, 3.96, 0.041, 1.648);
  for (const x of [4.45, 7.55]) halo(x, 2.176, 9.35, 1.32);
  const signMap = paint(768, 128, (c) => {
    c.fillStyle = "#162132";
    c.fillRect(0, 0, 768, 128);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold 100px Arial, sans-serif";
    c.fillStyle = "#fff4ce";
    c.shadowColor = "#f4ac52";
    c.shadowBlur = 15;
    [..."X–RAY"].forEach((letter, i) => c.fillText(letter, 384 + (i - 2) * 109, 69));
  });
  const sign = new T.Mesh(
    new T.PlaneGeometry(3.12, 0.52),
    new T.MeshBasicMaterial({ map: signMap }),
  );
  sign.position.set(6, 2.51, 9.588);
  group.add(sign);

  const batch = (rows: Row[], geometry: T.BufferGeometry, material: T.Material) => {
    const mesh = new T.InstancedMesh(geometry, material, rows.length);
    rows.forEach(([matrix, colour], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new T.Color(colour));
    });
    group.add(mesh);
  };
  const cube = new T.BoxGeometry(),
    matte = new T.MeshLambertMaterial();
  batch(stone, cube, matte);
  batch(stems, new T.CylinderGeometry(0.32, 0.5, 1, 7), matte);
  batch(leaves, new T.IcosahedronGeometry(0.5, 0), matte);
  batch(
    glass,
    cube,
    new T.MeshPhongMaterial({ transparent: true, opacity: 0.34, depthWrite: false }),
  );
  batch(luminous, cube, new T.MeshBasicMaterial());
  const haze = new T.MeshBasicMaterial({
    map: paint(128, 128, (c) => {
      pool(c, 64, 64, 64, 64, "#ffffff41");
      pool(c, 64, 64, 25, 25, "#ffffff89");
    }),
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
  });
  haze.forceSinglePass = true;
  batch(glow, new T.PlaneGeometry(), haze);
  return group;
}
