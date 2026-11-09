import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function WorkspaceDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // The element to give focus back to is captured ONCE. React's StrictMode (development only) runs the effect, its cleanup and the effect again: capturing in every run made the
  // second run take the dialog's own search box as "the opener", and closing then focused a detached input, so on the dev server focus fell to the page body after every dialog.
  const opener = useRef<HTMLElement | null | undefined>(undefined);
  useEffect(() => {
    const dialog = ref.current;
    if (opener.current === undefined) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      // A real unmount removes the dialog from the page; StrictMode's simulated one does not and the effect runs again at once. Focus returns only in the first case.
      const back = opener.current;
      queueMicrotask(() => { if (dialog && !dialog.isConnected) back?.focus(); });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="workspace-dialog"
      aria-label={title}
      onCancel={onClose}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            onClose();
        }
      }}
    >
      <header className="workspace-dialog-heading">
        <div>
          <span className="kicker">X-Ray workspace</span>
          <h2>{title}</h2>
        </div>
        <button className="pill" aria-label={`Close ${title}`} onClick={onClose}>
          <X size={18} /> Close
        </button>
      </header>
      {children}
    </dialog>
  );
}
