// Commit-pinned verification for D-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8dbf468a68d473bb3cf250935e7cf8db3847f5fe
// H1 (proof): 725edb89037bf7a2868cff61c1bdfd2fda96db4e
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["D-12"], h0: "8dbf468a68d473bb3cf250935e7cf8db3847f5fe", h1: "725edb89037bf7a2868cff61c1bdfd2fda96db4e" });
