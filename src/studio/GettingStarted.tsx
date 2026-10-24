import { useState } from "react";
import type { Pane } from "./store";
import { GETTING_STARTED_STEPS } from "./gettingStartedSteps";
import { readOnboardingDismissed, writeOnboardingDismissed } from "./onboardingDismiss";
import "./gettingStarted.css";

const browserStorage = (): Storage | undefined => { try { return typeof window === "undefined" ? undefined : window.localStorage; } catch { return undefined; } };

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
