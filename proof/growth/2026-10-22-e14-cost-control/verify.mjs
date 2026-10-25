// Commit-pinned verification for E-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9150b7a810651338df8029e1c54454700e59639b
// H1 (proof): 4cc5eaf20df45df4dc6101a75b8f9bae915b5ded
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-14"], h0: "9150b7a810651338df8029e1c54454700e59639b", h1: "4cc5eaf20df45df4dc6101a75b8f9bae915b5ded" });
