function wrapText(context: CanvasRenderingContext2D, value: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of value.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width <= width) { line = candidate; continue; }
    if (line) lines.push(line);
    line = "";
    for (const character of Array.from(word)) {
      const next = line + character;
      if (line && context.measureText(next).width > width) { lines.push(line); line = character; }
      else line = next;
    }
  }
  if (line || !lines.length) lines.push(line);
  return lines;
}

/** Make a PNG copy with a readable saved-view note footer; the viewer canvas is never modified. */
export function withRecordedViewNote(source: HTMLCanvasElement, note: string, pixelScale?: number): HTMLCanvasElement | null {
  const cssWidth = source.getBoundingClientRect().width || source.width;
  const measuredScale = source.width / cssWidth;
  const scale = Math.max(1, Number.isFinite(pixelScale) && pixelScale! > 0 ? pixelScale! : measuredScale);
  const fontSize = 11 * scale, lineHeight = 15 * scale, margin = 12 * scale;
  const measureCanvas = document.createElement("canvas"), measure = measureCanvas.getContext("2d");
  if (!measure) return null;
  measure.font = `${fontSize}px sans-serif`;
  const label = `Recorded view note: ${note || "none"}`;
  const lines = wrapText(measure, label, Math.max(40 * scale, source.width - margin * 2));
  const footerHeight = margin + lines.length * lineHeight + 5 * scale;
  const output = document.createElement("canvas");
  output.width = source.width; output.height = source.height + footerHeight;
  const context = output.getContext("2d");
  if (!context) return null;
  context.drawImage(source, 0, 0);
  context.fillStyle = "#f2ede3";
  context.fillRect(0, source.height, output.width, footerHeight);
  context.fillStyle = "#25372f";
  context.font = `${fontSize}px sans-serif`;
  context.textBaseline = "top";
  lines.forEach((line, index) => context.fillText(line, margin, source.height + margin / 2 + index * lineHeight, source.width - margin * 2));
  return output;
}
