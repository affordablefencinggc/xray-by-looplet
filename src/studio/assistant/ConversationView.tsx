import { safeErrorText } from "../../lib/credentialShapes";
import { NccResultCards } from './NccResultCards';
import type { NccMatch } from './nccReferences';
import { readNccMatches } from './nccResultReferences';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, EyeOff, MousePointer2 } from 'lucide-react';
import { useAssistantPointer } from './assistantPointer';
import type { ChatEntry } from './useAssistantChat';
import type { ChatImage } from './conversation';
import { SELECT_SHAPE_SUGGESTION, USE_IMAGE_SUGGESTION, latestReplyImage, parseReplyOptions, hasCurrentReplyChoices, type ReplyOption } from './richReply';
import { HANDOVER_CONTINUED_PREFIX } from './contextBudget';
import { useCanvasPick } from './canvasReference';
import { ReplyBlocks } from './ReplyBlocks';
import { displayProjectName } from '../projectIdentity';
import { describeToolReceipt } from './toolReceipt';
import { elapsedLabel } from '../waitingNotes';
import { usePermissions } from './permissions';
import { rejectionRecordNote } from './rejectionJournal';
import { quoteIntoComposer, referenceEntityById } from './referenceById';
import '../liveAssistant.css';
import './retryNotice.css';

export type ConversationViewProps = {
  startedAt?: string;
  selectedNcc?: NccMatch[]; onSelectNcc?: (match: NccMatch) => void;
  entries: ChatEntry[]; busy: boolean; error: string | null; loadingHistory?: boolean;
  /** The wait before an automatic retry after a provider outage (X-14), shown while it lasts. */
  notice?: string | null;
  /** The one applied design change that may be rejected now (rejectChange.ts), and the action that rejects it (X-12). */
  rejectableChangeId?: string | null; onRejectChange?: (entryId: string) => Promise<{ ok: boolean; message: string }>;
  /** Sends the clicked pill or inline text immediately (same attachments and permission as the composer). */
  onAction?: (text: string) => void;
  /** Adds a chat image to the pending attachments as a "Reference". */
  onAttachImage?: (image: ChatImage) => void;
  /** Context-aware next-step pills from `suggestionsFor`; rendered below the last assistant entry. */
  suggestions?: string[];
  /** True while the composer is unavailable (busy, reading images or the context is full). */
  disabled?: boolean;
};

const SELECT_SHAPE_PROMPT = 'Click a wall, opening, room, slab, roof or model part to reference it in the chat.';

/** Clickable choices under one assistant reply; the last reply also gets the inline "Other…" input. */
function ReplyOptions({ options, stale, disabled, inline, onAction }: { options: ReplyOption[]; stale: boolean; disabled: boolean; inline: boolean; onAction?: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  const submit = () => {
    const value = text.trim();
    if (!value || disabled) return;
    onAction?.(value);
    setText(''); setOpen(false);
  };
  return <div className="assistant-reply-options" role="group" aria-label={stale ? 'Earlier reply options' : 'Reply options'} data-stale={stale || undefined}>
    {options.map((option, index) => <button key={`${index}-${option.send}`} type="button" className="assistant-pill assistant-pill-option" title={stale ? `Earlier choice: ${option.send}` : option.send} disabled={disabled || stale} onClick={() => onAction?.(option.send)}><span className="assistant-pill-index" aria-hidden="true">{index + 1}</span>{option.label}</button>)}
    {inline && !open && <button type="button" className="assistant-pill assistant-pill-other" disabled={disabled} aria-label="Type another answer" onClick={() => setOpen(true)}>Other…</button>}
    {inline && open && <div className="assistant-inline-reply">
      <label className="sr-only" htmlFor="assistant-inline-input">Type another answer</label>
      <input ref={input} id="assistant-inline-input" className="assistant-inline-input" type="text" maxLength={1500} value={text} placeholder="Type your answer… Enter sends, Esc closes" disabled={disabled}
        onChange={event => setText(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); event.stopPropagation(); submit(); }
          else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setText(''); setOpen(false); }
        }} />
      <button type="button" className="assistant-pill" aria-label="Send inline answer" disabled={disabled || !text.trim()} onClick={submit}>Send</button>
    </div>}
  </div>;
}

/**
 * Mini Perfect-Planner GPT mascot icon for Live Assistant step dots:
 * - running={true}: legs actively stride + trailing speed lines while working on a step.
 * - running={false}: legs stop still while thinking / waiting for the assistant.
 */
