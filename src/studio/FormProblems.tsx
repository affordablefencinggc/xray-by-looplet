import { useEffect, useRef } from "react";
import "./formProblems.css";

/**
 * What a form says when it will not take what was typed: the problems as plain sentences, right under the button that was pressed,
 * announced to a screen reader, and the reassurance that nothing typed was lost. The message is the form's own; this only lays it out.
 * If the box would land under the bottom bar or off the top of the screen, it is brought into view once when it appears.
 */
export function FormProblems({ problems, id, headline = "Not added. What you typed is still here." }: { problems: readonly string[]; id?: string; headline?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const signature = problems.join("\n");
  useEffect(() => {
    const element = box.current;
    if (!element || !signature) return;
    const rect = element.getBoundingClientRect();
    if (rect.bottom > window.innerHeight - 64 || rect.top < 0) element.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior });
  }, [signature]);
  if (!problems.length) return null;
  return (
    <div id={id} ref={box} className="form-problems" role="alert" data-form-problems>
      <strong>{headline}</strong>
      {problems.length === 1 ? <p>{problems[0]}</p> : <ul>{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>}
    </div>
  );
}
