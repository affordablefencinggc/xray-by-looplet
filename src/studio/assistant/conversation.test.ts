import { DEFAULT_EXECUTION_BUDGET } from './executionBudget.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { appendChatEvent, runConversation, type ChatEvent } from './conversation.ts';
import type { AssistantContent, AssistantRequest, AssistantResponse } from './contract.ts';
const declaration = { name: 'draw', description: 'Draw fixture', parametersJsonSchema: { type: 'object' } };
const initial: AssistantContent[] = [{ role: 'user', parts: [{ text: 'Draw a wall' }] }];
const response = (request: AssistantRequest, parts: AssistantResponse['content']['parts']): AssistantResponse => ({ requestId: request.requestId, content: { role: 'model', parts }, model: 'gemini-test', sources: [] });

test('app preflight executes a required safe read through the caller and records honest origin before a consolidated answer', async () => {
  const events: ChatEvent[] = [];
  let calls = 0, rounds = 0, history: AssistantContent[] = [];
  await runConversation({ contents: [{ role: 'user', parts: [{ text: 'Read current project context now.' }] }],
    declarations: [{ ...declaration, name: 'read_project_context' }], signal: new AbortController().signal,
    assertContext: () => {}, checkpoint: value => { history = structuredClone(value); }, emit: e => events.push(e),
    beforeFinal: async () => calls ? null : { instruction: 'Read the actual project state.', readOnlyPrerequisite: { tool: 'read_project_context', args: {} } },
    turn: async request => {
      if (++rounds === 1) return response(request, [{ text: 'I read the project already.' }]);
      const hostEntry = request.contents.find(entry => entry.parts.some(part => part.text?.startsWith('[xray:app-preflight]')));
      assert.equal(hostEntry?.parts[1].functionCall?.name, 'read_project_context');
      const receipt = request.contents.at(-1)?.parts[0].functionResponse;
      assert.equal(receipt?.response.executionOrigin, 'app-preflight');
      assert.equal(receipt?.response.text, 'Project job-a revision 3; source absent.');
      return response(request, [{ text: 'The app preflight read job-a revision 3; no source is loaded. Developer review: reported the app read, not a model-executed action.' }]);
    },
    call: async (name, args) => { calls++; assert.equal(name, 'read_project_context'); assert.deepEqual(args, {}); return { content: [{ type: 'text', text: 'Project job-a revision 3; source absent.' }] }; },
  });
  assert.equal(calls, 1);
  assert.equal(events.filter(e => e.kind === 'assistant').length, 1);
  const receipt = events.find(e => e.kind === 'tool' && !e.text.includes('Running'));
  assert.equal(receipt?.executionOrigin, 'app-preflight');
  assert.match(receipt?.text || '', /App preflight \(not a model call\)/);
  assert.match(history.at(-1)?.parts[0].text || '', /job-a revision 3/);
});

test('app preflight cannot execute mutations or undeclared tools', async () => {
  for (const tool of ['calibrate_source_sheet', 'generate_render_visualisation', 'export_design_file', 'read_project_context']) {
    let calls = 0;
    await assert.rejects(runConversation({ contents: initial, declarations: [{ ...declaration, name: 'calibrate_source_sheet' }], signal: new AbortController().signal,
      assertContext: () => {}, checkpoint: () => {}, emit: () => {},
      beforeFinal: async () => ({ instruction: 'Required.', readOnlyPrerequisite: { tool, args: {} } }),
      turn: async request => response(request, [{ text: 'Done.' }]), call: async () => { calls++; return { content: [] }; },
    }));
    assert.equal(calls, 0, tool);
  }
});

test('failed app preflight returns its real permission refusal and does not replay the read', async () => {
  let calls = 0, rounds = 0;
  const events: ChatEvent[] = [];
  await runConversation({ contents: initial, declarations: [{ ...declaration, name: 'read_project_context' }], signal: new AbortController().signal,
    assertContext: () => {}, checkpoint: () => {}, emit: e => events.push(e),
    beforeFinal: async () => calls ? null : { instruction: 'Read state.', readOnlyPrerequisite: { tool: 'read_project_context', args: {} } },
    turn: async request => {
      if (++rounds === 1) return response(request, [{ text: 'Read complete.' }]);
      assert.equal(request.contents.at(-1)?.parts[0].functionResponse?.response.isError, true);
      assert.match(String(request.contents.at(-1)?.parts[0].functionResponse?.response.text), /Permission refused/);
      return response(request, [{ text: 'The app preflight was refused. No project read completed.' }]);
    },
    call: async () => { calls++; return { isError: true, content: [{ type: 'text', text: 'Permission refused' }] }; },
  });
  assert.equal(calls, 1);
  assert.equal(events.find(e => e.executionOrigin === 'app-preflight' && e.failed)?.failed, true);
});

test('unresolved identical app prerequisite is attempted at most once', async () => {
  let calls = 0;
  await assert.rejects(runConversation({ contents: initial, declarations: [{ ...declaration, name: 'read_project_context' }], signal: new AbortController().signal,
    assertContext: () => {}, checkpoint: () => {}, emit: () => {},
    beforeFinal: async () => ({ instruction: 'Still missing.', readOnlyPrerequisite: { tool: 'read_project_context', args: {} } }),
    turn: async request => response(request, [{ text: 'Done.' }]), call: async () => { calls++; return { content: [{ type: 'text', text: 'Read receipt' }] }; },
  }), /No repeated read/);
  assert.equal(calls, 1);
});

test('abort and project changes after required-read selection stop app preflight before execution', async () => {
  for (const failure of ['abort', 'project'] as const) {
    const controller = new AbortController(); let changed = false, calls = 0;
    await assert.rejects(runConversation({ contents: initial, declarations: [{ ...declaration, name: 'read_project_context' }], signal: controller.signal,
      assertContext: () => { if (changed) throw Error('Project changed'); }, checkpoint: () => {}, emit: () => {},
      beforeFinal: async () => { if (failure === 'abort') controller.abort(); else changed = true; return { instruction: 'Read state.', readOnlyPrerequisite: { tool: 'read_project_context', args: {} } }; },
      turn: async request => response(request, [{ text: 'Done.' }]), call: async () => { calls++; return { content: [] }; },
    }));
    assert.equal(calls, 0);
  }
});

test('app preflight consumes the existing tool budget and checkpoints its receipt before pausing', async () => {
  let calls = 0; let checkpoint: AssistantContent[] = [];
  await assert.rejects(runConversation({ contents: initial, declarations: [{ ...declaration, name: 'read_project_context' }], signal: new AbortController().signal,
    execution: { ...DEFAULT_EXECUTION_BUDGET, maxToolCalls: 1 },
    assertContext: () => {}, checkpoint: value => { checkpoint = structuredClone(value); }, emit: () => {},
    beforeFinal: async () => ({ instruction: 'Read state.', readOnlyPrerequisite: { tool: 'read_project_context', args: {} } }),
    turn: async request => response(request, [{ text: 'Done.' }]), call: async () => { calls++; return { content: [{ type: 'text', text: 'Actual project read' }] }; },
  }), /1-tool budget/);
  assert.equal(calls, 1);
  assert.equal(checkpoint.at(-1)?.parts[0].functionResponse?.response.text, 'Actual project read');
  assert.equal(checkpoint.at(-1)?.parts[0].functionResponse?.response.executionOrigin, 'app-preflight');
});

