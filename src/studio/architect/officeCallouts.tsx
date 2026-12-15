import type { CSSProperties } from "react";
import {
  Fan,
  Zap,
  Droplet,
  Flame,
  CircleCheck,
  TriangleAlert,
  Box,
  ArrowUpFromLine,
  CheckCheck,
} from "lucide-react";
import { trades, levelRuns, riserFor, obstacleAt, type OfficePhaseLike, type Trade } from "./officeScene.ts";
import { serviceTrades } from "./serviceRouting.ts";

type Props = { level: number; focus: Trade | null; toggle: (t: Trade) => void; phase?: OfficePhaseLike };
const icons = { hvac: Fan, electrical: Zap, plumbing: Droplet, fire: Flame };
const hues = {
  hvac: "#19aeff",
  electrical: "#ffc128",
  plumbing: "#00e7ad",
  fire: "#ff505a",
  shaft: "#10dda4",
  beam: "#ffa56d",
};
const colour = (id: keyof typeof hues) => ({ "--tint": hues[id] }) as CSSProperties;
const metric = (mm: number) =>
  (mm / 1000).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
type Row = ReturnType<typeof levelRuns>[number];

export function ServiceCards({ level, focus, toggle, phase }: Props) {
  const rows = levelRuns(level, phase);
  const activeRiser = riserFor(phase);
  const obs = obstacleAt(level, phase);
  return (
    <div className="on-cards" role="group" aria-label="Revision service routes">
      {(Object.keys(trades) as Trade[]).map((trade) => {
        const Icon = icons[trade],
          r = rows.find((a) => a.trade === trade);
        if (!r) return null;
        const ok = r.status === "routed";
        const status = !ok
          ? "Terminal blocked"
          : trade === "hvac" && obs?.id.endsWith("Beam")
            ? "Rerouted"
            : "Routed";
        return (
          <button
            className="on-reading"
            key={trade}
            type="button"
            onClick={() => toggle(trade)}
            style={colour(trade)}
            aria-label={"Inspect " + serviceTrades[trade] + " route"}
            aria-pressed={focus === trade}
          >
            <span className="on-orb">
              <Icon />
            </span>
            <span className="on-stats">
              <span>{serviceTrades[trade]}</span>
              <strong>
                {r.lengthMm === null ? "Blocked" : metric(r.lengthMm)}
                {ok && <small> m</small>}
              </strong>
              <em data-ok={ok}>
                {ok ? <CircleCheck /> : <TriangleAlert />}
                {status}
              </em>
            </span>
          </button>
        );
      })}
      <div className="on-reading on-extra" style={colour("shaft")}>
        <span className="on-orb">
          <ArrowUpFromLine />
        </span>
        <span className="on-stats">
          <span>Riser</span>
          <strong>
            {metric(activeRiser.lengthMm!)}
            <small> m</small>
          </strong>
          <em>Reservation</em>
        </span>
      </div>
      <div className="on-reading on-extra" style={colour("hvac")}>
        <span className="on-orb">
          <CheckCheck />
        </span>
        <span className="on-stats">
          <span>Level routes</span>
          <strong>
            {rows.filter((r) => r.status === "routed").length} / {rows.length}
          </strong>
          <em>Routed</em>
        </span>
      </div>
    </div>
  );
}

// Fractions on real legs, in model coordinates. A blocked leg falls back to its start terminal.
function anchor(row: Row): number[] {
  const path = "points" in row && row.points;
  if (!path || path.length < 2) return row.start ?? [0, 0, 0];
  const i = Math.floor(path.length / 2);
  const t =
    row.trade === "hvac"
      ? 0.13
      : row.trade === "electrical"
        ? 0.7
        : row.trade === "fire"
          ? 0.49
          : 0.74;
  return path[i - 1].map((v, k) => v + t * (path[i][k] - v));
}

export function Leaders({ level, focus, toggle, phase }: Props) {
  const rows = levelRuns(level, phase);
  const activeRiser = riserFor(phase);
  const obstruction = obstacleAt(level, phase);
  const beam = obstruction?.id.endsWith("Beam");
  const items = rows
    .filter((r) => !focus || r.trade === focus)
    .map((r) => {
      const id = r.trade as Trade;
      return {
        id,
        title: serviceTrades[id] + " · " + r.id,
        Icon: icons[id],
        position: anchor(r),
        value:
          r.lengthMm === null ? "Terminal blocked" : r.lengthMm.toLocaleString("en-AU") + " mm",
        note: r.status !== "routed" ? "No route" : r.bends ? r.bends + " bends" : "Straight run",
      };
    });
  const tags: Array<{
    id: keyof typeof hues;
    title: string;
    Icon: typeof Fan;
    position: number[];
    value: string;
    note: string;
  }> = items;
  if (!focus && activeRiser.start)
    tags.push({
      id: "shaft",
      title: "Riser · " + activeRiser.id,
      Icon: ArrowUpFromLine,
      position: [activeRiser.start[0], activeRiser.start[1], (level - 1) * 3600 + 1650],
      value: metric(activeRiser.lengthMm ?? 0) + " m",
      note: "Reservation",
    });
  if (obstruction && beam && (!focus || focus === "hvac")) {
    const r = rows.find((r) => r.trade === "hvac");
    const gap = r?.nearestPrevious?.id === obstruction.id ? r.nearestPrevious.gapMm : null;
    tags.push({
      id: "beam",
      title: "Beam",
      Icon: Box,
      position: obstruction.box[0].map((n, i) => (n + obstruction.box[1][i]) / 2),
      value: gap === null ? "Obstacle" : gap + " mm gap",
      note: "To duct",
    });
  }
  return (
    <div className="on-markers" data-solo={Boolean(focus)} aria-label="Service labels">
      {tags.map(({ id, title, Icon, position, value, note }) => {
        const label = (
          <>
            <Icon />
            <span>
              <b>{title}</b>
              <em>{value}</em>
              <small>{note}</small>
            </span>
          </>
        );
        return (
          <div
            key={id}
            className="on-pin"
            data-kind={id}
            data-xyz={position.join(",")}
            style={colour(id)}
          >
            <svg aria-hidden="true">
              <path />
              <circle r="6" />
              <circle r="2.5" />
            </svg>
            {id === "beam" || id === "shaft" ? (
              <div className="on-flag">{label}</div>
            ) : (
              <button
                className="on-flag"
                type="button"
                onPointerDownCapture={(event) => event.stopPropagation()}
                onDoubleClickCapture={(event) => event.stopPropagation()}
                onClick={() => toggle(id)}
                aria-label={"Focus " + title}
              >
                {label}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