function GptRunnerIcon({ running, size = 20, className = '' }: { running: boolean; size?: number; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 256 256"
      className={`gpt-runner-icon ${running ? 'is-running' : 'is-thinking'}${className ? ` ${className}` : ''}`}
      data-runner-state={running ? 'running' : 'thinking'}
      aria-hidden="true"
    >
      {running && (
        <g
          className="gpt-runner-speed-lines"
          fill="none"
          stroke="#10A37F"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray="24 10"
          opacity="0.78"
        >
          <path d="M11 82h49M4 111h42M18 140h47" />
        </g>
      )}
      <g className="gpt-runner-left-leg">
        <g transform={running ? 'translate(182 0) scale(-1 1)' : undefined}>
          <path d="M91 154C91 174 88 195 86 216" fill="none" stroke="#2C211B" strokeWidth="24" strokeLinecap="round" />
          <path d="M91 154C91 174 88 195 86 216" fill="none" stroke="#E8C39E" strokeWidth="16" strokeLinecap="round" />
          <path d="M86 207C76 210 62 218 61 228C60 237 70 242 83 242H106C113 242 116 237 113 230C110 223 100 217 91 213Z" fill="#252A32" stroke="#2C211B" strokeWidth="5" strokeLinejoin="round" />
          <path d="M63 232C72 236 94 236 113 232" fill="none" stroke="#F8F4ED" strokeWidth="7" strokeLinecap="round" />
          <path d="M80 219l15 5M76 224l16 5" fill="none" stroke="#F8F4ED" strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>
      <g className="gpt-runner-right-leg">
        <path d="M165 154C165 174 168 195 170 216" fill="none" stroke="#2C211B" strokeWidth="24" strokeLinecap="round" />
        <path d="M165 154C165 174 168 195 170 216" fill="none" stroke="#E8C39E" strokeWidth="16" strokeLinecap="round" />
        <path d="M170 207C180 210 194 218 195 228C196 237 186 242 173 242H150C143 242 140 237 143 230C146 223 156 217 165 213Z" fill="#252A32" stroke="#2C211B" strokeWidth="5" strokeLinejoin="round" />
        <path d="M193 232C184 236 162 236 143 232" fill="none" stroke="#F8F4ED" strokeWidth="7" strokeLinecap="round" />
        <path d="M176 219l-15 5M180 224l-16 5" fill="none" stroke="#F8F4ED" strokeWidth="3" strokeLinecap="round" />
      </g>
      <g className="gpt-runner-body" fill="#111827">
        <g transform="translate(36 4) scale(7.666667)">
          <path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z" />
        </g>
      </g>
    </svg>
  );
}

/**
 * A tool receipt in plain words: title, status and a one-line summary. The raw receipt stays in the
 * DOM but hidden (never displayed, skipped by assistive technology) so automated checks keep their contract.
 */
function ToolRow({ entry, canReject = false, onRejectChange }: { entry: ChatEntry; canReject?: boolean; onRejectChange?: (entryId: string) => Promise<{ ok: boolean; message: string }> }) {
  const view = describeToolReceipt(entry);
  // X-12: rejecting an applied design change from its own receipt. The outcome stays beside the receipt it belongs to.
  const [working, setWorking] = useState(false), [outcome, setOutcome] = useState<{ ok: boolean; message: string } | null>(null);
  const reject = async () => { if (!onRejectChange) return; setWorking(true); try { setOutcome(await onRejectChange(entry.id)); } finally { setWorking(false); } };
  const Icon = view.status === 'failed' ? AlertTriangle : CheckCircle2;
  return <div className={`assistant-tool-row is-${view.status}`}>
    <strong className="assistant-tool-name" hidden>{entry.toolName}</strong>
    {view.status === 'running'
      ? <GptRunnerIcon running size={20} className="assistant-tool-icon" />
      : <Icon size={14} className="assistant-tool-icon" aria-hidden="true" />}
    <span className="assistant-tool-title">{view.title}</span>
    <span className="assistant-tool-summary">{view.summary}</span>
    {/* [PROVENANCE] Which project this action landed in, and the revision it left behind. Shown on
        completed rows so the transcript itself answers "whose work did this touch?". */}
    {view.status !== 'running' && entry.projectName && (
      <span className="assistant-tool-project" title="The project this action was recorded against">
        in {displayProjectName(entry.projectName)}
        {typeof entry.projectRevision === 'number' ? ` · revision ${entry.projectRevision}` : ''}
      </span>
    )}
    {entry.rejected && <span className="assistant-tool-rejected" data-rejected>Rejected by you. The design is back to what it was before this change (design revision {entry.rejected.toRevision}).{(() => { const r = entry.rejected, status = r.journal ?? (r.recordedInTask === true ? 'recorded' : r.recordedInTask === false ? 'no-task' : null); return status ? ' ' + rejectionRecordNote(status) : ''; })()}</span>}
    {canReject && !entry.rejected && onRejectChange && <button type="button" className="assistant-pill assistant-reject-change" aria-label="Reject this change" disabled={working} onClick={() => void reject()}>Reject this change</button>}
    {outcome && !entry.rejected && <span role="status" className="assistant-tool-reject-outcome" data-ok={outcome.ok}>{outcome.message}</span>}
    <span className="assistant-receipt-raw" hidden aria-hidden="true">{view.status === 'running' ? entry.text : view.status === 'failed' ? `Action failed — inspect details${entry.text}` : `Tool result${entry.text}`}</span>
  </div>;
}

