import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateElectricalForm,
  createEmptyElectricalAssignment,
  createEmptyElectricalBoard,
  createEmptyElectricalFixtureType,
  createEmptyElectricalRoom,
  createEmptyElectricalForm,
  createEmptyElectricalLoad,
  createEmptyElectricalVoltageRun,
  electricalFormSchema,
  evaluateElectricalForm,
  type ElectricalForm,
} from "./electricalForm.ts";

const ref = "Synthetic cable table, revision A";
const op = (value: string, sourceReference = ref) => ({ value, sourceReference });
const voltageRun = (over: Partial<ReturnType<typeof createEmptyElectricalVoltageRun>> = {}) => ({
  circuitId: "C1", nominalVoltageV: op("230"), loadCurrentA: op("20"), routeLengthM: op("50"), cableMvPerAmpM: op("4"), maxDropPercent: op("5"), ...over,
});
const form = (over: Partial<ElectricalForm> = {}): ElectricalForm => ({ ...createEmptyElectricalForm(), voltageRuns: [], ...over });

test("an empty worksheet reports nothing at all, not a zero", () => {
  const result = calculateElectricalForm(createEmptyElectricalForm());
  assert.deepEqual(result, { voltageDrop: null, loadSchedule: null, boardSchedule: null, lighting: null });
});

test("a blank row is skipped, a half-filled row is an error naming the row and the field", () => {
  assert.equal(calculateElectricalForm(form({ voltageRuns: [createEmptyElectricalVoltageRun()] })).voltageDrop, null);
  assert.throws(() => calculateElectricalForm(form({ voltageRuns: [voltageRun({ routeLengthM: op("") })] })), /Voltage drop run 1 route length: enter the value\./);
});

test("blank load, board and way rows are skipped in every section, not reported", () => {
  const blank = form({ loads: [createEmptyElectricalLoad()], boards: [createEmptyElectricalBoard()], assignments: [createEmptyElectricalAssignment()] });
  assert.deepEqual(calculateElectricalForm(blank), { voltageDrop: null, loadSchedule: null, boardSchedule: null, lighting: null });
  // A row with anything in it is no longer blank, so it is validated.
  assert.throws(() => calculateElectricalForm(form({ loads: [{ ...createEmptyElectricalLoad(), circuitId: "C1" }] })), /Load 1 board: enter the identifier./);
  assert.throws(() => calculateElectricalForm(form({ boards: [{ ...createEmptyElectricalBoard(), boardId: "DB-1" }] })), /Board 1 total ways:/);
});

test("a value with no source reference is refused rather than calculated", () => {
  assert.throws(() => calculateElectricalForm(form({ voltageRuns: [voltageRun({ cableMvPerAmpM: op("4", "") })] })), /cable mV\/A\.m: enter the source reference/);
});

test("the voltage drop worksheet reports the drop in volts and percent against the entered limit", () => {
  const result = calculateElectricalForm(form({ voltageRuns: [voltageRun()] }));
  assert.equal(result.voltageDrop!.runs[0].dropV, 4);
  assert.equal(result.voltageDrop!.runs[0].withinSuppliedLimit, true);
  assert.equal(result.voltageDrop!.status, "draft-unverified");
});

test("zero, negative, signed and non-decimal values are refused in plain words", () => {
  for (const bad of ["0", "-5", "+5", "1e3", "abc", "5,5"]) {
    assert.throws(() => calculateElectricalForm(form({ voltageRuns: [voltageRun({ loadCurrentA: op(bad) })] })), /Voltage drop run 1 load current:/, `value "${bad}" should be refused`);
  }
});

test("a blank diversity factor leaves demand unknown, never zero; a reference with no value is refused", () => {
  const loads = [
    { ...createEmptyElectricalLoad(), circuitId: "C1", boardId: "DB-1", connectedKw: op("10"), diversityFactor: op("0.5") },
    { ...createEmptyElectricalLoad(), circuitId: "C2", boardId: "DB-1", connectedKw: op("4"), diversityFactor: op("", "") },
  ];
  const result = calculateElectricalForm(form({ loads }));
  assert.equal(result.loadSchedule!.boards[0].connectedKw, 14);
  assert.equal(result.loadSchedule!.boards[0].demandKw, null);
  assert.equal(result.loadSchedule!.demandKw, null);
  const halfFilled = [{ ...loads[0], diversityFactor: op("", "Designer basis") }];
  assert.throws(() => calculateElectricalForm(form({ loads: halfFilled })), /Load 1 diversity factor: enter the value for this reference/);
});

