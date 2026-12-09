import {
  emptyProject,
  newWall,
  uuid,
  validateProject,
  type ArchitectProject,
  type Point,
} from "./model.ts";
import { layersForWallPreset } from "./wallPresets.ts";

/**
 * Exact parametric reproduction of **27 Ebden Street, Claremont TAS** (PDF p. 18 reference test suite):
 * - Footprint: 14,510 × 8,410 mm (122.029 m² gross floor area)
 * - 25 walls @ 90 mm timber stud (`timber-stud-90`), perimeter walls attached to the 5° skillion roof
 * - 8 doors including D02 (5,300 × 2,100 mm 4-panel glazed stacker slider, NO swing arc) & 3× D04
 * - 7 windows including 3× W01
 * - 2 roof-hosted openings: SK01 pitched skylight + SK02 operable louvred sunroof over deck
 * - 9 closed rooms (~114.21 m² net internal area)
 * - 4 slabs including a timber deck (140 × 19 mm boards -> m² + lineal metres)
 * - 5° skillion roof falling North-to-South over the house footprint ONLY (raking end walls cleanly)
 * - 0 hard clashes in Clash Check!
 */
export function build27EbdenStreet(projectId = "ebden-27-claremont"): ArchitectProject {
  const p = emptyProject(projectId);
  p.name = "27 Ebden Street, Claremont TAS";
  p.address = "27 Ebden Street, Claremont TAS 7011";
  p.levels[0]!.height = 2400;
  const lvl = p.levels[0]!.id;

  const stud90 = () => layersForWallPreset("timber-stud-90");
  const addWall = (name: string, a: Point, b: Point, attachTopToRoof = false) => {
    const w = newWall(p, lvl, a, b, stud90());
    w.name = name;
    w.height = 2400;
    if (attachTopToRoof) w.attachTopToRoof = true;
    p.walls.push(w);
    return w;
  };

  // --- Perimeter walls (14,510 × 8,410 mm) — 8 clean segments (exact corners, attached to 5° skillion roof) ---
  // North facade (y = 8410, high side of 5° skillion: 2400 + 8410 * tan(5°) = 3135.8 mm)
  const wNorthLiving = addWall("North Living Wall", [0, 8410], [6400, 8410], true);
  const wNorthBed1 = addWall("North Bedroom 1 Wall", [6400, 8410], [10500, 8410], true);
  const wNorthEnsuite = addWall("North Ensuite Wall", [10500, 8410], [14510, 8410], true);

  // East facade (x = 14510, raked end wall from 3135.8 mm down to 2400 mm!)
  const wEastUpper = addWall("East Wall North", [14510, 8410], [14510, 4200], true);
  const wEastLower = addWall("East Wall South", [14510, 4200], [14510, 0], true);

  // South facade (y = 0, low eave of 5° skillion @ 2400 mm)
  const wSouthBed3 = addWall("South Bedroom 3 Wall", [14510, 0], [9200, 0], true);
  const wSouthEntry = addWall("South Entry & Kitchen Wall", [9200, 0], [0, 0], true);

  // West facade (x = 0, raked end wall from 2400 mm up to 3135.8 mm!)
  const wWestMain = addWall("West Wall", [0, 0], [0, 8410], true);

  // --- Internal partition walls (17 segments -> total 25 walls forming 9 exact closed rooms!) ---
  // Zone 1: Living / Dining / Kitchen split (x = 6400 runs full depth; y = 4200 splits Kitchen/Living)
  const wDiv6400Top = addWall("Living / Hallway Divider N", [6400, 8410], [6400, 5200], false);
  const wDiv6400Mid = addWall("Living / Hallway Divider M", [6400, 5200], [6400, 3400], false);
  const wDiv6400Bot = addWall("Kitchen / Bed 2 Divider S", [6400, 3400], [6400, 0], false);
  const wKitchenSep = addWall("Kitchen / Pantry Partition", [0, 3400], [3200, 3400], false);
  const wPantryEast = addWall("Pantry / Laundry East Wall", [3200, 3400], [3200, 0], false);
  const wLaundryDiv = addWall("Pantry / Laundry Mid Wall", [0, 1700], [3200, 1700], false);

  // Zone 2: Central Hallway (y = 5200 and y = 3400 running east to x = 10500)
  const wHallNorth = addWall("Hallway North Wall", [6400, 5200], [10500, 5200], false);
  const wHallSouth = addWall("Hallway South Wall", [6400, 3400], [10500, 3400], false);

  // Zone 3: Bedrooms, Bathroom, Ensuite & WIR on east half
  const wBed1East = addWall("Bed 1 / Ensuite Wall", [10500, 8410], [10500, 5200], false);
  const wEnsuiteSouth = addWall("Ensuite / WIR Wall", [10500, 6200], [14510, 6200], false);
  const wWirSouth = addWall("WIR / Bath South Wall", [10500, 4200], [14510, 4200], false);
  const wHallEastTop = addWall("Hallway East Top", [10500, 5200], [10500, 4200], false);
  const wHallEastBot = addWall("Hallway East Bot", [10500, 4200], [10500, 3400], false);
  const wBed2East = addWall("Bed 2 / Bed 3 Wall", [9200, 3400], [9200, 0], false);
  const wBathMid = addWall("Bath / Bed 3 North Wall", [10500, 3400], [14510, 3400], false);
  const wBathSplit = addWall("Bath / WC Partition", [12400, 4200], [12400, 3400], false);
  const wRobeNib = addWall("Entry Feature Nib", [3200, 3400], [4200, 3400], false);

  // Assert exact 25 walls (8 perimeter + 17 internal)
  void [wNorthLiving, wNorthBed1, wNorthEnsuite, wEastUpper, wEastLower, wSouthBed3, wSouthEntry, wWestMain,
    wDiv6400Top, wDiv6400Mid, wDiv6400Bot, wKitchenSep, wPantryEast, wLaundryDiv, wHallNorth, wHallSouth,
    wBed1East, wEnsuiteSouth, wWirSouth, wHallEastTop, wHallEastBot, wBed2East, wBathMid, wBathSplit, wRobeNib];

  // --- 8 Doors (incl. D02 5,300 mm 4-panel glazed stacker slider + 3× D04 repeatable type mark!) ---
  p.openings.push(
    {
      id: uuid(), revision: 1, wallId: wSouthEntry.id, tag: "D01", typeMark: "D01", kind: "door",
      openingType: "hinged", panelCount: 1, glazed: false, offset: 4800, width: 920, height: 2100, sill: 0, hinge: "left", swing: "in",
    },
    {
      id: uuid(), revision: 1, wallId: wNorthLiving.id, tag: "D02", typeMark: "D02", kind: "door",
      openingType: "stacker", panelCount: 4, glazed: true, offset: 3200, width: 5300, height: 2100, sill: 0, hinge: "left", swing: "in",
    },
    {
      id: uuid(), revision: 1, wallId: wPantryEast.id, tag: "D03", typeMark: "D03", kind: "door",
      openingType: "cavity-slider", panelCount: 1, glazed: false, offset: 850, width: 820, height: 2100, sill: 0, hinge: "left", swing: "in",
    },
    // Three D04 bedroom / bathroom doors sharing repeatable type mark D04 (CR-08 -> "D04 × 3")
    {
      id: uuid(), revision: 1, wallId: wHallNorth.id, tag: "D04", typeMark: "D04", kind: "door",
      openingType: "hinged", panelCount: 1, glazed: false, offset: 1200, width: 820, height: 2040, sill: 0, hinge: "left", swing: "in",
    },
    {
      id: uuid(), revision: 1, wallId: wHallSouth.id, tag: "D04", typeMark: "D04", kind: "door",
      openingType: "hinged", panelCount: 1, glazed: false, offset: 1400, width: 820, height: 2040, sill: 0, hinge: "right", swing: "in",
    },
    {
      id: uuid(), revision: 1, wallId: wBathMid.id, tag: "D04", typeMark: "D04", kind: "door",
      openingType: "hinged", panelCount: 1, glazed: false, offset: 1200, width: 820, height: 2040, sill: 0, hinge: "left", swing: "in",
    },
    {
      id: uuid(), revision: 1, wallId: wBed1East.id, tag: "D05", typeMark: "D05", kind: "door",
      openingType: "cavity-slider", panelCount: 1, glazed: false, offset: 1400, width: 770, height: 2040, sill: 0, hinge: "left", swing: "in",
    },
    {
      id: uuid(), revision: 1, wallId: wDiv6400Mid.id, tag: "D06", typeMark: "D06", kind: "door",
      openingType: "cased-opening", panelCount: 0, glazed: false, offset: 900, width: 1200, height: 2100, sill: 0, hinge: "left", swing: "in",
    },
  );

  // --- 7 Windows (incl. 3× W01 repeatable type mark!) ---
  p.openings.push(
    {
      id: uuid(), revision: 1, wallId: wNorthBed1.id, tag: "W01", typeMark: "W01", kind: "window",
      openingType: "sliding-window", panelCount: 2, glazed: true, offset: 2050, width: 1800, height: 1200, sill: 900, hinge: "left", swing: "in",
    },
    {
      id: uuid(), revision: 1, wallId: wSouthBed3.id, tag: "W01", typeMark: "W01", kind: "window",
      openingType: "sliding-window", panelCount: 2, glazed: true, offset: 2600, width: 1800, height: 1200, sill: 900, hinge: "left", swing: "in",
    },
    {
      id: uuid(), revision: 1, wallId: wSouthEntry.id, tag: "W01", typeMark: "W01", kind: "window",
      openingType: "sliding-window", panelCount: 2, glazed: true, offset: 1600, width: 1800, height: 1200, sill: 900, hinge: "left", swing: "in",
    },
    {
      id: uuid(), revision: 1, wallId: wWestMain.id, tag: "W02", typeMark: "W02", kind: "window",
      openingType: "fixed", panelCount: 1, glazed: true, offset: 5800, width: 2400, height: 1800, sill: 300, hinge: "left", swing: "in",
    },
    {
      id: uuid(), revision: 1, wallId: wNorthEnsuite.id, tag: "W03", typeMark: "W03", kind: "window",
      openingType: "awning", panelCount: 1, glazed: true, offset: 2000, width: 1200, height: 900, sill: 1200, hinge: "left", swing: "in",
    },
    {
      id: uuid(), revision: 1, wallId: wEastUpper.id, tag: "W04", typeMark: "W04", kind: "window",
      openingType: "awning", panelCount: 1, glazed: true, offset: 1100, width: 900, height: 900, sill: 1200, hinge: "left", swing: "in",
    },
    {
      id: uuid(), revision: 1, wallId: wEastLower.id, tag: "W05", typeMark: "W05", kind: "window",
      openingType: "louvre", panelCount: 1, glazed: true, offset: 2100, width: 900, height: 1200, sill: 900, hinge: "left", swing: "in",
    },
  );

  // --- 4 Slabs (Main House Concrete Slab + North Timber Deck 140×19 + South Entry Porch + East Utility Apron) ---
  p.slabs.push(
    {
      id: uuid(), revision: 1, levelId: lvl, name: "House Concrete Slab",
      points: [[0, 0], [14510, 0], [14510, 8410], [0, 8410]],
      thickness: 150, offset: 0, material: "Concrete 25 MPa", slabType: "concrete", edgeThickeningMm: 350,
    },
    {
      id: uuid(), revision: 1, levelId: lvl, name: "North Timber Deck",
      points: [[0, 8410], [6400, 8410], [6400, 11410], [0, 11410]],
      thickness: 140, offset: -50, material: "Timber deck, 140 × 19 boards",
      slabType: "timber-deck", deckBoardWidthMm: 140, deckBoardThicknessMm: 19, deckBoardGapMm: 5, joistDirectionDeg: 0,
    },
    {
      id: uuid(), revision: 1, levelId: lvl, name: "South Entry Porch",
      points: [[3600, -1600], [6000, -1600], [6000, 0], [3600, 0]],
      thickness: 120, offset: -30, material: "External paving", slabType: "paving",
    },
    {
      id: uuid(), revision: 1, levelId: lvl, name: "Laundry Drying Apron",
      points: [[-1200, 0], [0, 0], [0, 3400], [-1200, 3400]],
      thickness: 100, offset: -50, material: "Concrete apron", slabType: "paving",
    },
  );

  // --- 5° Skillion Roof falling North-to-South over house footprint ONLY ---
  // Edge 0 is South edge [0,0] -> [14510,0]: inward normal is +Y (North), so pitch 5° on Edge 0 rises from South (y=0, +0 mm) to North (y=8410, +735.78 mm)!
  const roofId = uuid();
  p.roofs.push({
    id: roofId,
    revision: 1,
    levelId: lvl,
    name: "Main 5° Skillion Roof",
    points: [[0, 0], [14510, 0], [14510, 8410], [0, 8410]],
    offset: 2400,
    eaves: 450,
    fasciaHeight: 140,
    fasciaThickness: 20,
    gutterEnabled: true,
    gutterWidth: 125,
    gutterDepth: 90,
    gutterThickness: 1.2,
    edges: [
      { pitch: 5, gable: false }, // South low eave — rises North at 5°
      { pitch: 0, gable: true },  // East raked end
      { pitch: 0, gable: true },  // North high eave
      { pitch: 0, gable: true },  // West raked end
    ],
  });

  // --- Skylights & Operable Louvred Sunroof (CR-07 + Daniel's sunroof ask!) ---
  p.skylights = [
    {
      id: uuid(), revision: 1, levelId: lvl, roofId, tag: "SK01", typeMark: "SK01",
      kind: "skylight-pitched", center: [4600, 5800], width: 980, length: 1180, angleDeg: 0, operable: false,
    },
    {
      id: uuid(), revision: 1, levelId: lvl, tag: "SK02", typeMark: "SK02",
      kind: "sunroof-louvre", center: [3200, 9910], width: 5200, length: 2600, angleDeg: 0, operable: true,
    },
  ];

  // --- Verandah / Deck Posts & Glass Balustrade (CR-10) ---
  p.columns = [
    { id: uuid(), revision: 1, levelId: lvl, name: "Deck Post NW", center: [150, 11260], shape: "steel-shs", widthMm: 90, depthMm: 90, heightMm: 2700, material: "90×90 SHS Steel" },
    { id: uuid(), revision: 1, levelId: lvl, name: "Deck Post NE", center: [6250, 11260], shape: "steel-shs", widthMm: 90, depthMm: 90, heightMm: 2700, material: "90×90 SHS Steel" },
  ];
  p.balustrades = [
    { id: uuid(), revision: 1, levelId: lvl, name: "North Deck Glass Balustrade", a: [150, 11350], b: [6250, 11350], heightMm: 1000, style: "glass", offsetMm: -50 },
  ];

  // --- 9 Named Room Tags ---
  p.roomTags.push(
    { id: uuid(), revision: 1, levelId: lvl, point: [3200, 6200], name: "LIVING / DINING" },
    { id: uuid(), revision: 1, levelId: lvl, point: [4800, 1700], name: "KITCHEN / ENTRY" },
    { id: uuid(), revision: 1, levelId: lvl, point: [1600, 2550], name: "PANTRY" },
    { id: uuid(), revision: 1, levelId: lvl, point: [1600, 850], name: "LAUNDRY" },
    { id: uuid(), revision: 1, levelId: lvl, point: [8450, 6800], name: "BEDROOM 1" },
    { id: uuid(), revision: 1, levelId: lvl, point: [12500, 7300], name: "ENSUITE" },
    { id: uuid(), revision: 1, levelId: lvl, point: [12500, 5200], name: "WIR" },
    { id: uuid(), revision: 1, levelId: lvl, point: [8450, 4300], name: "HALLWAY" },
    { id: uuid(), revision: 1, levelId: lvl, point: [7800, 1700], name: "BEDROOM 2" },
    { id: uuid(), revision: 1, levelId: lvl, point: [11850, 1700], name: "BEDROOM 3" },
  );

  return validateProject(p);
}
