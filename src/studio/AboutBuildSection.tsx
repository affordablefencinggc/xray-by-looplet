import { CAPABILITY_CONTRACT } from "./capabilityContract";

/** Settings > About this build: what is delivered, where it is verified and what it does not do (Z-13). */
export function AboutBuildSection() {
  const c = CAPABILITY_CONTRACT;
  return (
    <>
      <h3>About this build</h3>
      <p data-testid="about-build-id">Latest verified build <strong>{c.buildId}</strong>.</p>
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