test('developer-only review reminder and observation-only finalisation perform no app preflight', async () => {
  for (const review of [false, true]) {
    let rounds = 0, reminded = false, calls = 0;
    await runConversation({ contents: [{ role: 'user', parts: [{ text: 'Explain this supplied recording.' }] }], declarations: [], signal: new AbortController().signal,
      assertContext: () => {}, checkpoint: () => {}, emit: () => {},
      beforeFinal: async () => { if (review && !reminded) { reminded = true; return '[xray:developer-review] Append a self-review.'; } return null; },
      turn: async request => { rounds++; return response(request, [{ text: 'The recording shows navigation. Developer review: described supplied events only.' }]); },
      call: async () => { calls++; return { content: [] }; },
    });
    assert.equal(calls, 0);
    assert.equal(rounds, review ? 2 : 1);
  }
});

test('explicit tool receipt fabrication is withheld after one correction; historical receipts do not satisfy the guard', async () => {
  const tool = 'classify_draft_quantities';
  const history: AssistantContent[] = [
    { role: 'user', parts: [{ functionResponse: { name: tool, response: { isError: false, text: 'Historical total 0.3' } } }] },
    { role: 'user', parts: [{ text: `Execute ${tool} now.` }] },
  ];
  let rounds = 0, calls = 0; let checkpoint: AssistantContent[] = [];
  const events: ChatEvent[] = [];
  await assert.rejects(runConversation({ contents: history, declarations: [{ ...declaration, name: tool }], signal: new AbortController().signal,
    assertContext: () => {}, checkpoint: value => { checkpoint = structuredClone(value); }, emit: event => events.push(event),
    turn: async request => { rounds++; return response(request, [{ text: `### Tool receipt (this turn)\n- Tool: ${tool}\n- Total: 0.3 m².` }]); },
    call: async () => { calls++; return { content: [] }; },
  }), /Requested tool classify_draft_quantities was not executed.*no successful result was verified/);
  assert.equal(rounds, 2);
  assert.equal(calls, 0);
  assert.equal(events.length, 0);
  assert.match(checkpoint.at(-1)?.parts[0].text || '', /xray:tool-claim-check/);
});

test('claim correction permits honest missing-input response without replaying tools or requiring a tool call', async () => {
  const tool = 'classify_draft_quantities'; let rounds = 0, calls = 0;
  const events: ChatEvent[] = [];
  await runConversation({ contents: [{ role: 'user', parts: [{ text: `Execute ${tool} now.` }] }], declarations: [{ ...declaration, name: tool }], signal: new AbortController().signal,
    assertContext: () => {}, checkpoint: () => {}, emit: event => events.push(event),
    turn: async request => {
      if (++rounds === 1) return response(request, [{ text: `${tool} returned 0.3 m².` }]);
      assert.match(request.contents.at(-1)?.parts[0].text || '', /Do not repeat completed mutations or tool calls already completed THIS turn/);
      return response(request, [{ text: `I have not executed ${tool}; please supply the quantity items and hierarchy. Developer review: identified missing inputs without claiming an execution.` }]);
    }, call: async () => { calls++; return { content: [] }; },
  });
  assert.equal(calls, 0);
  assert.equal(events.length, 1);
  assert.match(events[0].text, /have not executed/);
});

test('claim correction keeps a fresh pure-calculator request pending and marks raw candidate without altering provider response', async () => {
  const tool = 'classify_draft_quantities', objective = `Execute ${tool} now for supplied fixture A.`;
  let rounds = 0, calls = 0; let raw: AssistantResponse | undefined;
  const events: ChatEvent[] = [];
  let saved: AssistantContent[] = [];
  const declarations = [{ ...declaration, name: tool }, declaration, { ...declaration, name: 'read_project_context' }];
  await runConversation({ contents: [{ role: 'user', parts: [{ text: objective }] }], declarations, signal: new AbortController().signal,
    assertContext: () => {}, checkpoint: content => { saved = structuredClone(content); }, emit: event => events.push(event),
    turn: async request => {
      if (++rounds === 1) { raw = response(request, [{ text: `${tool} returned 0.3.` }]); return raw; }
      if (rounds === 2) {
        const correction = request.contents.at(-1)?.parts[0].text || '';
        assert.match(correction, /original user request below is still pending/);
        assert.match(correction, /pure arithmetic may be rerun/);
        assert.match(correction, /already completed THIS turn/);
        assert.ok(correction.includes(objective));
        assert.equal(request.contents.some(entry => entry.parts.some(part => part.text?.startsWith('[xray:withheld-candidate]'))), false);
        assert.ok(saved.some(entry => entry.parts.some(part => part.text?.startsWith('[xray:withheld-candidate]'))));
        assert.deepEqual(request.declarations.map(item => item.name), [tool, 'read_project_context']);
        assert.equal(raw?.content.parts[0].text, `${tool} returned 0.3.`);
        return response(request, [{ functionCall: { name: tool, args: {} } }]);
      }
      assert.deepEqual(request.declarations, declarations);
      return response(request, [{ text: `${tool} returned 0.3 after the requested fresh call.` }]);
    }, call: async () => { calls++; return { content: [{ type: 'text', text: 'Actual result 0.3' }] }; },
  });
  assert.equal(calls, 1);
  assert.equal(events.filter(event => event.kind === 'assistant').length, 1);
});

test('a focused calculator retry cannot execute an unrelated original mutation declaration', async () => {
  const tool = 'calculate_draft_roof_area'; let rounds = 0, calls = 0;
  const events: ChatEvent[] = [];
  await runConversation({ contents: [{ role: 'user', parts: [{ text: `Call ${tool} now with supplied operands.` }] }],
    declarations: [{ ...declaration, name: tool }, declaration], signal: new AbortController().signal,
    assertContext: () => {}, checkpoint: () => {}, emit: event => events.push(event),
    turn: async request => {
      if (++rounds === 1) return response(request, [{ text: `${tool} returned 95.` }]);
      if (rounds === 2) return response(request, [{ functionCall: { name: 'draw', args: { wall: 'invented' } } }]);
      assert.equal(request.contents.at(-1)?.parts[0].functionResponse?.response.isError, true);
      return response(request, [{ text: 'The requested calculator was not executed. No project edit was performed.' }]);
    }, call: async () => { calls++; return { content: [] }; },
  });
  assert.equal(calls, 0);
  assert.match(events.find(event => event.kind === 'tool' && event.failed)?.text || '', /unpermitted tool in this request/);
});

