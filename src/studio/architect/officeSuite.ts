import type { OfficeKit } from "./officeKit.ts";

type Point = [number, number, number];
const bronze = "#b68d58",
  brass = "#e0bb80",
  graphite = "#292f35",
  charcoal = "#171f24";
const walnut = "#794e37",
  oak = "#dbac78",
  paper = "#f2ebd9",
  linen = "#e5d9be";
const centre = 9.84,
  axis = 3.04;

/** A local chair frame, with the occupant looking down its positive Z axis. */
function chair(kit: OfficeKit, x: number, z: number, yaw: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const at = (u: number, y: number, v: number): Point => [x + c * u + s * v, y, z - s * u + c * v];
  const panel = (
    colour: string,
    u: number,
    y: number,
    v: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
  ) => kit.box(colour, ...at(u, y, v), w, h, d, yaw + angle);
  const leather = "#295059",
    cushion = "#49747a",
    piping = "#77928d";
  kit.shadow(x, z, 0.43, 0.39, 0.42);
  kit.cylinder(graphite, x, 0.206, z, 0.068, 0.293);
  kit.cylinder(bronze, x, 0.324, z, 0.083, 0.1);
  kit.cylinder(charcoal, x, 0.389, z, 0.255, 0.042);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5,
      u = Math.cos(a),
      v = Math.sin(a);
    kit.rod("#586266", at(0, 0.111, 0), at(0.274 * u, 0.071, 0.274 * v), 0.033);
    kit.cylinder(graphite, ...at(0.274 * u, 0.053, 0.274 * v), 0.037, 0.05);
    const axle = (d: number) => at(0.274 * u - d * v, 0.029, 0.274 * v + d * u);
    for (const side of [-1, 1]) kit.rod(charcoal, axle(side * 0.005), axle(side * 0.023), 0.058);
  }
  // Rounded seat pad and leather side bolsters on slender metal supports.
  panel(cushion, 0, 0.45, 0.008, 0.475, 0.091, 0.316);
  panel(cushion, 0, 0.45, 0.008, 0.325, 0.092, 0.466);
  kit.oval(cushion, ...at(0, 0.486, 0.006), 0.469, 0.065, 0.453, yaw);
  for (const side of [-1, 1]) {
    for (const corner of [-1, 1])
      kit.cylinder(cushion, ...at(side * 0.1625, 0.45, 0.008 + corner * 0.158), 0.15, 0.09);
    kit.rod(bronze, at(side * 0.196, 0.428, 0.085), at(side * 0.247, 0.619, 0.085), 0.019);
    kit.rod(bronze, at(side * 0.239, 0.465, -0.127), at(side * 0.239, 0.613, -0.127), 0.019);
    panel(leather, side * 0.242, 0.628, -0.012, 0.052, 0.046, 0.303);
    kit.oval(cushion, ...at(side * 0.242, 0.647, -0.012), 0.054, 0.029, 0.303, yaw);
  }
  // Seven tangent sections wrap around the chair. The contrasting seam follows the crown.
  const seam = (i: number) =>
    at(0.304 * Math.sin(i * 0.304), 0.953 - 0.005 * i * i, 0.048 - 0.304 * Math.cos(i * 0.304));
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.304,
      u = Math.sin(a),
      v = -Math.cos(a);
    const top = 0.949 - 0.005 * i * i;
    panel(leather, u * 0.301, (top + 0.403) / 2, 0.048 + v * 0.301, 0.104, top - 0.403, 0.043, -a);
    panel(cushion, u * 0.274, (top + 0.475) / 2, 0.048 + v * 0.274, 0.092, top - 0.503, 0.042, -a);
    kit.rod(piping, seam(i - 0.5), seam(i + 0.5), 0.022);
  }
  kit.oval(cushion, ...at(0, 0.626, -0.186), 0.37, 0.179, 0.083, yaw);
  panel(bronze, 0, 0.773, -0.276, 0.071, 0.012, 0.009);
}

