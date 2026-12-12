import type { OfficeKit } from "./officeKit.ts";

/** A flared fan of broad leaves, with the tallest spears emerging from the centre. */
export function addPlant(kit: OfficeKit, x: number, z: number, height: number) {
  const h = height;
  kit.shadow(x, z, h * 0.185, h * 0.185, 0.34);
  kit.cylinder("#6a5446", x, 0.017 * h, z, 0.206 * h, 0.034 * h);
  kit.cylinder("#c69670", x, 0.05 * h, z, 0.245 * h, 0.052 * h);
  kit.cylinder("#e9d8be", x, 0.145 * h, z, 0.245 * h, 0.14 * h);
  kit.cylinder("#f7e7d2", x, 0.214 * h, z, 0.25 * h, 0.018 * h);
  kit.cylinder("#463326", x, 0.223 * h, z, 0.222 * h, 0.004 * h);
  const greens = ["#225342", "#36734a", "#2b6656", "#467f50", "#628e4a"];
  for (let i = 0; i < 15; i++) {
    const angle = i * 2.39996;
    const point = (r: number, y: number): [number, number, number] => [
      x + Math.cos(angle) * r * h,
      y * h,
      z + Math.sin(angle) * r * h,
    ];
    const t = i / 14;
    const reach = 0.332 - 0.24 * t * t;
    const rise = 0.415 + 0.585 * t;
    const knee = point(reach * 0.22, 0.308 + 0.12 * t);
    const base = point(reach * 0.44, 0.447 + 0.23 * t + 0.037 * Math.sin(i * 4));
    kit.rod("#445c32", point(0.032, 0.22), knee, 0.012 * h);
    kit.rod("#658044", knee, base, 0.008 * h);
    kit.leaf(
      greens[(i * 3 + Math.floor(t * 2)) % greens.length],
      base,
      point(reach, rise),
      (0.144 - 0.055 * t) * h,
    );
  }
}

