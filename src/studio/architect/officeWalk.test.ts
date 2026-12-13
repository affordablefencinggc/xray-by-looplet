import test from "node:test";
import assert from "node:assert/strict";
import {
  OFFICE_DOOR,
  createMeetingDoor,
  isNearOfficeDoor,
  isOfficeWalkable,
  locations,
  resolveWalkStep,
} from "./officeWalk.ts";

test("all four office walkthrough presets are walkable with the door closed or open", () => {
  for (const [name, [x, z]] of Object.entries(locations)) {
    assert.equal(isOfficeWalkable(x, z, false, false), true, `${name} should be walkable when door is closed`);
    assert.equal(isOfficeWalkable(x, z, false, true), true, `${name} should be walkable when door is open`);
  }
});

test("free-roam collision blocks furniture and walls while opening wide aisles and all sides of the boardroom", () => {
  // Perimeter walls and riser
  assert.equal(isOfficeWalkable(0.2, 4.0, false, true), false);
  assert.equal(isOfficeWalkable(11.8, 4.0, false, true), false);
  assert.equal(isOfficeWalkable(3.2, 3.0, false, true), false);
  // Furniture solids: workstation bank, sofa, boardroom table, fixed glass partition
  assert.equal(isOfficeWalkable(4.0, 2.0, false, true), false);
  assert.equal(isOfficeWalkable(9.2, 6.0, false, true), false);
  assert.equal(isOfficeWalkable(9.84, 3.04, false, true), false);
  assert.equal(isOfficeWalkable(8.21, 2.5, false, true), false);
  // Open aisles: central 1 m aisle, east corridor, and all 4 sides around boardroom table
  assert.equal(isOfficeWalkable(4.0, 3.95, false, false), true);
  assert.equal(isOfficeWalkable(7.2, 4.72, false, false), true);
  assert.equal(isOfficeWalkable(8.65, 3.04, false, true), true); // west of table
  assert.equal(isOfficeWalkable(11.15, 3.04, false, true), true); // east of table
  assert.equal(isOfficeWalkable(9.84, 1.6, false, true), true); // north of table
  assert.equal(isOfficeWalkable(9.84, 5.05, false, true), true); // south of table
});

test("meeting room glass door blocks movement when closed and lets you walk straight through when open", () => {
  // Start just outside the door on the corridor side (x = 7.75, z = 4.72), facing East (yaw = +pi/2)
  let xClosed = 7.75;
  let zClosed: number = OFFICE_DOOR.centerZ;
  for (let i = 0; i < 12; i++) {
    [xClosed, zClosed] = resolveWalkStep(xClosed, zClosed, Math.PI / 2, 0.12, 0, false, false);
  }
  assert.ok(xClosed < 8.0, `closed door must block crossing x=8.21, stopped at x=${xClosed.toFixed(3)}`);

  // Open the door and walk the exact same path — passes straight through into the meeting room
  let xOpen = 7.75;
  let zOpen: number = OFFICE_DOOR.centerZ;
  for (let i = 0; i < 12; i++) {
    [xOpen, zOpen] = resolveWalkStep(xOpen, zOpen, Math.PI / 2, 0.12, 0, false, true);
  }
  assert.ok(xOpen > 8.6, `open door must let the camera walk into the meeting room, reached x=${xOpen.toFixed(3)}`);
});

test("WASD movement signs: W forward (-Z), S back (+Z), A left (-X), D right (+X) when facing North (yaw = 0)", () => {
  const startX = 7.2,
    startZ = 4.5;
  const [wx, wz] = resolveWalkStep(startX, startZ, 0, 0.2, 0, false, false);
  assert.ok(Math.abs(wx - startX) < 1e-6 && wz < startZ - 0.19, "W moves forward (-Z)");
  const [sx, sz] = resolveWalkStep(startX, startZ, 0, -0.2, 0, false, false);
  assert.ok(Math.abs(sx - startX) < 1e-6 && sz > startZ + 0.19, "S moves backward (+Z)");
  const [ax, az] = resolveWalkStep(startX, startZ, 0, 0, -0.2, false, false);
  assert.ok(ax < startX - 0.19 && Math.abs(az - startZ) < 1e-6, "A strafes left (-X)");
  const [dx, dz] = resolveWalkStep(startX, startZ, 0, 0, 0.2, false, false);
  assert.ok(dx > startX + 0.19 && Math.abs(dz - startZ) < 1e-6, "D strafes right (+X)");
});

test("door proximity and hinged glass door geometry match the partition opening", () => {
  assert.equal(isNearOfficeDoor(locations.Studio[0], locations.Studio[1]), true);
  assert.equal(isNearOfficeDoor(locations.Meeting[0], locations.Meeting[1]), true);
  assert.equal(isNearOfficeDoor(locations.Desks[0], locations.Desks[1]), false);

  const door = createMeetingDoor();
  assert.equal(door.name, "meeting-room-door");
  assert.equal(door.position.x, OFFICE_DOOR.hingeX);
  assert.equal(door.position.z, OFFICE_DOOR.hingeZ);
  assert.ok(door.children.length >= 10, "door has glass pane, privacy band, stiles, rails, and brass pull handles");
});
