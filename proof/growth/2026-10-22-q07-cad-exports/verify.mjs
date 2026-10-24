// Commit-pinned verification for Q-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): edb22dce9db4fcfa033cb231c26989b84adfdd40
// H1 (proof): bea825f8fb603a042f58c2d5c84db9b0ddb8107e
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-07"], h0: "edb22dce9db4fcfa033cb231c26989b84adfdd40", h1: "bea825f8fb603a042f58c2d5c84db9b0ddb8107e" });
