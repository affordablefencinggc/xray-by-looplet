import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Compass,
  Minimize2,
  Pause,
  Play,
  Sparkles,
} from "lucide-react";
import {
  dispatchDemoTourAction,
  dispatchOpenTakeoffPack,
  type DemoTourAction,
} from "./engineerDemoMode";

export interface DemoTourStep {
  title: string;
  whatYouSee: string;
  howItWorks: string;
  action: DemoTourAction;
}

export interface ProjectDemoTour {
  id: string;
  group: "Flagship 3D Models" | "Parametric Engineering 3D" | "Live Calculations & Takeoffs";
  name: string;
  badge: string;
  steps: DemoTourStep[];
}

export const PROJECT_DEMO_TOURS: readonly ProjectDemoTour[] = [
  {
    id: "highrise-cutaway",
    group: "Parametric Engineering 3D",
    name: "High-Rise 3D Cutaway (4–24F)",
    badge: "NCC 2022 Vol 1 (Australia) / NZBC C/AS2 (New Zealand)",
    steps: [
      {
        title: "Live Multi-Storey 3D Corner Cutaway",
        whatYouSee: "10-storey commercial tower (32.5 m effective height) exposing post-tensioned slabs, RC shear core, dog-leg fire stairs, HVAC/fire risers, and unitised curtain wall.",
        howItWorks: "Drag the 3D scene to orbit, drag the middle horizontal bar to resize 3D vs 2D Section F-F, or resize either side rail. Every geometry slider updates structural concrete, steel, glazing, and MEP quantities live.",
        action: { type: "navigate-discipline", discipline: "highrise", jurisdiction: "AU" },
      },
      {
        title: "Live Parametric Scaling (10 -> 16 Storeys & Section Box Z)",
        whatYouSee: "Storey count increases to 16 levels (53.5 m effective height) with 65% corner cutaway — watch GFA, RC Concrete m³, Rebar tonnage, and Lateral Drift H/xxx recalculate instantly.",
        howItWorks: "X-Ray recalculates the 3D WebGL geometry, Section Detail F-F SVG datum lines, and the full Quantity Takeoff table from a single parametric state.",
        action: { type: "engineering-control", highRiseStoreys: 16, highRiseSlice: 14, highRiseCutawayPct: 65, highRiseSprinklers: true, style: "solid", scrollTo: "stage" },
      },
      {
        title: "Fail-Closed Statutory Standards Gate (> 25 m Trigger)",
        whatYouSee: "Unchecking sprinklers on a tower > 25 m immediately triggers a red HOLD alert citing NCC 2022 Vol 1 E1.5 / AS 2118.1:2017 — impossible to miss during design review.",
        howItWorks: "Click 'Run Jev Law Review' to execute the deterministic AU/NZ law pack check at the edge. Nothing silently assumes compliance.",
        action: { type: "engineering-control", highRiseStoreys: 16, highRiseSprinklers: false, scrollTo: "standards" },
      },
      {
        title: "Switch Australia (NCC 2022) -> New Zealand (NZBC) + Synchronized 2D Section F-F",
        whatYouSee: "Restoring sprinklers and switching to NZ swaps every clause to NZBC C/AS2, NZS 4541:2020, NZS 1170.5, and CPEng PS1 / BCA triggers with zero Australian code leakage.",
        howItWorks: "Below the 3D viewport sit the live Section Detail F-F drawing, the Live Calculated Quantity Takeoff schedule, and the AU/NZ Standards Reference Gate.",
        action: { type: "engineering-control", highRiseStoreys: 10, highRiseSlice: 10, highRiseCutawayPct: 55, highRiseSprinklers: true, jurisdiction: "NZ", scrollTo: "takeoff" },
      },
    ],
  },
  {
    id: "crown-wharf",
    group: "Flagship 3D Models",
    name: "Illustrative 28F Tower Demo (Synthetic Sample)",
    badge: "DEMO ONLY · 2,180 Synthetic Meshes",
    steps: [
      {
        title: "28-Storey Illustrative Tower Demo (Synthetic Sample)",
        whatYouSee: "DEMO ONLY — Synthetic sample, not for construction or customer output. 28-storey demonstration tower reconstructed from 36 pages of synthetic structural drawings (2,180 clickable Three.js meshes), excluded from customer deliverables.",
        howItWorks: "Every slab, column, shear wall, and balcony links back to its SHA-256 verified sample drawing page and coordinate region for demonstration review.",
        action: { type: "navigate-building", buildingId: "crown-wharf", jurisdiction: "AU" },
      },
      {
        title: "Click Any Element -> Instant Synthetic Sheet Evidence",
        whatYouSee: "Selecting a slab or balcony highlights it in 3D and opens the synthetic structural drawing sheet in the right inspector with a bounding region box and demo notes.",
        howItWorks: "Engineers can inspect how geometry links back to source PDF sheets without hunting across 36 pages (DEMO ONLY — excluded from customer outputs).",
        action: { type: "building-control", wireframe: false, cutaway: false, selectCategory: "slab", scrollTo: "stage" },
      },
      {
        title: "X-Ray Wireframe & Exploded Floor Inspection",
        whatYouSee: "X-Ray edge wireframe reveals internal columns, lift-core alignment, and cantilevered balcony stacks across all 28 storeys.",
        howItWorks: "Use the toolbar to toggle Solid, Wireframe, Magic Pencil animation, Wall Cutaway, Scope magnifier, or Level filters.",
        action: { type: "building-control", wireframe: true, cutaway: false },
      },
      {
        title: "Demo Mesh Quantity Takeoff + AU/NZ Standards Check",
        whatYouSee: "In the right inspector, X-Ray computes closed-mesh concrete volumes (m³), soffit formwork (m²), estimated rebar (t), and AU/NZ reference checks from the 2,180 demo meshes (DEMO ONLY — not for construction or customer output).",
        howItWorks: "Click 'All Takeoffs' at any time to inspect the demonstration engineering CSV schedule.",
        action: { type: "building-control", wireframe: false, jurisdiction: "AU", scrollTo: "takeoff" },
      },
    ],
  },
  {
    id: "electrical-mep",
    group: "Live Calculations & Takeoffs",
    name: "Electrical & MEP Calculations",
    badge: "AS/NZS 3008.1.1:2017 (Australia) · Live",
    steps: [
      {
        title: "Pre-Populated High-Rise Electrical Schedule (MSB-01 -> DB-L25)",
        whatYouSee: "Live 3-tier tower switchboard hierarchy (MSB-01, DB-L10, DB-L25) with 6 primary circuits, explicit diversity factors, AS/NZS 3008.1.1:2017 (Australia) voltage-drop runs, and lighting illuminance checks.",
        howItWorks: "No file upload needed in demo mode — every operand cites its drawing/table reference and recalculates live when you edit any current, length, or mV/A·m figure.",
        action: { type: "navigate-worksheet", worksheet: "electrical" },
      },
      {
        title: "Live Fire Protection OH2 Sprinkler & Hydrant Check",
        whatYouSee: "High-Rise wet-riser OH2 sprinkler coverage zones (Z-L01, Z-L10, Z-L25) comparing 5.0 mm/min × 216 m² + 250 L/min hose demand (1,330 L/min) against 1,500 L/min pump supply.",
        howItWorks: "Switch between Australia (AS 2118.1:2017 / AS 2419.1:2021) and New Zealand (NZS 4541:2020 / FENZ) presets; editing any demand value flags review fingerprints immediately.",
        action: { type: "navigate-worksheet", worksheet: "fire" },
      },
      {
        title: "Structural Steel, Rebar & AS/NZS 1170.0:2002 (Australia/New Zealand) Load Combinations",
        whatYouSee: "Calculated 610UB125 / 310UC118 steel member schedule, N16/N20 bar cutting schedule, and 1.2G+1.5Q / 1.2G+Wu+0.4Q ULS load combinations.",
        howItWorks: "Every structural member length, mass/m, and load factor is auditable back to its stated reference.",
        action: { type: "navigate-worksheet", worksheet: "structural" },
      },
      {
        title: "Master Multi-Discipline Takeoff Pack (CSV & Print Ready)",
        whatYouSee: "Opens the consolidated Engineer Takeoff & Calculations Pack covering High-Rise, Electrical, Illustrative 28F Tower Demo, Structural, Civil, Roofing, Fire, Plumbing, HVAC, CAM, and FM (DEMO ONLY — excluded from customer outputs).",
        howItWorks: "Switch AU/NZ standards and click Export CSV or Print/PDF to share directly with engineers or quantity surveyors.",
        action: { type: "open-takeoff-pack", jurisdiction: "AU" },
      },
    ],
  },
  {
    id: "caroline",
    group: "Flagship 3D Models",
    name: "Caroline's Farmhouse (2F Wireframe)",
    badge: "1,176 Parts + A2.0",
    steps: [
      {
        title: "2-Storey Source-Linked Architectural Wireframe",
        whatYouSee: "1,176 reconstructed architectural parts rendered in crisp CAD X-Ray wireframe beside original elevation sheet A2.0.",
        howItWorks: "Includes fixed vector SVG axonometric export alongside live 3D orbit, cutaway, and part-level drawing provenance.",
        action: { type: "navigate-building", buildingId: "caroline", jurisdiction: "AU" },
      },
      {
        title: "Wireframe -> Solid + Wall Cutaway Interior Review",
        whatYouSee: "Switches between X-Ray edge wireframe and shaded solid architectural geometry with wall cutaway to inspect interior framing and stairs.",
        howItWorks: "Click any window, wall, or roof plane to verify its exact location on the architectural drawing sheets.",
        action: { type: "building-control", wireframe: true, cutaway: false },
      },
      {
        title: "Computed Mesh Takeoff & AU/NZ Residential Reference Check",
        whatYouSee: "Right inspector displays computed wall area (m²), true pitched roof area (m²), glazed openings, and live AU/NZ framing checks.",
        howItWorks: "All quantities are derived directly from triangle geometry — never invented placeholders.",
        action: { type: "building-control", wireframe: false, cutaway: true, scrollTo: "takeoff" },
      },
    ],
  },
  {
    id: "ruffles",
    group: "Flagship 3D Models",
    name: "Ruffles AU Residence + Solar PV",
    badge: "272 Parts · Solar",
    steps: [
      {
        title: "Australian Single-Storey Residence with Rooftop Solar PV",
        whatYouSee: "272 reconstructed residential building elements including hip roof planes, verandah posts, solar PV arrays, and elevation drawing sheet 17.",
        howItWorks: "Use the Scope magnifier, Roof Off toggle, or Wall Cutaway to inspect junctions and solar array placement.",
        action: { type: "navigate-building", buildingId: "ruffles", jurisdiction: "AU" },
      },
      {
        title: "Roof-Off Interior Cutaway + Computed Takeoff",
        whatYouSee: "Removes roof cladding to inspect internal wall layout alongside live roof m², cladding m², glazing, and Solar PV kWp takeoff.",
        howItWorks: "Every element links back to its source sheet and passes through the AU/NZ residential standards gate.",
        action: { type: "building-control", roof: false, cutaway: true, scrollTo: "takeoff" },
      },
    ],
  },
  {
    id: "roofs-3d",
    group: "Parametric Engineering 3D",
    name: "Roofs 3D & Framing (Topspan 40)",
    badge: "AS 1684.2:2021 (Australia) / NZS 3604:2011 (New Zealand)",
    steps: [
      {
        title: "Parametric 3D Unequal-Valley Roof & Truss Framing",
        whatYouSee: "Live 3D timber trusses, Topspan 40 metal battens, ridge batten, diagonal Speedbracing, cyclone tie-down straps, and Anticon blanket.",
        howItWorks: "Toggle Solid / X-Ray / Exploded views and drag pitch, overhang, or batten spacing to watch Detail B-B and the Roof Takeoff recalculate.",
        action: { type: "navigate-discipline", discipline: "roofs", jurisdiction: "AU" },
      },
      {
        title: "X-Ray Framing Inspection + Live Roof Takeoff",
        whatYouSee: "X-Ray view exposes internal rafters, birdsmouth notches, and speedbrace angles while computing true roof area, sheet count, linear battens, and crest screws.",
        howItWorks: "Live AS 4440:2004 / AS 1684.2:2021 / AS 1562.1:2018 (Australia) or NZS 3604:2011 / MRM COP (New Zealand) checks run on every edit.",
        action: { type: "engineering-control", style: "xray", scrollTo: "takeoff" },
      },
    ],
  },
  {
    id: "structural-3d",
    group: "Parametric Engineering 3D",
    name: "Structural 3D & P-Delta Frame",
    badge: "AS 4100:2020 (Australia) / NZS 3404.1:1997 (New Zealand)",
    steps: [
      {
        title: "3D Portal Frame Demo with Live 2nd-Order P-Delta Solver",
        whatYouSee: "DEMO ONLY — Synthetic sample, not for construction or customer output. 310UB40.4 (Ix strong axis, E = 200 GPa) cantilever column demo showing amplified lateral sway (δ₂), 2nd-order bending moment (M₂), Euler critical load (Pcr), and amplification ratio (B₂).",
        howItWorks: "Closed-form Euler-Bernoulli solver updates the 3D deflected shape, synchronized SFD/BMD SVG diagrams, and steel tonnage takeoff at 60 fps (reference aid only).",
        action: { type: "navigate-discipline", discipline: "structural", jurisdiction: "AU" },
      },
      {
        title: "X-Ray Deflection Check, SFD/BMD & Steel Takeoff",
        whatYouSee: "Displays Shear Force & Bending Moment diagrams, steelwork mass (kg), baseplate bolts, and AS 4100:2020 (Australia) / NZS 3404.1:1997 (New Zealand) stability checks.",
        howItWorks: "Push axial load P near Pcr to see the fail-closed buckling stability guard trigger automatically.",
        action: { type: "engineering-control", style: "xray", scrollTo: "takeoff" },
      },
    ],
  },
  {
    id: "geospatial-3d",
    group: "Parametric Engineering 3D",
    name: "Geospatial TIN + 3D LiDAR",
    badge: "GDA2020 / NZGD2000",
    steps: [
      {
        title: "4,220-Return ASPRS LiDAR + Constrained Breakline TIN",
        whatYouSee: "3D classified point cloud overlaid on a constrained TIN terrain mesh with elevation contours and cut/fill datum plane.",
        howItWorks: "Switch AU (GDA2020/AHD) vs NZ (NZGD2000/NZVD2016) to re-datum the synchronized Longitudinal Profile D-D and earthworks takeoff.",
        action: { type: "navigate-discipline", discipline: "geospatial", jurisdiction: "AU" },
      },
      {
        title: "Longitudinal Profile D-D & Prismoidal Earthworks Takeoff",
        whatYouSee: "Shows cut m³, fill m³, net haul balance, bulked cartage volume, and ICSM SP1 / LINZ Rules residual checks.",
        howItWorks: "Adjust design RL or corridor grade in the right rail to recalculate earthworks volumes immediately.",
        action: { type: "engineering-control", style: "solid", scrollTo: "takeoff" },
      },
    ],
  },
  {
    id: "civil-3d",
    group: "Parametric Engineering 3D",
    name: "Civil Retaining Wall 3D",
    badge: "AS 4678:2002 (Australia) / NZBC B1 (New Zealand)",
    steps: [
      {
        title: "X-Ray RC Cantilever Retaining Wall & Coulomb Soil Wedge",
        whatYouSee: "Live X-Ray 3D wall showing N16 tension rebar cage, footing shear key, 20 mm drainage gravel, Ø100 perforated ag-pipe, weepholes, and φ = 30° active soil wedge.",
        howItWorks: "Drag wall height or run length in the right rail to update stem/footing concrete m³, rebar kg, drainage gravel, and Section Detail A-A.",
        action: { type: "navigate-discipline", discipline: "civil", jurisdiction: "NZ" },
      },
      {
        title: "Section Detail A-A, Quantities & Statutory Consent Gate",
        whatYouSee: "Flags RPEQ review (> 1.0 m Australia) or Building Consent Authority (BCA, New Zealand) Consent & CPEng PS1/PS4 (> 1.5 m New Zealand) alongside full concrete, rebar, and drainage takeoffs.",
        howItWorks: "Also audits accessible ramp grades against AS 1428.1:2021 (AU) or NZS 4121:2001 (NZ).",
        action: { type: "engineering-control", style: "xray", scrollTo: "takeoff" },
      },
    ],
  },
  {
    id: "corridor-3d",
    group: "Parametric Engineering 3D",
    name: "Road Corridor 3D & Swept Path",
    badge: "Austroads / NZTA",
    steps: [
      {
        title: "200 m Parametric Road Corridor & Cross-Section C-C",
        whatYouSee: "3D road carriageway with asphalt wearing course, granular roadbase, subbase, kerb & channel, batter slopes, and 19 m semi-trailer swept-path check.",
        howItWorks: "Adjust road width, crossfall %, or chainage to update Section Detail C-C and full asphalt/roadbase/earthworks takeoffs.",
        action: { type: "navigate-discipline", discipline: "corridor", jurisdiction: "AU" },
      },
      {
        title: "Live Pavement Layer Takeoff & Austroads / NZTA Gate",
        whatYouSee: "Displays asphalt tonnage (t), roadbase/subbase m³, kerb length (m), subsoil drains, and drainage crossfall checks.",
        howItWorks: "Switch Australia/New Zealand in the left rail to toggle Austroads AGRD (Australia) vs Waka Kotahi NZTA / NZS 4404:2010 (New Zealand) rules.",
        action: { type: "engineering-control", style: "solid", scrollTo: "takeoff" },
      },
    ],
  },
  {
    id: "cam-3d",
    group: "Parametric Engineering 3D",
    name: "Manufacturing & CNC CAM 3D",
    badge: "Gr250 · Haas VF-2",
    steps: [
      {
        title: "3D CNC Machined Baseplate & Multi-Pass Toolpaths",
        whatYouSee: "Structural steel plate (AS/NZS 3678:2016 Gr250, Australia/New Zealand) with live helical bore, adaptive pocket radial stepover (25–75%), and Fanuc G-Code preview.",
        howItWorks: "Adjust plate dimensions, hole diameter, or radial stepover % to recalculate toolpath length, swarf volume, blank mass, and zero-collision G-code.",
        action: { type: "navigate-discipline", discipline: "cam", jurisdiction: "AU" },
      },
      {
        title: "ISO 128-3:2022 edition Drawing E-E & Fabrication Takeoff",
        whatYouSee: "Synchronized orthographic fabrication drawing E-E, G-Code audit, blank plate mass (kg), and machining cycle time (min).",
        howItWorks: "Checks toolholder clearances and ISO 2768-1:1989 / ISO 2768-2:1989 (mK edition) tolerances automatically.",
        action: { type: "engineering-control", style: "xray", scrollTo: "takeoff" },
      },
    ],
  },
  {
    id: "commercial-jwo",
    group: "Parametric Engineering 3D",
    name: "Programme EVM · Carbon · COBie FM",
    badge: "J-15 · W · O-15",
    steps: [
      {
        title: "J-15 Earned Value Management & Cashflow S-Curve",
        whatYouSee: "Live PV / EV / AC / SPI / CPI / EAC calculations plotted on a synchronized SVG S-Curve (AS 4817 / AS 4000 AU or NZS 3910 / CCA 2002 NZ).",
        howItWorks: "Adjust progress or actual cost to forecast completion variance in real time.",
        action: { type: "navigate-discipline", discipline: "commercial", commercialSub: "J", jurisdiction: "AU" },
      },
      {
        title: "W Whole-Life Carbon (EN 15978 Modules A–C vs D)",
        whatYouSee: "Embodied carbon breakdown keeping Modules A–C strictly segregated from Module D reuse credits, with IPCC AR6 2050/2090 thermal stress.",
        howItWorks: "Prevents greenwashing by flagging blended Module D totals automatically.",
        action: { type: "engineering-control", commercialSub: "W", scrollTo: "stage" },
      },
      {
        title: "O-15 COBie v2.4 Handover & Statutory Maintenance",
        whatYouSee: "Downloadable 10-tab COBie v2.4 SpreadsheetML (.xml) and CSV asset register tied to AS 1851:2012 (Australia) or New Zealand Building Act 2004 BWoF Form 12A / IQP.",
        howItWorks: "Gives facilities engineers structured asset data straight from the digital build.",
        action: { type: "engineering-control", commercialSub: "O", scrollTo: "stage" },
      },
    ],
  },
];

