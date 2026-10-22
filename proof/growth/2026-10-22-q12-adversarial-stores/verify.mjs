// Commit-pinned verification for Q-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 4997dec6f9085e8e5fdd0cdae0807a624f2e9559
// H1 (proof): d9d2cdc93b3f1466203bef26c2560fe6a1f67e2b
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-12"], h0: "4997dec6f9085e8e5fdd0cdae0807a624f2e9559", h1: "d9d2cdc93b3f1466203bef26c2560fe6a1f67e2b" });
