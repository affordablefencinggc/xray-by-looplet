// X-14 (third pass): the content replay guard covered drawing only. A provider that repeats a price import, a trace or a backup under
// a NEW call ID (after an outage and a retry, or in a later message) made a second copy: a second price book, a second run, a second
// backup. Each tool whose repeat makes a second copy is now guarded by what it does, against the state it changed (the design, the
// project or the price book library): while that state is still exactly what the earlier action left, the repeat is refused.
import test from 'node:test';
import assert from 'node:assert/strict';
import { REPLAY_GUARDS, changeFingerprint, executedChangesIn, findReplayedChange, recordActions, runConversation, type ChatEvent, type GuardedState } from './conversation.ts';
import { parseChatArchive } from './chatHistory.ts';
import { importPriceBookFromStorage } from './priceImportTool.ts';
import { readPriceBooks } from '../pricing/priceBooks.ts';
import { shortInteraction } from './shortInteraction.ts';
import type { AssistantContent, AssistantRequest, AssistantResponse } from './contract.ts';

const DRAW = 'draw_architect_elements', TRACE = 'trace_takeoff_run', BACKUP = 'capture_project_backup', IMPORT = 'import_price_book';
const response = (request: AssistantRequest, parts: AssistantResponse['content']['parts']): AssistantResponse => ({ requestId: request.requestId, content: { role: 'model', parts }, model: 'gemini-test', sources: [] });
const asked = (text: string): AssistantContent => ({ role: 'user', parts: [{ text }] });
const said = (text: string): AssistantContent => ({ role: 'model', parts: [{ text }] });
const declare = (...names: string[]) => names.map(name => ({ name, description: name, parametersJsonSchema: { type: 'object' } }));
const CSV = 'Stock code,Description,Unit,Rate\r\nP100,Treated pine post 100x100,each,18.50\r\nP101,Treated pine rail 75x50,m,6.20\r\n';
const CSV_CHANGED = CSV.replace('18.50', '19.10');
const metadata = { supplier: 'Synthetic Timber Supplies', currency: 'AUD', taxBasis: 'exclusive', effectiveDate: '2026-10-01', sourceReference: 'Synthetic list for the X-14 test' };
const importArgs = (libraryRevision: number, csvText = CSV) => ({ expectedJobId: 'job-1', expectedLibraryRevision: libraryRevision, bookName: 'Synthetic timber', csvText, metadata });
const traceArgs = (revision: number, points = [{ x: 0, y: 0 }, { x: 300, y: 0 }]) => ({ expectedJobId: 'job-1', expectedRevision: revision, sheet: 0, points });
const backupArgs = (revision: number, name = 'Before the roof') => ({ expectedJobId: 'job-1', expectedRevision: revision, name });
const drawArgs = (revision: number) => ({ expectedJobId: 'job-1', expectedRevision: revision, operations: [{ kind: 'wall', levelId: 'level-1', a: [0, 2000], b: [4000, 2000] }] });
const exchange = (tool: string, id: string, args: Record<string, unknown>, receipt: unknown, isError = false): AssistantContent[] => [
  { role: 'model', parts: [{ functionCall: { name: tool, args, id } }] },
  { role: 'user', parts: [{ functionResponse: { name: tool, id, response: { isError, text: isError ? 'Refused.' : JSON.stringify(receipt) } } }] },
];
const memoryStorage = () => { const map = new Map<string, string>(); return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => { map.set(key, value); } }; };

test('every tool whose repeat makes a second copy is guarded, against the state it changes', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(REPLAY_GUARDS).map(([tool, guard]) => [tool, guard.state])),
    { [DRAW]: 'design', [TRACE]: 'project', [BACKUP]: 'project', [IMPORT]: 'library' });
});

test('a change is fingerprinted by what it does, not by the project or revision numbers of one attempt', () => {
  assert.equal(changeFingerprint(IMPORT, importArgs(0)), changeFingerprint(IMPORT, { ...importArgs(7), expectedJobId: 'job-2' }));
  assert.notEqual(changeFingerprint(IMPORT, importArgs(0)), changeFingerprint(IMPORT, importArgs(0, CSV_CHANGED)), 'one rate differs');
  assert.notEqual(changeFingerprint(IMPORT, importArgs(0)), changeFingerprint(IMPORT, { ...importArgs(0), metadata: { ...metadata, effectiveDate: '2026-11-01' } }));
  assert.equal(changeFingerprint(TRACE, traceArgs(3)), changeFingerprint(TRACE, traceArgs(9)));
  assert.notEqual(changeFingerprint(TRACE, traceArgs(3)), changeFingerprint(TRACE, traceArgs(3, [{ x: 0, y: 0 }, { x: 301, y: 0 }])));
  assert.notEqual(changeFingerprint(TRACE, traceArgs(3)), changeFingerprint(TRACE, { ...traceArgs(3), sheet: 1 }));
  assert.equal(changeFingerprint(BACKUP, backupArgs(3)), changeFingerprint(BACKUP, backupArgs(4)));
  assert.notEqual(changeFingerprint(BACKUP, backupArgs(3)), changeFingerprint(BACKUP, backupArgs(3, 'After the roof')));
  // A 2 MB list is remembered as a digest of fixed length, so the saved ledger stays small.
  const big = changeFingerprint(IMPORT, importArgs(0, CSV + 'P1,x,each,1.00\r\n'.repeat(120000)));
  assert.match(big, /^sha256:[0-9a-f]{64}$/);
});

