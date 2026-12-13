import { safeErrorText } from "../../lib/credentialShapes";
import { NccResultCards } from './NccResultCards';
import type { NccMatch } from './nccReferences';
import { readNccMatches } from './nccResultReferences';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, EyeOff, LoaderCircle, MousePointer2 } from 'lucide-react';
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
 * A tool receipt in plain words: title, status and a one-line summary. The raw receipt stays in the
 * DOM but hidden (never displayed, skipped by assistive technology) so automated checks keep their contract.
 */
function ToolRow({ entry, canReject = false, onRejectChange }: { entry: ChatEntry; canReject?: boolean; onRejectChange?: (entryId: string) => Promise<{ ok: boolean; message: string }> }) {
  const view = describeToolReceipt(entry);
  // X-12: rejecting an applied design change from its own receipt. The outcome stays beside the receipt it belongs to.
  const [working, setWorking] = useState(false), [outcome, setOutcome] = useState<{ ok: boolean; message: string } | null>(null);
  const reject = async () => { if (!onRejectChange) return; setWorking(true); try { setOutcome(await onRejectChange(entry.id)); } finally { setWorking(false); } };
  const Icon = view.status === 'running' ? LoaderCircle : view.status === 'failed' ? AlertTriangle : CheckCircle2;
  return <div className={`assistant-tool-row is-${view.status}`}>
    <strong className="assistant-tool-name" hidden>{entry.toolName}</strong>
    <Icon size={14} className={`assistant-tool-icon${view.status === 'running' ? ' is-spinning' : ''}`} aria-hidden="true" />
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
  const message = approvalPending ? 'Waiting for your decision'
    : receipt?.status === 'running' ? receipt.title
    : last?.failed ? 'Last step failed or was skipped. Waiting for the assistant'
    : 'Waiting for the assistant';
  return <div className="assistant-working-row">
    <p role="status" className="assistant-working">
      <LoaderCircle size={14} className="is-spinning" aria-hidden="true" />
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
