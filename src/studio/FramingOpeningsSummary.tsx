import { framingOpeningsHeading, framingOpeningsItems } from "./framingOpeningsModel";
import type { FramingNote } from "./traceFraming";

/** Under the framed model, always visible: each opening the framing did not frame through and each junction it left without junction studs, by name. Nothing when there are none. */
export function FramingOpeningsSummary({ notes }: { notes: readonly FramingNote[] }) {
  const items = framingOpeningsItems(notes);
  if (items.length === 0) return null;
  return (
    <div role="note" className="live-wireframe-notice" data-testid="live-trace-framing-openings">
      <p><strong>{framingOpeningsHeading(items)}</strong></p>
      <ul>
        {items.map((item, index) => (
          <li key={index} data-framing-about={item.about}>{item.text}</li>
        ))}
      </ul>
    </div>
  );
}