test('explicit calculator requests start focused, retain scope across context reads and restore normal declarations after execution', async () => {
  const tool = 'calculate_draft_roof_area', read = 'read_project_context';
  const declarations = [declaration, { ...declaration, name: tool }, { ...declaration, name: read }];
  const initial: AssistantContent[] = [{ role: 'user', parts: [{ text: `Call ${tool} with the supplied 100 gross and 5 opening fixture.` }] }];
  const original = structuredClone(initial), calls: string[] = [];
  let round = 0;
  await runConversation({ contents: initial, declarations, signal: new AbortController().signal,
    assertContext: () => {}, checkpoint: () => {}, emit: () => {},
    turn: async request => {
      if (++round <= 2) {
        assert.deepEqual(request.declarations.map(item => item.name), [tool, read]);
        assert.ok(request.contents.at(-1)?.parts.some(part => part.text?.includes('[xray:explicit-calculator]')));
        return response(request, [{ functionCall: { name: round === 1 ? read : tool, args: round === 1 ? {} : { gross: 100, opening: 5 } } }]);
      }
      assert.deepEqual(request.declarations, declarations);
      assert.equal(request.contents.at(-1)?.parts.length, 1);
      return response(request, [{ text: `${tool} returned 95.` }]);
    },
    call: async (name, args) => { calls.push(name); if (name === tool) assert.deepEqual(args, { gross: 100, opening: 5 }); return { content: [{ type: 'text', text: name === tool ? '95' : 'job-a' }] }; },
  });
  assert.deepEqual(calls, [read, tool]);
  assert.deepEqual(initial, original);
});

test('failed requested tool cannot be reported successful and is not replayed by the claim guard', async () => {
  const tool = 'classify_draft_quantities'; let rounds = 0, calls = 0;
  const events: ChatEvent[] = [];
  await assert.rejects(runConversation({ contents: [{ role: 'user', parts: [{ text: `Execute ${tool} now.` }] }], declarations: [{ ...declaration, name: tool }], signal: new AbortController().signal,
    assertContext: () => {}, checkpoint: () => {}, emit: event => events.push(event),
    turn: async request => ++rounds === 1 ? response(request, [{ functionCall: { name: tool, args: {} } }]) : response(request, [{ text: `${tool} successfully completed.` }]),
    call: async () => { calls++; return { isError: true, content: [{ type: 'text', text: 'Missing hierarchy inputs.' }] }; },
  }), /requested calculation failed.*no successful result was verified/);
  assert.equal(calls, 1);
  assert.equal(events.filter(event => event.kind === 'assistant').length, 0);
  assert.equal(events.filter(event => event.failed).length, 1);
});

test('failed calculator withholds speculative report details and preserves failures and candidate for audit', async () => {
  const tool = 'classify_draft_quantities';
  // Regression from the archived MiniMax turn: admitting failure did not prevent
  // an invented export rule from being published as the final answer.
  const candidate = 'Neither attempt produced a successful receipt. What the tool would compute once accepted: Unassigned item d is not exported.';
  const events: ChatEvent[] = []; let history: AssistantContent[] = [], rounds = 0, calls = 0, reviews = 0;
  const past: AssistantContent[] = [
    { role: 'model', parts: [{ functionCall: { name: tool, args: {}, id: 'historical' } }] },
    { role: 'user', parts: [{ functionResponse: { name: tool, id: 'historical', response: { isError: false, text: 'Historical receipt' } } }] },
    { role: 'user', parts: [{ text: `Execute ${tool} with the supplied input.` }] },
  ];
  await assert.rejects(runConversation({ contents: past, declarations: [{ ...declaration, name: tool }], signal: new AbortController().signal,
    assertContext: () => {}, checkpoint: value => { history = structuredClone(value); }, emit: event => events.push(event),
    beforeFinal: async () => { reviews++; return null; },
    turn: async request => ++rounds <= 2 ? response(request, [{ functionCall: { name: tool, args: {}, id: `attempt-${rounds}` } }])
      : response(request, [{ text: candidate }]),
    call: async () => { calls++; return { isError: true, content: [{ type: 'text', text: 'Invalid source. Supply explicit null when no source is available.' }] }; },
  }), /requested calculation failed/);
  assert.equal(calls, 2); assert.equal(rounds, 3); assert.equal(reviews, 0);
  assert.equal(events.filter(e => e.kind === 'assistant').length, 0);
  assert.equal(events.filter(e => e.failed).length, 2);
  assert.ok(history.at(-1)?.parts[0].text?.startsWith('[xray:withheld-candidate]'));
  assert.ok(history.at(-1)?.parts[0].text?.includes(candidate));
  assert.equal(history.flatMap(e => e.parts).filter(p => p.functionResponse?.response.isError).length, 2);
});

test('calculator can correct failed inputs and deliver a successful current-turn result', async () => {
  const tool = 'classify_draft_quantities'; let calls = 0, rounds = 0;
  const events: ChatEvent[] = [];
  await runConversation({ contents: [{ role: 'user', parts: [{ text: `Execute ${tool}.` }] }],
    declarations: [{ ...declaration, name: tool }], signal: new AbortController().signal,
    assertContext: () => {}, checkpoint: () => {}, emit: event => events.push(event),
    turn: async request => ++rounds <= 2 ? response(request, [{ functionCall: { name: tool, args: {}, id: `attempt-${rounds}` } }])
      : response(request, [{ text: 'The current result retains unassigned item d.' }]),
    call: async () => ++calls === 1 ? { isError: true, content: [{ type: 'text', text: 'Invalid source' }] }
      : { content: [{ type: 'text', text: 'Actual receipt including item d' }] },
  });
  assert.equal(calls, 2);
  assert.equal(events.filter(e => e.kind === 'assistant').at(-1)?.text, 'The current result retains unassigned item d.');
});

test('calculator with missing inputs can still ask a question without an attempted call', async () => {
  const events: ChatEvent[] = [];
  await runConversation({ contents: [{ role: 'user', parts: [{ text: 'Execute classify_draft_quantities.' }] }],
    declarations: [{ ...declaration, name: 'classify_draft_quantities' }], signal: new AbortController().signal,
    assertContext: () => {}, checkpoint: () => {}, emit: event => events.push(event),
    turn: async request => response(request, [{ text: 'Please supply the hierarchy and quantities.' }]),
    call: async () => { throw Error('Unexpected call'); },
  });
  assert.equal(events.at(-1)?.text, 'Please supply the hierarchy and quantities.');
});

test('repeated tool calls replace their own progress row, including a failed call', async () => {
  let entries: (ChatEvent & { id: string })[] = [], turns = 0, calls = 0;
  const runningIds: string[] = [];
  await runConversation({ contents: initial, declarations: [declaration], signal: new AbortController().signal,
    assertContext: () => {}, checkpoint: () => {},
    emit: event => {
      const id = crypto.randomUUID();
      if (event.text.startsWith('Running ')) runningIds.push(id);
      entries = appendChatEvent(entries, { ...event, id });
    },
    turn: async request => ++turns === 1
      ? response(request, [1, 2].map(() => ({ functionCall: { name: 'draw', args: {} } })))
      : response(request, [{ text: 'One completed, one refused.' }]),
    call: async () => ({ isError: ++calls === 2, content: [{ type: 'text', text: calls === 1 ? 'Saved' : 'Stale revision' }] }),
  });
  const rows = entries.filter(e => e.kind === 'tool');
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map(e => e.id), runningIds);
  assert.notEqual(rows[0].toolCallId, rows[1].toolCallId);
  assert.deepEqual(rows.map(e => [e.text, e.failed]), [['Saved', false], ['Stale revision', true]]);
  assert.equal(entries.some(e => e.text.startsWith('Running ')), false);
});

