// Commit-pinned verification for Z-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 5e41b66e2fefa6905e19cbb31e0a05dd5d7f9cd2
// H1 (proof): 42889c09de405f849cf3ee5bca33373f63ea2067
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Z-09"], h0: "5e41b66e2fefa6905e19cbb31e0a05dd5d7f9cd2", h1: "42889c09de405f849cf3ee5bca33373f63ea2067" });
