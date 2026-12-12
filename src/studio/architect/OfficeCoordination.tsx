import { useId, useState } from "react";
import study from "../../../engine/fixtures/cad/office-review.json";
import { serviceColours } from "./serviceRouteGeometry.ts";
import { serviceTrades } from "./serviceRouting.ts";
import "./officeCoordination.css";
import { OfficeViewport } from "./OfficeViewport.tsx";

// Precomputed Python outputs. This view never reads the active project or estimates a missing path.
const { before, after } = study;
type Phase = typeof before | typeof after;
type Run = Phase["services"][number];
const label = (level: number) => "L" + String(level).padStart(2, "0");
const levels = Array.from({length: 8}, (_, i) => 8 - i);
const rowsAt = (phase: Phase, level: number) => phase.services.filter(s => s.zone.startsWith(label(level) + "-"));
const colour = (r: Run) => serviceColours[r.trade as keyof typeof serviceColours];
const changes = after.comparison.changes.filter(r => r.change !== "unchanged");
const mm = (n: number) => n.toLocaleString("en-AU") + " mm";
const riser = after.services.find(s => s.zone === "Shaft")!;
const draw = (points: number[][], transform: (p: number[]) => string) => points.map(transform).join(" ");
const coord = ([x,y]: number[]) => x + "," + y;
const iso = ([x,y,z]: number[]) => [155 + (x-y) * .012, 438 + (x+y) * .0046 - z * .0139].join(",");
function Building({level, select}: {level: number; select: (n: number) => void}) {
  return <OfficeViewport level={level} select={select}>
    <svg viewBox="0 0 344 548" role="img" aria-label="Eight floor plates, coordinated paths and a continuous riser">
      {levels.slice().reverse().map(n => {
        const selected = n === level, floor = (n-1)*3600;
        const outline = [[0,0,floor],[12000,0,floor],[12000,8000,floor],[0,8000,floor]];
        return <g key={n} opacity={selected ? 1 : .72} onClick={() => select(n)} style={{cursor:"pointer"}}>
          <polygon points={draw(outline,iso)} fill={selected ? "#346b72" : "#284252"} stroke={selected ? "#a5f5dc" : "#6b8795"} strokeWidth={selected ? 2 : 1}/>
          {[[0,0],[12000,0],[12000,8000],[0,8000]].map(([x,y]) => <polyline key={x+"-"+y}
            points={draw([[x,y,floor],[x,y,floor+3600]],iso)} stroke="#95aab7" opacity=".46" fill="none"/>)}
          {rowsAt(after,n).map(s => "points" in s && s.points && <polyline key={s.label} points={draw(s.points,iso)}
            fill="none" stroke={colour(s)} strokeWidth={selected ? 5 : 3.3} strokeLinejoin="round"/>)}
          <text x="10" y={441 + 8000*.0046 - floor*.0139} fill={selected ? "#a5f5dc" : "#dee9ee"} fontSize="14" fontWeight="600">{label(n)}</text>
          {changes.some(c => c.label.startsWith(label(n))) && <circle cx="48" cy={436 + 8000*.0046 - floor*.0139} r={4} fill={n === 7 ? "#ff927c" : "#f6c05b"}/>}
        </g>;
      })}
      <polyline points={draw([riser.start,riser.end],iso)} stroke="#55d1bd" strokeWidth="4" strokeLinecap="round"/>
    </svg>
    <span>Riser reservation · {mm(riser.lengthMm!)} </span>
  </OfficeViewport>;
}

