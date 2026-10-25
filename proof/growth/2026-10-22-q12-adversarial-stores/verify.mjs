// Commit-pinned verification for Q-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8d378fd7c3c9c8b7d81cc3156b44ff4d951ce448
// H1 (proof): 45e31b837e1022a70c0d823d3afafaad98534742
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-12"], h0: "8d378fd7c3c9c8b7d81cc3156b44ff4d951ce448", h1: "45e31b837e1022a70c0d823d3afafaad98534742" });