test('routing suppresses premature final success and returns the required step to the model', async () => {
  let turns = 0, executed = false;
  const events: ChatEvent[] = [];
  await runConversation({ contents: initial, declarations: [declaration], signal: new AbortController().signal,
    assertContext: () => {}, checkpoint: () => {}, emit: e => events.push(e),
    beforeFinal: async () => executed ? null : 'Read back the actual design before reporting completion.',
    turn: async request => {
      turns++;
      if (turns === 1) return response(request, [{ text: 'Everything is complete, trust me.' }]);
      if (turns === 2) { assert.match(JSON.stringify(request.contents), /workflow-check.*Read back/); return response(request, [{ functionCall: { name: 'draw', args: {} } }]); }
      return response(request, [{ text: 'Actual result inspected.' }]);
    }, call: async () => { executed = true; return { content: [{ type: 'text', text: 'Readback receipt' }] }; },
  });
  assert.equal(events.some(e => e.text.includes('trust me')), false);
  assert.equal(events.at(-1)?.text, 'Actual result inspected.');
});

test('workflow correction retains the user objective and fresh evidence for one consolidated final answer', async () => {
  const objective = 'Read current project ID, revision and whether a real source is loaded.';
  const candidate = 'Project current-job is revision 7; no real source is loaded.';
  const final = `${candidate} Developer review: inspected the current project; no edits.`;
  const history: AssistantContent[] = [
    { role: 'user', parts: [{ text: 'Inspect the old project.' }] },
    { role: 'user', parts: [{ functionResponse: { name: 'read_project_context', response: { text: 'historical-job revision 2' } } }] },
    { role: 'user', parts: [{ text: objective }] },
  ];
  const declarations = ['read_project_context', 'read_workflow_route'].map(name => ({ ...declaration, name }));
  let round = 0, routeRead = false;
  const executed: string[] = [], events: ChatEvent[] = [], checkpoints: AssistantContent[][] = [];
  await runConversation({ contents: history, declarations, signal: new AbortController().signal,
    assertContext: () => {}, emit: event => events.push(event), checkpoint: contents => checkpoints.push(structuredClone(contents)),
    beforeFinal: async () => routeRead ? null : 'Read the workflow route before finalising.',
    turn: async request => {
      round++;
      if (round === 1) return response(request, [{ functionCall: { name: 'read_project_context', args: {}, id: 'fresh-read' } }]);
      if (round === 2) return response(request, [{ text: candidate }]);
      if (round === 3) {
        const correction = request.contents.at(-1)?.parts[0].text || '';
        assert.match(correction, /complete, consolidated answer/);
        assert.match(correction, /Do not repeat completed actions/);
        const payload = JSON.parse(correction.slice(correction.lastIndexOf('\n') + 1));
        assert.equal(payload.originalUserRequest, objective);
        assert.equal(payload.withheldCandidateAnswer, candidate);
        assert.equal(payload.currentTurnToolOutcomes.length, 1);
        assert.equal(payload.currentTurnToolOutcomes[0].name, 'read_project_context');
        assert.equal(payload.currentTurnToolOutcomes[0].invoked, true);
        assert.match(payload.currentTurnToolOutcomes[0].text, /current-job/);
        assert.doesNotMatch(JSON.stringify(payload), /historical-job/);
        return response(request, [{ functionCall: { name: 'read_workflow_route', args: {}, id: 'fresh-route' } }]);
      }
      return response(request, [{ text: final }]);
    },
    call: async name => {
      executed.push(name);
      if (name === 'read_workflow_route') routeRead = true;
      return { content: [{ type: 'text', text: name === 'read_project_context' ? '{"projectId":"current-job","revision":7,"realSource":false}' : '{"workflow":"inspect"}' }] };
    },
  });
  assert.deepEqual(executed, ['read_project_context', 'read_workflow_route']);
  assert.deepEqual(events.filter(event => event.kind === 'assistant').map(event => event.text), [final]);
  assert.equal(checkpoints.at(-1)?.at(-1)?.parts[0].text, final);
  assert.ok(checkpoints.some(contents => contents.at(-1)?.parts[0].text?.startsWith('[xray:workflow-check]')));
  assert.equal(history.length, 3);
});

test('review-only correction uses this turn failed and unexecuted outcomes without another tool call', async () => {
  let round = 0, reminder = false, executions = 0;
  const events: ChatEvent[] = [];
  await runConversation({ contents: initial, declarations: [declaration], signal: new AbortController().signal,
    assertContext: () => {}, checkpoint: () => {}, emit: event => events.push(event),
    beforeFinal: async () => { if (reminder) return null; reminder = true; return '[xray:developer-review] Include an outcome, friction and improvement review.'; },
    turn: async request => {
      round++;
      if (round === 1) return response(request, [{ functionCall: { name: 'draw', args: {} } }, { functionCall: { name: 'unavailable', args: {} } }]);
      if (round === 2) return response(request, [{ text: 'Drawing was refused.' }]);
      const correction = request.contents.at(-1)?.parts[0].text || '';
      assert.match(correction, /review-only reminder requires no additional tool call/);
      const payload = JSON.parse(correction.slice(correction.lastIndexOf('\n') + 1));
      assert.deepEqual(payload.currentTurnToolOutcomes.map((outcome: { name: string; invoked: boolean; isError: boolean }) => [outcome.name, outcome.invoked, outcome.isError]), [['draw', true, true], ['unavailable', false, true]]);
      assert.match(payload.currentTurnToolOutcomes[0].text, /Stale revision/);
      return response(request, [{ text: 'Drawing was refused. Developer review: stale revision prevented the edit; the unavailable tool did not run.' }]);
    },
    call: async () => { executions++; return { isError: true, content: [{ type: 'text', text: 'Stale revision' }] }; },
  });
  assert.equal(executions, 1);
  assert.equal(round, 3);
  assert.equal(events.filter(event => event.kind === 'assistant').length, 1);
  assert.match(events.at(-1)?.text || '', /Developer review/);
});

test('a model that ignores routing stops after two corrections without repeating mutations', async () => {
  let turns = 0, calls = 0; let saved: AssistantContent[] = [];
  await assert.rejects(runConversation({ contents: initial, declarations: [declaration], signal: new AbortController().signal,
    assertContext: () => {}, checkpoint: c => { saved = c; }, emit: () => {}, beforeFinal: async () => 'Capture the current revision.',
    turn: async request => { turns++; return response(request, [{ text: 'Done.' }]); },
    call: async () => { calls++; return { content: [] }; },
  }), /Workflow incomplete/);
  assert.equal(turns, 3); assert.equal(calls, 0);
  assert.match(JSON.stringify(saved.at(-1)), /Capture the current revision/);
});