function ActivityStatus({ last }: { last?: ChatEntry }) {
  const approvalPending = usePermissions(state => !!state.pending);
  const pointerVisible = useAssistantPointer(state => state.visible);
  const togglePointer = useAssistantPointer(state => state.toggleVisible);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const receipt = last?.kind === 'tool' ? describeToolReceipt(last) : null;
  const pointerPhase = useAssistantPointer(state => state.phase);
  const isActivelyWorking = !approvalPending && (receipt?.status === 'running' || pointerPhase === 'tool');
  const message = approvalPending ? 'Waiting for your decision'
    : receipt?.status === 'running' ? receipt.title
    : last?.failed ? 'Last step failed or was skipped. Waiting for the assistant'
    : 'Waiting for the assistant';
  return <div className={`assistant-working-row${isActivelyWorking ? ' is-chrome-active' : ' is-thinking'}`}>
    <p role="status" className="assistant-working">
      <GptRunnerIcon running={isActivelyWorking} size={20} />
      <span>{message} <span role="timer" aria-live="off">· {elapsedLabel(seconds)}</span>
        {!approvalPending && seconds >= 45 && ' since the last update. You can stop and review completed actions.'}</span>
    </p>
    <button
      type="button"
      className="assistant-working-pointer-btn"
      data-testid="assistant-pointer-inline-toggle"
      aria-pressed={pointerVisible}
      aria-label={pointerVisible ? 'Hide assistant mouse' : 'Show assistant mouse'}
      title={pointerVisible ? 'Hide the live assistant mouse cursor' : 'Show the live assistant mouse cursor'}
      onClick={togglePointer}
    >
      <MousePointer2 size={12} aria-hidden="true" />
      <span>{pointerVisible ? 'Hide mouse' : 'Show mouse'}</span>
      {pointerVisible ? <EyeOff size={12} aria-hidden="true" /> : <Eye size={12} aria-hidden="true" />}
    </button>
  </div>;
}

