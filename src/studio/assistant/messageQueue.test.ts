import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DOUBLE_ENTER_WINDOW_MS,
  decideComposerEnter,
  dequeueProjectPrompt,
  enqueuePrompt,
  removeQueuedPrompt,
} from "./messageQueue.ts";

describe("Live Assistant message queue & double-Enter interrupt", () => {
  it("sends immediately when idle and queues on first Enter when busy", () => {
    const idle = decideComposerEnter({
      busy: false,
      draft: "Draw a 12m x 8m house",
      queuedForProject: [],
      now: 1000,
      lastEnterAt: 0,
    });
    assert.equal(idle.action, "send-now");
    assert.equal(idle.promptText, "Draw a 12m x 8m house");

    const busyFirst = decideComposerEnter({
      busy: true,
      draft: "Add a front porch",
      queuedForProject: [],
      now: 2000,
      lastEnterAt: 0,
    });
    assert.equal(busyFirst.action, "enqueue");
    assert.equal(busyFirst.promptText, "Add a front porch");
    assert.equal(busyFirst.nextLastEnterAt, 2000);
  });

  it("triggers interrupt-and-send on double Enter within 600 ms", () => {
    const queued = enqueuePrompt([], "proj-a", "Stop and check roof pitch", 2000, "q-1");
    const doubleEnter = decideComposerEnter({
      busy: true,
      draft: "",
      queuedForProject: queued,
      now: 2000 + DOUBLE_ENTER_WINDOW_MS - 100,
      lastEnterAt: 2000,
    });
    assert.equal(doubleEnter.action, "interrupt-and-send");
    assert.equal(doubleEnter.promptText, "Stop and check roof pitch");

    const tooSlow = decideComposerEnter({
      busy: true,
      draft: "",
      queuedForProject: queued,
      now: 2000 + DOUBLE_ENTER_WINDOW_MS + 250,
      lastEnterAt: 2000,
    });
    assert.equal(tooSlow.action, "noop");
  });

  it("preserves FIFO ordering per project and supports removal", () => {
    let q = enqueuePrompt([], "proj-a", "First A", 1, "a1");
    q = enqueuePrompt(q, "proj-b", "First B", 2, "b1");
    q = enqueuePrompt(q, "proj-a", "Second A", 3, "a2");

    const popped = dequeueProjectPrompt(q, "proj-a");
    assert.equal(popped.next?.id, "a1");
    assert.deepEqual(
      popped.remaining.map((item) => item.id),
      ["b1", "a2"],
    );

    const afterRemove = removeQueuedPrompt(popped.remaining, "a2");
    assert.deepEqual(
      afterRemove.map((item) => item.id),
      ["b1"],
    );
  });
});
