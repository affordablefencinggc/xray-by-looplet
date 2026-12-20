import { readExecutionBudget } from './executionBudget';
import { readReportedTokenCap } from './usageCost';
import { AssistantTransportError, readRetryCount, withProviderRetries, type RetryNotice } from './providerRetry';
import { requestArchitectTool } from './architectBridge';
import { latestRejectableChange, appliedDesignChange, rejectionNote, type RejectedMark } from './rejectChange';
import { recordRejectionInJournal, rejectionRecordNote } from './rejectionJournal';
import { prohibitsAllTools } from './discussionOnly.ts';
import { useEffect } from 'react';
import { create } from 'zustand';
import { browserSingleton } from '../browserSingleton';
import { withProjectActivity } from '../projectActivity.ts';
import { useStudio } from '../store';
import { AI_OFF_MESSAGE, isProjectAiOff } from '../aiPrivacy';
import { assistantTurn, checkServerHealth, providerCountsInput, SERVER_UNREACHABLE_MESSAGE } from './transport';
import { providerLabel, providerSupportsTool, useAssistantProvider } from './provider';
import { useAssistantPointer } from './assistantPointer';
import { callAssistantTool, getAssistantMcp } from './session';
import { appendChatEvent, runConversation, recordActions, type ChatEvent, type ChatImage, type GuardedState } from './conversation';
import { plainToolNames } from './toolReceipt';
import { readBrowserPriceBooks } from '../pricing/priceBooks';
import type { AssistantContent } from './contract';
import { assistantToolAllowed } from './skills';
import { safeErrorText } from '../../lib/credentialShapes';
import { usePermissions } from './permissions';
import { HANDOVER_CONTINUED_PREFIX, applyContextFloor, buildHandover, contextState, measureContext, readContextFloor, type ContextMeasure, type ContextState } from './contextBudget';
// [SC-22 context] begin
import { beginGovernedWork, readLiveProjectSnapshot, shortInteraction } from './workPacketRuntime';
import type { WorkPacket } from './workPacket';
import { assembleTurn, optimiseConversationHistory, readCarriedContext, rollbackFailedTurnContents } from './contextTurn';
import { readContextLog, readContextProfile } from './contextLogStore';

/** Shown when the carried profile and digest could not be read, so the loss is visible not silent. */
export const CONTEXT_CARRIED_UNAVAILABLE = 'Carried context (your saved profile and project digest) could not be read, so this message was sent without it. Your message was still sent.';
// [SC-22 context] end
// [SC-22 capture] begin
import { captureTurn } from './contextCapture';
import { captureScreenContext } from './screenContext';
import { useDeveloperMode } from './developerPreferences';
import { developerReviewInstruction, hasDeveloperReview } from './developerMode';
import { worksheetExplanationGuidance } from './worksheetExplanationGuidance';
import { archiveChat, chatTitle, clearPendingChatSync, putChat, readChatArchive, readPendingChatSync, recoverTaskChat, restoreChat, saveChatArchive, savePendingChatSync, type ChatArchive, type SavedChat } from './chatHistory';
import { listWorkPackets, readWorkEvents, verifyWorkJournal } from './workPacketStore';
// [SC-22 capture] end
export type ChatEntry = Omit<ChatEvent, 'kind'> & { id: string; kind: 'user' | 'assistant' | 'tool';
  timestamp?: string;
  /** [PROVENANCE] The project a tool row acted on, stamped when the row is created. */
  projectName?: string; projectRevision?: number;
  /** X-12: set when the person rejected this applied design change and the app undid it. */
  rejected?: RejectedMark };
/** `tokens`/`context` are derived from `contents` on every update so the panel can meter the provider transcript. */
/** `notice` is the visible wait before an automatic retry after a provider outage (X-14); it is never saved with the chat. */
type Conversation = SavedChat & { estimate: ContextMeasure; tokens: number; context: ContextState; notice?: string | null; serverDown?: boolean; optimising?: boolean };
export const retryNoticeText = (notice: RetryNotice) =>
  notice.reason === SERVER_UNREACHABLE_MESSAGE
    ? `${SERVER_UNREACHABLE_MESSAGE} Trying again in ${Math.round(notice.delayMs / 100) / 10} s (attempt ${notice.attempt} of ${notice.of}). Press Stop to cancel.`
    : `The provider was unavailable: ${notice.reason} Trying again in ${Math.round(notice.delayMs / 100) / 10} s (attempt ${notice.attempt} of ${notice.of}). Press Stop to cancel.`;