test('stop during the final routing check suppresses the late answer', async () => {
  const controller = new AbortController(); const events: ChatEvent[] = [];
  await assert.rejects(runConversation({ contents: initial, declarations: [], signal: controller.signal,
    assertContext: () => {}, checkpoint: () => {}, emit: e => events.push(e),
    beforeFinal: async () => { controller.abort(); return null; },
    turn: async request => response(request, [{ text: 'Late answer' }]), call: async () => ({ content: [] }),
  }));
  assert.equal(events.length, 0);
});
test('tool loop preserves thought signatures, call identity and actual output before answering', async () => {
  const events: ChatEvent[] = []; const requests: AssistantRequest[] = []; let history: AssistantContent[] = []; let calls = 0;
  await runConversation({ contents: initial, declarations: [declaration], signal: new AbortController().signal, assertContext: () => {}, checkpoint: value => { history = value; }, emit: event => events.push(event),
    turn: async request => { requests.push(structuredClone(request)); return requests.length === 1 ? response(request, [{ functionCall: { name: 'draw', args: { length: 4000 }, id: 'call-1' }, thoughtSignature: 'opaque-signature' }]) : response(request, [{ text: 'Created wall W1.' }]); },
    call: async (name, args) => { calls++; assert.equal(name, 'draw'); assert.deepEqual(args, { length: 4000 }); return { content: [{ type: 'text', text: 'Created W1 revision 2' }] }; },
  });
  assert.equal(calls, 1); assert.equal(requests.length, 2);
  assert.equal(requests[1].contents[1].parts[0].thoughtSignature, 'opaque-signature');
  assert.equal(requests[1].contents[2].parts[0].functionResponse?.id, 'call-1');
  assert.match(JSON.stringify(requests[1]), /Created W1 revision 2/);
  assert.equal(history.length, 4); assert.equal(events.at(-1)?.text, 'Created wall W1.');
});
test('unknown tools cannot execute and failed tools are returned as errors to the model', async () => {
  let step = 0; let actualCalls = 0; const events: ChatEvent[] = [];
  await runConversation({ contents: initial, declarations: [declaration], signal: new AbortController().signal, assertContext: () => {}, checkpoint: () => {}, emit: event => events.push(event),
    turn: async request => ++step === 1 ? response(request, [{ functionCall: { name: 'delete_everything', args: {} } }]) : response(request, [{ text: 'The requested tool is unavailable.' }]),
    call: async () => { actualCalls++; throw Error('Must not run'); },
  });
  assert.equal(actualCalls, 0); assert.equal(events.find(event => event.failed)?.failed, true);
});
test('project changes after model response prevent every tool mutation', async () => {
  let checks = 0; let calls = 0;
  await assert.rejects(runConversation({ contents: initial, declarations: [declaration], signal: new AbortController().signal, assertContext: () => { if (++checks === 2) throw Error('Project changed'); }, checkpoint: () => {}, emit: () => {},
    turn: async request => response(request, [{ functionCall: { name: 'draw', args: {} } }]), call: async () => { calls++; return { content: [] }; },
  }), /Project changed/); assert.equal(calls, 0);
});
test('abort after provider response prevents tools and discards late model text', async () => {
  const controller = new AbortController(); let calls = 0; let events = 0;
  await assert.rejects(runConversation({ contents: initial, declarations: [declaration], signal: controller.signal, assertContext: () => {}, checkpoint: () => {}, emit: () => { events++; },
    turn: async request => { controller.abort(); return response(request, [{ functionCall: { name: 'draw', args: {} } }]); }, call: async () => { calls++; return { content: [] }; },
  })); assert.equal(calls, 0); assert.equal(events, 0);
});
test('user-selected twelve-step budget stops with completed results checkpointed', async () => {
  let turns = 0; let history: AssistantContent[] = [];
  await assert.rejects(runConversation({ contents: initial, declarations: [declaration], signal: new AbortController().signal, assertContext: () => {}, checkpoint: value => { history = value; }, emit: () => {}, execution: { ...DEFAULT_EXECUTION_BUDGET, maxRounds: 12 },
    turn: async request => { turns++; return response(request, [{ functionCall: { name: 'draw', args: {} } }]); }, call: async () => ({ content: [{ type: 'text', text: 'Done' }] }),
  }), /12 assistant steps/); assert.equal(turns, 12); assert.equal(history.length, 25);
});

test('an eight-tool workflow can inspect its result and give a final answer without a false blocked state', async () => {
  let turns = 0, calls = 0;
  const events: ChatEvent[] = [];
  await runConversation({ contents: initial, declarations: [declaration], signal: new AbortController().signal, assertContext: () => {}, checkpoint: () => {}, emit: event => events.push(event),
    turn: async request => ++turns <= 9 ? response(request, [{ functionCall: { name: 'draw', args: {}, id: `step-${turns}` } }]) : response(request, [{ text: 'Saved and inspected the model.' }]),
    call: async () => { calls++; return { content: [{ type: 'text', text: 'Confirmed' }] }; },
  });
  assert.equal(calls, 9); assert.equal(turns, 10);
  assert.equal(events.at(-1)?.text, 'Saved and inspected the model.');
});

for (const interruption of ['stop', 'project change'] as const) {
  test(`${interruption} between tools preserves completed receipts and records skipped calls for retry`, async () => {
    const controller = new AbortController();
    let changed = false;
    let history: AssistantContent[] = [];
    const executed: string[] = [];
    const events: ChatEvent[] = [];
    await assert.rejects(runConversation({
      contents: initial, declarations: [declaration], signal: controller.signal,
      assertContext: () => { if (changed) throw Error('Project changed'); },
      checkpoint: value => { history = structuredClone(value); }, emit: event => events.push(event),
      turn: async request => response(request, [1, 2, 3].map(n => ({ functionCall: { name: 'draw', args: { n }, id: `call-${n}` } }))),
      call: async (_name, args) => {
        executed.push(`wall-${args.n}`);
        if (interruption === 'stop') controller.abort(); else changed = true;
        return { content: [{ type: 'text', text: 'Created wall-1 revision 2' }] };
      },
    }));
    assert.deepEqual(executed, ['wall-1']);
    const receipts = history.at(-1)?.parts.map(part => part.functionResponse);
    assert.equal(receipts?.length, 3);
    assert.deepEqual(receipts?.map(receipt => receipt?.id), ['call-1', 'call-2', 'call-3']);
    assert.equal(receipts?.[0]?.response.isError, false);
    assert.match(String(receipts?.[0]?.response.text), /Created wall-1 revision 2/);
    for (const receipt of receipts?.slice(1) || []) {
      assert.equal(receipt?.response.isError, true);
      assert.match(String(receipt?.response.text), /not executed/i);
    }
    assert.equal(events.filter(event => event.failed).length, 2);
    let retryCalls = 0;
    await runConversation({
      contents: [...history, { role: 'user', parts: [{ text: 'What was completed?' }] }],
      declarations: [declaration], signal: new AbortController().signal, assertContext: () => {},
      checkpoint: () => {}, emit: () => {},
      turn: async request => {
        assert.match(JSON.stringify(request.contents), /Created wall-1 revision 2/);
        return response(request, [{ text: 'Only wall-1 was created.' }]);
      },
      call: async () => { retryCalls++; return { content: [] }; },
    });
    assert.equal(retryCalls, 0);
  });
}

