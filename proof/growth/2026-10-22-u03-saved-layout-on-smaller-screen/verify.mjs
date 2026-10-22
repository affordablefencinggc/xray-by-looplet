// Commit-pinned verification for U-03. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d597dec3a04faadbba822b22485b9560420a6f9d
// H1 (proof): 4783ceff32b125e36ef1e9fbda0af5824b6701bf
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-03"], h0: "d597dec3a04faadbba822b22485b9560420a6f9d", h1: "4783ceff32b125e36ef1e9fbda0af5824b6701bf" });