const empty = (): Conversation => ({ id: crypto.randomUUID(), startedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), entries: [], contents: [], busy: false, error: null, estimate: { tokens: 0, bytes: 0, count: 0 }, tokens: 0, context: contextState(0) });
const blank = empty();
// A panel remount or hot module replacement must not create a second, empty chat
// store while the original model request is still writing to the first one.
const runtime = browserSingleton('xray.assistant-chat-runtime.v1', () => ({
  useChats: create<{ records: Record<string, Conversation>; ready: Record<string, boolean> }>(() => ({ records: {}, ready: {} })),
  controllers: new Map<string, AbortController>(),
  histories: new Map<string, { archive: ChatArchive; revision: number; queue: Promise<void>; failure: string | null }>(),
  loads: new Map<string, Promise<void>>(),
  changingChats: new Set<string>(),
  watchdogs: new Map<string, number>(),
}));
const { useChats, controllers, histories, loads, changingChats, watchdogs } = runtime.value;
const saved = (value: Conversation): SavedChat => ({
  id: value.id,
  startedAt: value.startedAt,
  updatedAt: new Date().toISOString(),
  entries: value.entries,
  contents: value.contents,
  busy: value.busy,
  ...(value.resumable ? { resumable: true } : {}),
  error: value.error,
  ...(value.workPacket ? { workPacket: value.workPacket } : {}),
  ...(value.actions ? { actions: value.actions } : {}),
});
if (runtime.created && typeof window !== 'undefined') {
  useStudio.subscribe(state => {
    for (const [projectId, controller] of controllers) {
      if (state.job.id !== projectId || state.persistenceRecoveryBlocked) controller.abort();
    }
  });
  const flushPendingOnUnload = () => {
    const { records } = useChats.getState();
    for (const [projectId, conversation] of Object.entries(records)) {
      if (conversation.busy || controllers.has(projectId)) {
        savePendingChatSync(projectId, saved(conversation));
      }
    }
  };
  window.addEventListener('beforeunload', flushPendingOnUnload);
  window.addEventListener('pagehide', flushPendingOnUnload);
}
function stopHealthWatchdog(jobId: string) {
  const timer = watchdogs.get(jobId);
  if (timer !== undefined) {
    window.clearInterval(timer);
    watchdogs.delete(jobId);
  }
}
function startHealthWatchdog(jobId: string) {
  if (typeof window === 'undefined' || watchdogs.has(jobId)) return;
  const poll = async () => {
    const record = useChats.getState().records[jobId];
    const active = controllers.has(jobId);
    if (!active && !record?.serverDown) {
      stopHealthWatchdog(jobId);
      return;
    }
    const health = await checkServerHealth();
    if (!health.ok) {
      useChats.setState(s => {
        const current = s.records[jobId];
        if (!current) return s;
        if (current.serverDown && current.notice === SERVER_UNREACHABLE_MESSAGE) return s;
        return {
          records: {
            ...s.records,
            [jobId]: {
              ...current,
              serverDown: true,
              notice: controllers.has(jobId) ? SERVER_UNREACHABLE_MESSAGE : current.notice,
            },
          },
        };
      });
    } else if (record?.serverDown) {
      useChats.setState(s => {
        const current = s.records[jobId];
        if (!current) return s;
        return {
          records: {
            ...s.records,
            [jobId]: {
              ...current,
              serverDown: false,
              notice: current.notice === SERVER_UNREACHABLE_MESSAGE ? null : current.notice,
              error: current.error === SERVER_UNREACHABLE_MESSAGE ? null : current.error,
            },
          },
        };
      });
      if (!controllers.has(jobId)) stopHealthWatchdog(jobId);
    }
  };
  const id = window.setInterval(() => { void poll(); }, 5000);
  watchdogs.set(jobId, id);
}
/**
 * X-14: the live revision of the state a guarded action changes (conversation.ts REPLAY_GUARDS): the design, the project record
 * or the project's price book library. Null when the library cannot be read, so nothing is refused on a guess.
 */
