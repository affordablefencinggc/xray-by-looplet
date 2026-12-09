import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * CR-02: Non-modal visible inline confirmation bar rendered beside the inspector / top of the workspace
 * so design state and the drawing canvas are never hidden behind a blocking dialog.
 */
export function useDesignConfirmation() {
  const [message, setMessage] = useState<{ text: string; detail?: ReactNode } | null>(null);
  const pending = useRef<((accepted: boolean) => void) | null>(null);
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
    <div
      className="arch-confirmation arch-inline-confirm"
      role="region"
      aria-label="Review design change"
      data-testid="inline-design-confirmation"
      style={{
        margin: "8px 0",
        padding: "12px 14px",
        borderRadius: "10px",
        border: "2px solid #ad553d",
        background: "#fffaf2",
        color: "#1f2421",
        boxShadow: "0 4px 16px rgba(28, 24, 18, 0.12)",
      }}
    >
      <strong style={{ display: "block", marginBottom: "4px", fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.06em", color: "#9c4128" }}>
        Review design change
      </strong>
      <p>{message.text}</p>
      {message.detail}
      <div className="arch-button-row" style={{ marginTop: "8px" }}>
        <button type="button" autoFocus onClick={() => finish(true)} data-testid="confirm-design-change">
          Confirm design change
        </button>
        <button type="button" onClick={() => finish(false)} data-testid="cancel-design-change">
          Cancel change
        </button>
      </div>
    </div>
  );
  return { confirmDesign, confirmation };
}