test("a diversity factor above 1 is refused by the engine and reported as one plain sentence by the screen helper", () => {
  const loads = [{ ...createEmptyElectricalLoad(), circuitId: "C1", boardId: "DB-1", connectedKw: op("10"), diversityFactor: op("1.5") }];
  const evaluated = evaluateElectricalForm(form({ loads }));
  assert.equal(evaluated.result, null);
  assert.match(evaluated.error, /\S/);
  assert.ok(!evaluated.error.includes("{"), "no raw JSON in the message");
});

test("the board schedule reports spare ways and flags a way used twice; ways must be whole numbers", () => {
  const boards = [{ ...createEmptyElectricalBoard(), boardId: "DB-1", totalWays: "6", sourceReference: ref }];
  const assignments = [
    { ...createEmptyElectricalAssignment(), boardId: "DB-1", circuitId: "C1", wayNumber: "1" },
    { ...createEmptyElectricalAssignment(), boardId: "DB-1", circuitId: "C2", wayNumber: "1" },
  ];
  const result = calculateElectricalForm(form({ boards, assignments }));
  assert.equal(result.boardSchedule!.boards[0].spareWays, 5);
  assert.deepEqual(result.boardSchedule!.issues.map((issue) => issue.kind), ["way-used-twice"]);
  for (const bad of ["1.5", "-1", "0", "x", ""]) {
    assert.throws(() => calculateElectricalForm(form({ boards, assignments: [{ ...assignments[0], wayNumber: bad }] })), /Way 1 number:/, `way "${bad}" should be refused`);
  }
  assert.throws(() => calculateElectricalForm(form({ boards: [{ ...boards[0], totalWays: "6.5" }] })), /Board 1 total ways:/);
});

test("listing circuit ways with no board is refused, and a board needs its source reference", () => {
  assert.throws(() => calculateElectricalForm(form({ assignments: [{ ...createEmptyElectricalAssignment(), boardId: "DB-1", circuitId: "C1", wayNumber: "1" }] })), /enter at least one board/);
  assert.throws(() => calculateElectricalForm(form({ boards: [{ ...createEmptyElectricalBoard(), boardId: "DB-1", totalWays: "6", sourceReference: "" }] })), /Board 1: enter the source reference/);
});

test("the stored form schema is strict: extra keys and numbers in place of text are refused", () => {
  assert.throws(() => electricalFormSchema.parse({ ...createEmptyElectricalForm(), extra: 1 }));
  assert.throws(() => electricalFormSchema.parse({ ...createEmptyElectricalForm(), voltageRuns: [{ ...voltageRun(), loadCurrentA: { value: 20, sourceReference: ref } }] }));
  assert.doesNotThrow(() => electricalFormSchema.parse(createEmptyElectricalForm()));
});

test("the screen helper never throws and returns the same result as the calculation", () => {
  const good = evaluateElectricalForm(form({ voltageRuns: [voltageRun()] }));
  assert.equal(good.error, "");
  assert.equal(good.result!.voltageDrop!.runs[0].dropV, 4);
  const bad = evaluateElectricalForm(form({ voltageRuns: [voltageRun({ circuitId: "" })] }));
  assert.equal(bad.result, null);
  assert.match(bad.error, /Voltage drop run 1 circuit: enter the identifier\./);
});

test("calculating does not change the form it is given", () => {
  const given = form({ voltageRuns: [voltageRun()] });
  const snapshot = JSON.stringify(given);
  calculateElectricalForm(given);
  assert.equal(JSON.stringify(given), snapshot);
});

const fixtureType = (over = {}) => ({ ...createEmptyElectricalFixtureType(), fixtureTypeId: "LED-A", luminousFluxLm: op("4000", "Synthetic fixture data sheet"), ...over });
const room = (over = {}) => ({
  ...createEmptyElectricalRoom(), roomId: "R1", areaM2: op("20", "Synthetic room schedule"), targetLux: op("300", "Synthetic design brief"),
  fixtureTypeId: "LED-A", fixtureCount: "4", utilisationFactor: op("0.6", "Synthetic design basis"), maintenanceFactor: op("0.8", "Synthetic design basis"), ...over,
});

