// Commit-pinned verification for B-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9d163856cafa8d9187e96594768ebbe3a984effb
// H1 (proof): f71089555e8c40b97566ca03da12e8d2cf392c91
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["B-13"], h0: "9d163856cafa8d9187e96594768ebbe3a984effb", h1: "f71089555e8c40b97566ca03da12e8d2cf392c91" });
