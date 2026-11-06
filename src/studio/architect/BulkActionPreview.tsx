import { useEffect, useState } from "react";
import { AffectedItemsPreview } from "../AffectedItemsPreview";
import type { BulkPreview } from "./bulkActionPreviews.ts";

/**
 * U-10: the shared preview (AffectedItemsPreview) for the bulk actions of the Layers and Blocks panels: what Move selection, Make block or Redefine from the selection would change, with Apply and Cancel. Nothing changes while it is shown.
 */
export function BulkActionPreview({ preview, onApply, onCancel }: { preview: BulkPreview; onApply: () => void; onCancel: () => void }) {
  return <AffectedItemsPreview title={preview.title} items={preview.items} notes={preview.notes} refusal={preview.refusal} applyLabel={preview.applyLabel} onApply={onApply} onCancel={onCancel} />;
}

/**
 * The bulk action a panel is waiting to apply or cancel. A preview describes one design and one selection: when either changes (`resetKey` changes) it is stale, so it goes.
 */
export function usePending<T>(resetKey: string): readonly [T | null, (value: T | null) => void] {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => setValue(null), [resetKey]);
  return [value, setValue] as const;
}
