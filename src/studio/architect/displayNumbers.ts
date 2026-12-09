/**
 * A distance or coordinate as the screens show it: to a thousandth of a millimetre, which is how finely the editor places points. A length worked out from two points (the length of a wall that is
 * not square to the sheet) carries the noise of the arithmetic, and a person should read 4676.226, not 4676.225999999999.
 */
export const shownMm = (value: number) => Math.round(value * 1000) / 1000;

/** CR-04: Stored & displayed drawing coordinate rounded cleanly to 0.1 mm so floating-point residue (.001) never persists. */
export const roundCoordMm = (value: number) => {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
};

export const roundPointMm = (pt: [number, number]): [number, number] => [
  roundCoordMm(pt[0]),
  roundCoordMm(pt[1]),
];
