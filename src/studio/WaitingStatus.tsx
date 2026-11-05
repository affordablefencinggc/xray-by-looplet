import { useEffect, useState } from "react";
import { LoopletMark } from "./LoopletMark";
import { elapsedLabel, waitingNote } from "./waitingNotes.ts";
import "./waitingStatus.css";

/** Whole seconds since this component mounted: a wait is shown only while it lasts, so mounting is when it began. Read from the clock each time, so a tab that was in the background shows the true time when it comes back. */
export function useElapsedSeconds(): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 500);
    return () => window.clearInterval(timer);
  }, []);
  return seconds;
}

/**
 * The proof of life for any wait: a spinner, a bar that moves, a clock that keeps counting and, once the wait runs long, a plain note. Mount it while the work
 * runs and unmount it when the work ends. `limitSeconds` is the time the work is allowed, when there is one.
 */
export function WaitingStatus({ limitSeconds }: { limitSeconds?: number }) {
  const seconds = useElapsedSeconds();
  const note = waitingNote(seconds, limitSeconds);
  return (
    <div className="waiting-status" data-testid="waiting-status">
      <LoopletMark size={36} spinning />
      <div className="waiting-bar" role="progressbar" aria-label="Working. How long it will take is not known." data-testid="waiting-bar"><span /></div>
      <p className="waiting-clock" aria-live="off" data-testid="waiting-clock">Working for {elapsedLabel(seconds)}</p>
      {note && <p className="waiting-note" data-testid="waiting-note">{note}</p>}
    </div>
  );
}
