// Supply the same defaults as npm run preview before the compiled server imports
// its auth configuration. The foreground Windows launcher owns this single Node process.
import { projectRoot, readAppEnv } from "./with-app-env.mjs";
import { sourceIdentity, sourceIdentityEnv } from "./source-identity.mjs";

const root = projectRoot();
const defaults = { ...sourceIdentityEnv(sourceIdentity(root)), ...readAppEnv(root) };
for (const [name, value] of Object.entries(defaults)) {
  if (process.env[name] === undefined) process.env[name] = value;
}
