import { CAPABILITY_CONTRACT } from "./capabilityContract";
import { thisCopySource } from "./sourceIdentityLabel";

/** Settings > About this build: what is delivered, where it is verified and what it does not do (Z-13). */
export function AboutBuildSection() {
  const c = CAPABILITY_CONTRACT;
  const source = thisCopySource();
  return (
    <>
      <h3>About this build</h3>
      <p data-testid="about-build-id">Latest verified build <strong>{c.buildId}</strong>.</p>
      {/* Z-01: the source this copy itself came from, which can differ from the latest verified build. */}
      <p data-testid="about-this-copy" data-source-known={source.known ? "true" : "false"}>This copy: {source.text}</p>
      {source.full ? <p data-testid="about-this-copy-full" style={{ fontFamily: "ui-monospace, Consolas, monospace", fontSize: 12, overflowWrap: "anywhere" }}>{source.full}</p> : null}
      {/* Z-05: the third-party packages and files this app ships, with their versions, licences and notice texts. */}
      <p><a href="/third-party-notices.txt" target="_blank" rel="noopener" data-testid="about-third-party-notices" style={{ color: "var(--color-accent, #0b6b8a)", textDecoration: "underline" }}>Third-party software notices</a>: every package and file this app ships from others, with its version, licence and notice text.</p>
      <p>{c.summary}</p>
      <h4>What it delivers</h4>
      <ul aria-label="What this build delivers">
        {c.delivers.map((line) => <li key={line}>{line}</li>)}
      </ul>
      <h4>Where it is verified</h4>
      <table aria-label="Verified platforms">
        <thead><tr><th>Platform</th><th>Status</th><th>What that means</th></tr></thead>
        <tbody>
          {c.platforms.map((platform) => (
            <tr key={platform.name}><td>{platform.name}</td><td><strong>{platform.status}</strong></td><td>{platform.detail}</td></tr>
          ))}
        </tbody>
      </table>
      <h4>Known limits</h4>
      <ul aria-label="Known limits">
        {c.limits.map((limit) => <li key={limit.text}>{limit.text[0].toUpperCase() + limit.text.slice(1)}.</li>)}
      </ul>
      <p>These statements come from the verified build record and the project's acceptance register; a test fails if they stop matching.</p>
    </>
  );
}
