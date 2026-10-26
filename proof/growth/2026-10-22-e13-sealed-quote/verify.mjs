// Commit-pinned verification for E-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 0e59e6b75ae8ab4fc8325573b6573ff672bd67e5
// H1 (proof): 65b6377362dd99f46f94d95634ce81f639fe7571
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-13"], h0: "0e59e6b75ae8ab4fc8325573b6573ff672bd67e5", h1: "65b6377362dd99f46f94d95634ce81f639fe7571" });
