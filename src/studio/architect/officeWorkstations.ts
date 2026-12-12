import type { OfficeKit } from "./officeKit.ts";

type Point = [number, number, number];
const rubber = "#15202b",
  graphite = "#293846",
  alloy = "#8597a3",
  silver = "#b9c9d1";
const fabric = "#354f61",
  petrol = "#236b73",
  paper = "#f5f1df";

// Local +Z points outwards from a desk, towards the back of the chair.
function station(kit: OfficeKit, x: number, z: number, yaw: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const at = (dx: number, y: number, dz: number): Point => [
    x + c * dx + s * dz,
    y,
    z + c * dz - s * dx,
  ];
  return {
    box(
      colour: string,
      u: number,
      y: number,
      v: number,
      w: number,
      h: number,
      d: number,
      angle = 0,
    ) {
      kit.box(colour, ...at(u, y, v), w, h, d, yaw + angle);
    },
    rod(colour: string, a: Point, b: Point, diameter: number) {
      kit.rod(colour, at(...a), at(...b), diameter);
    },
    disc(colour: string, u: number, y: number, v: number, diameter: number, h: number) {
      kit.cylinder(colour, ...at(u, y, v), diameter, h);
    },
  };
}

function chair(kit: OfficeKit, x: number, z: number, yaw: number, cloth: string) {
  const { box, rod, disc } = station(kit, x, z, yaw);
  kit.shadow(x, z, 0.39, 0.36, 0.38);
  // A five-spoke base. Each pair of rubber wheels rolls around a shared axle.
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4,
      c = Math.cos(a),
      s = Math.sin(a);
    const wheel = (t: number): Point => [0.302 * c - t * s, 0.03, 0.302 * s + t * c];
    rod(graphite, [0, 0.147, 0], [0.302 * c, 0.089, 0.302 * s], 0.043);
    disc(alloy, 0.302 * c, 0.066, 0.302 * s, 0.034, 0.056);
    rod(silver, wheel(-0.033), wheel(0.033), 0.024);
    for (const k of [-1, 1]) rod(rubber, wheel(k * 0.009), wheel(k * 0.03), 0.06);
  }
  disc(graphite, 0, 0.194, 0, 0.092, 0.167);
  disc(silver, 0, 0.328, 0, 0.049, 0.11);
  box(rubber, 0, 0.39, 0, 0.335, 0.052, 0.32);
  rod(alloy, [0.13, 0.39, 0], [0.238, 0.374, -0.04], 0.011);
  box(graphite, 0.233, 0.374, -0.04, 0.07, 0.02, 0.037);
  // Wrapped upholstery, a rounded front lip and adjustable arm pads.
  box(graphite, 0, 0.426, 0, 0.453, 0.029, 0.428);
  box(cloth, 0, 0.46, 0, 0.46, 0.062, 0.426);
  rod(cloth, [-0.228, 0.457, -0.212], [0.228, 0.457, -0.212], 0.065);
  for (const side of [-1, 1]) {
    rod(graphite, [side * 0.16, 0.39, 0.025], [side * 0.267, 0.443, 0.025], 0.035);
    box(alloy, side * 0.266, 0.542, 0.025, 0.026, 0.204, 0.051);
    box(rubber, side * 0.266, 0.645, 0, 0.066, 0.035, 0.239);
  }
  // A raked mesh back narrows at the waist and curves away at shoulder height.
  const spine = (t: number, side: number): Point => [
    side * (0.207 + 0.024 * Math.cos(2 * Math.PI * t)),
    0.536 + t * 0.49,
    0.225 + 0.108 * t - 0.03 * Math.sin(Math.PI * t),
  ];
  for (let i = 0; i < 15; i++) {
    const [w, h, d] = spine(i / 14, 1);
    box(i % 3 === 0 ? fabric : cloth, 0, h, d, w * 2, 0.029, 0.021);
  }
  for (const side of [-1, 1]) {
    rod(graphite, [side * 0.104, 0.405, 0.115], spine(0, side), 0.039);
    for (let j = 0; j < 4; j++) rod(rubber, spine(j / 4, side), spine((j + 1) / 4, side), 0.032);
    rod(alloy, [0, 0.583, 0.274], spine(0.45, side), 0.018);
  }
  for (const t of [0, 1]) rod(graphite, spine(t, -1), spine(t, 1), 0.035);
  box(graphite, 0, 0.594, 0.27, 0.126, 0.064, 0.031);
  box(silver, 0, 0.595, 0.287, 0.056, 0.012, 0.004);
}

function monitor(kit: OfficeKit, x: number, side: number, index: number) {
  const { box, rod } = station(kit, x, 0.231 * side, side === 1 ? 0 : Math.PI);
  const accent = ["#66e5dc", "#8abfff", "#ffc376"][index % 3];
  box(alloy, 0, 0.759, -0.041, 0.203, 0.018, 0.155);
  box(graphite, 0, 0.895, -0.061, 0.058, 0.266, 0.039);
  rod(alloy, [0, 1.033, -0.063], [0, 1.033, 0], 0.072);
  box(rubber, 0, 1.037, 0, 0.583, 0.343, 0.033);
  box("#14293c", 0, 1.041, 0.017, 0.563, 0.316, 0.003);
  box(accent, 0.26, 0.875, 0.017, 0.014, 0.003, 0.003);
  // Small vector drawings and schedules sit just proud of the glass.
  const ink = (colour: string, u: number, v: number, w: number, h: number) =>
    box(colour, u, 1.041 + v, 0.019, w, h, 0.001);
  ink("#345370", 0, 0.14, 0.56, 0.034);
  ink(accent, -0.223, 0.14, 0.076, 0.009);
  ink("#223d58", -0.235, -0.017, 0.09, 0.277);
  for (let i = 0; i < 6; i++)
    ink(i === 2 ? accent : silver, -0.237, 0.086 - i * 0.035, 0.061 - (i % 3) * 0.008, 0.007);
  if (index % 2) {
    for (let i = 0; i < 7; i++) {
      const height = 0.048 + ((i * 5 + index) % 7) * 0.026;
      ink(i % 3 === 1 ? accent : "#4988b4", -0.137 + i * 0.06, -0.115 + height / 2, 0.037, height);
    }
  } else {
    for (const v of [-0.117, 0.087]) ink(paper, 0.043, v, 0.343, 0.005);
    for (const u of [-0.126, 0.212]) ink(paper, u, -0.015, 0.005, 0.2);
    ink(accent, -0.016, 0.026, 0.006, 0.119);
    ink(accent, 0.071, -0.04, 0.178, 0.006);
    ink(silver, 0.139, -0.078, 0.006, 0.074);
    ink(silver, 0.098, 0.048, 0.15, 0.006);
  }
}

