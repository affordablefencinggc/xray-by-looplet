// Commit-pinned verification for R-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 97dc098d584aa915b1b4484707598f53bc770396
// H1 (proof): dea3782434b3d2a8071e77dd87e701c42c67cd31
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-01"], h0: "97dc098d584aa915b1b4484707598f53bc770396", h1: "dea3782434b3d2a8071e77dd87e701c42c67cd31" });
