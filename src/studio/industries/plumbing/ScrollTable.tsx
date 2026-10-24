import type { ReactNode } from "react";
import { ScrollableTable } from "../../ScrollableTable.tsx";

/** A plumbing result table that scrolls sideways inside its column and says when columns are hidden (see ScrollableTable). */
export function ScrollTable({ children }: { children: ReactNode }) {
  return <ScrollableTable wrapClass="industry-table-wrap" hintClass="industry-scroll-hint" label="Scrollable table">{children}</ScrollableTable>;
}
