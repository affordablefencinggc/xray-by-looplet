// Commit-pinned verification for E-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 70dbd26cc9fc7d178ce0829bc4156acaa757d54e
// H1 (proof): b13a81ff895670116ffc902dafbb0898a2aef18c
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-04"], h0: "70dbd26cc9fc7d178ce0829bc4156acaa757d54e", h1: "b13a81ff895670116ffc902dafbb0898a2aef18c" });
