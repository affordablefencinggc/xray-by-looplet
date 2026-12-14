import { useState } from "react";
import { Boxes, FileUp, LayoutTemplate, PencilRuler } from "lucide-react";
import type { Pane } from "./store";
import { GETTING_STARTED_STEPS } from "./gettingStartedSteps";
import { readOnboardingDismissed, writeOnboardingDismissed } from "./onboardingDismiss";
import { isUploadDisabled } from "./demo/engineerDemoMode";
import "./gettingStarted.css";

const browserStorage = (): Storage | undefined => { try { return typeof window === "undefined" ? undefined : window.localStorage; } catch { return undefined; } };

export const FIRST_RUN_HUB_CARDS = [
  {
    id: "upload",
    title: "Upload a plan (PDF/DXF/IFC)",
    detail: "Import your PDF, DXF, DWG, IFC or image sheets to measure and model.",
    actionLabel: "Choose plan file",
    testId: "empty-hub-upload",
  },
  {
    id: "blank",
    title: "Draw from blank",
    detail: "Open Design and sketch walls, doors, windows, slabs and roofs from scratch.",
    actionLabel: "Open blank canvas",
    testId: "empty-hub-blank",
  },
  {
    id: "template",
    title: "Start from a template",
    detail: "Pick from 16 parametric house, shed, fit-out, deck, pool and fence layouts.",
    actionLabel: "Browse templates",
    testId: "empty-hub-template",
  },
  {
    id: "sample",
    title: "Open a prepared sample",
    detail: "Explore pre-built 3D reference models and engineering studies safely isolated from your jobs.",
    actionLabel: "Open Demo sample",
    testId: "empty-hub-sample",
  },
] as const;

/**
 * #35: 4-card First-Run & Empty-State hub shown when a project has no drawing/design yet,
 * so users always have four clear next actions with zero dead ends.
 */
export function EmptyStateActionCards({
  onGo,
  compact = false,
  heading = "Start your project in 4 ways",
}: {
  onGo: (pane: Pane) => void;
  compact?: boolean;
  heading?: string;
}) {
  const uploadBlocked = isUploadDisabled();
  const trigger = (id: (typeof FIRST_RUN_HUB_CARDS)[number]["id"]) => {
    if (id === "upload") {
      if (uploadBlocked) return;
      window.dispatchEvent(new CustomEvent("xray:trigger-open-plan"));
    } else if (id === "blank") {
      onGo("sketch");
      window.dispatchEvent(new CustomEvent("xray:open-architect-workspace"));
    } else if (id === "template") {
      onGo("sketch");
      window.dispatchEvent(new CustomEvent("xray:open-architect-workspace"));
      window.dispatchEvent(new CustomEvent("xray:open-starter-templates"));
    } else {
      window.dispatchEvent(new CustomEvent("xray:open-prepared-sample"));
    }
  };
  const iconFor = (id: (typeof FIRST_RUN_HUB_CARDS)[number]["id"]) => {
    if (id === "upload") return <FileUp size={18} aria-hidden="true" />;
    if (id === "blank") return <PencilRuler size={18} aria-hidden="true" />;
    if (id === "template") return <LayoutTemplate size={18} aria-hidden="true" />;
    return <Boxes size={18} aria-hidden="true" />;
  };

  return (
    <section
      className={`empty-state-hub${compact ? " is-compact" : ""}`}
      aria-label={heading}
      data-testid="empty-state-hub"
    >
      {compact && <h3 className="empty-state-hub-heading">{heading}</h3>}
      <div className="empty-state-hub-grid">
        {FIRST_RUN_HUB_CARDS.map((card) => {
          const disabled = card.id === "upload" && uploadBlocked;
          return (
            <button
              key={card.id}
              type="button"
              className="empty-state-hub-card"
              data-testid={card.testId}
              disabled={disabled}
              title={disabled ? "Plan file upload is disabled in this live demo preview; use Draw from blank, Start from a template, or Open a prepared sample." : card.detail}
              onClick={() => trigger(card.id)}
            >
              <span className="empty-state-hub-icon">{iconFor(card.id)}</span>
              <span className="empty-state-hub-copy">
                <strong>{card.title}</strong>
                <span>{card.detail}</span>
                <em>{disabled ? "Disabled in live demo preview" : card.actionLabel}</em>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/**
 * Shown only while the project has no drawing. It names the order of work and where each step is, and says plainly that the
 * project starts empty: nothing on these screens is an example standing in for the person's own plan. It can be hidden, the choice
 * is remembered on this browser, and a one-line note where it was brings it back.
 */
export function GettingStarted({ onGo }: { onGo: (pane: Pane) => void }) {
  const [hidden, setHidden] = useState(() => readOnboardingDismissed(browserStorage()));
  const [saved, setSaved] = useState(true);
  const choose = (next: boolean) => { setSaved(writeOnboardingDismissed(browserStorage(), next)); setHidden(next); };
  if (hidden) {
    return (
      <section className="getting-started-hidden" aria-label="Getting started (hidden)" data-conditional-hint="getting-started-hidden">
        <span>{saved ? "The getting started card is hidden on this browser." : "The getting started card is hidden for this visit only: this browser could not save the choice."}</span>
        <button type="button" className="getting-started-link" onClick={() => choose(false)}>Show getting started again</button>
      </section>
    );
  }
  return (
    <section className="getting-started" aria-label="Getting started" data-conditional-hint="getting-started">
      <h3>How a job goes in X-Ray</h3>
      <p>This project starts empty. Nothing you see is an example: every quantity and price comes from your drawing and your supplier sheets.</p>
      <EmptyStateActionCards onGo={onGo} />
      <ol>
        {GETTING_STARTED_STEPS.map((step, index) => (
          <li key={step.id} data-current={index === 0 ? "true" : undefined}>
            <span className="getting-started-title">{step.title}</span>
            <span className="getting-started-detail">{step.detail}</span>
            {step.pane && <button type="button" className="pill" onClick={() => onGo(step.pane as Pane)}>Go there</button>}
          </li>
        ))}
      </ol>
      <p className="getting-started-note">No drawing yet? Supplier price sheets can be imported in <button type="button" className="getting-started-link" onClick={() => onGo("cost")}>Estimate</button> without one.</p>
      <p className="getting-started-note"><button type="button" className="getting-started-link" onClick={() => choose(true)}>Hide this card</button>. It stays hidden on this browser until you show it again.</p>
    </section>
  );
}
