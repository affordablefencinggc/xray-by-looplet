// Commit-pinned verification for U-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): edb22dce9db4fcfa033cb231c26989b84adfdd40
// H1 (proof): b79c564a086d63a3aee1b43892719f063556e875
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-13"], h0: "edb22dce9db4fcfa033cb231c26989b84adfdd40", h1: "b79c564a086d63a3aee1b43892719f063556e875" });
