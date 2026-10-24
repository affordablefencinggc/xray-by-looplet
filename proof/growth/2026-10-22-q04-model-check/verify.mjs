// Commit-pinned verification for Q-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): edb22dce9db4fcfa033cb231c26989b84adfdd40
// H1 (proof): 8ff81eb6f1996315bebf976d6632b35be2ae94a7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-04"], h0: "edb22dce9db4fcfa033cb231c26989b84adfdd40", h1: "8ff81eb6f1996315bebf976d6632b35be2ae94a7" });
