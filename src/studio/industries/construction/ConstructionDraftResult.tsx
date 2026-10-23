import { constructionIssueSentence } from "./constructionIssueText.ts";
import type { ConstructionFormResult } from "./constructionForm.ts";

type Issue = { kind: string } & Record<string, unknown>;

function issueList(issues: readonly Issue[]) {
  if (issues.length === 0) return <p className="industry-note">No issues reported by this check.</p>;
  return <ul>{issues.map((issue, index) => <li key={index}>{constructionIssueSentence(issue)}</li>)}</ul>;
}

/** The draft result. Every figure is a count or comparison over the user's own entries; nothing is judged. */
export function ConstructionDraftResult({ result }: { result: ConstructionFormResult }) {
  return <section className="industry-result construction-result" aria-live="polite" aria-label="Construction draft result" data-construction-result="true">
    <p><strong>Draft construction records</strong></p>
    <p className="industry-note">These checks compare the dates and revisions you typed. They do not decide whether a question was answered correctly or whether work may proceed.</p>

    {result.rfiRegister && <div data-construction-section="rfi-register">
      <h3>RFI register</h3>
      <p>As of {result.rfiRegister.asOf}: {result.rfiRegister.counts.open} open, {result.rfiRegister.counts.answered} answered, {result.rfiRegister.counts.closed} closed.</p>
      {issueList(result.rfiRegister.issues)}
      <p className="industry-note">Drawing revisions are matched exactly as typed. The date used for overdue is the as-of date you entered, not today's date.</p>
    </div>}

    {!result.rfiRegister && <p className="industry-note">Nothing entered yet. Fill in a row above and press Calculate construction draft.</p>}
  </section>;
}
