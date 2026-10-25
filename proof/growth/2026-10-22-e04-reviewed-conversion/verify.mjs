// Commit-pinned verification for E-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 542e205dd0b2bacf27998ec3f59fb3054e3f74ff
// H1 (proof): 3d12a89d570142bb837d7a3fcc902cb280f3df46
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-04"], h0: "542e205dd0b2bacf27998ec3f59fb3054e3f74ff", h1: "3d12a89d570142bb837d7a3fcc902cb280f3df46" });