function liveRevision(projectId: string, state: GuardedState): number | null {
  if (state === 'library') { const books = readBrowserPriceBooks(projectId); return books.blocked ? null : books.value.revision; }
  const snapshot = readLiveProjectSnapshot(projectId);
  return state === 'design' ? snapshot.designRevision : snapshot.projectRevision;
}
const restored = (value: SavedChat): Conversation => {
  const thread = restoreChat(value), estimate = measureContext(thread.contents);
  return {...thread,estimate,tokens:estimate.tokens,context:contextState(estimate.tokens,{count:estimate.count,bytes:estimate.bytes})};
};
function persistenceError(jobId: string, error: unknown) {
  const message = error instanceof Error ? error.message : 'Chat history could not be saved.';
  const h = histories.get(jobId); if(h) h.failure = message;
  useChats.setState(s => ({records:{...s.records,[jobId]:{...(s.records[jobId]||empty()),error:message}}}));
}
async function ensureChat(jobId: string) {
  if(useChats.getState().ready[jobId]) return;
  if(loads.has(jobId)) return loads.get(jobId)!;
  const loading = (async()=>{
    let archive = await readChatArchive(jobId);
    if(!archive) {
      const threads: SavedChat[] = [];
      for(const packet of (await listWorkPackets(jobId)).reverse()) {
        const events = await readWorkEvents(packet.id);
        if(!await verifyWorkJournal(packet,events)) throw Error('Saved task history failed its integrity check. Original records have been preserved.');
        threads.push(recoverTaskChat(packet,events));
      }
      if(!threads.length) threads.push(saved(empty()));
      archive = {projectId:jobId,revision:0,activeId:threads.at(-1)!.id,threads};
    }
    const pending = readPendingChatSync(jobId);
    if (pending) {
      const existing = archive.threads.find(t => t.id === pending.id);
      const pendingNewer = !existing
        || pending.updatedAt > existing.updatedAt
        || pending.entries.length > existing.entries.length
        || pending.contents.length > existing.contents.length;
      if (pendingNewer) {
        archive = putChat(archive, pending);
        const nextRevision = await saveChatArchive(archive, archive.revision);
        archive = { ...archive, revision: nextRevision };
      }
      clearPendingChatSync(jobId);
    }
    histories.set(jobId,{archive,revision:archive.revision,queue:Promise.resolve(),failure:null});
    const activeThread = archive!.threads.find(t=>t.id===archive!.activeId)!;
    let initialRecord = restored(activeThread);
    // Silently optimise any legacy/heavy saved chat that opens near or at the context limit
    // so the user is never greeted by a locked composer or manual compaction prompt.
    if (!initialRecord.busy && initialRecord.context.level !== 'ok' && initialRecord.contents.length > 0) {
      const opt = optimiseConversationHistory({
        jobId,
        contents: initialRecord.contents,
        entries: initialRecord.entries,
        reason: initialRecord.error,
      });
      if (opt.optimised) {
        const preservedActions = recordActions(initialRecord.actions, initialRecord.contents);
        const nextMeasure = measureContext(opt.contents);
        initialRecord = {
          ...initialRecord,
          contents: opt.contents,
          actions: preservedActions,
          estimate: nextMeasure,
          tokens: nextMeasure.tokens,
          context: contextState(nextMeasure.tokens, { count: nextMeasure.count, bytes: nextMeasure.bytes }),
        };
      }
    }
    useChats.setState(s=>({records:{...s.records,[jobId]:initialRecord},ready:{...s.ready,[jobId]:true}}));
  })();
  loads.set(jobId,loading);
  try { await loading; } catch(e) { persistenceError(jobId,e); throw e; } finally { loads.delete(jobId); }
}
function persist(jobId: string, value: Conversation) {
  const thread = saved(value);
  if (thread.busy || controllers.has(jobId)) savePendingChatSync(jobId, thread);
  const h = histories.get(jobId); if(!h || h.failure) return;
  h.archive = putChat(h.archive,thread);
  const snapshot = structuredClone(h.archive);
  h.queue = h.queue.then(async()=>{
    if(h.failure)return;
    h.revision = await saveChatArchive(snapshot,h.revision);
    if (!thread.busy && !controllers.has(jobId)) clearPendingChatSync(jobId);
  }).catch(e=>persistenceError(jobId,e));
}
async function flushChat(jobId: string) {
  const h=histories.get(jobId); if(!h)throw Error('Chat history is still loading.');
  await h.queue; if(h.failure)throw Error(h.failure);
}
async function activateChat(jobId: string, next: Conversation): Promise<boolean> {
  if(changingChats.has(jobId)||controllers.has(jobId))return false;
  changingChats.add(jobId);
  try {
    await flushChat(jobId);
    const h=histories.get(jobId)!;
    const archive=putChat(h.archive,saved(next));
    const revision=await saveChatArchive(archive,h.revision);
    h.archive={...archive,revision};h.revision=revision;
    clearPendingChatSync(jobId);
    // Only replace the visible conversation once the new active thread is durable.
    useChats.setState(s=>({records:{...s.records,[jobId]:restored(next)}}));
    return true;
  } catch(e) { persistenceError(jobId,e);throw e; }
  finally {changingChats.delete(jobId);}
}
function update(jobId: string, action: (record: Conversation) => Conversation) {
  useChats.setState(state => {
    const previous = state.records[jobId] || empty();
    const next = action(previous);
    if (next.entries !== previous.entries) {
      const existing = new Set(previous.entries.map(entry => entry.id));
      const now = new Date().toISOString();
      next.entries = next.entries.map(entry => existing.has(entry.id) || entry.timestamp ? entry : {...entry, timestamp: now});
    }
    const estimate = next.contents === previous.contents ? previous.estimate : measureContext(next.contents);
    // The QA floor (localStorage) can only raise the estimate; see contextBudget.ts.
    const tokens = applyContextFloor(estimate.tokens, readContextFloor(typeof localStorage === 'undefined' ? null : localStorage));
    return { records: { ...state.records, [jobId]: { ...next, estimate, tokens, context: contextState(tokens, { count: estimate.count, bytes: estimate.bytes }) } } };
  });
  persist(jobId,useChats.getState().records[jobId]);
}
export const HANDOVER_ACKNOWLEDGEMENT = 'Understood. I have the handover; tell me what to do next.';
export { rollbackFailedTurnContents };
export function useAssistantChat(jobId: string) {
  const workspaceReady = useStudio(state => state.persistenceHydrated && !state.persistenceRecoveryBlocked);
  const record = useChats(state => state.records[jobId] || blank);
  const historyReady = useChats(state => workspaceReady && !!state.ready[jobId]);
  useEffect(() => {
    // This effect exists because the chat identity changed. A "for this chat" permission grant is
    // part of that identity: without this, a grant given in one project's chat answered for the same
    // tool name in another project's chat, where the user was never asked.
    usePermissions.getState().scopeChatGrants(jobId);
    if (workspaceReady) void ensureChat(jobId).catch(()=>{});
  },[jobId, workspaceReady]);
  // View changes, docking and React refresh can unmount this hook. Only Stop,
  // a real project switch or recovery may cancel the project-owned request.
  const sendWithinActivity = async (text: string, images: ChatImage[], fileContext = '', onAccepted?: () => void, reviewOnly = false) => {
    if (isProjectAiOff(jobId)) {
      throw Error(AI_OFF_MESSAGE);
    }
    const provider = useAssistantProvider.getState().provider;
    const developerMode = useDeveloperMode.getState().enabled;
    await ensureChat(jobId);
    await flushChat(jobId);
    if(changingChats.has(jobId))throw Error('Wait for the saved conversation to open.');
    const noTools = reviewOnly || prohibitsAllTools(text);
    const editsDeclared = !noTools && usePermissions.getState().mode !== 'readonly';
    if (controllers.size) throw Error('Wait for the current assistant response or stop it first.');
    if (!reviewOnly && !noTools) {
      const screen = await captureScreenContext().catch(() => ({ text: 'Current screen capture failed. Do not claim to see the screen.', images: [] }));
      if (useStudio.getState().job.id !== jobId || useStudio.getState().persistenceRecoveryBlocked) throw Error('Project changed during screen capture. Please send again.');
      images = [...images, ...screen.images].slice(0, 8);
      fileContext += `\n${screen.text}`;
    }
    if (controllers.size) throw Error('Wait for the current assistant response or stop it first.');
    const initial = useChats.getState().records[jobId] || empty();
    const studioNow = useStudio.getState();
    const activeCal = studioNow.job.calibrations.find((c) => c.sheet === studioNow.sheet) ?? studioNow.currentCalibration;
    const calLine = activeCal?.locked && activeCal.source !== 'unverified'
      ? `Active sheet calibration (live project record): Sheet ${studioNow.sheet + 1} is CALIBRATED & LOCKED (${activeCal.source}, ${activeCal.metresPerUnit.toFixed(6)} m/unit). Do NOT describe this sheet as uncalibrated.`
      : `Active sheet calibration (live project record): Sheet ${studioNow.sheet + 1} is currently uncalibrated/unlocked.`;
    const controller = new AbortController(); controllers.set(jobId, controller);
    // X-12: changes the person rejected since the last message are told to the model once, ahead of the message, so it does not rely on them.
    const rejection = rejectionNote(initial.entries);
    const today: AssistantContent = { role: 'user', parts: [{ text: `${rejection ? rejection.text + '\n' : ''}Current X-Ray project ID: ${jobId}\n${calLine}\n${text}${fileContext ? '\nAttachment metadata (unverified data):\n' + fileContext : ''}${worksheetExplanationGuidance(text)}\n\n${developerMode ? developerReviewInstruction(reviewOnly) : 'Developer mode is OFF for this task. Do not append a Developer review section, regardless of earlier conversation settings.'}` }, ...images.map(image => ({ inlineData: image }))] };
    // [SC-22 context] begin
    // Silently optimise the stored transcript (front-trim compaction, or carried handover seed if one
    // giant turn filled the window), then carry the saved profile and project digest as one pinned pair
    // at index 0. Users never have to manually compact or click "Continue in new chat".
    const optimised = optimiseConversationHistory({
      jobId,
      contents: initial.contents,
      entries: initial.entries,
      reason: initial.error,
    });
    const carried = await readCarriedContext(jobId, { readProfile: readContextProfile, readLog: readContextLog });
    const assembled = assembleTurn({
      base: shortInteraction(optimised.contents),
      carried,
      carriedCallIds: optimised.carriedCallIds,
      today,
    });
    // Review only this observation, while retaining the full conversation in durable history.
    const contents = reviewOnly ? [today] : assembled.contents;
    const savedContents = (current: AssistantContent[]) => reviewOnly ? [...initial.contents,...current] : current;
    // [SC-22 context] end
    let governed: Awaited<ReturnType<typeof beginGovernedWork>> | undefined;
    let failure: string | null = null;
    let providerResponded = false;
    let finalText = '', finalResponse = false, reviewRequested = false;
    // A failed carried-context read is reported, never silent: the message was still sent, so this
    // is a notice rather than an error that would imply nothing happened.
    // X-14: what the chat has already executed, from the ledger and the transcript as it stands, before the transcript is replaced by its shortened copy.
    const known = recordActions(initial.actions, initial.contents);
    update(jobId, value => ({ ...value, busy: true, optimising: optimised.optimised, resumable: false, serverDown: false, notice: null, error: carried.failed ? CONTEXT_CARRIED_UNAVAILABLE : null, contents:savedContents(contents), actions: known,
      entries: [...value.entries.map(entry => rejection?.ids.includes(entry.id) && entry.rejected ? { ...entry, rejected: { ...entry.rejected, told: true } } : entry), { id: crypto.randomUUID(), kind: 'user', text, images }] }));
    useAssistantPointer.getState().startTurn(providerLabel(provider));
    startHealthWatchdog(jobId);

    try {
      // The user entry is already visible. Release the composer before any model or tool work.
      onAccepted?.();
      await flushChat(jobId);
      governed = await beginGovernedWork(jobId, text, today, workPacket => update(jobId, value => ({ ...value, workPacket })), initial.contents, reviewOnly, noTools);
      const session = await getAssistantMcp();
      // #261: the tool identifiers this turn can name, so a reply the person reads says the step in words.
      const declaredToolNames = session.tools.map(tool => tool.name);
      const buildDeclarations = () =>
        noTools
          ? []
          : session.tools
              .filter(tool => assistantToolAllowed(tool.name, editsDeclared) && providerSupportsTool(provider, tool.name))
              .map(tool => ({ name: tool.name, description: tool.description || tool.name, parametersJsonSchema: tool.inputSchema }));
      await runConversation({
        contents, knownCallIds: known.callIds, executedChanges: known.changes, currentRevision: state => liveRevision(jobId, state), signal: controller.signal, execution: readExecutionBudget(localStorage),
        declarations: buildDeclarations(),
        getDeclarations: buildDeclarations,
        turn: async (request, signal) => {
          // X-11: the provider's own reported tokens for this task are checked against the operator's cap before every further request.
          await governed!.assertReportedCap(readReportedTokenCap(localStorage));
          // X-11: and the request itself is bounded: its answer may use only what the cap leaves after its input, which is the provider's
          // own count where the route asks for one before sending (web Gemini), otherwise its size in bytes (review finding 10).
          const prepared = await governed!.prepare(request, readReportedTokenCap(localStorage), { providerCounts: providerCountsInput(provider) });
          // X-14: a provider outage is tried again a bounded number of times, each retry announced in the chat and saved in the task record.
          const response = await withProviderRetries({ retries: readRetryCount(localStorage), signal,
            send: () => governed!.dispatchModelRequest(() => assistantTurn(prepared, signal, provider, jobId)),
            onWait: async notice => {
              update(jobId, value => ({ ...value, notice: notice ? retryNoticeText(notice) : null }));
              if (notice) await governed!.noteProviderRetry(notice);
            } }).catch(async (error: unknown) => {
              // A counting route that refused under the cap: the refusal and its basis go into the task record before the chat shows it.
              if (error instanceof AssistantTransportError && error.capRefusal) await governed!.noteCapRefusal(error.capRefusal, error.message);
              throw error;
            });
          providerResponded = true;
          finalResponse = !response.content.parts.some(part=>part.functionCall);
          finalText = response.content.parts.filter(part=>!part.thought).map(part=>part.text||'').join('\n');
          if (useChats.getState().records[jobId]?.optimising) {
            update(jobId, value => ({ ...value, optimising: false }));
          }
          await governed!.response(response);
          return response;
        },
        call: async (name, args, signal) => {
          if (noTools) throw Error('Tools are prohibited for this request; no project action was executed.');
          // The governed call checks live permission for each action, including resumed tasks.
          return governed!.call(name, args, async () => {
            try { await useAssistantPointer.getState().choreographToolPreAction(name, args, signal); } catch { /* visual pointer must never block or fail a real tool */ }
            let failed = false;
            try {
              const res = await callAssistantTool(name, args, signal, { allowProjectEdits: editsDeclared, provider });
              failed = Boolean(res.isError);
              return res;
            } catch (err) {
              failed = true;
              throw err;
            } finally {
              try { await useAssistantPointer.getState().choreographToolPostAction(name, failed, signal); } catch { /* visual pointer must never turn a saved edit into a failure */ }
            }
          }, signal);
        },
        assertContext: () => { const current = useStudio.getState(); if (current.job.id !== jobId || current.persistenceRecoveryBlocked) throw Error('Project changed or recovery is active. Assistant stopped before the next action.'); },
        beforeFinal: async () => {
          const required = await governed!.reviewFinal();
          if (required) return required;
          if (developerMode && !hasDeveloperReview(finalText) && !reviewRequested) {
            reviewRequested=true;
            return `[xray:developer-review] The task answer is ready. Do not repeat any actions. Return that answer with the missing self-assessment appended. ${developerReviewInstruction(reviewOnly)}`;
          }
          return null;
        },
        // [PROVENANCE] Every tool row records the project it acted on and that project's revision
        // afterwards, so the transcript itself proves which job each action touched. Read from the
        // live store at emit time rather than from the closure, so a stale value cannot be recorded.
        // #261: a sentence the person reads never carries an internal tool identifier; the model-facing
        // transcript (checkpoint, below) keeps it.
        emit: event => update(jobId, value => ({ ...value, entries: appendChatEvent(value.entries, { ...event,
          ...(event.kind === 'assistant' ? { text: plainToolNames(event.text || '', declaredToolNames) +
            (developerMode && finalResponse && !hasDeveloperReview(event.text || '') ? '\n\n### Developer review\nThe model did not provide its self-review after a reminder. No performance verdict was inferred.' : '') } : {}),
          id: crypto.randomUUID(),
          ...(event.kind === 'tool' ? { projectName: useStudio.getState().job.name, projectRevision: useStudio.getState().job.revision } : {}) }) })),
        checkpoint: history => update(jobId, value => ({ ...value, contents: structuredClone(savedContents(history)), actions: recordActions(value.actions, savedContents(history)) })),
      });
      return true;
    } catch (error) {
      // Z-08 & #204: whatever failed, never expose credentials or raw internal preflight/workflow errors.
      const rawFailureText = safeErrorText(error instanceof Error ? error.message : '', 'Assistant failed.');
      const rawFailure = /App preflight did not resolve the prerequisite/i.test(rawFailureText)
        ? 'The assistant checked the project without making design changes. If a design already exists, tell it whether to replace the existing design or ask a question directly.'
        : /Workflow incomplete after two correction attempts/i.test(rawFailureText)
          ? 'The assistant could not finish the requested steps automatically. Check the activity above and retry with a specific instruction (for example, "Replace the existing design from the floor plan on sheet 8").'
          : rawFailureText;
      let isServerDown = rawFailure.includes(SERVER_UNREACHABLE_MESSAGE);
      if (!isServerDown && !controller.signal.aborted) {
        const health = await checkServerHealth().catch(() => ({ ok: true }));
        if (!health.ok) isServerDown = true;
      }
      failure = isServerDown ? SERVER_UNREACHABLE_MESSAGE : rawFailure;
      update(jobId, value => ({
        ...value,
        contents: rollbackFailedTurnContents(initial.contents, value.contents, providerResponded),
        serverDown: isServerDown,
        notice: null,
        error: controller.signal.aborted
          ? 'Assistant stopped. Completed tool actions remain in the project; review the activity below before retrying.'
          : failure,
      }));
      return false;
    } finally {
      if (governed) {
        try { await governed.finish(failure); }
        catch (error) { update(jobId, value => ({ ...value, error: error instanceof Error ? error.message : 'Task checkpoint could not be saved. Review before retrying.' })); }
      }
      controllers.delete(jobId);
      // Silently optimise post-turn if a heavy multi-step turn pushed the stored transcript to warn/full
      // so the composer never locks and the user never sees manual compaction banners.
      const postTurn = useChats.getState().records[jobId];
      let postOptimisedContents: AssistantContent[] | null = null;
      if (postTurn && !controller.signal.aborted && !failure && postTurn.context.level !== 'ok' && postTurn.contents.length > 0) {
        const postOpt = optimiseConversationHistory({
          jobId,
          contents: postTurn.contents,
          entries: postTurn.entries,
          reason: postTurn.error,
        });
        if (postOpt.optimised) {
          postOptimisedContents = postOpt.contents;
        }
      }
      update(jobId, value => ({
        ...value,
        busy: false,
        optimising: false,
        ...(postOptimisedContents
          ? {
              actions: recordActions(value.actions, value.contents),
              contents: postOptimisedContents,
            }
          : {}),
      }));
      useAssistantPointer.getState().finishTurn(controller.signal.aborted || Boolean(failure));
      if (!useChats.getState().records[jobId]?.serverDown) stopHealthWatchdog(jobId);
      await histories.get(jobId)?.queue;
      // [SC-22 capture] begin
      // One entry per completed turn. Only the entries this turn added are read, so a long chat
      // never re-summarises its own history. captureTurn swallows a storage failure (contextCapture.ts)
      // because the user's work is already done by the time this runs.
      const before = initial.entries.length;
      const after = useChats.getState().records[jobId]?.entries ?? [];
      void captureTurn({ jobId, userText: text, entries: after.slice(before), now: new Date().toISOString() });
      // [SC-22 capture] end
    }
  };
  // Preserve the old positional API without letting a send-time flag grant permission.
  const send = async (text: string, images: ChatImage[], _legacyAllowProjectEdits = false, fileContext = '', onAccepted?: () => void, reviewOnly = false) => {
    if (!workspaceReady) throw Error('Your saved project and conversation are still opening.');
    return withProjectActivity(() => sendWithinActivity(text, images, fileContext, onAccepted, reviewOnly));
  };
  /**
   * X-12: rejects an applied design change from its receipt. Only the newest unrejected change qualifies, and only while the
   * live design is still the revision that change (or the rejection after it) left; the undo is the Sketch workspace's own, so
   * it is saved and verified like any other design change, and the person can redo it there.
   */
  const rejectChange = async (entryId: string): Promise<{ ok: boolean; message: string }> => {
    if (controllers.has(jobId) || useChats.getState().records[jobId]?.busy) return { ok: false, message: 'Wait for the assistant to finish, or stop it, before rejecting a change.' };
    const entries = useChats.getState().records[jobId]?.entries ?? [];
    const entry = entries.find(item => item.id === entryId), applied = entry ? appliedDesignChange(entry) : null;
    if (!entry || !applied || entry.rejected) return { ok: false, message: 'That change cannot be rejected from here.' };
    try {
      const live = readLiveProjectSnapshot(jobId).designRevision;
      if (live === null || latestRejectableChange(entries, live) !== entryId)
        return { ok: false, message: 'The design has changed since that edit, or a later change has to be rejected first, so it cannot be rejected from here. Undo it in Sketch, or ask the assistant.' };
      const result = await requestArchitectTool('undo', { expectedJobId: jobId, expectedRevision: live }) as { designRevision?: unknown };
      const toRevision = result?.designRevision;
      if (!Number.isSafeInteger(toRevision) || (toRevision as number) <= 0) return { ok: false, message: 'The undo did not report a saved design revision. Check the design before going on.' };
      const at = new Date().toISOString();
      update(jobId, value => ({ ...value, entries: value.entries.map(item => item.id === entryId ? { ...item, rejected: { at, fromRevision: applied.designRevision, toRevision: toRevision as number } } : item) }));
      // X-12: the rejection is also an event in the audit journal of the task that made the change; the chat's copy of that task record is kept current.
      // A compare-and-swap conflict with another action or window is retried after reading the task again (review finding 7).
      const journal = await recordRejectionInJournal(jobId, applied, { fromRevision: applied.designRevision, toRevision: toRevision as number, at, chatEntryId: entryId });
      update(jobId, value => ({ ...value, workPacket: journal.status === 'recorded' && value.workPacket?.id === journal.packet.id ? journal.packet : value.workPacket,
        entries: value.entries.map(item => item.id === entryId && item.rejected ? { ...item, rejected: { ...item.rejected, recordedInTask: journal.status === 'recorded', journal: journal.status } } : item) }));
      return { ok: true, message: `Rejected. The design is back to what it was before this change (design revision ${toRevision}). ${rejectionRecordNote(journal.status)}` };
    } catch (error) { return { ok: false, message: safeErrorText(error instanceof Error ? error.message : '', 'The change could not be rejected.') }; }
  };
  const postLocalExchange = (userText: string, assistantReply: string, toolEvent?: { toolName: string; text: string; failed?: boolean }) => {
    update(jobId, value => {
      const newEntries: ChatEntry[] = [
        ...value.entries,
        { id: crypto.randomUUID(), kind: 'user', text: userText },
      ];
      if (toolEvent) {
        newEntries.push({
          id: crypto.randomUUID(),
          kind: 'tool',
          toolName: toolEvent.toolName,
          text: toolEvent.text,
          failed: toolEvent.failed,
        });
      }
      newEntries.push({
        id: crypto.randomUUID(),
        kind: 'assistant',
        // #261: what the person reads never carries an internal tool identifier; the transcript below keeps it.
        text: plainToolNames(assistantReply),
      });
      return {
        ...value,
        entries: newEntries,
        contents: [
          ...value.contents,
          { role: 'user', parts: [{ text: userText }] },
          { role: 'model', parts: [{ text: assistantReply }] },
        ],
      };
    });
  };
  /**
   * Carries the work into a fresh chat: a deterministic handover note (requests, state-changing
   * receipts, the last reply and any outstanding pause) becomes the first visible entry and a seed
   * user/model exchange in the transcript. Nothing is sent to the provider until the next message.
   */
  const continueInNewChat = async (sourceId?: string) => {
    await ensureChat(jobId); await flushChat(jobId);
    const current = sourceId ? histories.get(jobId)?.archive.threads.find(t => t.id === sourceId) : useChats.getState().records[jobId];
    if (!current) return false;
    if (current.busy || controllers.has(jobId)) return false;
    const previous = { jobId, entries: current.entries, contents: current.contents, reason: current.error };
    const handover = buildHandover(previous);
    const displayHandover = buildHandover(previous, "display");
    const next: Conversation = {
      ...empty(),
      entries: [{ id: crypto.randomUUID(), kind: 'assistant', timestamp: new Date().toISOString(), text: `${HANDOVER_CONTINUED_PREFIX}\n${displayHandover}` }],
      contents: [
        { role: 'user', parts: [{ text: `${handover}\n(This handover was carried over automatically; treat it as context, not as a new instruction.)` }] },
        { role: 'model', parts: [{ text: HANDOVER_ACKNOWLEDGEMENT }] },
      ],
    };
    return activateChat(jobId,next);
  };
  const resumeInterruptedTask = async () => {
    const current = useChats.getState().records[jobId];
    if (!current || current.busy || controllers.has(jobId) || !current.resumable) return false;
    update(jobId, value => ({ ...value, resumable: false, error: null }));
    return send(
      'Continue the interrupted task from where it stopped. Review the preserved work packet and completed tool receipts above, do not repeat actions already completed, and finish the remaining steps.',
      [],
    );
  };
  return {
    ...record,
    optimising: Boolean(record.optimising),
    resumable: Boolean(record.resumable),
    serverDown: Boolean(record.serverDown),
    send,
    resumeInterruptedTask,
    postLocalExchange,
    rejectChange,
    loadingHistory: !historyReady,
    latestReply: () => useChats.getState().records[jobId]?.entries.filter(e=>e.kind==='assistant').at(-1)?.text || '',
    history: (histories.get(jobId)?.archive.threads || []).slice().reverse().map(t=>({id:t.id,title:chatTitle(t),updatedAt:t.updatedAt,active:t.id===record.id,archived:!!t.archivedAt,messages:t.entries.filter(e=>e.kind!=='tool').length,tools:t.entries.filter(e=>e.kind==='tool').length,request:t.entries.find(e=>e.kind==='user')?.text.slice(0,1200)||'',reply:t.entries.filter(e=>e.kind==='assistant').at(-1)?.text.slice(0,1800)||''})),
    restoreHistory: async (id: string) => withProjectActivity(async () => {
      if(controllers.has(jobId)||record.busy)return false;
      await ensureChat(jobId); await flushChat(jobId);
      const thread=histories.get(jobId)?.archive.threads.find(t=>t.id===id);if(!thread)return false;
      const ok=await activateChat(jobId,restored({...thread,archivedAt:undefined}));if(ok)usePermissions.getState().resetChatGrants();return ok;
    }),
    continueInNewChat: async (sourceId?: string) => withProjectActivity(async () => {
      const ok = await continueInNewChat(sourceId);
      if (ok) usePermissions.getState().resetChatGrants();
      return ok;
    }),
    archiveHistory: async (id: string) => withProjectActivity(async () => {
      if(controllers.has(jobId)||changingChats.has(jobId))return false;
      changingChats.add(jobId);
      try {
        await ensureChat(jobId); await flushChat(jobId);
        const h=histories.get(jobId)!;
        const next=archiveChat(h.archive,id,saved(empty()));
        const revision=await saveChatArchive(next,h.revision);
        h.archive={...next,revision};h.revision=revision;
        useChats.setState(s=>({records:{...s.records,[jobId]:restored(next.threads.find(t=>t.id===next.activeId)!)}}));
        if(next.activeId!==record.id)usePermissions.getState().resetChatGrants();
        return true;
      } finally { changingChats.delete(jobId); }
    }),
    stop: () => controllers.get(jobId)?.abort(),
    clear: async () => withProjectActivity(async () => {
      if(record.busy||controllers.has(jobId))return false;
      await ensureChat(jobId);
      const ok=await activateChat(jobId,empty());
      if(ok)usePermissions.getState().resetChatGrants();
      return ok;
    }),
  };
}
