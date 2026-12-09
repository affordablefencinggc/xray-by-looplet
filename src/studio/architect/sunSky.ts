/**
 * CR-16: Astronomical solar position and sky lighting calculator for architectural 3D shadows & 4K renders.
 * Computes solar declination, altitude, azimuth, directional sun vector (Three.js Y-up), and sky tone
 * from calendar date, local solar hour, site latitude (negative = Southern Hemisphere), and project North.
 */

export interface SunSkyInput {
  dateIso: string; // YYYY-MM-DD, e.g. "2026-06-21"
  hourLocal: number; // 0..24, e.g. 10.0 = 10:00 am
  latitudeDeg: number; // e.g. -42.8 for Hobart/Claremont TAS, -27.5 Brisbane, -33.9 Sydney
  northAngleDeg: number; // 0 = -Z is North in Three.js plan view
}

export interface SunSkyResult {
  altitudeDeg: number;
  azimuthDeg: number;
  /** Direction vector pointing FROM scene center TOWARD the sun (radius ~ 40 m). */
  sunPosition: [number, number, number];
  skyColor: string;
  sunColor: string;
  sunIntensity: number;
  hemiIntensity: number;
  summary: string;
}

export const SITE_LATITUDE_PRESETS = [
  { label: "Hobart / Claremont TAS (-42.8°)", latitudeDeg: -42.8 },
  { label: "Melbourne VIC (-37.8°)", latitudeDeg: -37.8 },
  { label: "Auckland NZ (-36.8°)", latitudeDeg: -36.8 },
  { label: "Adelaide SA (-34.9°)", latitudeDeg: -34.9 },
  { label: "Sydney NSW (-33.9°)", latitudeDeg: -33.9 },
  { label: "Perth WA (-31.9°)", latitudeDeg: -31.9 },
  { label: "Brisbane QLD (-27.5°)", latitudeDeg: -27.5 },
  { label: "Darwin NT (-12.5°)", latitudeDeg: -12.5 },
  { label: "London UK (+51.5°)", latitudeDeg: 51.5 },
] as const;

function dayOfYear(dateIso: string): number {
  const m = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return 172; // June 21 default
  const y = Number(m[1]), mo = Number(m[2]) - 1, d = Number(m[3]);
  const start = Date.UTC(y, 0, 1);
  const cur = Date.UTC(y, mo, d);
  return Math.max(1, Math.min(366, Math.round((cur - start) / 86_400_000) + 1));
}

export function computeSunPosition(input: SunSkyInput): SunSkyResult {
  const doy = dayOfYear(input.dateIso);
  const latRad = (input.latitudeDeg * Math.PI) / 180;
  // Cooper's solar declination formula (degrees -> radians)
  const declRad = ((23.44 * Math.PI) / 180) * Math.sin(((2 * Math.PI) / 365) * (doy - 81));
  const hourAngleRad = (((input.hourLocal - 12) * 15) * Math.PI) / 180;

  const sinAlt = Math.sin(latRad) * Math.sin(declRad) + Math.cos(latRad) * Math.cos(declRad) * Math.cos(hourAngleRad);
  const altRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const cosAlt = Math.max(1e-6, Math.cos(altRad));

  // Solar azimuth clockwise from true North (0° = N, 90° = E, 180° = S, 270° = W)
  const cosAz = Math.max(-1, Math.min(1, (Math.sin(declRad) - Math.sin(altRad) * Math.sin(latRad)) / (cosAlt * Math.max(1e-6, Math.cos(latRad)))));
  let azDeg = (Math.acos(cosAz) * 180) / Math.PI;
  if (hourAngleRad > 0) azDeg = 360 - azDeg; // Afternoon -> West

  const altitudeDeg = Math.round(((altRad * 180) / Math.PI) * 10) / 10;
  const azimuthDeg = Math.round(azDeg * 10) / 10;

  // Convert compass azimuth + project North offset into Three.js (X=East, Y=Up, Z=South)
  const effAzRad = ((azDeg + input.northAngleDeg) * Math.PI) / 180;
  const dist = 42;
  const clampAlt = Math.max(0.06, altRad);
  const x = dist * Math.cos(clampAlt) * Math.sin(effAzRad);
  const y = dist * Math.sin(clampAlt);
  const z = -dist * Math.cos(clampAlt) * Math.cos(effAzRad);

  const isDay = altitudeDeg > 2;
  const isGolden = altitudeDeg > 0 && altitudeDeg <= 18;
  const skyColor = !isDay ? "#263347" : isGolden ? "#dde5ed" : "#cfe0f0";
  const sunColor = !isDay ? "#90a4c0" : isGolden ? "#ffe5bf" : "#fff9ec";
  const sunIntensity = !isDay ? 0.45 : isGolden ? 2.4 : 3.2;
  const hemiIntensity = !isDay ? 0.8 : 2.1;

  const hr = Math.floor(input.hourLocal);
  const min = Math.round((input.hourLocal - hr) * 60);
  const timeStr = `${String(hr).padStart(2, "0")}:${String(min).padStart(2, "0")}`;

  return {
    altitudeDeg,
    azimuthDeg,
    sunPosition: [Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100],
    skyColor,
    sunColor,
    sunIntensity,
    hemiIntensity,
    summary: `${input.dateIso} ${timeStr} · Lat ${input.latitudeDeg}° · Alt ${altitudeDeg}° / Az ${azimuthDeg}°`,
  };
}