function desktop(kit: OfficeKit, x: number, side: number, index: number) {
  const { box, rod, disc } = station(kit, x, 0, side === 1 ? 0 : Math.PI);
  box("#af8052", 0, 0.722, 0.385, 1.395, 0.019, 0.71);
  box(index % 2 ? "#e8c399" : "#e4be90", 0, 0.74, 0.385, 1.395, 0.02, 0.71);
  box("#f4d5a9", 0, 0.743, 0.74, 1.39, 0.008, 0.002);
  for (const [u, v, length] of [
    [-0.45, 0.148, 0.32],
    [0.451, 0.393, 0.406],
    [-0.554, 0.65, 0.21],
    [0.39, 0.688, 0.52],
  ])
    box("#d2a979", u, 0.7502, v, length, 0.0004, 0.003);
  disc(graphite, 0.22, 0.751, 0.087, 0.067, 0.004);
  rod(rubber, [0.22, 0.755, 0.087], [0, 0.79, 0.174], 0.008);
  box(index % 3 === 0 ? petrol : fabric, 0.042, 0.752, 0.53, 0.692, 0.004, 0.28);
  box(graphite, -0.034, 0.763, 0.546, 0.408, 0.018, 0.137);
  for (let i = 0; i < 4; i++) box(alloy, -0.07, 0.774, 0.495 + i * 0.024, 0.31, 0.006, 0.017);
  box(silver, -0.07, 0.774, 0.591, 0.138, 0.006, 0.014);
  box(alloy, 0.133, 0.774, 0.543, 0.05, 0.006, 0.104);
  box("#ebeff0", 0.272, 0.773, 0.525, 0.064, 0.038, 0.101, -0.1);
  box(graphite, 0.272, 0.793, 0.503, 0.007, 0.004, 0.019);
  if (index === 0 || index === 4) {
    disc(petrol, 0.493, 0.795, 0.29, 0.083, 0.09);
    disc(paper, 0.493, 0.84, 0.29, 0.085, 0.006);
    disc("#543431", 0.493, 0.843, 0.29, 0.071, 0.002);
    rod(petrol, [0.52, 0.823, 0.29], [0.56, 0.82, 0.29], 0.011);
    rod(petrol, [0.56, 0.82, 0.29], [0.56, 0.782, 0.29], 0.011);
    rod(petrol, [0.56, 0.782, 0.29], [0.52, 0.78, 0.29], 0.011);
  }
  if (index % 3 !== 1) {
    box(index === 3 ? petrol : "#b35839", -0.48, 0.759, 0.461, 0.17, 0.018, 0.231, 0.16);
    box(paper, -0.476, 0.771, 0.46, 0.154, 0.007, 0.221, 0.16);
    box("#c2d5d2", -0.49, 0.775, 0.414, 0.099, 0.002, 0.019, 0.16);
    rod("#c78033", [-0.404, 0.781, 0.52], [-0.53, 0.781, 0.492], 0.008);
  }
}

/** Six opposing work positions on a shared 4.2 m bench. Dimensions are metres. */
export function addWorkstations(kit: OfficeKit) {
  kit.shadow(0, 0, 2.25, 0.92, 0.2);
  for (const z of [-0.44, 0.44]) kit.box(graphite, 0, 0.681, z, 4.08, 0.063, 0.052);
  kit.box(graphite, 0, 0.633, 0, 4.04, 0.106, 0.22);
  for (const x of [-2, -0.7, 0.7, 2]) {
    kit.box(graphite, x, 0.679, 0, 0.056, 0.067, 1.268);
    for (const z of [-0.603, 0.603]) {
      kit.box(graphite, x, 0.332, z, 0.061, 0.63, 0.061);
      kit.box(alloy, x, 0.06, z, 0.064, 0.038, 0.064);
      kit.cylinder(rubber, x, 0.012, z, 0.074, 0.024);
      kit.shadow(x, z, 0.112, 0.1, 0.42);
    }
    kit.box(alloy, x, 0.828, 0, 0.032, 0.277, 0.052);
  }
  const angles = [-0.13, 0.036, 0.26, 0.091, -0.19, -0.075];
  const offsets = [1.105, 1.207, 1.271, 1.225, 1.105, 1.15];
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 1.4;
    kit.box("#628a90", x, 0.901, 0, 1.383, 0.279, 0.041);
    kit.box("#9dbabe", x, 1.042, 0, 1.385, 0.008, 0.043);
    for (const side of [-1, 1]) {
      const index = i + (side === 1 ? 0 : 3);
      desktop(kit, x, side, index);
      monitor(kit, x, side, index);
      chair(
        kit,
        x,
        side * offsets[index],
        angles[index] + (side === 1 ? 0 : Math.PI),
        index % 3 === 1 ? petrol : "#47657a",
      );
    }
  }
}