test('replayed call IDs cannot repeat actions within a reply or across conversation history', async () => {
  let executions = 0, round = 0;
  const events: ChatEvent[] = [];
  const history: AssistantContent[] = [...initial, { role: 'model', parts: [{ functionCall: { name: 'draw', args: {}, id: 'old' } }] }, { role: 'user', parts: [{ functionResponse: { name: 'draw', id: 'old', response: { isError: false } } }] }];
  await runConversation({ contents: history, declarations: [declaration], signal: new AbortController().signal, assertContext: () => {}, checkpoint: () => {}, emit: e => events.push(e),
    turn: async request => ++round === 1 ? response(request, ['old', 'fresh', 'fresh'].map(id => ({ functionCall: { name: 'draw', args: {}, id } }))) : response(request, [{ text: 'Reviewed receipts.' }]),
    call: async () => { executions++; return { content: [{ type: 'text', text: 'Actual action' }] }; },
  });
  assert.equal(executions, 1);
  assert.equal(events.filter(e => e.failed && /Duplicate/.test(e.text)).length, 2);
});

test('oversized tool batch executes at most 24 calls and checkpoints unexecuted receipts', async () => {
  let executions = 0; let saved: AssistantContent[] = [];
  await assert.rejects(runConversation({ contents: initial, declarations: [declaration], signal: new AbortController().signal, assertContext: () => {}, checkpoint: c => { saved = c; }, emit: () => {}, execution: { ...DEFAULT_EXECUTION_BUDGET, maxToolCalls: 24 },
    turn: async request => response(request, Array.from({ length: 30 }, (_, i) => ({ functionCall: { name: 'draw', args: {}, id: `id-${i}` } }))),
    call: async () => { executions++; return { content: [{ type: 'text', text: 'Done' }] }; },
  }), /24-tool budget/);
  assert.equal(executions, 24);
  assert.equal(saved.at(-1)?.parts.filter(p => p.functionResponse?.response.isError).length, 6);
});

test('wrong response identity and malformed actions cannot reach execution or chat output', async () => {
  for (const invalid of ['identity', 'arguments']) {
    let executions = 0, events = 0;
    await assert.rejects(runConversation({ contents: initial, declarations: [declaration], signal: new AbortController().signal, assertContext: () => {}, checkpoint: () => {}, emit: () => { events++; },
      turn: async request => invalid === 'identity' ? { ...response(request, [{ text: 'Wrong response' }]), requestId: crypto.randomUUID() } : response(request, [{ functionCall: { name: 'draw', args: { length: Infinity } } }]),
      call: async () => { executions++; return { content: [] }; },
    }));
    assert.equal(executions, 0); assert.equal(events, 0);
  }
});

// X-14: the provider request carries only a short conversational summary of earlier messages, so the call IDs of earlier
// exchanges are not in `contents`. The caller supplies the IDs from the full saved history, and a replay is refused.
test('a call ID executed in an earlier message cannot be replayed after a failed request, even though the summary dropped it', async () => {
  let executions = 0, round = 0;
  const events: ChatEvent[] = [];
  await runConversation({ contents: initial, knownCallIds: ['replay-call-1'], declarations: [declaration], signal: new AbortController().signal, assertContext: () => {}, checkpoint: () => {}, emit: e => events.push(e),
    turn: async request => ++round === 1 ? response(request, [{ functionCall: { name: 'draw', args: {}, id: 'replay-call-1' } }, { functionCall: { name: 'draw', args: {}, id: 'new-call-2' } }]) : response(request, [{ text: 'Reviewed receipts.' }]),
    call: async () => { executions++; return { content: [{ type: 'text', text: 'Actual action' }] }; },
  });
  assert.equal(executions, 1, 'only the new call ran');
  assert.equal(events.filter(e => e.failed && /Duplicate/.test(e.text)).length, 1);
});

test('the chat passes the call IDs of its full saved history, not of the shortened request', async () => {
  const { readFileSync } = await import('node:fs');
  const chat = readFileSync(new URL('./useAssistantChat.ts', import.meta.url), 'utf8');
  // The full saved history is the ledger plus the transcript (recordActions); see the ledger tests below.
  assert.match(chat, /const known = recordActions\(initial\.actions, initial\.contents\)/);
  assert.match(chat, /knownCallIds: known\.callIds/);
});

// X-14 (second pass): the same drawing sent again under a new call ID is refused while the design is still exactly what that drawing left.
import { drawFingerprint, executedChangesIn, findReplayedChange, type ExecutedChange } from './conversation.ts';
const DRAW = 'draw_architect_elements';
// X-14 (third pass) made the guard general (replayGuard.test.ts); these drawing tests read it through two drawing-only views.
const executedDrawsIn = (contents: AssistantContent[]) => executedChangesIn(contents).filter(change => change.tool === DRAW);
const findReplayedDraw = (executed: readonly ExecutedChange[], args: Record<string, unknown>, revision: number | null) => findReplayedChange(executed, DRAW, args, revision);
const drawDeclaration = { name: DRAW, description: 'Draw design elements', parametersJsonSchema: { type: 'object' } };
const wall = (ref: string) => ({ kind: 'wall', levelId: 'level-1', a: [0, 2000], b: [4000, 2000], ref });
const drawArgs = (revision: number, ops: unknown[] = [wall('retry-wall')]) => ({ expectedJobId: 'job-1', expectedRevision: revision, operations: ops });
const drawn = (id: string, args: Record<string, unknown>, designRevision: number, isError = false): AssistantContent[] => [
  { role: 'model', parts: [{ functionCall: { name: DRAW, args, id } }] },
  { role: 'user', parts: [{ functionResponse: { name: DRAW, id, response: { isError, text: isError ? 'The design revision changed.' : JSON.stringify({ projectId: 'job-1', designRevision, saved: true }) } } }] },
];

test('a drawing is fingerprinted by what it draws, not by the revision numbers or key order of one attempt', () => {
  const a = drawFingerprint({ expectedJobId: 'job-1', expectedRevision: 2, operations: [{ kind: 'wall', levelId: 'level-1', a: [0, 2000], b: [4000, 2000] }] });
  const b = drawFingerprint({ operations: [{ b: [4000, 2000], a: [0, 2000], levelId: 'level-1', kind: 'wall' }], expectedRevision: 9, expectedJobId: 'job-2' });
  assert.equal(a, b);
  assert.equal(drawFingerprint(drawArgs(2, [wall('first-label')])), drawFingerprint(drawArgs(9, [wall('another-label')])), 'only the label of the operation differs');
  assert.notEqual(a, drawFingerprint(drawArgs(2, [{ ...wall('x'), b: [4000, 2001] }])));
  assert.notEqual(drawFingerprint(drawArgs(2, [wall('x'), wall('y')])), drawFingerprint(drawArgs(2, [wall('x')])));
});

