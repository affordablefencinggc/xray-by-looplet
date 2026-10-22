import { useLayoutEffect, useRef, useState } from "react";
import "./sectionJump.css";

import type { JumpTarget } from "./sectionJumpTargets.ts";
export { ASSISTANT_SETTINGS_SECTIONS, ESTIMATE_SECTIONS, type JumpTarget } from "./sectionJumpTargets.ts";

/**
 * A short "go to" list for a long stacked screen. Only the sections that are on the screen right now are listed, and each button
 * brings its section to the top of the scroll area it sits in. It reads the page after every render so a section that appears later
 * (for example Variations once a quote is sealed) is listed as soon as it exists.
 */
export function SectionJump({ targets, title = "Go to", scope }: { targets: readonly JumpTarget[]; title?: string; scope: string }) {
  const nav = useRef<HTMLElement>(null);
  const [present, setPresent] = useState<string[]>([]);
  useLayoutEffect(() => {
    const root = nav.current?.closest(scope) ?? document;
    const next = targets.filter(t => root.querySelector(t.selector)).map(t => t.label);
    setPresent(previous => (previous.join("|") === next.join("|") ? previous : next));
  });
  const go = (target: JumpTarget) => {
    const root = nav.current?.closest(scope) ?? document;
    root.querySelector(target.selector)?.scrollIntoView({ block: "start", behavior: "instant" as ScrollBehavior });
  };
  if (!present.length) return <nav ref={nav} aria-hidden="true" hidden />;
  return <nav ref={nav} className="section-jump" aria-label={`${title} a section`}>
    <span>{title}:</span>
    {present.map(label => <button key={label} type="button" className="pill" onClick={() => go(targets.find(t => t.label === label)!)}>{label}</button>)}
  </nav>;
}