export interface EngineerDemoTourProps {
  defaultOpen?: boolean;
}

function initialTourIdFromUrl(): string {
  if (typeof window === "undefined") return "highrise-cutaway";
  const qs = new URLSearchParams(window.location.search);
  const b = qs.get("building");
  if (b === "crown-wharf") return "crown-wharf";
  if (b === "caroline") return "caroline";
  if (b === "ruffles") return "ruffles";
  if (qs.get("worksheet")) return "electrical-mep";
  const d = qs.get("discipline");
  if (d === "roofs") return "roofs-3d";
  if (d === "structural") return "structural-3d";
  if (d === "geospatial") return "geospatial-3d";
  if (d === "civil") return "civil-3d";
  if (d === "corridor") return "corridor-3d";
  if (d === "cam") return "cam-3d";
  if (d === "commercial") return "commercial-jwo";
  return "highrise-cutaway";
}

const DEMO_TOUR_MINIMIZED_KEY = "xray.demo-tour.minimized.v1";

export function EngineerDemoTour({ defaultOpen = true }: EngineerDemoTourProps) {
  const [minimized, setMinimized] = useState(() => {
    if (typeof window !== "undefined") {
      if (window.innerWidth <= 900) return true;
      try {
        const saved = window.localStorage.getItem(DEMO_TOUR_MINIMIZED_KEY);
        if (saved === "1") return true;
        if (saved === "0") return false;
      } catch {
        // ignore storage restrictions
      }
    }
    return !defaultOpen;
  });
  const setMinimizedPersisted = (next: boolean) => {
    setMinimized(next);
    try {
      window.localStorage.setItem(DEMO_TOUR_MINIMIZED_KEY, next ? "1" : "0");
    } catch {
      // ignore storage restrictions
    }
  };
  const [tourId, setTourId] = useState<string>(initialTourIdFromUrl);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [autoPlay, setAutoPlay] = useState<boolean>(false);

  const tour = PROJECT_DEMO_TOURS.find((t) => t.id === tourId) ?? PROJECT_DEMO_TOURS[0]!;
  const step = tour.steps[stepIndex] ?? tour.steps[0]!;

  const runStep = (nextTourId: string, nextStepIdx: number) => {
    const targetTour = PROJECT_DEMO_TOURS.find((t) => t.id === nextTourId) ?? PROJECT_DEMO_TOURS[0]!;
    const clampedIdx = Math.max(0, Math.min(targetTour.steps.length - 1, nextStepIdx));
    setTourId(targetTour.id);
    setStepIndex(clampedIdx);
    const targetStep = targetTour.steps[clampedIdx];
    if (targetStep) {
      dispatchDemoTourAction(targetStep.action);
    }
  };

  useEffect(() => {
    if (!autoPlay || minimized) return;
    const timer = window.setInterval(() => {
      const currentTourIdx = PROJECT_DEMO_TOURS.findIndex((t) => t.id === tourId);
      const currentTour = PROJECT_DEMO_TOURS[currentTourIdx] ?? PROJECT_DEMO_TOURS[0]!;
      if (stepIndex + 1 < currentTour.steps.length) {
        runStep(currentTour.id, stepIndex + 1);
      } else {
        const nextTour = PROJECT_DEMO_TOURS[(currentTourIdx + 1) % PROJECT_DEMO_TOURS.length]!;
        runStep(nextTour.id, 0);
      }
    }, 5500);
    return () => window.clearInterval(timer);
  }, [autoPlay, minimized, tourId, stepIndex]);

  if (minimized) {
    return (
      <div className="engineer-tour-pill-dock" data-engineer-demo-tour="minimized">
        <button
          type="button"
          className="engineer-tour-pill-btn"
          onClick={() => setMinimizedPersisted(false)}
          data-open-demo-tour="true"
        >
          <Compass size={15} />
          <span>Guided 3D Demo Tour ({PROJECT_DEMO_TOURS.length} Projects)</span>
        </button>
        <button
          type="button"
          className="engineer-tour-pill-btn secondary"
          onClick={() => dispatchOpenTakeoffPack()}
          data-open-takeoff-pack-btn="true"
        >
          <ClipboardList size={15} />
          <span>All Takeoffs</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      className="engineer-tour-dock"
      aria-label="Interactive Engineer Guided Demo Tour"
      data-engineer-demo-tour="open"
      data-active-tour-id={tour.id}
      data-active-tour-step={stepIndex + 1}
    >
      <div className="engineer-tour-top">
        <div className="engineer-tour-brand">
          <Sparkles size={14} />
          <span>HOW X-RAY WORKS · INTERACTIVE TOUR</span>
        </div>
        <div className="engineer-tour-top-controls">
          <button
            type="button"
            className="engineer-tour-mini-btn"
            onClick={() => dispatchOpenTakeoffPack()}
            data-open-takeoff-pack-btn="true"
            title="View and export all calculated quantities across all disciplines"
          >
            <ClipboardList size={13} /> All Takeoffs
          </button>
          <button
            type="button"
            className={`engineer-tour-mini-btn ${autoPlay ? "active" : ""}`}
            onClick={() => setAutoPlay((v) => !v)}
            data-tour-autoplay="true"
            aria-pressed={autoPlay}
            title="Auto-advance through every 3D project and calculation"
          >
            {autoPlay ? <Pause size={13} /> : <Play size={13} />}
            {autoPlay ? "Pause" : "Auto-Tour"}
          </button>
          <button
            type="button"
            className="engineer-tour-icon-btn"
            aria-label="Minimize guided tour"
            onClick={() => {
              setAutoPlay(false);
              setMinimizedPersisted(true);
            }}
          >
            <Minimize2 size={14} />
          </button>
        </div>
      </div>

      <div className="engineer-tour-picker-row">
        <label className="engineer-tour-select-label">
          <span>Project Tour</span>
          <select
            aria-label="Choose 3D project demo tour"
            data-demo-tour-select="true"
            value={tour.id}
            onChange={(e) => {
              setAutoPlay(false);
              runStep(e.target.value, 0);
            }}
          >
            {(["Flagship 3D Models", "Parametric Engineering 3D", "Live Calculations & Takeoffs"] as const).map((grp) => (
              <optgroup key={grp} label={grp}>
                {PROJECT_DEMO_TOURS.filter((t) => t.group === grp).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} — {item.badge}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <span className="engineer-tour-step-badge">
          Step {stepIndex + 1} / {tour.steps.length}
        </span>
      </div>

      <div className="engineer-tour-content">
        <h3>{step.title}</h3>
        <p className="engineer-tour-see">
          <strong>What you&apos;re seeing:</strong> {step.whatYouSee}
        </p>
        <p className="engineer-tour-how">
          <strong>How it works:</strong> {step.howItWorks}
        </p>
      </div>

      <div className="engineer-tour-footer">
        <div className="engineer-tour-dots" role="tablist" aria-label="Tour steps">
          {tour.steps.map((s, idx) => (
            <button
              key={s.title}
              type="button"
              role="tab"
              aria-selected={idx === stepIndex}
              aria-label={`Step ${idx + 1}: ${s.title}`}
              className={`engineer-tour-dot ${idx === stepIndex ? "active" : ""}`}
              onClick={() => {
                setAutoPlay(false);
                runStep(tour.id, idx);
              }}
            />
          ))}
        </div>
        <div className="engineer-tour-nav">
          <button
            type="button"
            className="engineer-tour-nav-btn"
            disabled={stepIndex === 0}
            data-tour-prev="true"
            onClick={() => {
              setAutoPlay(false);
              runStep(tour.id, stepIndex - 1);
            }}
          >
            <ChevronLeft size={14} /> Prev
          </button>
          {stepIndex + 1 < tour.steps.length ? (
            <button
              type="button"
              className="engineer-tour-nav-btn primary"
              data-tour-next="true"
              onClick={() => {
                setAutoPlay(false);
                runStep(tour.id, stepIndex + 1);
              }}
            >
              Next Step <ChevronRight size={14} />
            </button>
          ) : (
            <button
              type="button"
              className="engineer-tour-nav-btn primary"
              data-tour-next-project="true"
              onClick={() => {
                setAutoPlay(false);
                const idx = PROJECT_DEMO_TOURS.findIndex((t) => t.id === tour.id);
                const next = PROJECT_DEMO_TOURS[(idx + 1) % PROJECT_DEMO_TOURS.length]!;
                runStep(next.id, 0);
              }}
            >
              Next Project <ChevronRight size={14} />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