test('only drawings that were saved are remembered, with the design revision each left behind', () => {
  const history = [...initial, ...drawn('c1', drawArgs(1), 2), ...drawn('c2', drawArgs(2, [{ ...wall('y'), b: [5000, 2000] }]), 3, true), { role: 'model' as const, parts: [{ text: 'Done.' }] }];
  const found = executedDrawsIn(history);
  assert.equal(found.length, 1);
  assert.equal(found[0].revision, 2);
  assert.equal(found[0].fingerprint, drawFingerprint(drawArgs(1)));
  // A receipt without a design revision, or with unreadable text, remembers nothing.
  const unreadable: AssistantContent[] = [{ role: 'model', parts: [{ functionCall: { name: DRAW, args: drawArgs(1), id: 'c3' } }] }, { role: 'user', parts: [{ functionResponse: { name: DRAW, id: 'c3', response: { isError: false, text: 'ok' } } }] }];
  assert.deepEqual(executedDrawsIn(unreadable), []);
});

test('a replay is found only when the design has not moved since the drawing it repeats', () => {
  const executed = executedDrawsIn([...initial, ...drawn('c1', drawArgs(1), 2)]);
  assert.ok(findReplayedDraw(executed, drawArgs(2), 2), 'same drawing, design still at revision 2');
  assert.equal(findReplayedDraw(executed, drawArgs(3), 3), null, 'the design moved on (an undo or another edit), so drawing it again is legitimate');
  assert.equal(findReplayedDraw(executed, drawArgs(2, [{ ...wall('z'), a: [0, 2100] }]), 2), null, 'a different drawing');
  assert.equal(findReplayedDraw(executed, drawArgs(2), null), null, 'the current revision is unknown, so nothing is refused on a guess');
});

test('a provider that replays a saved drawing under a new call ID after a failed request is refused without running or asking again', async () => {
  let executions = 0, round = 0;
  const events: ChatEvent[] = [];
  const history = [...initial, ...drawn('replay-call-1', drawArgs(1), 2)];
  await runConversation({ contents: initial, knownCallIds: ['replay-call-1'], executedChanges: executedDrawsIn(history), currentRevision: () => 2,
    declarations: [drawDeclaration], signal: new AbortController().signal, assertContext: () => {}, checkpoint: () => {}, emit: e => events.push(e),
    turn: async request => ++round === 1 ? response(request, [{ functionCall: { name: DRAW, args: drawArgs(2), id: 'a-brand-new-id' } }]) : response(request, [{ text: 'It was already drawn.' }]),
    call: async () => { executions++; return { content: [{ type: 'text', text: 'Actual action' }] }; },
  });
  assert.equal(executions, 0, 'the second wall was never drawn and the permission prompt was never reached');
  const refusal = events.find(e => e.kind === 'tool' && e.failed);
  assert.match(refusal?.text || '', /already drawn|Same drawing/i);
  assert.match(refusal?.text || '', /revision 2/);
});

test('the same drawing a second time in one reply or one task is refused, and a different one still runs', async () => {
  let executions = 0, round = 0;
  const events: ChatEvent[] = [];
  let revision = 1;
  await runConversation({ contents: initial, executedChanges: [], currentRevision: () => revision,
    declarations: [drawDeclaration], signal: new AbortController().signal, assertContext: () => {}, checkpoint: () => {}, emit: e => events.push(e),
    turn: async request => {
      round++;
      if (round === 1) return response(request, [{ functionCall: { name: DRAW, args: drawArgs(1), id: 'first' } }]);
      if (round === 2) return response(request, [{ functionCall: { name: DRAW, args: drawArgs(2), id: 'again-new-id' } }, { functionCall: { name: DRAW, args: drawArgs(2, [{ ...wall('other'), a: [0, 3000], b: [4000, 3000] }]), id: 'different' } }]);
      return response(request, [{ text: 'Done.' }]);
    },
    call: async (_name, args) => { executions++; revision++; return { content: [{ type: 'text', text: JSON.stringify({ designRevision: revision, saved: true, ops: (args.operations as unknown[]).length }) }] }; },
  });
  assert.equal(executions, 2, 'the first drawing and the different one ran; the repeat did not');
  assert.equal(events.filter(e => e.kind === 'tool' && e.failed && /Same drawing/i.test(e.text)).length, 1);
});

test('a drawing that failed is not remembered, so it can be retried', async () => {
  let executions = 0, round = 0;
  await runConversation({ contents: initial, executedChanges: executedDrawsIn([...initial, ...drawn('c1', drawArgs(1), 2, true)]), currentRevision: () => 1,
    declarations: [drawDeclaration], signal: new AbortController().signal, assertContext: () => {}, checkpoint: () => {}, emit: () => {},
    turn: async request => ++round === 1 ? response(request, [{ functionCall: { name: DRAW, args: drawArgs(1), id: 'retry' } }]) : response(request, [{ text: 'Done.' }]),
    call: async () => { executions++; return { content: [{ type: 'text', text: JSON.stringify({ designRevision: 2, saved: true }) }] }; },
  });
  assert.equal(executions, 1);
});

test('the chat gives the conversation the drawings in its full saved history and the live design revision', async () => {
  const { readFileSync } = await import('node:fs');
  const chat = readFileSync(new URL('./useAssistantChat.ts', import.meta.url), 'utf8');
  assert.match(chat, /executedChanges: known\.changes/);
  assert.match(chat, /currentRevision: state => liveRevision\(jobId, state\)/);
  assert.match(chat, /state === 'design' \? snapshot\.designRevision/);
});

// Review finding 1: each send rebuilds the saved transcript on shortInteraction, which drops every tool call and result, so the
// drawings and call IDs of a message two or more back were lost. The chat now keeps a ledger of both beside the transcript.
import { recordActions } from './conversation.ts';
import { shortInteraction } from './shortInteraction.ts';
const asked = (text: string): AssistantContent => ({ role: 'user', parts: [{ text }] });
const said = (text: string): AssistantContent => ({ role: 'model', parts: [{ text }] });

test('a drawing two messages back is still remembered once the transcript has been shortened', () => {
  // Message 1 draws a wall, saved at design revision 3.
  const message1 = [asked('Draw a wall'), ...drawn('first-call', drawArgs(2), 3), said('Drawn.')];
  let ledger = recordActions(undefined, message1);
  // Message 2 starts from the shortened transcript (no tool parts at all) and is only talk.
  const message2 = [...shortInteraction(message1), asked('How long is it?'), said('4 m.')];
  assert.deepEqual(executedDrawsIn(message2), [], 'the shortened transcript alone has lost the drawing (the defect)');
  ledger = recordActions(ledger, message2);
  // Message 3 again starts from a shortened transcript.
  const message3 = [...shortInteraction(message2), asked('Thanks')];
  ledger = recordActions(ledger, message3);
  assert.equal(ledger.changes.length, 1);
  assert.ok(findReplayedDraw(ledger.changes, drawArgs(3), 3), 'a replay in message 3 is recognised');
  assert.ok(ledger.callIds.includes('first-call'), 'and so is the call ID');
});

