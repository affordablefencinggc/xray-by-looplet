/** The PNG a person saves from the Design workspace's 3D view: the canvas as it is, with a footer that says what the picture is. */

/** A file name made from the design name: letters and digits kept, everything else a single dash. */
export function designImageName(name: string): string {
  const stem = name.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return `${stem || "design"}-3d-view.png`;
}

export const DESIGN_IMAGE_STATUS = "Authored design / inferred geometry / not for construction or verified quantities";

/** The footer lines: what the design is, which level and revision, and the standing caveat. */
export function designImageFooter({ name, revision, levelLabel, walls, openings, roofVisible }: {
  name: string; revision: string; levelLabel: string; walls: number; openings: number; roofVisible: boolean;
}): string[] {
  return [
    `${name || "Untitled design"} / drawing revision ${revision || "-"}`,
    `${levelLabel} / ${walls} walls, ${openings} openings / roof ${roofVisible ? "shown" : "hidden"}`,
    DESIGN_IMAGE_STATUS,
  ];
}

/** The canvas with the footer strip under it. Returns null when a 2D canvas is not available. */
export function composeDesignPng(source: HTMLCanvasElement, lines: string[], pixelRatio: number): HTMLCanvasElement | null {
  const scale = pixelRatio > 0 ? pixelRatio : 1, lineHeight = 16 * scale, footer = Math.ceil(lines.length * lineHeight + 14 * scale);
  const output = source.ownerDocument.createElement("canvas");
  output.width = source.width;
  output.height = source.height + footer;
  const context = output.getContext("2d");
  if (!context) return null;
  context.drawImage(source, 0, 0);
  context.fillStyle = "#f2ede3";
  context.fillRect(0, source.height, output.width, footer);
  context.fillStyle = "#25372f";
  context.font = `${11 * scale}px sans-serif`;
  lines.forEach((line, index) => context.fillText(line, 16 * scale, source.height + (20 + index * 16) * scale, output.width - 32 * scale));
  return output;
}