function mediaWall(kit: OfficeKit) {
  kit.box("#54392d", centre, 1.22, 0.458, 3.34, 2.44, 0.076);
  const timber = ["#b37a50", "#bf8658", "#a96d46", "#b97e51", "#c58b5a", "#b57a4f", "#b17a52"];
  for (let i = 0; i < 51; i++) {
    const x = centre + (i - 25) * 0.065;
    kit.box(timber[i % timber.length], x, 1.23, 0.517, 0.043, 2.364, 0.048);
  }
  kit.box(walnut, centre, 2.426, 0.484, 3.34, 0.028, 0.128);
  kit.box(graphite, centre, 0.031, 0.513, 3.34, 0.062, 0.064);
  // Recessed dark screen, narrow metal reveal, soundbar and camera.
  kit.box(charcoal, centre, 1.505, 0.57, 1.926, 1.098, 0.074);
  kit.box("#172d3c", centre, 1.505, 0.61, 1.876, 1.056, 0.008);
  kit.box("#66737a", centre, 0.961, 0.61, 1.916, 0.009, 0.009);
  kit.box("#39454b", centre, 0.864, 0.59, 1.17, 0.066, 0.103);
  kit.box("#16252f", centre, 0.864, 0.644, 1.153, 0.049, 0.008);
  kit.box("#aff2df", centre + 0.543, 0.864, 0.649, 0.011, 0.006, 0.004);
  kit.box(graphite, centre, 2.081, 0.572, 0.166, 0.056, 0.075);
  kit.rod("#708c9c", [centre, 2.081, 0.607], [centre, 2.081, 0.623], 0.033);
  kit.rod("#11202c", [centre, 2.081, 0.622], [centre, 2.081, 0.626], 0.022);

  kit.shadow(centre, 0.79, 1.43, 0.36, 0.44);
  kit.box(charcoal, centre, 0.08, 0.739, 2.05, 0.16, 0.303);
  kit.box("#493a33", centre, 0.345, 0.764, 2.29, 0.453, 0.421);
  for (let i = 0; i < 4; i++) {
    const x = centre + (i - 1.5) * 0.569;
    kit.box(i % 2 ? "#986543" : "#9f6b49", x, 0.338, 0.977, 0.559, 0.419, 0.038);
    kit.box(brass, x + (i % 2 ? -0.207 : 0.207), 0.496, 1.006, 0.088, 0.01, 0.02);
  }
  kit.box("#c4b69f", centre, 0.583, 0.775, 2.328, 0.035, 0.45);
  // A brass loop on a stone stand, two art books and a stoneware bottle.
  kit.box("#37434a", 8.984, 0.627, 0.785, 0.304, 0.054, 0.16);
  const ring = (i: number): Point => {
    const a = (i * Math.PI) / 10;
    return [8.984 + 0.124 * Math.sin(a), 0.789 + 0.14 * Math.cos(a), 0.785 - 0.059 * Math.sin(a)];
  };
  for (let i = 0; i < 20; i++) kit.rod(brass, ring(i), ring(i + 1), 0.021);
  kit.box("#48566b", 10.49, 0.626, 0.793, 0.319, 0.052, 0.196, 0.07);
  kit.box(paper, 10.49, 0.673, 0.787, 0.266, 0.042, 0.188, -0.07);
  kit.cylinder(linen, 10.816, 0.617, 0.787, 0.107, 0.034);
  kit.oval(linen, 10.816, 0.704, 0.787, 0.17, 0.218, 0.17);
  kit.cylinder(linen, 10.816, 0.822, 0.787, 0.074, 0.052);
  kit.cylinder("#7d6954", 10.816, 0.849, 0.787, 0.054, 0.004);
}

