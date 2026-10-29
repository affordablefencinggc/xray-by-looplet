/**
 * A distance or coordinate as the screens show it: to a thousandth of a millimetre, which is how finely the editor places points. A length worked out from two points (the length of a wall that is
 * not square to the sheet) carries the noise of the arithmetic, and a person should read 4676.226, not 4676.225999999999.
 */
export const shownMm = (value: number) => Math.round(value * 1000) / 1000;
