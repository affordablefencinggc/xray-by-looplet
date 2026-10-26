// Commit-pinned verification for E-15. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 66424b8b32116a9f8973701be9abe86bc6ae4762
// H1 (proof): 5547fa9bef39e8b03a7dc13cb7f3af4645fbe1df
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-15"], h0: "66424b8b32116a9f8973701be9abe86bc6ae4762", h1: "5547fa9bef39e8b03a7dc13cb7f3af4645fbe1df" });
