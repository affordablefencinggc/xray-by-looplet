// Entry for a production bundle of the mechanism probe (built by build-prod-mechanism.mjs, not committed as a build output).
import * as React from "react";
import { createRoot } from "react-dom/client";
import { runMechanism } from "../mechanism-module.mjs";

window.__mechanismResult = runMechanism(React, createRoot).then((r) => { r.nodeEnv = process.env.NODE_ENV; return r; });