test('each guarded change is remembered with the revision its receipt says it left; failed and unguarded calls are not', () => {
  const contents: AssistantContent[] = [
    asked('Do the work'),
    ...exchange(DRAW, 'd1', drawArgs(3), { designRevision: 4, saved: true }),
    ...exchange(TRACE, 't1', traceArgs(7), { runId: 'run-1', projectRevision: { before: 7, after: 8 } }),
    ...exchange(BACKUP, 'b1', backupArgs(8), { saved: true, verified: true, backupId: 'backup-1', name: 'Before the roof' }),
    ...exchange(IMPORT, 'i1', importArgs(0), { saved: true, libraryRevision: 1 }),
    ...exchange(IMPORT, 'i2', importArgs(1, CSV_CHANGED), null, true),
    ...exchange(TRACE, 't2', traceArgs(8, [{ x: 5, y: 5 }, { x: 9, y: 9 }]), { runId: 'run-2' }),
    ...exchange('save_project', 's1', { expectedJobId: 'job-1', expectedRevision: 8 }, { saved: true, projectRevision: 8 }),
  ];
  assert.deepEqual(executedChangesIn(contents).map(({ tool, revision }) => [tool, revision]), [[DRAW, 4], [TRACE, 8], [BACKUP, 8], [IMPORT, 1]]);
});

test('a price import repeated under a new call ID is refused while the library is what it left; a changed list still imports', async () => {
  const storage = memoryStorage(), library = () => readPriceBooks(storage as Storage, 'job-1').value;
  const asks: GuardedState[] = [], events: ChatEvent[] = [];
  let executions = 0, round = 0;
  await runConversation({ contents: [asked('Import this list')], executedChanges: [], currentRevision: state => { asks.push(state); return state === 'library' ? library().revision : null; },
    declarations: declare(IMPORT), signal: new AbortController().signal, assertContext: () => {}, checkpoint: () => {}, emit: e => events.push(e),
    turn: async request => {
      round++;
      if (round === 1) return response(request, [{ functionCall: { name: IMPORT, args: importArgs(0), id: 'first' } }]);
      if (round === 2) return response(request, [{ functionCall: { name: IMPORT, args: importArgs(1), id: 'replayed-new-id' } }, { functionCall: { name: IMPORT, args: importArgs(1, CSV_CHANGED), id: 'changed-list' } }]);
      return response(request, [{ text: 'Done.' }]);
    },
    call: async (_name, args) => { executions++; return { content: [{ type: 'text', text: JSON.stringify(await importPriceBookFromStorage(storage, args)) }] }; },
  });
  assert.equal(executions, 2, 'the first list and the changed list ran; the repeat did not');
  assert.equal(library().books.length, 2, 'two books, not three');
  const refusal = events.find(e => e.kind === 'tool' && e.failed);
  assert.match(refusal?.text ?? '', /Same price book import already done; not executed/);
  assert.match(refusal?.text ?? '', /price book library revision 1/);
  assert.ok(asks.length > 0 && asks.every(state => state === 'library'), 'an import is compared with the library, not the design');
});

test('once the library has moved on, the same list is a new request and imports', async () => {
  const storage = memoryStorage();
  const first = await importPriceBookFromStorage(storage, importArgs(0));
  await importPriceBookFromStorage(storage, importArgs(1, CSV_CHANGED));
  const executed = executedChangesIn(exchange(IMPORT, 'i1', importArgs(0), first));
  assert.equal(findReplayedChange(executed, IMPORT, importArgs(2), 2), null);
  assert.ok(findReplayedChange(executed, IMPORT, importArgs(1), 1), 'at the revision the import left, it is a repeat');
  assert.equal(findReplayedChange(executed, IMPORT, importArgs(1), null), null, 'an unknown revision refuses nothing on a guess');
});

