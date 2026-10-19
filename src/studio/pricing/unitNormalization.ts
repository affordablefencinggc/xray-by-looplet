/** Explicit, dimension-aware unit conversion for material register pricing. */

export type UnitPackContents = { quantity: string; unit: string };
export type UnitNormalization = {
  schema: "xray.unit-normalization/v1";
  materialPackContents?: UnitPackContents;
  ratePackContents?: UnitPackContents;
};
export type UnitRounding = "exact" | "up";

type Rational = { n: bigint; d: bigint };
type Dimension = "each" | "length" | "area";
type UnitDefinition = { dimension: Dimension; baseUnit: string; unitsPerUnit: Rational };

const rational = (n: bigint, d = 1n): Rational => {
  if (d === 0n) throw Error("A unit conversion has a zero divisor.");
  const sign = d < 0n ? -1n : 1n;
  let a = n < 0n ? -n : n, b = d < 0n ? -d : d;
  while (b) [a, b] = [b, a % b];
  const divisor = a || 1n;
  return { n: n / divisor * sign, d: d / divisor };
};
const multiply = (a: Rational, b: Rational): Rational => rational(a.n * b.n, a.d * b.d);
const divide = (a: Rational, b: Rational): Rational => rational(a.n * b.d, a.d * b.n);

function decimal(value: string, label: string): Rational {
  const trimmed = value.trim();
  if (!/^(?:0|[1-9]\d{0,17})(?:\.\d{1,12})?$/.test(trimmed))
    throw Error(`${label} must be a positive decimal with up to 12 decimal places.`);
  const [whole, fraction = ""] = trimmed.split(".");
  const denominator = 10n ** BigInt(fraction.length);
  const result = rational(BigInt(whole) * denominator + BigInt(fraction || "0"), denominator);
  if (result.n <= 0n) throw Error(`${label} must be greater than zero.`);
  return result;
}

function normalizeLabel(unit: string) {
  return unit.trim().toLocaleLowerCase().replaceAll("²", "2").replace(/[._-]+/g, " ").replace(/\s+/g, " ");
}

const directUnits = new Map<string, UnitDefinition>();
function aliases(names: string[], dimension: Dimension, baseUnit: string, numerator: bigint, denominator = 1n) {
  const definition = { dimension, baseUnit, unitsPerUnit: rational(numerator, denominator) };
  for (const name of names) directUnits.set(normalizeLabel(name), definition);
}

aliases(["each", "ea", "unit", "units", "item", "items", "pc", "pcs", "piece", "pieces"], "each", "each", 1n);
aliases(["m", "metre", "metres", "meter", "meters", "linear metre", "linear metres", "linear meter", "linear meters", "lm", "lin m"], "length", "m", 1n);
aliases(["cm", "centimetre", "centimetres", "centimeter", "centimeters"], "length", "m", 1n, 100n);
aliases(["mm", "millimetre", "millimetres", "millimeter", "millimeters"], "length", "m", 1n, 1000n);
aliases(["m2", "sqm", "sq m", "square metre", "square metres", "square meter", "square meters"], "area", "m²", 1n);
aliases(["cm2", "sq cm", "square centimetre", "square centimetres", "square centimeter", "square centimeters"], "area", "m²", 1n, 10_000n);
aliases(["mm2", "sq mm", "square millimetre", "square millimetres", "square millimeter", "square millimeters"], "area", "m²", 1n, 1_000_000n);

// These labels identify package-shaped supplier units only. Their contents are
// still supplied explicitly by the user; the label never implies a pack size.
const packLabels = new Set([
  "pack", "packs", "pk", "pks", "pkg", "pkgs", "pkt", "pkts", "package", "packages", "packet", "packets",
  "box", "boxes", "bx", "carton", "cartons", "ctn", "case", "cases", "cs",
  "roll", "rolls", "rl", "coil", "coils", "bundle", "bundles", "bndl",
  "bag", "bags", "bale", "bales", "pallet", "pallets", "plt", "crate", "crates",
  "drum", "drums", "sack", "sacks", "reel", "reels", "spool", "spools",
]);

export function isPackUnit(unit: string) { return packLabels.has(normalizeLabel(unit)); }