test('a second replay after a refused one is still refused, and the ledger is bounded and free of repeats', async () => {
  const ledger = recordActions(undefined, [asked('Draw a wall'), ...drawn('first-call', drawArgs(2), 3)]);
  for (const id of ['replay-one', 'replay-two']) {
    let executions = 0, round = 0;
    await runConversation({ contents: [asked('Please draw it again')], knownCallIds: ledger.callIds, executedChanges: ledger.changes, currentRevision: () => 3,
      declarations: [drawDeclaration], signal: new AbortController().signal, assertContext: () => {}, checkpoint: () => {}, emit: () => {},
      turn: async request => ++round === 1 ? response(request, [{ functionCall: { name: DRAW, args: drawArgs(3), id } }]) : response(request, [{ text: 'Refused.' }]),
      call: async () => { executions++; return { content: [{ type: 'text', text: JSON.stringify({ designRevision: 4, saved: true }) }] }; },
    });
    assert.equal(executions, 0, id + ' was refused');
  }
  const again = recordActions(ledger, [asked('x'), ...drawn('first-call', drawArgs(2), 3)]);
  assert.equal(again.changes.length, 1, 'the same drawing is kept once');
  assert.equal(again.callIds.filter(id => id === 'first-call').length, 1);
  let big = recordActions(undefined, []);
  for (let i = 0; i < 2100; i++) big = recordActions(big, [{ role: 'model', parts: [{ functionCall: { name: 'read', args: {}, id: 'c' + i } }] }]);
  assert.equal(big.callIds.length, 2000, 'the ledger keeps the newest 2000 call IDs');
  assert.ok(big.callIds.includes('c2099') && !big.callIds.includes('c0'));
});

test('the chat seeds the run from the ledger plus the transcript, and keeps the ledger in the saved chat', async () => {
  const { readFileSync } = await import('node:fs');
  const chat = readFileSync(new URL('./useAssistantChat.ts', import.meta.url), 'utf8');
  assert.match(chat, /const known = recordActions\(initial\.actions, initial\.contents\)/);
  assert.match(chat, /knownCallIds: known\.callIds, executedChanges: known\.changes/);
  assert.match(chat, /actions: recordActions\(value\.actions, savedContents\(history\)\)/);
  assert.match(readFileSync(new URL('./chatHistory.ts', import.meta.url), 'utf8'), /actions: actionLedgerSchema\.optional\(\)/);
});

// Review finding 7: a label is only a name inside one batch. The references to it (a door's wallRef, a later operation's levelId)
// must be renamed with it, so a relabelled replay matches and two drawings that put a door on different walls do not.
test('a drawing whose labels are renamed consistently has the same fingerprint, references included', () => {
  const door = (wallRef: string) => ({ kind: 'door', wallRef, offsetMm: 1000, widthMm: 900, heightMm: 2100, tag: 'D1', hinge: 'left', swing: 'in' });
  const twoWalls = (first: string, second: string) => [{ ...wall(first), ref: first }, { ...wall(second), ref: second, a: [4000, 2000], b: [4000, 5000] }];
  const original = drawArgs(2, [...twoWalls('w1', 'w2'), door('w1')]);
  const relabelled = drawArgs(3, [...twoWalls('a', 'b'), door('a')]);
  assert.equal(drawFingerprint(original), drawFingerprint(relabelled), 'the same wall and door under new labels');
  // The door on the OTHER wall is a different drawing, even though the label it names is the same text.
  const doorOnSecond = drawArgs(2, [...twoWalls('w2', 'w1'), door('w1')]);
  assert.notEqual(drawFingerprint(original), drawFingerprint(doorOnSecond), 'swapping the labels moves the door to the other wall');
  // A level made in the batch and used by a later operation is renamed too.
  const withLevel = (name: string) => drawArgs(2, [{ kind: 'level', ref: name, name: 'Upper', elevationMm: 3000, heightMm: 2700 }, { kind: 'wall', levelId: name, a: [0, 0], b: [4000, 0] }]);
  assert.equal(drawFingerprint(withLevel('L2')), drawFingerprint(withLevel('upper-level')));
  // An existing level ID (not a label in the batch) is part of what is drawn and is kept.
  assert.notEqual(drawFingerprint(drawArgs(2, [{ kind: 'wall', levelId: 'level-1', a: [0, 0], b: [1, 1] }])), drawFingerprint(drawArgs(2, [{ kind: 'wall', levelId: 'level-2', a: [0, 0], b: [1, 1] }])));
});

test('Audit fix: once a design edit tool succeeds and saves, final completion checks never turn it into a false failure', async () => {
  let round = 0;
  const events: ChatEvent[] = [];
  const editDecl = { name: 'edit_architect_elements', description: 'Edit design', parametersJsonSchema: { type: 'object' } };
  await runConversation({
    contents: initial,
    declarations: [editDecl],
    signal: new AbortController().signal,
    assertContext: () => {},
    checkpoint: () => {},
    emit: (e) => events.push(e),
    beforeFinal: async () => 'Mount the current authored revision in Model and capture pixels.',
    turn: async (request) => {
      round += 1;
      if (round === 1) {
        return response(request, [{ functionCall: { name: 'edit_architect_elements', args: { expectedJobId: 'job-1', expectedRevision: 1, operations: [] }, id: 'edit-ok-1' } }]);
      }
      return response(request, [{ text: 'Centred D01 and W01 on the south wall and saved.' }]);
    },
    call: async () => ({ content: [{ type: 'text', text: JSON.stringify({ projectId: 'job-1', designRevision: 2, saved: true }) }] }),
  });
  const reply = events.filter((e) => e.kind === 'assistant').at(-1);
  assert.ok(reply, 'final assistant reply must be delivered cleanly instead of throwing');
  assert.match(reply.text, /Centred D01 and W01/);
});

test('Extended audit fix: once show_design_in_model succeeds in opening 3D, final completion checks never report failure', async () => {
  let round = 0;
  const events: ChatEvent[] = [];
  const showDecl = { name: 'show_design_in_model', description: 'Show design in 3D', parametersJsonSchema: { type: 'object' } };
  await runConversation({
    contents: initial,
    declarations: [showDecl],
    signal: new AbortController().signal,
    assertContext: () => {},
    checkpoint: () => {},
    emit: (e) => events.push(e),
    beforeFinal: async () => 'Return to Sketch and read the design.',
    turn: async (request) => {
      round += 1;
      if (round === 1) {
        return response(request, [{ functionCall: { name: 'show_design_in_model', args: { expectedJobId: 'job-1' }, id: 'show-3d-1' } }]);
      }
      return response(request, [{ text: 'Opened your design in the 3D Model viewer.' }]);
    },
    call: async () => ({ content: [{ type: 'text', text: JSON.stringify({ mounted: true, pane: 'model', designRevision: 2, sceneSha256: 'abc123' }) }] }),
  });
  const reply = events.filter((e) => e.kind === 'assistant').at(-1);
  assert.ok(reply, 'opening 3D must deliver a clean success reply instead of throwing');
  assert.match(reply.text, /3D Model viewer/);
});
