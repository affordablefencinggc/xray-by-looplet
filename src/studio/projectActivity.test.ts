import test from "node:test";
import assert from "node:assert/strict";
import {
  createProjectActivityGate,
  ProjectActivityBusyError,
  withProjectActivity,
  withProjectLifecycleLock,
} from "./projectActivity.ts";

test("project activity gate counts overlapping work and releases idempotently", () => {
  const gate = createProjectActivityGate();
  const first = gate.beginActivity();
  const second = gate.beginActivity();
  assert.equal(gate.activeCount(), 2);
  assert.equal(gate.beginSwitch(), null);

  first?.();
  first?.();
  assert.equal(gate.activeCount(), 1);
  assert.equal(gate.beginSwitch(), null);

  second?.();
  assert.equal(gate.activeCount(), 0);
  const releaseSwitch = gate.beginSwitch();
  assert.equal(gate.switching(), true);
  assert.equal(gate.beginActivity(), null);
  assert.equal(gate.beginSwitch(), null);
  releaseSwitch?.();
  releaseSwitch?.();
  assert.equal(gate.switching(), false);
  assert.ok(gate.beginActivity());
});

test("assistant/file activity holds the shared project lifecycle boundary", async () => {
  let finishActivity!: () => void;
  let activityStarted!: () => void;
  const started = new Promise<void>((resolve) => { activityStarted = resolve; });
  const activity = withProjectActivity(async () => {
    activityStarted();
    await new Promise<void>((resolve) => { finishActivity = resolve; });
  });
  await started;

  await assert.rejects(
    withProjectLifecycleLock(async () => { throw new Error("must not enter project switch"); }),
    ProjectActivityBusyError,
  );

  finishActivity();
  await activity;
  await withProjectLifecycleLock(async () => "switch allowed after activity settles");
});

test("nested assistant send leases keep the outer activity until both scopes settle", async () => {
  const observed: number[] = [];
  await withProjectActivity(async () => {
    observed.push(1);
    await withProjectActivity(async () => { observed.push(2); });
    observed.push(3);
  });
  assert.deepEqual(observed, [1, 2, 3]);
});

test("a switch reservation refuses new activity and releases after failure", async () => {
  let finishSwitch!: () => void;
  let switchStarted!: () => void;
  const started = new Promise<void>((resolve) => { switchStarted = resolve; });
  const switching = withProjectLifecycleLock(async () => {
    switchStarted();
    await new Promise<void>((resolve) => { finishSwitch = resolve; });
    throw new Error("synthetic switch failure");
  });
  await started;

  await assert.rejects(withProjectActivity(async () => "must not enter activity"), ProjectActivityBusyError);
  finishSwitch();
  await assert.rejects(switching, /synthetic switch failure/);
  assert.equal(await withProjectActivity(async () => "activity allowed after rollback"), "activity allowed after rollback");
});

test("failed activity releases its reservation", async () => {
  await assert.rejects(withProjectActivity(async () => { throw new Error("synthetic activity failure"); }), /synthetic activity failure/);
  await withProjectLifecycleLock(async () => "switch allowed after activity failure");
});