function unitDefinition(unit: string, contents: UnitPackContents | undefined, side: "material" | "supplier"): UnitDefinition {
  const label = normalizeLabel(unit);
  const direct = directUnits.get(label);
  if (direct) return direct;
  if (packLabels.has(label)) {
    if (!contents) throw Error(`Enter the explicit contents of the ${side} pack before converting it.`);
    const contentUnit = directUnits.get(normalizeLabel(contents.unit));
    if (!contentUnit) throw Error(`The ${side} pack contents unit “${contents.unit}” is unknown. Choose each, metre, or square metre units explicitly.`);
    const contentAmount = decimal(contents.quantity, `${side === "material" ? "Material" : "Supplier"} pack contents`);
    return { ...contentUnit, unitsPerUnit: multiply(contentAmount, contentUnit.unitsPerUnit) };
  }
  throw Error(`The ${side} unit “${unit}” is not a supported each, length, area, or pack unit. Keep its source text and provide a supported unit basis before pricing.`);
}

function ceil(value: Rational): bigint { return (value.n + value.d - 1n) / value.d; }

function decimalApprox(value: Rational, places = 6): { text: string; exact: boolean } {
  const scale = 10n ** BigInt(places);
  const scaled = (value.n * scale * 2n + value.d) / (2n * value.d);
  const whole = scaled / scale;
  const fraction = (scaled % scale).toString().padStart(places, "0").replace(/0+$/, "");
  const text = fraction ? `${whole}.${fraction}` : whole.toString();
  return { text, exact: value.n * scale % value.d === 0n };
}

function rationalText(value: Rational): string {
  const formatted = decimalApprox(value, 9);
  return formatted.exact ? formatted.text : `${formatted.text}… (${value.n}/${value.d})`;
}

function roundedQuantity(value: Rational, rounding: UnitRounding): string {
  if (rounding === "up") return ceil(value).toString();
  const scaled = (value.n * 1_000_000n * 2n + value.d) / (2n * value.d);
  const whole = scaled / 1_000_000n;
  const fraction = (scaled % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

/**
 * Converts a material-register quantity to the selected supplier unit. Pack sizes
 * must be entered explicitly; unknown and cross-dimension conversions fail closed.
 */
export function normalizeMaterialQuantity(input: {
  quantity: string;
  materialUnit: string;
  supplierUnit: string;
  normalization: UnitNormalization;
  rounding: UnitRounding;
}): { quantity: string; exactQuantity: string; basis: string; dimension: Dimension; rounded: boolean } {
  if (input.normalization.schema !== "xray.unit-normalization/v1") throw Error("Unsupported unit-normalization version.");
  const source = unitDefinition(input.materialUnit, input.normalization.materialPackContents, "material");
  const target = unitDefinition(input.supplierUnit, input.normalization.ratePackContents, "supplier");
  if (source.dimension !== target.dimension)
    throw Error(`Cannot convert ${source.dimension} materials to ${target.dimension} supplier rates.`);
  if (isPackUnit(input.supplierUnit) && input.rounding !== "up")
    throw Error("Supplier pack quantities must be rounded up to whole packs.");

  const sourceQuantity = decimal(input.quantity, "Material quantity");
  const targetQuantity = divide(multiply(sourceQuantity, source.unitsPerUnit), target.unitsPerUnit);
  const quantity = roundedQuantity(targetQuantity, input.rounding);
  const sourceBasis = rationalText(source.unitsPerUnit);
  const targetBasis = rationalText(target.unitsPerUnit);
  const exactQuantity = rationalText(targetQuantity);
  const basis = `1 ${input.materialUnit} = ${sourceBasis} ${source.baseUnit}; 1 ${input.supplierUnit} = ${targetBasis} ${target.baseUnit}; ${input.quantity} ${input.materialUnit} × ${sourceBasis} ${source.baseUnit}/${input.materialUnit} ÷ ${targetBasis} ${target.baseUnit}/${input.supplierUnit} = ${exactQuantity} ${input.supplierUnit}${input.rounding === "up" ? ` → ${quantity} ${input.supplierUnit} (rounded up)` : quantity !== exactQuantity ? ` → ${quantity} ${input.supplierUnit} (to 6 decimals, half-up)` : ""}.`;
  return { quantity, exactQuantity, basis, dimension: source.dimension,
    rounded: quantity !== exactQuantity };
}
