import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  BILLABLE_IDLE_STOP_MS,
  BILLABLE_PROOF_INTERVAL_MS,
  DEFAULT_BILLABLE_SETTINGS,
  buildBillableCsv,
  computeElapsedMs,
  formatBillableDuration,
  useBillableHours,
} from "./billableHoursStore.ts";

describe("Billable Hours engine", () => {
  beforeEach(() => {
    useBillableHours.setState({
      settings: { ...DEFAULT_BILLABLE_SETTINGS },
      activeTimers: {},
      logs: [],
    });
  });

  it("auto-starts on first activity, pauses/resumes accurately, and stops after 15 minutes of inactivity without billing idle time", () => {
    const store = useBillableHours.getState();
    const t0 = 1_700_000_000_000;

    // Auto-start on first user action
    store.recordActivity("proj-1", "11 Nangana St", t0);
    assert.equal(useBillableHours.getState().activeTimers["proj-1"]?.status, "running");

    // Work for 5 minutes, pause for 2 minutes, resume and work 3 more minutes (= 8 min active)
    store.recordActivity("proj-1", "11 Nangana St", t0 + 5 * 60_000);
    store.pauseTimer("proj-1", t0 + 5 * 60_000);
    store.resumeTimer("proj-1", t0 + 7 * 60_000);
    store.recordActivity("proj-1", "11 Nangana St", t0 + 10 * 60_000);

    const active = useBillableHours.getState().activeTimers["proj-1"]!;
    assert.equal(computeElapsedMs(active, t0 + 10 * 60_000), 8 * 60_000);
    assert.equal(formatBillableDuration(computeElapsedMs(active, t0 + 10 * 60_000)), "00:08:00");

    // 15 minutes of inactivity triggers idle-timeout and trims end time back to lastActivityAt (t0 + 10m)
    const stopped = store.tickMaintenance(t0 + 10 * 60_000 + BILLABLE_IDLE_STOP_MS);
    assert.equal(stopped.length, 1);
    assert.equal(stopped[0]!.endReason, "idle-timeout");
    assert.equal(stopped[0]!.durationSec, 8 * 60);
    assert.equal(stopped[0]!.pausedSec, 2 * 60);
    assert.equal(useBillableHours.getState().activeTimers["proj-1"], undefined);
    assert.equal(useBillableHours.getState().logs.length, 1);
  });

  it("supports concurrent duplicate/multi-project billing in Autopilot mode without stopping sibling projects", () => {
    const store = useBillableHours.getState();
    const t0 = 1_700_000_000_000;

    store.startTimer("proj-a", "Tower Block A", "autopilot", t0);
    store.startTimer("proj-b", "Tower Block A (Copy)", "autopilot", t0 + 10_000);

    const timers = useBillableHours.getState().activeTimers;
    assert.equal(timers["proj-a"]?.status, "running");
    assert.equal(timers["proj-b"]?.status, "running");

    // Autopilot timers do NOT auto-stop on 15m human inactivity
    const stopped = store.tickMaintenance(t0 + BILLABLE_IDLE_STOP_MS + 60_000);
    assert.equal(stopped.length, 0);
    assert.equal(useBillableHours.getState().activeTimers["proj-a"]?.status, "running");
    assert.equal(useBillableHours.getState().activeTimers["proj-b"]?.status, "running");

    // Stopping each saves separate per-project logs
    store.stopTimer("proj-a", "manual-stop", t0 + 3600_000);
    store.stopTimer("proj-b", "manual-stop", t0 + 1810_000);
    const logs = useBillableHours.getState().logs;
    assert.equal(logs.length, 2);
    assert.equal(logs.find((l) => l.projectId === "proj-a")?.durationSec, 3600);
    assert.equal(logs.find((l) => l.projectId === "proj-b")?.durationSec, 1800);
  });

  it("fires 20-minute embedded proof screenshot callback and exports formula-safe CSV", () => {
    const store = useBillableHours.getState();
    const t0 = 1_700_000_000_000;

    store.startTimer("proj-x", "=EVIL_FORMULA", "autopilot", t0);
    const dueProjects: string[] = [];
    store.tickMaintenance(t0 + BILLABLE_PROOF_INTERVAL_MS, (pid) => {
      dueProjects.push(pid);
      store.attachProofShot(
        pid,
        {
          id: "proof-1",
          capturedAt: new Date(t0 + BILLABLE_PROOF_INTERVAL_MS).toISOString(),
          pane: "sketch",
          mimeType: "image/jpeg",
          dataUrl: "data:image/jpeg;base64,/9j/4AAQ",
          sha256: "a".repeat(64),
        },
        t0 + BILLABLE_PROOF_INTERVAL_MS,
      );
    });

    assert.deepEqual(dueProjects, ["proj-x"]);
    const saved = store.stopTimer("proj-x", "manual-stop", t0 + BILLABLE_PROOF_INTERVAL_MS + 60_000);
    assert.equal(saved?.proofShots.length, 1);

    const csv = buildBillableCsv(useBillableHours.getState().logs);
    assert.match(csv, /'=EVIL_FORMULA/);
    assert.match(csv, /Proof Screenshots/);
  });
});
