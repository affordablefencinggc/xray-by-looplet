// Commit-pinned verification for Q-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 72f8a36beee7f3bbea1e7995ebf447b55078ec2d
// H1 (proof): 9f9c509da1c896bccb0aaab1e61b0a1a3379a245
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-12"], h0: "72f8a36beee7f3bbea1e7995ebf447b55078ec2d", h1: "9f9c509da1c896bccb0aaab1e61b0a1a3379a245" });