export function ConversationView({ startedAt, selectedNcc = [], onSelectNcc, entries, busy, error, notice = null, rejectableChangeId = null, onRejectChange, loadingHistory = false, onAction, onAttachImage, suggestions, disabled = false }: ConversationViewProps) {
  // The seeded handover note is context, never a set of choices to re-send.
  const parsed = useMemo(() => new Map(entries.filter(entry => entry.kind === 'assistant' && !entry.text.startsWith(HANDOVER_CONTINUED_PREFIX)).map(entry => [entry.id, parseReplyOptions(entry.text)] as const)), [entries]);
  const lastAssistantId = [...entries].reverse().find(entry => entry.kind === 'assistant')?.id;
  const replyImage = latestReplyImage(entries);
  const hasChoices = hasCurrentReplyChoices(entries.map(entry => {
    let selectableReference = entry.kind !== 'user' && !!onAttachImage && !!entry.images?.length;
    if (entry.kind === 'tool' && entry.toolName === 'search_standards_library' && !entry.failed && onSelectNcc) {
      try { selectableReference ||= readNccMatches(JSON.parse(entry.text).matches).length > 0; } catch { /* No rendered references. */ }
    }
    return { kind: entry.kind, text: entry.text.startsWith(HANDOVER_CONTINUED_PREFIX) ? '' : entry.text, selectableReference };
  }));
  const locked = disabled || busy;
  const suggest = (text: string) => {
    if (text === SELECT_SHAPE_SUGGESTION) { useCanvasPick.getState().start({ prompt: SELECT_SHAPE_PROMPT, accept: ['architect-entity', 'source-part'] }); return; }
    if (text === USE_IMAGE_SUGGESTION) { if (replyImage) onAttachImage?.(replyImage); return; }
    onAction?.(text);
  };
  return <>
  <div className="assistant-conversation" role="log" aria-label="Assistant conversation" aria-live="polite">
    {!loadingHistory && <p className="assistant-conversation-start">{startedAt ? <>Conversation started <time dateTime={startedAt}>{new Date(startedAt).toLocaleString()}</time></> : 'Conversation start time was not recorded'}</p>}
    {!entries.length && !loadingHistory && <p className="assistant-welcome">Ask about your project, draw a layout, search the web or attach an image. Tool activity and source links appear here.</p>}
    {entries.map(entry => {
      const reply = entry.kind === 'assistant' ? parsed.get(entry.id) : undefined;
      const last = entry.id === lastAssistantId;
      const handover = entry.kind === 'assistant' && entry.text.startsWith(HANDOVER_CONTINUED_PREFIX);
      return <article key={entry.id} className={`assistant-chat-entry is-${entry.kind}${handover ? ' is-handover' : ''}`} data-tool={entry.toolName} data-failed={entry.failed || undefined}>
        {entry.kind === 'tool'
          ? <ToolRow entry={entry} canReject={entry.id === rejectableChangeId && !busy} onRejectChange={onRejectChange} />
          : <>
            <strong>{entry.kind === 'user' ? 'You' : 'Assistant'}</strong>
            {entry.kind === 'user'
              ? <p>{entry.text}</p>
              : <ReplyBlocks text={entry.text} disabled={locked} onReply={quote => quoteIntoComposer(quote)} onReference={id => void referenceEntityById(id)} />}
          </>}
        {entry.kind === 'tool' && entry.toolName === 'search_standards_library' && !entry.failed && onSelectNcc && <NccResultCards receipt={entry.text} selected={selectedNcc} disabled={locked} onSelect={onSelectNcc} />}
        {entry.images?.map((image, index) => <figure key={index}>
          <img src={`data:${image.mimeType};base64,${image.data}`} alt={entry.kind === 'user' ? `Attached reference ${index + 1}` : `Assistant tool image ${index + 1}`} />
          <figcaption>{entry.kind === 'user' ? 'Attached reference' : 'Image result'}</figcaption>
          {entry.kind !== 'user' && onAttachImage && <button type="button" className="assistant-pill assistant-image-reference" aria-label={`Use image ${index + 1} as reference`} disabled={locked} onClick={() => onAttachImage(image)}>Use as reference</button>}
        </figure>)}
        {!!entry.sources?.length && <ul className="assistant-sources" aria-label="Web sources">{entry.sources.map((source, index) => <li key={`${source.url}-${index}`}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title || source.url}</a></li>)}</ul>}
        {reply && (reply.options.length > 0 || (last && reply.questions.length > 0)) && <ReplyOptions key={`${entry.id}-${last}`} options={reply.options} stale={!last} inline={last} disabled={locked} onAction={onAction} />}
        {entry.kind !== 'tool' && <small className="assistant-message-time">{entry.timestamp ? <time dateTime={entry.timestamp} title={new Date(entry.timestamp).toLocaleString()}>{new Date(entry.timestamp).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</time> : 'Time not recorded'}</small>}
      </article>;
    })}
    {notice && <p role="status" className="assistant-retry-notice" data-retry-notice>{safeErrorText(notice, "")}</p>}
    {busy && !notice && <ActivityStatus key={entries.at(-1)?.id + ':' + entries.at(-1)?.timestamp + ':' + entries.at(-1)?.text.length} last={entries.at(-1)} />}
    {error && <p className="assistant-chat-error" role="alert">{safeErrorText(error, "")}</p>}
  </div>
  {/* Suggestions sit outside the live region so screen readers are not re-read every pill after each reply. */}
  {!busy && !hasChoices && !!suggestions?.length && <div className="assistant-suggestions" role="group" aria-label="Suggested next steps">
    {suggestions.map(text => <button key={text} type="button" className="assistant-pill assistant-suggestion" disabled={text === SELECT_SHAPE_SUGGESTION ? busy : (locked || (text === USE_IMAGE_SUGGESTION && !replyImage))} onClick={() => suggest(text)}>{text}</button>)}
  </div>}
  </>;
}