function boardTable(kit: OfficeKit) {
  // The two semicircular ends share a tangent with the straight grain of the top.
  const top = (colour: string, y: number, width: number, thickness: number) => {
    kit.box(colour, centre, y, axis, width, thickness, 1.72);
    for (const sign of [-1, 1])
      kit.cylinder(colour, centre, y, axis + sign * 0.86, width, thickness - 0.001);
  };
  kit.shadow(centre, axis, 0.86, 1.73, 0.31);
  for (const sign of [-1, 1]) {
    const z = axis + sign * 0.719;
    kit.shadow(centre, z, 0.47, 0.47, 0.47);
    kit.cylinder(graphite, centre, 0.021, z, 0.519, 0.042);
    kit.cylinder(bronze, centre, 0.064, z, 0.328, 0.06);
    kit.cylinder(walnut, centre, 0.39, z, 0.307, 0.605);
    for (let i = 0; i < 18; i++) {
      const a = (i * Math.PI) / 9;
      kit.box(
        "#ab704b",
        centre + 0.155 * Math.sin(a),
        0.392,
        z + 0.155 * Math.cos(a),
        0.036,
        0.597,
        0.016,
        a,
      );
    }
  }
  top(walnut, 0.699, 1.094, 0.028);
  top(bronze, 0.718, 1.134, 0.011);
  top(oak, 0.741, 1.145, 0.037);
  kit.box(bronze, centre, 0.761, axis, 0.155, 0.005, 0.636);
  kit.box("#354247", centre, 0.765, axis, 0.13, 0.005, 0.605);
  kit.box("#788083", centre, 0.769, axis, 0.009, 0.004, 0.553);
  for (const side of [-1, 1]) {
    for (const [i, offset] of [-0.87, 0, 0.87].entries())
      chair(
        kit,
        centre + side * (i === 1 ? 0.95 : 0.909),
        axis + offset + side * 0.038,
        -side * (Math.PI / 2 + offset * 0.135),
      );
  }
  chair(kit, centre + 0.031, 4.853, Math.PI + 0.07);

  // A leather folio, a tablet, porcelain cups and a shared water carafe.
  kit.box("#734533", 9.512, 0.773, 3.067, 0.271, 0.026, 0.196, -0.11);
  kit.box(paper, 9.514, 0.776, 3.065, 0.266, 0.014, 0.199, -0.11);
  kit.rod(brass, [9.414, 0.794, 3.108], [9.55, 0.794, 3.043], 0.012);
  kit.box(graphite, 10.162, 0.768, 3.87, 0.208, 0.015, 0.282, 0.14);
  kit.box("#36596b", 10.162, 0.777, 3.87, 0.179, 0.004, 0.25, 0.14);
  for (const [x, z] of [
    [9.536, 2.379],
    [10.19, 3.267],
    [9.635, 4.168],
  ]) {
    kit.cylinder(linen, x, 0.766, z, 0.145, 0.013);
    kit.cylinder(paper, x, 0.808, z, 0.087, 0.078);
    kit.cylinder("#553626", x, 0.848, z, 0.071, 0.004);
    kit.rod(paper, [x + 0.036, 0.832, z], [x + 0.067, 0.814, z], 0.012);
    kit.rod(paper, [x + 0.067, 0.814, z], [x + 0.036, 0.793, z], 0.012);
  }
  kit.cylinder("#927257", centre, 0.767, 2.234, 0.29, 0.015);
  kit.cylinder("#527d82", centre, 0.852, 2.179, 0.1, 0.156);
  kit.oval("#527d82", centre, 0.929, 2.179, 0.1, 0.086, 0.1);
  kit.cylinder("#719a99", centre, 0.987, 2.179, 0.054, 0.058);
  kit.cylinder(oak, centre, 1.02, 2.179, 0.059, 0.016);
  for (const i of [-1, 1]) kit.cylinder("#a8c3c1", centre + i * 0.055, 0.82, 2.292, 0.068, 0.092);
}

export function addSuite(kit: OfficeKit) {
  mediaWall(kit);
  boardTable(kit);
  // Glazing stops at the entry. The head channel continues over a clear opening.
  for (let i = 0; i < 3; i++) {
    const z = 1.154 + i * 1.21;
    kit.glass(8.21, 1.213, z, 0.014, 2.354, 1.19);
    kit.box("#a3b8b4", 8.219, 1.129, z, 0.004, 0.024, 1.185);
  }
  for (const z of [0.549, 1.759, 2.969, 4.179, 5.267])
    kit.box(graphite, 8.21, 1.217, z, 0.048, 2.434, 0.039);
  kit.box(graphite, 8.21, 0.024, 2.364, 0.053, 0.048, 3.672);
  kit.box(graphite, 8.21, 2.414, 2.908, 0.066, 0.05, 4.76);
  // Suspended profile with a continuous diffuser and champagne trim.
  for (const z of [2.21, 3.87]) {
    kit.cylinder(graphite, centre, 2.419, z, 0.073, 0.04);
    kit.cylinder(graphite, centre, 2.274, z, 0.009, 0.274);
  }
  kit.box(graphite, centre, 2.121, axis, 0.096, 0.065, 2.3);
  kit.box(brass, centre, 2.093, axis, 0.099, 0.015, 2.303);
  kit.box("#fff4ce", centre, 2.072, axis, 0.081, 0.03, 2.275);
}