export function addLounge(kit: OfficeKit) {
  // Woven rug with fine broken stripes and a pair of inset rust borders.
  kit.box("#ab9073", 9.65, 0.01, 6.87, 3.15, 0.02, 1.84);
  kit.box("#d6bd9c", 9.65, 0.021, 6.87, 3.1, 0.004, 1.79);
  for (let i = 0; i < 24; i++) {
    const x = 8.24 + 0.122 * i;
    kit.box(i % 3 ? "#dbc5a7" : "#c9ac8a", x, 0.024, 6.87, 0.013, 0.002, 1.76);
  }
  for (const sign of [-1, 1]) {
    for (const [offset, thickness, color] of [
      [0.8, 0.035, "#996147"],
      [0.74, 0.012, "#89624c"],
    ] as const) {
      kit.box(color, 9.65, 0.026, 6.87 + sign * offset, 1.29 + 2 * offset, 0.002, thickness);
      kit.box(
        color,
        9.65 + sign * (0.645 + offset),
        0.026,
        6.87,
        thickness,
        0.002,
        2 * offset - thickness,
      );
    }
  }

  // Soft corners with a small reveal between the upholstered modules.
  function cushion(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r: number,
  ) {
    kit.box(color, x, y, z, w - 2 * r, h, d);
    for (const sx of [-1, 1]) {
      kit.box(color, x + (sx * (w - r)) / 2, y, z, r, h - 0.001, d - 2 * r);
      for (const sz of [-1, 1]) {
        kit.cylinder(color, x + sx * (w / 2 - r), y, z + sz * (d / 2 - r), 2 * r, h - 0.002);
      }
    }
  }
  kit.shadow(9.25, 6.03, 1.32, 0.54, 0.28);
  kit.box("#48312a", 9.25, 0.08, 6.03, 2.05, 0.16, 0.63);
  cushion("#cfb698", 9.25, 0.235, 6.03, 2.3, 0.17, 0.85, 0.095);
  cushion("#e0c9ae", 9.25, 0.523, 5.73, 2.28, 0.458, 0.235, 0.095);
  for (const s of [-1, 1]) {
    const x = 9.25 + s * 0.479;
    cushion("#f5e8d4", x, 0.392, 6.14, 0.949, 0.143, 0.642, 0.058);
    cushion("#eee0cb", x, 0.63, 5.886, 0.943, 0.332, 0.177, 0.063);
    cushion("#e9d6bc", 9.25 + s * 1.056, 0.463, 6.11, 0.185, 0.28, 0.69, 0.078);
    kit.oval(
      s < 0 ? "#476155" : "#b25a36",
      9.25 + s * 0.716,
      0.608,
      6.057,
      0.482,
      0.409,
      0.238,
      -0.39 * s,
    );
  }
  kit.oval("#cc9341", 8.86, 0.557, 6.104, 0.425, 0.232, 0.191, 0.12);

  // Turned pedestal, warm stone top and a pair of offset monographs.
  const tx = 9.576,
    tz = 7.027;
  kit.shadow(tx, tz, 0.534, 0.534, 0.29);
  kit.cylinder("#68432d", tx, 0.178, tz, 0.462, 0.3);
  for (let i = 0; i < 26; i++) {
    const a = (i * Math.PI) / 13;
    kit.cylinder(
      "#8c5b39",
      tx + 0.229 * Math.cos(a),
      0.178,
      tz + 0.229 * Math.sin(a),
      0.037,
      0.295,
    );
  }
  kit.cylinder("#9a7952", tx, 0.339, tz, 0.764, 0.026);
  kit.cylinder("#f1e6d3", tx, 0.375, tz, 0.86, 0.05);
  for (const [level, yaw, cover] of [
    [0, 0.08, "#264d47"],
    [1, -0.24, "#ac512e"],
  ] as const) {
    const y = 0.4 + level * 0.034;
    const x = tx - 0.124 + 0.02 * level;
    kit.box(cover, x, y + 0.017, tz, 0.253, 0.034, 0.195, yaw);
    kit.box("#eee4cc", x, y + 0.017, tz, 0.248, 0.023, 0.197, yaw);
    kit.box("#e6c993", x, y + 0.035, tz, 0.117, 0.002, 0.032, yaw);
  }
  kit.cylinder("#c19d73", tx + 0.195, 0.406, tz - 0.038, 0.18, 0.012);
  kit.cylinder("#fdf7ec", tx + 0.195, 0.449, tz - 0.038, 0.107, 0.074);
  kit.cylinder("#503124", tx + 0.195, 0.486, tz - 0.038, 0.089, 0.002);
  kit.oval("#fdf7ec", tx + 0.251, 0.452, tz - 0.038, 0.074, 0.039, 0.023);

  // Curved timber shell faces the sofa, with a recessed swivel base.
  const cx = 10.736,
    cz = 7.141;
  kit.shadow(cx, cz, 0.56, 0.54, 0.33);
  kit.cylinder("#49372c", cx, 0.1, cz, 0.455, 0.144);
  kit.cylinder("#926241", cx, 0.211, cz, 0.856, 0.088);
  kit.cylinder("#ba7041", cx, 0.322, cz, 0.81, 0.14);
  kit.oval("#cd804d", cx, 0.387, cz, 0.804, 0.118, 0.804);
  for (let i = -12; i <= 12; i++) {
    const a = 1.024 + i * 0.128;
    const h = 0.6 - 0.273 * (i / 12) ** 2;
    const dx = Math.sin(a),
      dz = Math.cos(a);
    kit.box(
      i % 2 ? "#95623e" : "#a77249",
      cx + 0.421 * dx,
      0.219 + h / 2,
      cz + 0.421 * dz,
      0.052,
      h,
      0.042,
      a,
    );
    kit.box(
      "#bc6a38",
      cx + 0.367 * dx,
      0.34 + (h - 0.09) / 2,
      cz + 0.367 * dz,
      0.053,
      h - 0.09,
      0.078,
      a,
    );
  }
  kit.oval("#f1d2a2", cx + 0.195, 0.55, cz + 0.113, 0.455, 0.295, 0.225, 1.024);

  // Moss ottoman and a high point at the back corner of the seating group.
  kit.shadow(8.498, 7.245, 0.412, 0.412, 0.24);
  kit.cylinder("#364337", 8.498, 0.077, 7.245, 0.464, 0.098);
  kit.cylinder("#536950", 8.498, 0.242, 7.245, 0.623, 0.239);
  kit.cylinder("#84956d", 8.498, 0.362, 7.245, 0.628, 0.013);
  kit.oval("#75855e", 8.498, 0.366, 7.245, 0.624, 0.145, 0.624);
  addPlant(kit, 10.97, 6.033, 1.34);
}