test("the lighting section reports the average against the target, with the target carried in the result", () => {
  const result = calculateElectricalForm(form({ fixtureTypes: [fixtureType()], rooms: [room()] }));
  assert.equal(result.lighting!.rooms[0].averageLux, 384);
  assert.equal(result.lighting!.rooms[0].targetLux, 300);
  assert.equal(result.lighting!.rooms[0].meetsTarget, true);
  assert.equal(result.lighting!.status, "draft-unverified");
});

test("a blank factor leaves the lighting average unknown, never assumed to be 1; a reference with no value is refused", () => {
  const blank = calculateElectricalForm(form({ fixtureTypes: [fixtureType()], rooms: [room({ utilisationFactor: op("", "") })] }));
  assert.equal(blank.lighting!.rooms[0].averageLux, null);
  assert.equal(blank.lighting!.rooms[0].meetsTarget, null);
  assert.throws(() => calculateElectricalForm(form({ fixtureTypes: [fixtureType()], rooms: [room({ maintenanceFactor: op("", "Designer basis") })] })), /Room 1 maintenance factor: enter the value for this reference/);
});

test("zero fixtures is a real answer (0 lux, below target), not an error and not blank", () => {
  const result = calculateElectricalForm(form({ fixtureTypes: [fixtureType()], rooms: [room({ fixtureCount: "0" })] }));
  assert.equal(result.lighting!.rooms[0].averageLux, 0);
  assert.equal(result.lighting!.rooms[0].meetsTarget, false);
});

test("lighting inputs that are wrong are refused in plain words naming the room and the field", () => {
  const cases: Array<[Record<string, unknown>, RegExp]> = [
    [{ areaM2: op("20.005", "Synthetic") }, /Room 1 area \(m2\): enter at most 2 decimal places\./],
    [{ areaM2: op("0", "Synthetic") }, /Room 1 area \(m2\): enter a value greater than zero\./],
    [{ targetLux: op("300.5", "Synthetic") }, /Room 1 target \(lux\): enter a whole number, no decimals\./],
    [{ utilisationFactor: op("1.2", "Synthetic") }, /Room 1 utilisation factor: enter a value between 0 and 1./],
    [{ maintenanceFactor: op("0.8005", "Synthetic") }, /Room 1 maintenance factor: enter at most 3 decimal places./],
    [{ fixtureCount: "" }, /Room 1 number of fixtures: enter a whole number, 0 or more./],
    [{ fixtureCount: "1.5" }, /Room 1 number of fixtures: enter a whole number, no decimals or signs./],
    [{ fixtureCount: "-1" }, /Room 1 number of fixtures: enter a whole number, no decimals or signs./],
    [{ areaM2: op("20", "") }, /Room 1 area \(m2\): enter the source reference/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateElectricalForm(form({ fixtureTypes: [fixtureType()], rooms: [room(over)] })), message);
  assert.throws(() => calculateElectricalForm(form({ fixtureTypes: [fixtureType({ luminousFluxLm: op("4000.5", "Synthetic") })], rooms: [room()] })), /Fixture type 1 light output \(lumens\): enter a whole number, no decimals\./);
});

test("rooms need fixture types and fixture types need rooms; blank lighting rows are skipped", () => {
  assert.throws(() => calculateElectricalForm(form({ rooms: [room()] })), /Lighting: enter at least one fixture type before listing rooms./);
  assert.throws(() => calculateElectricalForm(form({ fixtureTypes: [fixtureType()] })), /Lighting: enter at least one room./);
  const blank = calculateElectricalForm(form({ fixtureTypes: [createEmptyElectricalFixtureType()], rooms: [createEmptyElectricalRoom()] }));
  assert.equal(blank.lighting, null);
});

test("a draft saved before the lighting sections existed still opens, with those sections empty", () => {
  const { fixtureTypes, rooms, ...old } = createEmptyElectricalForm();
  void fixtureTypes; void rooms;
  const parsed = electricalFormSchema.parse(old);
  assert.deepEqual(parsed.fixtureTypes, []);
  assert.deepEqual(parsed.rooms, []);
  assert.deepEqual(calculateElectricalForm(old), { voltageDrop: null, loadSchedule: null, boardSchedule: null, lighting: null });
});
