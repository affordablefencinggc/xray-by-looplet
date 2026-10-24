// Commit-pinned verification for Q-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): edb22dce9db4fcfa033cb231c26989b84adfdd40
// H1 (proof): 0c9621478f88b883f778f6a485278359b813e4ce
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-12"], h0: "edb22dce9db4fcfa033cb231c26989b84adfdd40", h1: "0c9621478f88b883f778f6a485278359b813e4ce" });