test('a backup repeated at the same project revision is refused; a backup under another name is not', async () => {
  const events: ChatEvent[] = [];
  let executions = 0, round = 0;
  await runConversation({ contents: [asked('Back up the workspace')], executedChanges: [], currentRevision: state => state === 'project' ? 8 : null,
    declarations: declare(BACKUP), signal: new AbortController().signal, assertContext: () => {}, checkpoint: () => {}, emit: e => events.push(e),
    turn: async request => {
      round++;
      if (round === 1) return response(request, [{ functionCall: { name: BACKUP, args: backupArgs(8), id: 'b-first' } }]);
      if (round === 2) return response(request, [{ functionCall: { name: BACKUP, args: backupArgs(8), id: 'b-again' } }, { functionCall: { name: BACKUP, args: backupArgs(8, 'After the roof'), id: 'b-other' } }]);
      return response(request, [{ text: 'Done.' }]);
    },
    call: async (_name, args) => { executions++; return { content: [{ type: 'text', text: JSON.stringify({ saved: true, verified: true, backupId: 'backup-' + executions, name: args.name }) }] }; },
  });
  assert.equal(executions, 2);
  assert.match(events.find(e => e.kind === 'tool' && e.failed)?.text ?? '', /Same backup already stored; not executed\. This exact backup was saved at project revision 8/);
});

test('the ledger keeps every guarded change across shortened transcripts', () => {
  const message1 = [asked('Import'), ...exchange(IMPORT, 'i1', importArgs(0), { libraryRevision: 1 }), ...exchange(BACKUP, 'b1', backupArgs(5), { saved: true }), said('Imported and backed up.')];
  let ledger = recordActions(undefined, message1);
  const message2 = [...shortInteraction(message1), asked('Thanks'), said('You are welcome.')];
  assert.deepEqual(executedChangesIn(message2), [], 'the shortened transcript alone has lost them');
  ledger = recordActions(ledger, message2);
  ledger = recordActions(ledger, [...shortInteraction(message2), asked('And again?')]);
  assert.deepEqual(ledger.changes?.map(({ tool, revision }) => [tool, revision]), [[IMPORT, 1], [BACKUP, 5]]);
  assert.ok(findReplayedChange(ledger.changes ?? [], IMPORT, importArgs(1), 1));
  assert.ok(findReplayedChange(ledger.changes ?? [], BACKUP, backupArgs(5), 5));
  assert.equal(recordActions(ledger, message1).changes?.length, 2, 'the same change is kept once');
});

test('a chat saved before this change (drawings only, unhashed) still refuses its drawings, and the saved form is checked', () => {
  // What the 2026-10-27 code saved for one wall: the canonical drawing itself, not a digest.
  const legacyRaw = '{"operations":[{"a":[0,2000],"b":[4000,2000],"kind":"wall","levelId":"level-1"}]}';
  const upgraded = recordActions({ callIds: ['old-call'], draws: [{ fingerprint: legacyRaw, designRevision: 3 }] }, []);
  assert.ok(findReplayedChange(upgraded.changes ?? [], DRAW, drawArgs(3), 3), 'the old drawing is recognised');
  assert.equal('draws' in upgraded, false, 'the ledger is rewritten in the new form');
  const thread = (actions: unknown) => ({ projectId: 'job-1', revision: 1, activeId: 'chat-1', threads: [{ id: 'chat-1', updatedAt: '2026-10-29T00:00:00.000Z', entries: [], contents: [], error: null, busy: false, actions }] });
  assert.doesNotThrow(() => parseChatArchive(thread({ callIds: ['old-call'], draws: [{ fingerprint: legacyRaw, designRevision: 3 }] }), 'job-1'));
  assert.doesNotThrow(() => parseChatArchive(thread(upgraded), 'job-1'));
  const valid = { tool: IMPORT, fingerprint: 'sha256:' + '0'.repeat(64), revision: 1 };
  assert.doesNotThrow(() => parseChatArchive(thread({ callIds: [], changes: [valid] }), 'job-1'));
  assert.throws(() => parseChatArchive(thread({ callIds: [], changes: [{ ...valid, extra: true }] }), 'job-1'), 'an unknown field');
  assert.throws(() => parseChatArchive(thread({ callIds: [], changes: [{ ...valid, revision: -1 }] }), 'job-1'), 'a negative revision');
  assert.throws(() => parseChatArchive(thread({ callIds: [], changes: [{ ...valid, fingerprint: CSV }] }), 'job-1'), 'a fingerprint that is not a digest (a whole list)');
});

test('the chat gives the conversation every guarded change and the live revision of the state each one changes', async () => {
  const { readFileSync } = await import('node:fs');
  const chat = readFileSync(new URL('./useAssistantChat.ts', import.meta.url), 'utf8');
  assert.match(chat, /executedChanges: known\.changes/);
  assert.match(chat, /currentRevision: state => liveRevision\(jobId, state\)/);
  assert.match(chat, /state === 'library'/);
  assert.match(chat, /readBrowserPriceBooks\(projectId\)/);
});