function Plan({ level, phase, name }: { level: number; phase: Phase; name: string }) {
  const grid = "service-grid-" + useId().replaceAll(":", "");
  const rows = rowsAt(phase,level);
  const issues = phase.obstacles.filter(o => o.id.startsWith(label(level)));
  const start = riser.start;
  return <div className="of-plan">
    <strong>{name}</strong>
    <svg viewBox="-370 -500 12740 9000" role="img" aria-label={name + " · " + label(level) + " services plan"}>
      <defs><pattern id={grid} width="1000" height="1000" patternUnits="userSpaceOnUse">
        <path d="M0 1000V0H1000" fill="none" stroke="#c4d4dc" strokeWidth="30" />
      </pattern></defs>
      <rect x={0} y={0} width={12000} height={8000} stroke="#869da9" strokeWidth={50} fill={"url(#"+grid+")"}/>
      {rows.map(r => "points" in r && r.points ? <g key={r.label}>
        <polyline points={draw(r.points,coord)} stroke="white" strokeWidth={Math.max(220, r.size[0]+100)} fill="none"/>
        <polyline points={draw(r.points,coord)} stroke={colour(r)} strokeWidth={Math.max(135,r.size[0])} fill="none" strokeLinejoin="round"/>
        {[r.start,r.end].map(([x,y],i) => <circle key={i} cx={x} cy={y} r="133" fill="#fff" stroke={colour(r)} strokeWidth="80"/>)}
      </g> : <g key={r.label}>
        {[r.start,r.end].map(([x,y],i) => <path key={i} d={`M${x-205} ${y-205}l410 410m-410 0l410 -410`} stroke="#b32727" strokeWidth="105"/>)}
        <text x="9350" y="1650" fontSize="512" fill="#9f2727" fontWeight="600">Blocked</text>
      </g>)}
      <circle cx={start[0]} cy={start[1]} r="190" fill="#fff" stroke="#0b806f" strokeWidth="110"/>
      <text x={start[0]} y="3890" fontSize="465" textAnchor="middle" fill="#135b53">Riser</text>
      {issues.map(({ id,box:[lo,hi] }) => <g key={id}>
        <rect x={lo[0]} y={lo[1]} width={hi[0]-lo[0]} height={hi[1]-lo[1]} stroke="#803921" fill="#ea8d61" fillOpacity=".65" strokeWidth={70}/>
        <text x={lo[0]-100} y={hi[1]+610} textAnchor="end" fill="#873514" fontSize="485">{id.endsWith("Beam") ? "Beam" : "Obstruction"}</text>
      </g>)}
    </svg>
  </div>;
}

export function OfficeCoordination() {
  const [level,setLevel] = useState(4);
  const diff = changes.find(s => s.label.startsWith(label(level)));
  return <section className="of-study" data-office-level={level} aria-label="Synthetic office revision review">
    <div className="of-intro">
      <div><strong>Office coordination</strong><span>Eight storeys · 17 zones · Precomputed in Python</span></div>
      <div><b>{before.routedCount} / {before.services.length}</b><span>Revision A routed</span></div>
      <div><b>{after.routedCount} / {after.services.length}</b><span>Revision B routed</span></div>
      <div><b>+{mm(after.comparison.comparableDeltaMm)}</b><span>{after.comparison.comparableCount} comparable routes</span></div>
    </div>
    <div className="of-main">
      <Building level={level} select={setLevel}/>
      <div className="of-detail">
        <div className="of-levels" role="group" aria-label="View level">
          {levels.slice().reverse().map(n => <button key={n} type="button" aria-pressed={n===level} onClick={() => setLevel(n)}>{label(n)}</button>)}
        </div>
        <div className="of-changes">
          <button type="button" onClick={() => setLevel(4)}>L04 · Duct rerouted</button>
          <button type="button" onClick={() => setLevel(7)}>L07 · Terminal blocked</button>
        </div>
        <p className="of-finding" role="status">{!diff ? label(level) + " · No route changes on this level."
          : diff.after === "blocked" ? diff.label + " · An obstruction covers the terminal. No new length is counted. The previous " + mm(diff.beforeMm) + " is excluded from the comparison."
          : diff.label + " · The duct passes around a new beam. Both endpoints stay in place."}</p>
        <div className="of-plans"><Plan phase={before} level={level} name="Revision A"/><Plan phase={after} level={level} name="Revision B"/></div>
        <table aria-label="Office route comparison"><thead><tr><th>Route</th><th>A (mm)</th><th>B (mm)</th><th>Δ mm</th></tr></thead>
          <tbody>{rowsAt(after,level).map(r => {
            const item = after.comparison.changes.find(c => c.label === r.label)!;
            return <tr key={r.label} data-change={item.change}><th><i style={{background:colour(r)}}/>{serviceTrades[r.trade as keyof typeof serviceTrades]} · {r.id}</th>
              <td>{item.beforeMm?.toLocaleString("en-AU")}</td><td>{item.afterMm?.toLocaleString("en-AU") ?? "Blocked"}</td>
              <td>{item.deltaMm == null ? "—" : (item.deltaMm > 0 ? "+" : "") + item.deltaMm.toLocaleString("en-AU")}</td></tr>;
          })}</tbody>
        </table>
        <p className="of-foot">Synthetic routing study · Select a level to compare. Plans show centrelines with enlarged thin strokes. Overlapping lines can be at different heights. No sizing, penetrations or code checks.</p>
      </div>
    </div>
  </section>;
}
