import { useEffect, useRef, useState, type ReactNode } from "react";
import { WorkspaceDialog } from "../WorkspaceDialog";

export function useDesignConfirmation() {
  const [message, setMessage] = useState<{ text: string; detail?: ReactNode } | null>(null);
  const pending = useRef<((accepted: boolean) => void) | null>(null);
  // React also runs this when it hides the tree (and only the setup when it shows it again, with the state kept): a question still open is answered no here, so its dialog closes with it.
  // Left on screen, its Confirm button would resolve nothing and the change would silently not be made.
  useEffect(() => () => { pending.current?.(false); setMessage(null); }, []);
  const finish = (accepted: boolean) => {
    pending.current?.(accepted);
    pending.current = null;
    setMessage(null);
  };
  /** I-13: `detail` is shown under the sentence and above the two choices, for example a drawn preview of what an import would bring. */
  const confirmDesign = (text: string, detail?: ReactNode) => new Promise<boolean>(resolve => {
    pending.current?.(false);
    pending.current = resolve;
    setMessage({ text, detail });
  });
  const confirmation = message === null ? null : (
    <WorkspaceDialog title="Review design change" onClose={() => finish(false)}>
      <div className="arch-confirmation">
        <p>{message.text}</p>
        {message.detail}
        <div className="arch-button-row">
          <button autoFocus onClick={() => finish(false)}>Cancel change</button>
          <button onClick={() => finish(true)}>Confirm design change</button>
        </div>
      </div>
    </WorkspaceDialog>
  );
  return { confirmDesign, confirmation };
}
