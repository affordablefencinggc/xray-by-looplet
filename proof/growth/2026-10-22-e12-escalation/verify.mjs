// Commit-pinned verification for E-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2c5bcea27ecb74a71f40e5ed33326c36c27acf84
// H1 (proof): 4323492aa5af8b708067e5b62226fbbea18b18ac
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-12"], h0: "2c5bcea27ecb74a71f40e5ed33326c36c27acf84", h1: "4323492aa5af8b708067e5b62226fbbea18b18ac" });
